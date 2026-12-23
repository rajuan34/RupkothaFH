import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import {
  ADMIN_EMAIL,
  AuthUser,
  Banner,
  Coupon,
  ManagedCategory,
  Order,
  OrderTracking,
  Product,
  WebsiteSettings,
} from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const COOKIE_CHUNK_SIZE = 3200;
const COOKIE_MAX_CHUNKS = 4;
const COOKIE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const memoryFallbackStorage = new Map<string, string>();

function getCookieAttrs(maxAgeSeconds: number): string {
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  return isHttps
    ? `Path=/; Max-Age=${maxAgeSeconds}; SameSite=None; Secure; Partitioned`
    : `Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax`;
}

function readCookieMap(): Map<string, string> {
  const map = new Map<string, string>();
  if (typeof document === 'undefined' || !document.cookie) return map;
  for (const part of document.cookie.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    const v = part.slice(eqIdx + 1).trim();
    try {
      map.set(k, decodeURIComponent(v));
    } catch {
      map.set(k, v);
    }
  }
  return map;
}

function readCookieChunks(baseKey: string): string | null {
  try {
    const cookies = readCookieMap();
    const countRaw = cookies.get(`${baseKey}__c`);
    if (countRaw) {
      const count = Number(countRaw);
      if (Number.isInteger(count) && count > 0 && count <= COOKIE_MAX_CHUNKS) {
        let joined = '';
        for (let i = 0; i < count; i += 1) {
          const chunk = cookies.get(`${baseKey}__${i}`);
          if (chunk === undefined) return null;
          joined += chunk;
        }
        return joined;
      }
    }
    return cookies.get(baseKey) ?? null;
  } catch {
    return null;
  }
}

function removeCookieChunks(baseKey: string): void {
  if (typeof document === 'undefined') return;
  const expired = getCookieAttrs(0);
  document.cookie = `${encodeURIComponent(baseKey)}=; ${expired}`;
  document.cookie = `${encodeURIComponent(`${baseKey}__c`)}=; ${expired}`;
  for (let i = 0; i < COOKIE_MAX_CHUNKS; i += 1) {
    document.cookie = `${encodeURIComponent(`${baseKey}__${i}`)}=; ${expired}`;
  }
}

function writeCookieChunks(baseKey: string, value: string): void {
  if (typeof document === 'undefined') return;
  removeCookieChunks(baseKey);
  const encoded = encodeURIComponent(value);
  const attrs = getCookieAttrs(COOKIE_TTL_SECONDS);
  if (encoded.length <= COOKIE_CHUNK_SIZE) {
    document.cookie = `${encodeURIComponent(baseKey)}=${encoded}; ${attrs}`;
    return;
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += 1800) {
    chunks.push(value.slice(i, i + 1800));
  }
  if (chunks.length > COOKIE_MAX_CHUNKS) return;
  document.cookie = `${encodeURIComponent(`${baseKey}__c`)}=${chunks.length}; ${attrs}`;
  chunks.forEach((chunk, idx) => {
    document.cookie = `${encodeURIComponent(`${baseKey}__${idx}`)}=${encodeURIComponent(chunk)}; ${attrs}`;
  });
}

const resilientAuthStorage = {
  getItem(key: string): string | null {
    try {
      const fromLocal = window.localStorage.getItem(key);
      if (fromLocal !== null) return fromLocal;
    } catch {
      // Blocked localStorage in restricted contexts
    }
    const fromCookie = readCookieChunks(key);
    if (fromCookie !== null) {
      try {
        window.localStorage.setItem(key, fromCookie);
      } catch {
        // Ignore
      }
      return fromCookie;
    }
    return memoryFallbackStorage.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    memoryFallbackStorage.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota/sandbox errors
    }
    writeCookieChunks(key, value);
  },
  removeItem(key: string): void {
    memoryFallbackStorage.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore
    }
    removeCookieChunks(key);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: resilientAuthStorage,
      },
    })
  : null;

