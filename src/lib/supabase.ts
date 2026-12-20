import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import {
  ADMIN_EMAIL,
  AuthUser,
  Coupon,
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

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<AuthUser | null> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return toAuthUser(data.user);
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  fullName?: string
): Promise<{ user: AuthUser | null; needsEmailConfirm: boolean }> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: fullName ? { full_name: fullName } : undefined,
      emailRedirectTo: `${window.location.origin}/account`,
    },
  });
  if (error) throw new Error(error.message);
  return {
    user: toAuthUser(data.user),
    needsEmailConfirm: !data.session,
  };
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/account`,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw new Error(error.message);
}

export async function resendVerificationEmail(email: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: `${window.location.origin}/account` },
  });
  if (error) throw new Error(error.message);
}

export async function requestPasswordReset(email: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured yet.');
  }
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/account`,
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
  if (typeof row.hero_title === 'string') out.heroTitle = row.hero_title;
  if (typeof row.hero_title_bn === 'string') out.heroTitleBn = row.hero_title_bn;
  if (typeof row.hero_subtitle === 'string') out.heroSubtitle = row.hero_subtitle;
  if (typeof row.hero_subtitle_bn === 'string') out.heroSubtitleBn = row.hero_subtitle_bn;
  if (typeof row.hero_image === 'string') out.heroImage = row.hero_image;
  if (typeof row.about_us === 'string') out.aboutUs = row.about_us;
  if (typeof row.about_us_bn === 'string') out.aboutUsBn = row.about_us_bn;
  if (typeof row.return_policy === 'string') out.returnPolicy = row.return_policy;
  if (typeof row.return_policy_bn === 'string') out.returnPolicyBn = row.return_policy_bn;
  if (typeof row.delivery_info === 'string') out.deliveryInfo = row.delivery_info;
  if (typeof row.delivery_info_bn === 'string') out.deliveryInfoBn = row.delivery_info_bn;
  if (row.free_delivery_threshold !== null && row.free_delivery_threshold !== undefined) {
    out.freeDeliveryThreshold = Number(row.free_delivery_threshold);
  }
  if (row.dhaka_delivery_fee !== null && row.dhaka_delivery_fee !== undefined) {
    out.dhakaDeliveryFee = Number(row.dhaka_delivery_fee);
  }
  if (row.outside_dhaka_delivery_fee !== null && row.outside_dhaka_delivery_fee !== undefined) {
    out.outsideDhakaDeliveryFee = Number(row.outside_dhaka_delivery_fee);
  }
  if (typeof row.merchant_phone === 'string') out.merchantPhone = row.merchant_phone;
  if (typeof row.support_email === 'string') out.supportEmail = row.support_email;
  return out;
}

export function settingsToRow(s: WebsiteSettings): Record<string, unknown> {
  return {
    id: 'main',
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
    free_delivery_threshold: s.freeDeliveryThreshold,
    dhaka_delivery_fee: s.dhakaDeliveryFee,
    outside_dhaka_delivery_fee: s.outsideDhakaDeliveryFee,
    merchant_phone: s.merchantPhone,
    support_email: s.supportEmail,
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
    items: Array.isArray(row.items) ? (row.items as Order['items']) : [],
    subtotal: Number(row.subtotal ?? 0),
    deliveryFee: Number(row.delivery_fee ?? 0),
    discount: Number(row.discount ?? 0),
    ...(row.coupon_code ? { couponCode: String(row.coupon_code) } : {}),
    total: Number(row.total ?? 0),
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
    createdAt: String(row.created_at ?? new Date().toISOString()),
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
}> {
  if (!supabase) {
    return { products: null, coupons: null, settings: null };
  }

  let products: Product[] | null = null;
  let coupons: Coupon[] | null = null;
  let settings: Partial<WebsiteSettings> | null = null;

  try {
    let prodQuery = supabase.from('products').select('*').limit(100);
    if (!includeDrafts) prodQuery = prodQuery.eq('published', true);
    const { data, error } = await prodQuery;
    if (!error && data && data.length > 0) {
      products = data.map((r) => rowToProduct(r as Record<string, unknown>));
    }
  } catch {
    // Graceful fallback
  }

  try {
    let coupQuery = supabase.from('coupons').select('*').limit(50);
    if (!includeDrafts) coupQuery = coupQuery.eq('active', true);
    const { data, error } = await coupQuery;
    if (!error && data && data.length > 0) {
      coupons = data.map((r) => rowToCoupon(r as Record<string, unknown>));
    }
  } catch {
    // Graceful fallback
  }

  try {
    const { data, error } = await supabase
      .from('settings')
      .select('*')
      .eq('id', 'main')
      .maybeSingle();
    if (!error && data) {
      settings = rowToSettings(data as Record<string, unknown>);
    }
  } catch {
    // Graceful fallback
  }

  return { products, coupons, settings };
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

export async function lookupTrackingInSupabase(orderId: string): Promise<OrderTracking | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_order_tracking', {
    p_order_id: orderId,
  });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return rowToTracking(data[0] as Record<string, unknown>);
}