export function toAuthUser(user: User | null): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const displayName =
    typeof meta.full_name === 'string'
      ? meta.full_name
      : typeof meta.name === 'string'
      ? meta.name
      : undefined;
  return {
    uid: user.id,
    email: user.email ?? null,
    displayName: displayName ?? null,
    emailVerified: Boolean(user.email_confirmed_at),
  };
}

export function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(
    user &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  fullName?: string
): Promise<{ user: AuthUser | null; needsConfirmation: boolean }> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const cleanName = fullName?.trim().slice(0, 120);
  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/account`,
      ...(cleanName ? { data: { full_name: cleanName } } : {}),
    },
  });
  if (error) throw new Error(error.message);
  return {
    user: toAuthUser(data.user ?? null),
    needsConfirmation: !data.session,
  };
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<AuthUser | null> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error) throw new Error(error.message);
  return toAuthUser(data.user ?? data.session?.user ?? null);
}

export async function resendVerificationEmail(email: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: cleanEmail,
    options: { emailRedirectTo: `${window.location.origin}/account` },
  });
  if (error) throw new Error(error.message);
}

export async function refreshCurrentUser(): Promise<AuthUser | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return toAuthUser(data.user);
}

export async function logOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

// --- Row Mappers (PostgreSQL snake_case <-> App camelCase) ---

export function rowToProduct(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    name: String(row.name),
    ...(row.name_bn ? { nameBn: String(row.name_bn) } : {}),
    description: String(row.description ?? ''),
    ...(row.description_bn ? { descriptionBn: String(row.description_bn) } : {}),
    category: row.category === 'baby' ? 'baby' : 'women',
    subcategory: String(row.subcategory ?? ''),
    regularPrice: Number(row.regular_price ?? 0),
    ...(row.discount_price !== null && row.discount_price !== undefined
      ? { discountPrice: Number(row.discount_price) }
      : {}),
    ...(row.cost_price !== null && row.cost_price !== undefined
      ? { costPrice: Number(row.cost_price) }
      : {}),
    ...(row.low_stock_threshold !== null && row.low_stock_threshold !== undefined
      ? { lowStockThreshold: Number(row.low_stock_threshold) }
      : {}),
    sku: String(row.sku ?? ''),
    colors: Array.isArray(row.colors) ? (row.colors as string[]) : [],
    sizes: Array.isArray(row.sizes) ? (row.sizes as string[]) : [],
    variantStock:
      row.variant_stock && typeof row.variant_stock === 'object'
        ? (row.variant_stock as Record<string, number>)
        : {},
    fabric: String(row.fabric ?? ''),
    material: String(row.material ?? ''),
    careInstructions: String(row.care_instructions ?? ''),
    images: Array.isArray(row.images) ? (row.images as string[]) : [],
    isFeatured: Boolean(row.is_featured),
    isNewArrival: Boolean(row.is_new_arrival),
    isBestSeller: Boolean(row.is_best_seller),
    published: Boolean(row.published),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function productToRow(p: Product): Record<string, unknown> {
  return {
    id: p.id,
    name: p.name,
    name_bn: p.nameBn ?? null,
    description: p.description,
    description_bn: p.descriptionBn ?? null,
    category: p.category,
    subcategory: p.subcategory,
    regular_price: p.regularPrice,
    discount_price: typeof p.discountPrice === 'number' ? p.discountPrice : null,
    cost_price: typeof p.costPrice === 'number' ? p.costPrice : 0,
    low_stock_threshold: typeof p.lowStockThreshold === 'number' ? p.lowStockThreshold : 5,
    sku: p.sku,
    colors: p.colors,
    sizes: p.sizes,
    variant_stock: p.variantStock,
    fabric: p.fabric,
    material: p.material,
    care_instructions: p.careInstructions,
    images: p.images,
    is_featured: Boolean(p.isFeatured),
    is_new_arrival: Boolean(p.isNewArrival),
    is_best_seller: Boolean(p.isBestSeller),
    published: p.published,
    created_at: p.createdAt,
  };
}

export function rowToCoupon(row: Record<string, unknown>): Coupon {
  return {
    id: String(row.id),
    code: String(row.code),
    discountType: row.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(row.discount_value ?? 0),
    minOrderValue: Number(row.min_order_value ?? 0),
    expiryDate: String(row.expiry_date ?? ''),
    usageLimit: Number(row.usage_limit ?? 100),
    usedCount: Number(row.used_count ?? 0),
    active: Boolean(row.active),
  };
}

export function couponToRow(c: Coupon): Record<string, unknown> {
  return {
    id: c.id,
    code: c.code,
    discount_type: c.discountType,
    discount_value: c.discountValue,
    min_order_value: c.minOrderValue,
    expiry_date: c.expiryDate,
    usage_limit: c.usageLimit,
    used_count: c.usedCount,
    active: c.active,
  };
}

export function rowToSettings(row: Record<string, unknown>): Partial<WebsiteSettings> {
  const out: Partial<WebsiteSettings> = {};
  const strMap: [string, keyof WebsiteSettings][] = [
    ['store_name', 'storeName'],
    ['logo_url', 'logoUrl'],
    ['store_address', 'storeAddress'],
    ['store_address_bn', 'storeAddressBn'],
    ['currency', 'currency'],
    ['timezone', 'timezone'],
    ['default_courier', 'defaultCourier'],
    ['order_prefix', 'orderPrefix'],
    ['hero_title', 'heroTitle'],
    ['hero_title_bn', 'heroTitleBn'],
    ['hero_subtitle', 'heroSubtitle'],
    ['hero_subtitle_bn', 'heroSubtitleBn'],
    ['hero_image', 'heroImage'],
    ['about_us', 'aboutUs'],
    ['about_us_bn', 'aboutUsBn'],
    ['return_policy', 'returnPolicy'],
    ['return_policy_bn', 'returnPolicyBn'],
    ['delivery_info', 'deliveryInfo'],
    ['delivery_info_bn', 'deliveryInfoBn'],
    ['privacy_policy', 'privacyPolicy'],
    ['privacy_policy_bn', 'privacyPolicyBn'],
    ['terms_conditions', 'termsConditions'],
    ['terms_conditions_bn', 'termsConditionsBn'],
    ['contact_info', 'contactInfo'],
    ['contact_info_bn', 'contactInfoBn'],
    ['footer_tagline', 'footerTagline'],
    ['footer_tagline_bn', 'footerTaglineBn'],
    ['promo_bar_text', 'promoBarText'],
    ['promo_bar_text_bn', 'promoBarTextBn'],
    ['merchant_phone', 'merchantPhone'],
    ['support_email', 'supportEmail'],
    ['ga4_measurement_id', 'ga4MeasurementId'],
    ['meta_pixel_id', 'metaPixelId'],
  ];
  for (const [dbKey, appKey] of strMap) {
    if (typeof row[dbKey] === 'string') {
      (out as Record<string, unknown>)[appKey] = row[dbKey];
    }
  }
  const numMap: [string, keyof WebsiteSettings][] = [
    ['free_delivery_threshold', 'freeDeliveryThreshold'],
    ['dhaka_delivery_fee', 'dhakaDeliveryFee'],
    ['outside_dhaka_delivery_fee', 'outsideDhakaDeliveryFee'],
    ['extra_delivery_fee', 'extraDeliveryFee'],
  ];
  for (const [dbKey, appKey] of numMap) {
    if (row[dbKey] !== null && row[dbKey] !== undefined) {
      (out as Record<string, unknown>)[appKey] = Number(row[dbKey]);
    }
  }
  if (typeof row.promo_bar_enabled === 'boolean') {
    out.promoBarEnabled = row.promo_bar_enabled;
  }
  return out;
}

export function rowToBanner(row: Record<string, unknown>): Banner {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    ...(row.title_bn ? { titleBn: String(row.title_bn) } : {}),
    ...(row.subtitle ? { subtitle: String(row.subtitle) } : {}),
    ...(row.subtitle_bn ? { subtitleBn: String(row.subtitle_bn) } : {}),
    imageUrl: String(row.image_url ?? ''),
    ...(row.link_url ? { linkUrl: String(row.link_url) } : {}),
    ...(row.cta_label ? { ctaLabel: String(row.cta_label) } : {}),
    ...(row.cta_label_bn ? { ctaLabelBn: String(row.cta_label_bn) } : {}),
    displayOrder: Number(row.display_order ?? 0),
    active: Boolean(row.active),
    ...(row.created_at ? { createdAt: String(row.created_at) } : {}),
  };
}

export function rowToCategory(row: Record<string, unknown>): ManagedCategory {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    ...(row.name_bn ? { nameBn: String(row.name_bn) } : {}),
    slug: String(row.slug ?? ''),
    ...(row.image_url ? { imageUrl: String(row.image_url) } : {}),
    ...(row.banner_url ? { bannerUrl: String(row.banner_url) } : {}),
    ...(row.description ? { description: String(row.description) } : {}),
    ...(row.description_bn ? { descriptionBn: String(row.description_bn) } : {}),
    displayOrder: Number(row.display_order ?? 0),
    enabled: Boolean(row.enabled),
    ...(row.created_at ? { createdAt: String(row.created_at) } : {}),
  };
}

export function settingsToRow(s: WebsiteSettings): Record<string, unknown> {
  return {
    id: 'main',
    store_name: s.storeName ?? 'Rupkotha',
    logo_url: s.logoUrl ?? null,
    store_address: s.storeAddress ?? null,
    store_address_bn: s.storeAddressBn ?? null,
    currency: s.currency ?? 'BDT',
    timezone: s.timezone ?? 'Asia/Dhaka',
    default_courier: s.defaultCourier ?? null,
    extra_delivery_fee: s.extraDeliveryFee ?? 0,
    order_prefix: s.orderPrefix ?? 'RK-',
    hero_title: s.heroTitle,
    hero_title_bn: s.heroTitleBn ?? null,
    hero_subtitle: s.heroSubtitle,
    hero_subtitle_bn: s.heroSubtitleBn ?? null,
    hero_image: s.heroImage,
    about_us: s.aboutUs,
    about_us_bn: s.aboutUsBn ?? null,
    return_policy: s.returnPolicy,
    return_policy_bn: s.returnPolicyBn ?? null,
    delivery_info: s.deliveryInfo,
    delivery_info_bn: s.deliveryInfoBn ?? null,
    privacy_policy: s.privacyPolicy ?? null,
    privacy_policy_bn: s.privacyPolicyBn ?? null,
    terms_conditions: s.termsConditions ?? null,
    terms_conditions_bn: s.termsConditionsBn ?? null,
    contact_info: s.contactInfo ?? null,
    contact_info_bn: s.contactInfoBn ?? null,
    footer_tagline: s.footerTagline ?? null,
    footer_tagline_bn: s.footerTaglineBn ?? null,
    promo_bar_text: s.promoBarText ?? null,
    promo_bar_text_bn: s.promoBarTextBn ?? null,
    promo_bar_enabled: Boolean(s.promoBarEnabled),
    free_delivery_threshold: s.freeDeliveryThreshold,
    dhaka_delivery_fee: s.dhakaDeliveryFee,
    outside_dhaka_delivery_fee: s.outsideDhakaDeliveryFee,
    merchant_phone: s.merchantPhone,
    support_email: s.supportEmail,
    ga4_measurement_id: s.ga4MeasurementId ?? null,
    meta_pixel_id: s.metaPixelId ?? null,
  };
}

export function rowToOrder(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    ...(row.user_id ? { userId: String(row.user_id) } : {}),
    customerName: String(row.customer_name),
    phone: String(row.phone),
    ...(row.alt_phone ? { altPhone: String(row.alt_phone) } : {}),
    district: String(row.district),
    ...(row.upazila ? { upazila: String(row.upazila) } : {}),
    address: String(row.address),
    ...(row.order_notes ? { orderNotes: String(row.order_notes) } : {}),
    ...(row.internal_notes ? { internalNotes: String(row.internal_notes) } : {}),
    items: Array.isArray(row.items) ? (row.items as Order['items']) : [],
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    discount: Number(row.discount ?? 0),
    ...(row.coupon_code ? { couponCode: String(row.coupon_code) } : {}),
    total: Number(row.total ?? 0),
    ...(row.courier_cost !== null && row.courier_cost !== undefined
      ? { courierCost: Number(row.courier_cost) }
      : {}),
    ...(row.refund_amount !== null && row.refund_amount !== undefined
      ? { refundAmount: Number(row.refund_amount) }
      : {}),
    paymentMethod: row.payment_method as Order['paymentMethod'],
    ...(row.advance_method ? { advanceMethod: row.advance_method as Order['advanceMethod'] } : {}),
    ...(row.advance_paid !== null && row.advance_paid !== undefined
      ? { advancePaid: Number(row.advance_paid) }
      : {}),
    ...(row.due_on_delivery !== null && row.due_on_delivery !== undefined
      ? { dueOnDelivery: Number(row.due_on_delivery) }
      : {}),
    ...(typeof row.non_refundable_advance_accepted === 'boolean'
      ? { nonRefundableAdvanceAccepted: row.non_refundable_advance_accepted }
      : {}),
    ...(row.payment_trx_id ? { paymentTrxId: String(row.payment_trx_id) } : {}),
    paymentStatus: row.payment_status as Order['paymentStatus'],
    orderStatus: row.order_status as Order['orderStatus'],
    ...(row.courier ? { courier: String(row.courier) } : {}),
    ...(row.tracking_number ? { trackingNumber: String(row.tracking_number) } : {}),
    ...(row.courier_consignment_id ? { courierConsignmentId: String(row.courier_consignment_id) } : {}),
    ...(row.courier_status ? { courierStatus: String(row.courier_status) } : {}),
    ...(typeof row.stock_deducted === 'boolean' ? { stockDeducted: row.stock_deducted } : {}),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    ...(row.updated_at ? { updatedAt: String(row.updated_at) } : {}),
    statusHistory: Array.isArray(row.status_history)
      ? (row.status_history as Order['statusHistory'])
      : [],
  };
}

export function orderToRow(o: Order): Record<string, unknown> {
  return {
    id: o.id,
    user_id: o.userId ?? null,
    customer_name: o.customerName,
    phone: o.phone,
    alt_phone: o.altPhone ?? null,
    district: o.district,
    upazila: o.upazila ?? null,
    address: o.address,
    order_notes: o.orderNotes ?? null,
    items: o.items,
    subtotal: o.subtotal,
    delivery_fee: o.deliveryFee,
    discount: o.discount,
    coupon_code: o.couponCode ?? null,
    total: o.total,
    payment_method: o.paymentMethod,
    advance_method: o.advanceMethod ?? null,
    advance_paid: typeof o.advancePaid === 'number' ? o.advancePaid : null,
    due_on_delivery: typeof o.dueOnDelivery === 'number' ? o.dueOnDelivery : null,
    non_refundable_advance_accepted:
      typeof o.nonRefundableAdvanceAccepted === 'boolean'
        ? o.nonRefundableAdvanceAccepted
        : null,
    payment_trx_id: o.paymentTrxId ?? null,
    payment_status: o.paymentStatus,
    order_status: o.orderStatus,
    courier: o.courier ?? null,
    tracking_number: o.trackingNumber ?? null,
    created_at: o.createdAt,
    status_history: o.statusHistory,
  };
}

export function rowToTracking(row: Record<string, unknown>): OrderTracking {
  return {
    id: String(row.id),
    orderStatus: row.order_status as OrderTracking['orderStatus'],
    paymentStatus: row.payment_status as OrderTracking['paymentStatus'],
    ...(row.courier ? { courier: String(row.courier) } : {}),
    ...(row.tracking_number ? { trackingNumber: String(row.tracking_number) } : {}),
    itemCount: Number(row.item_count ?? 0),
    total: Number(row.total ?? 0),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
    statusHistory: Array.isArray(row.status_history)
      ? (row.status_history as OrderTracking['statusHistory'])
      : [],
  };
}

export function trackingToRow(t: OrderTracking): Record<string, unknown> {
  return {
    id: t.id,
    order_status: t.orderStatus,
    payment_status: t.paymentStatus,
    courier: t.courier ?? null,
    tracking_number: t.trackingNumber ?? null,
    item_count: t.itemCount,
    total: t.total,
    updated_at: t.updatedAt,
    status_history: t.statusHistory,
  };
}

export async function fetchStorefrontFromSupabase(includeDrafts: boolean): Promise<{
  products: Product[] | null;
  coupons: Coupon[] | null;
  settings: Partial<WebsiteSettings> | null;
  banners: Banner[] | null;
  categories: ManagedCategory[] | null;
}> {
  if (!supabase) {
    return { products: null, coupons: null, settings: null, banners: null, categories: null };
  }

  let products: Product[] | null = null;
  let coupons: Coupon[] | null = null;
  let settings: Partial<WebsiteSettings> | null = null;
  let banners: Banner[] | null = null;
  let categories: ManagedCategory[] | null = null;

  let prodQuery = supabase
    .from('products')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (!includeDrafts) prodQuery = prodQuery.eq('published', true);

  let coupQuery = supabase.from('coupons').select('*').limit(50);
  if (!includeDrafts) coupQuery = coupQuery.eq('active', true);

  const bannerQuery = supabase
    .from('banners')
    .select('*')
    .eq('active', true)
    .order('display_order', { ascending: true });

  const categoryQuery = supabase
    .from('categories')
    .select('*')
    .eq('enabled', true)
    .order('display_order', { ascending: true });

  const [prodRes, coupRes, setRes, banRes, catRes] = await Promise.allSettled([
    prodQuery,
    coupQuery,
    supabase.from('settings').select('*').eq('id', 'main').maybeSingle(),
    bannerQuery,
    categoryQuery,
  ]);

  if (setRes.status === 'fulfilled' && !setRes.value.error && setRes.value.data) {
    settings = rowToSettings(setRes.value.data as Record<string, unknown>);
  }

  if (
    prodRes.status === 'fulfilled' &&
    !prodRes.value.error &&
    Array.isArray(prodRes.value.data) &&
    (prodRes.value.data.length > 0 || settings !== null)
  ) {
    products = prodRes.value.data.map((r) => rowToProduct(r as Record<string, unknown>));
  }

  if (
    coupRes.status === 'fulfilled' &&
    !coupRes.value.error &&
    Array.isArray(coupRes.value.data) &&
    (coupRes.value.data.length > 0 || settings !== null)
  ) {
    coupons = coupRes.value.data.map((r) => rowToCoupon(r as Record<string, unknown>));
  }

  if (banRes.status === 'fulfilled' && !banRes.value.error && Array.isArray(banRes.value.data)) {
    banners = banRes.value.data.map((r) => rowToBanner(r as Record<string, unknown>));
  }

  if (catRes.status === 'fulfilled' && !catRes.value.error && Array.isArray(catRes.value.data)) {
    categories = catRes.value.data.map((r) => rowToCategory(r as Record<string, unknown>));
  }

  return { products, coupons, settings, banners, categories };
}

export async function fetchOrdersFromSupabase(
  user: AuthUser,
  isCloudAdmin: boolean
): Promise<Order[] | null> {
  if (!supabase) return null;
  let query = supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (!isCloudAdmin) {
    query = query.eq('user_id', user.uid).limit(50);
  }

  const { data, error } = await query;
  if (error || !data) return null;
  return data.map((r) => rowToOrder(r as Record<string, unknown>));
}

export async function submitOrderToSupabase(
  order: Order,
  tracking: OrderTracking
): Promise<boolean> {
  if (!supabase) return false;
  const { error: orderErr } = await supabase.from('orders').insert(orderToRow(order));
  if (orderErr) throw new Error(orderErr.message);

  const { error: trackErr } = await supabase.from('order_tracking').insert(trackingToRow(tracking));
  if (trackErr) {
    console.warn('Order tracking snapshot warning:', trackErr.message);
  }
  return true;
}

export async function lookupTrackingInSupabase(
  orderId: string,
  phone: string
): Promise<OrderTracking | null> {
  if (!supabase || !orderId || !phone) return null;
  const { data, error } = await supabase.rpc('get_order_tracking_verified', {
    p_order_id: orderId,
    p_phone: phone,
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return rowToTracking(data[0] as Record<string, unknown>);
}
