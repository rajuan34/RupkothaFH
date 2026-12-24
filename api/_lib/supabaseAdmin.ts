import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  getRequiredPermissionForAction,
  hasPermission,
  isValidRole,
  sanitizePermissions,
  StaffRole,
  VerifiedActor,
} from './rbac.js';
import {
  hashPassword,
  safeStringEqual,
  StaffLookupRecord,
} from './adminAuth.js';
import {
  CourierProvider,
  createCourierShipmentApi,
  getIntegrationStatus,
  trackCourierShipmentApi,
} from './integrations.js';
import {
  archiveOrdersToTrash,
  clearAllTrashedOrders,
  listTrashedOrderRecords,
  removeTrashedOrderRecord,
  TrashedOrderRecord,
} from './githubTrash.js';

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  if (!url || !serviceKey) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedAdminClient;
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(getSupabaseAdmin());
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_ORDER_STATUSES = new Set([
  'Order Placed',
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
]);
const ALLOWED_PAYMENT_STATUSES = new Set(['Pending', 'Verified', 'Failed']);
const ALLOWED_EXPENSE_CATS = new Set([
  'product_purchase',
  'courier',
  'packaging',
  'marketing',
  'other',
]);
const ALLOWED_INCOME_CATS = new Set(['other', 'adjustment', 'wholesale']);
const ALLOWED_ABANDONED_STATUSES = new Set(['new', 'contacted', 'recovered', 'dismissed']);
const ALLOWED_COURIERS = new Set<CourierProvider>(['steadfast', 'redx', 'pathao']);

function sanitizeSafeUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function normalizePhoneDigits(raw: unknown): string {
  return String(raw || '').replace(/[^0-9]/g, '');
}

// --- Row Mappers ---

function toProductRow(p: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(p.id),
    name: String(p.name || '').slice(0, 200),
    name_bn: typeof p.nameBn === 'string' ? p.nameBn.slice(0, 200) : null,
    description: String(p.description || '').slice(0, 3000),
    description_bn: typeof p.descriptionBn === 'string' ? p.descriptionBn.slice(0, 3000) : null,
    category: p.category === 'baby' ? 'baby' : 'women',
    subcategory: String(p.subcategory || '').slice(0, 80),
    regular_price: Number(p.regularPrice ?? 0),
    discount_price: typeof p.discountPrice === 'number' ? p.discountPrice : null,
    cost_price: typeof p.costPrice === 'number' && Number.isFinite(p.costPrice) ? p.costPrice : null,
    low_stock_threshold:
      typeof p.lowStockThreshold === 'number' && Number.isFinite(p.lowStockThreshold)
        ? Math.max(0, Math.round(p.lowStockThreshold))
        : 5,
    sku: String(p.sku || '').slice(0, 50),
    colors: Array.isArray(p.colors) ? p.colors : [],
    sizes: Array.isArray(p.sizes) ? p.sizes : [],
    variant_stock: p.variantStock && typeof p.variantStock === 'object' ? p.variantStock : {},
    fabric: String(p.fabric || '').slice(0, 150),
    material: String(p.material || '').slice(0, 150),
    care_instructions: String(p.careInstructions || '').slice(0, 500),
    images: Array.isArray(p.images) ? p.images : [],
    is_featured: Boolean(p.isFeatured),
    is_new_arrival: Boolean(p.isNewArrival),
    is_best_seller: Boolean(p.isBestSeller),
    published: Boolean(p.published),
    created_at: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
  };
}

function fromProductRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    name: String(r.name),
    ...(r.name_bn ? { nameBn: String(r.name_bn) } : {}),
    description: String(r.description ?? ''),
    ...(r.description_bn ? { descriptionBn: String(r.description_bn) } : {}),
    category: r.category === 'baby' ? 'baby' : 'women',
    subcategory: String(r.subcategory ?? ''),
    regularPrice: Number(r.regular_price ?? 0),
    ...(r.discount_price !== null && r.discount_price !== undefined
      ? { discountPrice: Number(r.discount_price) }
      : {}),
    ...(r.cost_price !== null && r.cost_price !== undefined
      ? { costPrice: Number(r.cost_price) }
      : {}),
    lowStockThreshold:
      r.low_stock_threshold !== null && r.low_stock_threshold !== undefined
        ? Number(r.low_stock_threshold)
        : 5,
    sku: String(r.sku ?? ''),
    colors: Array.isArray(r.colors) ? r.colors : [],
    sizes: Array.isArray(r.sizes) ? r.sizes : [],
    variantStock: r.variant_stock ?? {},
    fabric: String(r.fabric ?? ''),
    material: String(r.material ?? ''),
    careInstructions: String(r.care_instructions ?? ''),
    images: Array.isArray(r.images) ? r.images : [],
    isFeatured: Boolean(r.is_featured),
    isNewArrival: Boolean(r.is_new_arrival),
    isBestSeller: Boolean(r.is_best_seller),
    published: Boolean(r.published),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function toCouponRow(c: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(c.id),
    code: String(c.code || '').toUpperCase().slice(0, 40),
    discount_type: c.discountType === 'fixed' ? 'fixed' : 'percentage',
    discount_value: Number(c.discountValue ?? 0),
    min_order_value: Number(c.minOrderValue ?? 0),
    expiry_date: String(c.expiryDate || '2027-12-31').slice(0, 32),
    usage_limit: Number(c.usageLimit ?? 100),
    used_count: Number(c.usedCount ?? 0),
    active: Boolean(c.active),
  };
}

function fromCouponRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    code: String(r.code),
    discountType: r.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(r.discount_value ?? 0),
    minOrderValue: Number(r.min_order_value ?? 0),
    expiryDate: String(r.expiry_date ?? ''),
    usageLimit: Number(r.usage_limit ?? 100),
    usedCount: Number(r.used_count ?? 0),
    active: Boolean(r.active),
  };
}

function toSettingsRow(s: Record<string, unknown>): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: 'main',
    hero_title: typeof s.heroTitle === 'string' ? s.heroTitle.slice(0, 200) : null,
    hero_title_bn: typeof s.heroTitleBn === 'string' ? s.heroTitleBn.slice(0, 200) : null,
    hero_subtitle: typeof s.heroSubtitle === 'string' ? s.heroSubtitle.slice(0, 500) : null,
    hero_subtitle_bn: typeof s.heroSubtitleBn === 'string' ? s.heroSubtitleBn.slice(0, 500) : null,
    hero_image: sanitizeSafeUrl(s.heroImage) || null,
    about_us: typeof s.aboutUs === 'string' ? s.aboutUs.slice(0, 3000) : null,
    about_us_bn: typeof s.aboutUsBn === 'string' ? s.aboutUsBn.slice(0, 3000) : null,
    return_policy: typeof s.returnPolicy === 'string' ? s.returnPolicy.slice(0, 3000) : null,
    return_policy_bn: typeof s.returnPolicyBn === 'string' ? s.returnPolicyBn.slice(0, 3000) : null,
    delivery_info: typeof s.deliveryInfo === 'string' ? s.deliveryInfo.slice(0, 2000) : null,
    delivery_info_bn: typeof s.deliveryInfoBn === 'string' ? s.deliveryInfoBn.slice(0, 2000) : null,
    free_delivery_threshold: Number(s.freeDeliveryThreshold ?? 0),
    dhaka_delivery_fee: Number(s.dhakaDeliveryFee ?? 160),
    outside_dhaka_delivery_fee: Number(s.outsideDhakaDeliveryFee ?? 160),
    merchant_phone: typeof s.merchantPhone === 'string' ? s.merchantPhone.slice(0, 30) : null,
    support_email: typeof s.supportEmail === 'string' ? s.supportEmail.slice(0, 120) : null,
  };
  if (typeof s.storeName === 'string') row.store_name = s.storeName.slice(0, 120);
  if (typeof s.logoUrl === 'string') row.logo_url = sanitizeSafeUrl(s.logoUrl) || null;
  if (typeof s.storeAddress === 'string') row.store_address = s.storeAddress.slice(0, 300);
  if (typeof s.storeAddressBn === 'string') row.store_address_bn = s.storeAddressBn.slice(0, 300);
  if (typeof s.currency === 'string') row.currency = s.currency.slice(0, 10);
  if (typeof s.timezone === 'string') row.timezone = s.timezone.slice(0, 60);
  if (typeof s.defaultCourier === 'string') row.default_courier = s.defaultCourier.slice(0, 30);
  if (typeof s.extraDeliveryFee === 'number') row.extra_delivery_fee = Math.max(0, s.extraDeliveryFee);
  if (typeof s.orderPrefix === 'string') row.order_prefix = s.orderPrefix.slice(0, 16);
  if (typeof s.ga4MeasurementId === 'string') row.ga4_measurement_id = s.ga4MeasurementId.trim().slice(0, 40);
  if (typeof s.metaPixelId === 'string') row.meta_pixel_id = s.metaPixelId.trim().slice(0, 40);
  if (typeof s.promoBarText === 'string') row.promo_bar_text = s.promoBarText.slice(0, 240);
  if (typeof s.promoBarTextBn === 'string') row.promo_bar_text_bn = s.promoBarTextBn.slice(0, 240);
  if (typeof s.promoBarEnabled === 'boolean') row.promo_bar_enabled = s.promoBarEnabled;
  if (typeof s.privacyPolicy === 'string') row.privacy_policy = s.privacyPolicy.slice(0, 5000);
  if (typeof s.privacyPolicyBn === 'string') row.privacy_policy_bn = s.privacyPolicyBn.slice(0, 5000);
  if (typeof s.termsConditions === 'string') row.terms_conditions = s.termsConditions.slice(0, 5000);
  if (typeof s.termsConditionsBn === 'string') row.terms_conditions_bn = s.termsConditionsBn.slice(0, 5000);
  if (typeof s.contactInfo === 'string') row.contact_info = s.contactInfo.slice(0, 2000);
  if (typeof s.contactInfoBn === 'string') row.contact_info_bn = s.contactInfoBn.slice(0, 2000);
  if (typeof s.footerTagline === 'string') row.footer_tagline = s.footerTagline.slice(0, 400);
  if (typeof s.footerTaglineBn === 'string') row.footer_tagline_bn = s.footerTaglineBn.slice(0, 400);
  return row;
}

function fromSettingsRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const strMap: [string, string][] = [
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
    if (typeof row[dbKey] === 'string') out[appKey] = row[dbKey];
  }
  const numMap: [string, string][] = [
    ['free_delivery_threshold', 'freeDeliveryThreshold'],
    ['dhaka_delivery_fee', 'dhakaDeliveryFee'],
    ['outside_dhaka_delivery_fee', 'outsideDhakaDeliveryFee'],
    ['extra_delivery_fee', 'extraDeliveryFee'],
  ];
  for (const [dbKey, appKey] of numMap) {
    if (row[dbKey] !== null && row[dbKey] !== undefined) out[appKey] = Number(row[dbKey]);
  }
  if (typeof row.promo_bar_enabled === 'boolean') out.promoBarEnabled = row.promo_bar_enabled;
  return out;
}

function fromOrderRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    ...(r.user_id ? { userId: String(r.user_id) } : {}),
    customerName: String(r.customer_name),
    phone: String(r.phone),
    ...(r.alt_phone ? { altPhone: String(r.alt_phone) } : {}),
    district: String(r.district),
    ...(r.upazila ? { upazila: String(r.upazila) } : {}),
    address: String(r.address),
    ...(r.order_notes ? { orderNotes: String(r.order_notes) } : {}),
    ...(r.internal_notes ? { internalNotes: String(r.internal_notes) } : {}),
    items: Array.isArray(r.items) ? r.items : [],
    subtotal: Number(r.subtotal ?? 0),
    deliveryFee: Number(r.delivery_fee ?? 0),
    discount: Number(r.discount ?? 0),
    ...(r.coupon_code ? { couponCode: String(r.coupon_code) } : {}),
    total: Number(r.total ?? 0),
    courierCost: Number(r.courier_cost ?? 0),
    refundAmount: Number(r.refund_amount ?? 0),
    paymentMethod: r.payment_method,
    ...(r.advance_method ? { advanceMethod: r.advance_method } : {}),
    ...(r.advance_paid !== null && r.advance_paid !== undefined ? { advancePaid: Number(r.advance_paid) } : {}),
    ...(r.due_on_delivery !== null && r.due_on_delivery !== undefined
      ? { dueOnDelivery: Number(r.due_on_delivery) }
      : {}),
    ...(typeof r.non_refundable_advance_accepted === 'boolean'
      ? { nonRefundableAdvanceAccepted: r.non_refundable_advance_accepted }
      : {}),
    ...(r.payment_trx_id ? { paymentTrxId: String(r.payment_trx_id) } : {}),
    paymentStatus: r.payment_status,
    orderStatus: r.order_status,
    ...(r.courier ? { courier: String(r.courier) } : {}),
    ...(r.tracking_number ? { trackingNumber: String(r.tracking_number) } : {}),
    ...(r.courier_consignment_id ? { courierConsignmentId: String(r.courier_consignment_id) } : {}),
    ...(r.courier_status ? { courierStatus: String(r.courier_status) } : {}),
    stockDeducted: Boolean(r.stock_deducted),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    ...(r.updated_at ? { updatedAt: String(r.updated_at) } : {}),
    statusHistory: Array.isArray(r.status_history) ? r.status_history : [],
  };
}

function fromCategoryRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    name: String(r.name),
    ...(r.name_bn ? { nameBn: String(r.name_bn) } : {}),
    slug: String(r.slug),
    ...(r.image_url ? { imageUrl: String(r.image_url) } : {}),
    ...(r.banner_url ? { bannerUrl: String(r.banner_url) } : {}),
    description: String(r.description ?? ''),
    ...(r.description_bn ? { descriptionBn: String(r.description_bn) } : {}),
    displayOrder: Number(r.display_order ?? 0),
    enabled: Boolean(r.enabled),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromBannerRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    title: String(r.title),
    ...(r.title_bn ? { titleBn: String(r.title_bn) } : {}),
    subtitle: String(r.subtitle ?? ''),
    ...(r.subtitle_bn ? { subtitleBn: String(r.subtitle_bn) } : {}),
    imageUrl: String(r.image_url ?? ''),
    linkUrl: String(r.link_url ?? '/shop'),
    ctaLabel: String(r.cta_label ?? 'Explore'),
    ...(r.cta_label_bn ? { ctaLabelBn: String(r.cta_label_bn) } : {}),
    displayOrder: Number(r.display_order ?? 0),
    active: Boolean(r.active),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromAbandonedRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    customerName: String(r.customer_name ?? ''),
    phone: String(r.phone ?? ''),
    district: String(r.district ?? ''),
    address: String(r.address ?? ''),
    items: Array.isArray(r.items) ? r.items : [],
    subtotal: Number(r.subtotal ?? 0),
    progressStep: String(r.progress_step ?? 'contact'),
    status: String(r.status ?? 'new'),
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

function fromExpenseRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    category: String(r.category),
    amount: Number(r.amount ?? 0),
    description: String(r.description ?? ''),
    expenseDate: String(r.expense_date ?? ''),
    ...(r.created_by ? { createdBy: String(r.created_by) } : {}),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromIncomeRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    category: String(r.category),
    amount: Number(r.amount ?? 0),
    description: String(r.description ?? ''),
    entryDate: String(r.entry_date ?? ''),
    ...(r.created_by ? { createdBy: String(r.created_by) } : {}),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromSearchLogRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    keyword: String(r.keyword),
    normalizedKeyword: String(r.normalized_keyword),
    resultCount: Number(r.result_count ?? 0),
    matchedProductIds: Array.isArray(r.matched_product_ids) ? r.matched_product_ids : [],
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromRedirectRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    sourcePath: String(r.source_path),
    destinationUrl: String(r.destination_url),
    statusCode: Number(r.status_code) === 302 ? 302 : 301,
    active: Boolean(r.active),
    hitCount: Number(r.hit_count ?? 0),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromShipmentRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    orderId: String(r.order_id),
    provider: String(r.provider),
    ...(r.consignment_id ? { consignmentId: String(r.consignment_id) } : {}),
    ...(r.tracking_code ? { trackingCode: String(r.tracking_code) } : {}),
    status: String(r.status ?? 'pending'),
    codAmount: Number(r.cod_amount ?? 0),
    deliveryCharge: Number(r.delivery_charge ?? 0),
    responseSummary:
      r.response_summary && typeof r.response_summary === 'object' ? r.response_summary : {},
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
  };
}

function fromMovementRow(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    productId: String(r.product_id),
    variantKey: String(r.variant_key),
    delta: Number(r.delta ?? 0),
    ...(r.previous_qty !== null && r.previous_qty !== undefined ? { previousQty: Number(r.previous_qty) } : {}),
    ...(r.new_qty !== null && r.new_qty !== undefined ? { newQty: Number(r.new_qty) } : {}),
    reason: String(r.reason ?? ''),
    ...(r.order_id ? { orderId: String(r.order_id) } : {}),
    ...(r.created_by ? { createdBy: String(r.created_by) } : {}),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

function fromStaffRowPublic(r: Record<string, unknown>): Record<string, unknown> {
  return {
    id: String(r.id),
    username: String(r.username),
    displayName: String(r.display_name),
    ...(r.email ? { email: String(r.email) } : {}),
    role: String(r.role),
    permissions: Array.isArray(r.permissions) ? r.permissions : [],
    active: Boolean(r.active),
    tokenVersion: Number(r.token_version ?? 1),
    ...(r.last_login_at ? { lastLoginAt: String(r.last_login_at) } : {}),
    createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

// --- Staff Login & Revocation Checks ---

export async function authenticateStaffUser(
  username: string,
  password: string
): Promise<StaffLookupRecord | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const { data, error } = await client
    .from('staff_users')
    .select('*')
    .ilike('username', username.trim())
    .maybeSingle();
  if (error || !data) return null;
  const rec = data as StaffLookupRecord;
  if (!rec.active) return null;
  const { hash } = hashPassword(password, rec.password_salt);
  if (!safeStringEqual(hash, rec.password_hash)) return null;

  await client
    .from('staff_users')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', rec.id);

  return rec;
}

export async function verifyActorStillActive(actor: VerifiedActor): Promise<VerifiedActor> {
  if (!actor.valid) return { valid: false };
  // Env-backed Super Admin is always active
  if (!actor.staffId) return actor;
  const client = getSupabaseAdmin();
  if (!client) return { valid: false };
  const { data, error } = await client
    .from('staff_users')
    .select('id, role, permissions, active, token_version')
    .eq('id', actor.staffId)
    .maybeSingle();
  if (error || !data) return { valid: false };
  if (!data.active) return { valid: false };
  if (Number(data.token_version ?? 1) !== Number(actor.tokenVersion ?? 1)) {
    return { valid: false };
  }
  const role: StaffRole = isValidRole(data.role) ? data.role : 'moderator';
  return {
    ...actor,
    role,
    permissions: sanitizePermissions(data.permissions, role),
  };
}

// --- Atomic Stock Helper ---

async function adjustStockForOrderItems(params: {
  client: SupabaseClient;
  items: Record<string, unknown>[];
  direction: 'deduct' | 'restore';
  orderId: string;
  actor: string;
}) {
  const multiplier = params.direction === 'deduct' ? -1 : 1;
  for (const item of params.items) {
    const productId = String(item.productId || '');
    const color = String(item.color || '');
    const size = String(item.size || '');
    const qty = Math.max(0, Math.round(Number(item.quantity || 0)));
    if (!productId || !qty) continue;
    const variantKey = `${color}-${size}`;

    // Prefer atomic DB RPC when migration 002 is installed
    const { error: rpcErr } = await params.client.rpc('adjust_variant_stock', {
      p_product_id: productId,
      p_variant_key: variantKey,
      p_delta: multiplier * qty,
      p_reason: params.direction === 'deduct' ? 'order_placed' : 'order_cancelled',
      p_order_id: params.orderId,
      p_actor: params.actor,
    });

    if (rpcErr) {
      // Safe fallback update if RPC isn't created yet
      const { data: prod } = await params.client
        .from('products')
        .select('variant_stock')
        .eq('id', productId)
        .maybeSingle();
      if (prod && prod.variant_stock && typeof prod.variant_stock === 'object') {
        const stockMap = { ...(prod.variant_stock as Record<string, number>) };
        const current = Number(stockMap[variantKey] ?? 0);
        stockMap[variantKey] = Math.max(0, current + multiplier * qty);
        await params.client
          .from('products')
          .update({ variant_stock: stockMap })
          .eq('id', productId);
      }
    }
  }
}

// --- Public Storefront Metadata & Events ---

export async function fetchPublicStorefrontMeta(): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      status: 200,
      payload: { configured: false, banners: [], categories: [], redirects: [], settings: null },
    };
  }

  const [banRes, catRes, redRes, setRes] = await Promise.all([
    client.from('banners').select('*').eq('active', true).order('display_order', { ascending: true }),
    client.from('categories').select('*').order('display_order', { ascending: true }),
    client.from('redirects').select('id, source_path, destination_url, status_code, active, hit_count').eq('active', true),
    client.from('settings').select('*').eq('id', 'main').maybeSingle(),
  ]);

  const allCategoryRows =
    !catRes.error && catRes.data
      ? catRes.data.map((r) => fromCategoryRow(r as Record<string, unknown>))
      : [];
  const enabledCategories = allCategoryRows.filter((r) => r.enabled !== false);
  const disabledSubcategories = allCategoryRows.filter(
    (r) =>
      r.enabled === false &&
      (String(r.id || '').startsWith('sub-women-') ||
        String(r.id || '').startsWith('sub-baby-') ||
        r.description === 'parent:women' ||
        r.description === 'parent:baby')
  );

  // Only return safe public settings
  let publicSettings: Record<string, unknown> | null = null;
  if (!setRes.error && setRes.data) {
    publicSettings = fromSettingsRow(setRes.data as Record<string, unknown>);
  }

  return {
    status: 200,
    payload: {
      configured: true,
      banners: !banRes.error && banRes.data ? banRes.data.map((r) => fromBannerRow(r as Record<string, unknown>)) : [],
      categories: enabledCategories,
      disabledSubcategories,
      redirects: !redRes.error && redRes.data ? redRes.data.map((r) => fromRedirectRow(r as Record<string, unknown>)) : [],
      settings: publicSettings,
    },
  };
}

export async function lookupVerifiedOrderTracking(
  orderIdRaw: unknown,
  phoneRaw: unknown
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const orderId = String(orderIdRaw || '').trim().toUpperCase();
  const phoneDigits = normalizePhoneDigits(phoneRaw);
  if (!orderId || !VALID_ID_RE.test(orderId)) {
    return { status: 400, payload: { error: 'Enter a valid Order ID.' } };
  }
  if (phoneDigits.length < 10) {
    return { status: 400, payload: { error: 'Enter the registered phone number used for this order.' } };
  }

  const client = getSupabaseAdmin();
  if (!client) {
    return { status: 200, payload: { found: false, configured: false } };
  }

  const { data: order, error } = await client
    .from('orders')
    .select('id, phone, order_status, payment_status, courier, tracking_number, items, total, created_at, updated_at, status_history')
    .eq('id', orderId)
    .maybeSingle();

  if (error || !order) {
    return { status: 404, payload: { found: false, error: 'No matching order found for that ID and phone number.' } };
  }

  const storedDigits = normalizePhoneDigits(order.phone);
  if (!storedDigits || storedDigits.slice(-10) !== phoneDigits.slice(-10)) {
    // Do not leak whether the order ID exists
    return { status: 404, payload: { found: false, error: 'No matching order found for that ID and phone number.' } };
  }

  const items = Array.isArray(order.items) ? (order.items as Record<string, unknown>[]) : [];
  const itemCount = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);

  return {
    status: 200,
    payload: {
      found: true,
      tracking: {
        id: String(order.id),
        orderStatus: String(order.order_status),
        paymentStatus: String(order.payment_status),
        ...(order.courier ? { courier: String(order.courier) } : {}),
        ...(order.tracking_number ? { trackingNumber: String(order.tracking_number) } : {}),
        itemCount,
        total: Number(order.total ?? 0),
        updatedAt: String(order.updated_at ?? order.created_at ?? new Date().toISOString()),
        statusHistory: Array.isArray(order.status_history) ? order.status_history : [],
      },
    },
  };
}

export async function handlePublicEvent(
  body: Record<string, unknown>,
  _adminBaseUrl?: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const client = getSupabaseAdmin();
  const type = typeof body.type === 'string' ? body.type : '';
  if (!client) {
    return { status: 200, payload: { ok: true, stored: false } };
  }

  try {
    if (type === 'search') {
      const keyword = String(body.keyword || '').trim().slice(0, 120);
      if (keyword.length < 2) return { status: 200, payload: { ok: true } };
      const normalized = keyword.toLowerCase();
      const resultCount = Math.max(0, Math.round(Number(body.resultCount ?? 0)));
      const matchedProductIds = Array.isArray(body.matchedProductIds)
        ? body.matchedProductIds.slice(0, 12).map((id) => String(id).slice(0, 80))
        : [];
      await client.from('search_logs').insert({
        id: `srch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        keyword,
        normalized_keyword: normalized,
        result_count: resultCount,
        matched_product_ids: matchedProductIds,
      });
      return { status: 200, payload: { ok: true } };
    }

    if (type === 'abandoned_checkout') {
      const id = String(body.id || '').trim();
      if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid checkout ID' } };
      const phone = String(body.phone || '').trim().slice(0, 24);
      const phoneDigits = normalizePhoneDigits(phone);
      const name = String(body.customerName || '').trim().slice(0, 120);
      // Only record abandoned checkouts when the customer enters a valid mobile number
      if (phoneDigits.length < 10) return { status: 200, payload: { ok: true, skipped: true } };

      const phoneTail = phoneDigits.slice(-10);
      // Avoid recording a late draft right after this customer already placed an order
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: recentOrders } = await client
        .from('orders')
        .select('id, phone')
        .gte('created_at', twoMinutesAgo)
        .limit(50);
      if (
        Array.isArray(recentOrders) &&
        recentOrders.some((o) => normalizePhoneDigits((o as Record<string, unknown>).phone).slice(-10) === phoneTail)
      ) {
        return { status: 200, payload: { ok: true, skipped: true } };
      }

      const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      const subtotal = Math.max(0, Number(body.subtotal ?? 0));
      await client.from('abandoned_checkouts').upsert(
        {
          id,
          customer_name: name,
          phone,
          district: String(body.district || '').slice(0, 80),
          address: String(body.address || '').slice(0, 400),
          items,
          subtotal,
          progress_step: String(body.progressStep || 'contact').slice(0, 40),
          status: 'new',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      return { status: 200, payload: { ok: true } };
    }

    if (type === 'order_created') {
      const orderId = String(body.orderId || '').trim().toUpperCase();
      if (!VALID_ID_RE.test(orderId)) return { status: 400, payload: { error: 'Invalid order ID' } };
      const { data: order } = await client
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle();
      if (!order) return { status: 404, payload: { error: 'Order not found' } };

      // Ensure order_tracking has customer_phone for verified tracking
      await client
        .from('order_tracking')
        .update({ customer_phone: String(order.phone || '') })
        .eq('id', orderId);

      // Atomic stock deduction once per order
      if (!order.stock_deducted) {
        const items = Array.isArray(order.items) ? (order.items as Record<string, unknown>[]) : [];
        await adjustStockForOrderItems({
          client,
          items,
          direction: 'deduct',
          orderId,
          actor: 'checkout',
        });
        await client.from('orders').update({ stock_deducted: true }).eq('id', orderId);
      }

      // Remove matching abandoned checkout draft(s) now that the order is confirmed
      const rawAbandonedId =
        typeof body.abandonedCheckoutId === 'string' && body.abandonedCheckoutId
          ? body.abandonedCheckoutId
          : typeof body.abandonedId === 'string'
          ? body.abandonedId
          : '';
      if (rawAbandonedId && VALID_ID_RE.test(rawAbandonedId)) {
        await client.from('abandoned_checkouts').delete().eq('id', rawAbandonedId);
      }
      const orderPhoneTail = normalizePhoneDigits(order.phone).slice(-10);
      if (orderPhoneTail.length === 10) {
        const { data: openDrafts } = await client
          .from('abandoned_checkouts')
          .select('id, phone, status')
          .eq('status', 'new')
          .limit(100);
        if (Array.isArray(openDrafts)) {
          const matchingIds = openDrafts
            .filter(
              (d) =>
                normalizePhoneDigits((d as Record<string, unknown>).phone).slice(-10) ===
                orderPhoneTail
            )
            .map((d) => String((d as Record<string, unknown>).id));
          if (matchingIds.length > 0) {
            await client.from('abandoned_checkouts').delete().in('id', matchingIds);
          }
        }
      }

      return { status: 200, payload: { ok: true } };
    }

    if (type === 'redirect_hit') {
      const id = String(body.id || '').trim();
      if (VALID_ID_RE.test(id)) {
        const { data } = await client.from('redirects').select('hit_count').eq('id', id).maybeSingle();
        if (data) {
          await client
            .from('redirects')
            .update({ hit_count: Number(data.hit_count ?? 0) + 1 })
            .eq('id', id);
        }
      }
      return { status: 200, payload: { ok: true } };
    }

    return { status: 400, payload: { error: 'Unsupported event type' } };
  } catch {
    return { status: 200, payload: { ok: false } };
  }
}

// --- Admin Snapshot (Role-scoped!) ---

export async function fetchAdminSnapshot(actor?: VerifiedActor): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const client = getSupabaseAdmin();
  const integrationStatus = getIntegrationStatus();
  if (!client) {
    return {
      status: 200,
      payload: {
        configured: false,
        integrationStatus: { supabaseAdmin: false, ...integrationStatus },
      },
    };
  }

  const canViewFinance = !actor || hasPermission(actor, 'finance.view');
  const canManageStaff = !actor || hasPermission(actor, 'staff.manage');
  const canViewAnalytics = !actor || hasPermission(actor, 'analytics.view');
  const canDeleteOrders = !actor || hasPermission(actor, 'orders.delete');

  const [
    prodRes,
    coupRes,
    ordRes,
    setRes,
    catRes,
    banRes,
    abandRes,
    shipRes,
    movRes,
    redRes,
    expRes,
    incRes,
    srchRes,
    staffRes,
    trashedRecords,
  ] = await Promise.all([
    client.from('products').select('*').order('created_at', { ascending: false }).limit(500),
    client.from('coupons').select('*').limit(100),
    client.from('orders').select('*').order('created_at', { ascending: false }).limit(500),
    client.from('settings').select('*').eq('id', 'main').maybeSingle(),
    client.from('categories').select('*').order('display_order', { ascending: true }),
    client.from('banners').select('*').order('display_order', { ascending: true }),
    client.from('abandoned_checkouts').select('*').order('updated_at', { ascending: false }).limit(200),
    client.from('courier_shipments').select('*').order('created_at', { ascending: false }).limit(300),
    client.from('inventory_movements').select('*').order('created_at', { ascending: false }).limit(300),
    client.from('redirects').select('*').order('created_at', { ascending: false }),
    canViewFinance ? client.from('expenses').select('*').order('expense_date', { ascending: false }).limit(500) : Promise.resolve({ error: null, data: [] }),
    canViewFinance ? client.from('income_entries').select('*').order('entry_date', { ascending: false }).limit(300) : Promise.resolve({ error: null, data: [] }),
    canViewAnalytics ? client.from('search_logs').select('*').order('created_at', { ascending: false }).limit(500) : Promise.resolve({ error: null, data: [] }),
    canManageStaff ? client.from('staff_users').select('id, username, display_name, email, role, permissions, active, token_version, last_login_at, created_at').order('created_at', { ascending: false }) : Promise.resolve({ error: null, data: [] }),
    canDeleteOrders ? listTrashedOrderRecords().catch(() => [] as TrashedOrderRecord[]) : Promise.resolve([] as TrashedOrderRecord[]),
  ]);

  return {
    status: 200,
    payload: {
      configured: true,
      integrationStatus: { supabaseAdmin: true, ...integrationStatus },
      products: !prodRes.error && prodRes.data ? prodRes.data.map((r) => fromProductRow(r as Record<string, unknown>)) : null,
      coupons: !coupRes.error && coupRes.data ? coupRes.data.map((r) => fromCouponRow(r as Record<string, unknown>)) : null,
      orders: !ordRes.error && ordRes.data ? ordRes.data.map((r) => fromOrderRow(r as Record<string, unknown>)) : null,
      trashedOrders: trashedRecords.map((r) => ({
        id: r.id,
        order: fromOrderRow(r.order),
        trashedAt: r.trashedAt,
        trashedBy: r.trashedBy,
      })),
      settings: !setRes.error && setRes.data ? fromSettingsRow(setRes.data as Record<string, unknown>) : null,
      categories: !catRes.error && catRes.data ? catRes.data.map((r) => fromCategoryRow(r as Record<string, unknown>)) : [],
      banners: !banRes.error && banRes.data ? banRes.data.map((r) => fromBannerRow(r as Record<string, unknown>)) : [],
      abandonedCheckouts: !abandRes.error && abandRes.data ? abandRes.data.map((r) => fromAbandonedRow(r as Record<string, unknown>)) : [],
      shipments: !shipRes.error && shipRes.data ? shipRes.data.map((r) => fromShipmentRow(r as Record<string, unknown>)) : [],
      inventoryMovements: !movRes.error && movRes.data ? movRes.data.map((r) => fromMovementRow(r as Record<string, unknown>)) : [],
      redirects: !redRes.error && redRes.data ? redRes.data.map((r) => fromRedirectRow(r as Record<string, unknown>)) : [],
      expenses: !expRes.error && expRes.data ? expRes.data.map((r) => fromExpenseRow(r as Record<string, unknown>)) : [],
      incomeEntries: !incRes.error && incRes.data ? incRes.data.map((r) => fromIncomeRow(r as Record<string, unknown>)) : [],
      searchLogs: !srchRes.error && srchRes.data ? srchRes.data.map((r) => fromSearchLogRow(r as Record<string, unknown>)) : [],
      staffUsers: !staffRes.error && staffRes.data ? staffRes.data.map((r) => fromStaffRowPublic(r as Record<string, unknown>)) : [],
    },
  };
}

// --- Admin Mutations (with strict server-side RBAC enforcement) ---

export async function handleAdminStoreMutation(
  body: Record<string, unknown>,
  actor?: VerifiedActor,
  _adminBaseUrl?: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const action = typeof body.action === 'string' ? body.action : '';

  if (actor) {
    const required = getRequiredPermissionForAction(action);
    if (required && !hasPermission(actor, required)) {
      return {
        status: 403,
        payload: { error: `Permission denied. Requires '${required}'.` },
      };
    }
  }

  const client = getSupabaseAdmin();
  if (!client) {
    return { status: 200, payload: { synced: false, configured: false } };
  }

  const actorName = actor?.username || 'admin';

  try {
    switch (action) {
      case 'sync_catalog':
      case 'seed': {
        const hasProducts = Array.isArray(body.products);
        const hasCoupons = Array.isArray(body.coupons);
        const products = hasProducts ? (body.products as unknown[]) : [];
        const coupons = hasCoupons ? (body.coupons as unknown[]) : [];
        const settings =
          body.settings && typeof body.settings === 'object'
            ? (body.settings as Record<string, unknown>)
            : null;

        if (hasProducts) {
          const validProducts = products.filter(
            (p): p is Record<string, unknown> =>
              Boolean(p) &&
              typeof p === 'object' &&
              typeof (p as Record<string, unknown>).id === 'string' &&
              VALID_ID_RE.test(String((p as Record<string, unknown>).id))
          );
          if (validProducts.length > 0) {
            const { error } = await client
              .from('products')
              .upsert(validProducts.map(toProductRow), { onConflict: 'id' });
            if (error) return { status: 500, payload: { error: error.message } };
          }
          const keepProductIds = new Set(validProducts.map((p) => String(p.id)));
          const { data: existingProdIds } = await client.from('products').select('id');
          if (Array.isArray(existingProdIds)) {
            const removedProductIds = existingProdIds
              .map((r) => String((r as Record<string, unknown>).id))
              .filter((id) => !keepProductIds.has(id));
            if (removedProductIds.length > 0) {
              const { error: delErr } = await client.from('products').delete().in('id', removedProductIds);
              if (delErr) return { status: 500, payload: { error: delErr.message } };
            }
          }
        }

        if (hasCoupons) {
          const validCoupons = coupons.filter(
            (c): c is Record<string, unknown> =>
              Boolean(c) &&
              typeof c === 'object' &&
              typeof (c as Record<string, unknown>).id === 'string' &&
              VALID_ID_RE.test(String((c as Record<string, unknown>).id))
          );
          if (validCoupons.length > 0) {
            const { error } = await client
              .from('coupons')
              .upsert(validCoupons.map(toCouponRow), { onConflict: 'id' });
            if (error) return { status: 500, payload: { error: error.message } };
          }
          const keepCouponIds = new Set(validCoupons.map((c) => String(c.id)));
          const { data: existingCoupIds } = await client.from('coupons').select('id');
          if (Array.isArray(existingCoupIds)) {
            const removedCouponIds = existingCoupIds
              .map((r) => String((r as Record<string, unknown>).id))
              .filter((id) => !keepCouponIds.has(id));
            if (removedCouponIds.length > 0) {
              const { error: delErr } = await client.from('coupons').delete().in('id', removedCouponIds);
              if (delErr) return { status: 500, payload: { error: delErr.message } };
            }
          }
        }

        if (settings) {
          const { error } = await client.from('settings').upsert(toSettingsRow(settings), { onConflict: 'id' });
          if (error) return { status: 500, payload: { error: error.message } };
        }

        const fresh = await fetchAdminSnapshot(actor);
        return {
          status: 200,
          payload: {
            synced: true,
            products: fresh.payload.products ?? null,
            coupons: fresh.payload.coupons ?? null,
            orders: fresh.payload.orders ?? null,
            settings: fresh.payload.settings ?? null,
          },
        };
      }

      case 'upsert_product': {
        const product = body.product && typeof body.product === 'object' ? (body.product as Record<string, unknown>) : null;
        if (!product || typeof product.id !== 'string' || !VALID_ID_RE.test(product.id)) {
          return { status: 400, payload: { error: 'Invalid product payload.' } };
        }
        const { error } = await client.from('products').upsert(toProductRow(product), { onConflict: 'id' });
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_product': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid product ID.' } };
        const { error } = await client.from('products').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'adjust_stock': {
        const productId = typeof body.productId === 'string' ? body.productId : '';
        const variantKey = typeof body.variantKey === 'string' ? body.variantKey.slice(0, 100) : '';
        const delta = Math.round(Number(body.delta ?? 0));
        const reason = typeof body.reason === 'string' ? body.reason.slice(0, 80) : 'manual_adjustment';
        if (!VALID_ID_RE.test(productId) || !variantKey || !Number.isFinite(delta) || delta === 0) {
          return { status: 400, payload: { error: 'Invalid stock adjustment payload.' } };
        }
        const { data, error } = await client.rpc('adjust_variant_stock', {
          p_product_id: productId,
          p_variant_key: variantKey,
          p_delta: delta,
          p_reason: reason,
          p_order_id: null,
          p_actor: actorName,
        });
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true, result: data } };
      }

      case 'update_order':
      case 'edit_order': {
        const order = body.order && typeof body.order === 'object' ? (body.order as Record<string, unknown>) : null;
        const tracking = body.tracking && typeof body.tracking === 'object' ? (body.tracking as Record<string, unknown>) : null;
        if (!order || typeof order.id !== 'string' || !VALID_ID_RE.test(order.id)) {
          return { status: 400, payload: { error: 'Invalid order payload.' } };
        }
        const orderStatus = typeof order.orderStatus === 'string' ? order.orderStatus : '';
        const paymentStatus = typeof order.paymentStatus === 'string' ? order.paymentStatus : '';
        if (!ALLOWED_ORDER_STATUSES.has(orderStatus) || !ALLOWED_PAYMENT_STATUSES.has(paymentStatus)) {
          return { status: 400, payload: { error: 'Invalid order or payment status.' } };
        }

        const { data: existingOrder } = await client
          .from('orders')
          .select('*')
          .eq('id', order.id)
          .maybeSingle();

        const prevStatus = existingOrder ? String(existingOrder.order_status) : '';
        const nowIso = new Date().toISOString();

        const updateFields: Record<string, unknown> = {
          order_status: orderStatus,
          payment_status: paymentStatus,
          courier: typeof order.courier === 'string' ? order.courier.slice(0, 80) : null,
          tracking_number: typeof order.trackingNumber === 'string' ? order.trackingNumber.slice(0, 80) : null,
          status_history: Array.isArray(order.statusHistory) ? order.statusHistory : [],
          updated_at: nowIso,
        };
        if (typeof order.internalNotes === 'string') updateFields.internal_notes = order.internalNotes.slice(0, 2000);
        if (typeof order.customerName === 'string' && order.customerName.trim()) updateFields.customer_name = order.customerName.trim().slice(0, 120);
        if (typeof order.phone === 'string' && order.phone.trim()) updateFields.phone = order.phone.trim().slice(0, 24);
        if (typeof order.district === 'string' && order.district.trim()) updateFields.district = order.district.trim().slice(0, 80);
        if (typeof order.address === 'string' && order.address.trim()) updateFields.address = order.address.trim().slice(0, 500);
        if (typeof order.courierCost === 'number' && Number.isFinite(order.courierCost)) updateFields.courier_cost = Math.max(0, order.courierCost);
        if (typeof order.refundAmount === 'number' && Number.isFinite(order.refundAmount)) updateFields.refund_amount = Math.max(0, order.refundAmount);

        let recomputedTotal: number | null = null;
        const hasDiscount = typeof order.discount === 'number' && Number.isFinite(order.discount);
        const hasDeliveryFee = typeof order.deliveryFee === 'number' && Number.isFinite(order.deliveryFee);
        if (existingOrder && (hasDiscount || hasDeliveryFee)) {
          const subtotal = Math.max(0, Number(existingOrder.subtotal ?? 0));
          const discount = hasDiscount
            ? Math.max(0, Number(order.discount))
            : Math.max(0, Number(existingOrder.discount ?? 0));
          const deliveryFee = hasDeliveryFee
            ? Math.max(0, Number(order.deliveryFee))
            : Math.max(0, Number(existingOrder.delivery_fee ?? 0));
          recomputedTotal = Math.max(0, subtotal - discount + deliveryFee);
          updateFields.discount = discount;
          updateFields.delivery_fee = deliveryFee;
          updateFields.total = recomputedTotal;
          if (existingOrder.payment_method === 'COD') {
            const advancePaid = Math.max(0, Number(existingOrder.advance_paid ?? 0));
            updateFields.due_on_delivery = Math.max(0, recomputedTotal - advancePaid);
          }
        }

        const { error: ordErr } = await client.from('orders').update(updateFields).eq('id', order.id);
        if (ordErr) return { status: 500, payload: { error: ordErr.message } };

        // Restore or re-deduct stock atomically when transitioning to/from Cancelled or Returned
        const items = existingOrder && Array.isArray(existingOrder.items)
          ? (existingOrder.items as Record<string, unknown>[])
          : [];
        const isNegative = orderStatus === 'Cancelled' || orderStatus === 'Returned';
        const wasNegative = prevStatus === 'Cancelled' || prevStatus === 'Returned';
        if (existingOrder && items.length > 0) {
          if (isNegative && !wasNegative && existingOrder.stock_deducted) {
            await adjustStockForOrderItems({
              client,
              items,
              direction: 'restore',
              orderId: order.id,
              actor: actorName,
            });
            await client.from('orders').update({ stock_deducted: false }).eq('id', order.id);
          } else if (!isNegative && wasNegative && !existingOrder.stock_deducted) {
            await adjustStockForOrderItems({
              client,
              items,
              direction: 'deduct',
              orderId: order.id,
              actor: actorName,
            });
            await client.from('orders').update({ stock_deducted: true }).eq('id', order.id);
          }
        }

        if (tracking) {
          await client.from('order_tracking').upsert(
            {
              id: order.id,
              order_status: orderStatus,
              payment_status: paymentStatus,
              courier: typeof tracking.courier === 'string' ? tracking.courier.slice(0, 80) : null,
              tracking_number: typeof tracking.trackingNumber === 'string' ? tracking.trackingNumber.slice(0, 80) : null,
              item_count: Number(tracking.itemCount ?? 1),
              total: recomputedTotal !== null ? recomputedTotal : Number(tracking.total ?? 0),
              customer_phone: typeof order.phone === 'string' ? order.phone : (existingOrder?.phone ?? null),
              updated_at: nowIso,
              status_history: Array.isArray(tracking.statusHistory) ? tracking.statusHistory : [],
            },
            { onConflict: 'id' }
          );
        }

        return { status: 200, payload: { synced: true, total: recomputedTotal } };
      }

      case 'bulk_update_order_status': {
        const rawIds = Array.isArray(body.ids) ? body.ids : [];
        const ids = Array.from(
          new Set(rawIds.map((v) => String(v || '').trim()).filter((v) => VALID_ID_RE.test(v)))
        ).slice(0, 100);
        const orderStatus = typeof body.orderStatus === 'string' ? body.orderStatus : '';
        const paymentStatus =
          typeof body.paymentStatus === 'string' && ALLOWED_PAYMENT_STATUSES.has(body.paymentStatus)
            ? body.paymentStatus
            : null;
        if (ids.length === 0 || !ALLOWED_ORDER_STATUSES.has(orderStatus)) {
          return { status: 400, payload: { error: 'Select valid orders and a target status.' } };
        }

        const { data: existingOrders, error: fetchErr } = await client
          .from('orders')
          .select('*')
          .in('id', ids);
        if (fetchErr) return { status: 500, payload: { error: fetchErr.message } };
        const rows = Array.isArray(existingOrders) ? existingOrders : [];
        const nowIso = new Date().toISOString();
        const isNegative = orderStatus === 'Cancelled' || orderStatus === 'Returned';
        let updatedCount = 0;

        for (const row of rows) {
          const id = String(row.id);
          const prevStatus = String(row.order_status || '');
          const nextPay = paymentStatus ?? String(row.payment_status || 'Pending');
          const history = Array.isArray(row.status_history) ? [...row.status_history] : [];
          history.push({
            status: orderStatus,
            timestamp: nowIso,
            note: `Bulk updated by ${actorName} (Payment: ${nextPay})`,
            actor: actorName,
          });

          const { error: updErr } = await client
            .from('orders')
            .update({
              order_status: orderStatus,
              payment_status: nextPay,
              status_history: history,
              updated_at: nowIso,
            })
            .eq('id', id);
          if (updErr) continue;

          const items = Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : [];
          const wasNegative = prevStatus === 'Cancelled' || prevStatus === 'Returned';
          if (items.length > 0) {
            if (isNegative && !wasNegative && row.stock_deducted) {
              await adjustStockForOrderItems({ client, items, direction: 'restore', orderId: id, actor: actorName });
              await client.from('orders').update({ stock_deducted: false }).eq('id', id);
            } else if (!isNegative && wasNegative && !row.stock_deducted) {
              await adjustStockForOrderItems({ client, items, direction: 'deduct', orderId: id, actor: actorName });
              await client.from('orders').update({ stock_deducted: true }).eq('id', id);
            }
          }

          await client.from('order_tracking').upsert(
            {
              id,
              order_status: orderStatus,
              payment_status: nextPay,
              courier: typeof row.courier === 'string' ? row.courier : null,
              tracking_number: typeof row.tracking_number === 'string' ? row.tracking_number : null,
              item_count: items.reduce((s, i) => s + Number(i.quantity || 0), 0) || 1,
              total: Number(row.total ?? 0),
              customer_phone: typeof row.phone === 'string' ? row.phone : null,
              updated_at: nowIso,
              status_history: history,
            },
            { onConflict: 'id' }
          );
          updatedCount += 1;
        }

        return { status: 200, payload: { synced: true, updatedCount } };
      }

      case 'trash_order':
      case 'bulk_trash_orders': {
        const rawIds =
          action === 'trash_order'
            ? [String(body.id || '').trim()]
            : Array.isArray(body.ids)
            ? body.ids.map((v) => String(v || '').trim())
            : [];
        const ids = Array.from(new Set(rawIds.filter((v) => VALID_ID_RE.test(v)))).slice(0, 100);
        if (ids.length === 0) {
          return { status: 400, payload: { error: 'Invalid order ID(s).' } };
        }

        const [{ data: orderRows, error: ordFetchErr }, { data: trackRows }] = await Promise.all([
          client.from('orders').select('*').in('id', ids),
          client.from('order_tracking').select('*').in('id', ids),
        ]);
        if (ordFetchErr) return { status: 500, payload: { error: ordFetchErr.message } };
        if (!Array.isArray(orderRows) || orderRows.length === 0) {
          return { status: 404, payload: { error: 'Order(s) not found.' } };
        }

        const trackingMap = new Map<string, Record<string, unknown>>();
        if (Array.isArray(trackRows)) {
          for (const t of trackRows) {
            trackingMap.set(String((t as Record<string, unknown>).id), t as Record<string, unknown>);
          }
        }

        const nowIso = new Date().toISOString();
        const records: TrashedOrderRecord[] = orderRows.map((row) => {
          const rec = row as Record<string, unknown>;
          const id = String(rec.id);
          return {
            id,
            order: rec,
            tracking: trackingMap.get(id) ?? null,
            trashedAt: nowIso,
            trashedBy: actorName,
          };
        });

        // Archive to GitHub trash BEFORE deleting from Supabase so no order data is ever lost
        const archiveRes = await archiveOrdersToTrash(records, actorName);
        if (!archiveRes.ok) {
          return {
            status: 500,
            payload: { error: archiveRes.error || 'Could not archive order to Trash. Nothing was deleted.' },
          };
        }

        // Restore stock atomically for orders that still had stock deducted
        for (const rec of records) {
          const row = rec.order;
          const status = String(row.order_status || '');
          const isNegative = status === 'Cancelled' || status === 'Returned';
          const items = Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : [];
          if (!isNegative && row.stock_deducted && items.length > 0) {
            await adjustStockForOrderItems({
              client,
              items,
              direction: 'restore',
              orderId: rec.id,
              actor: actorName,
            });
          }
        }

        const matchedIds = records.map((r) => r.id);
        await client.from('order_tracking').delete().in('id', matchedIds);
        const { error: delErr } = await client.from('orders').delete().in('id', matchedIds);
        if (delErr) {
          return { status: 500, payload: { error: delErr.message } };
        }

        return { status: 200, payload: { synced: true, trashedCount: matchedIds.length } };
      }

      case 'restore_order': {
        const id = typeof body.id === 'string' ? body.id.trim() : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid order ID.' } };

        const { data: existingActive } = await client.from('orders').select('id').eq('id', id).maybeSingle();
        if (existingActive) {
          return { status: 409, payload: { error: `Order ${id} already exists in active orders.` } };
        }

        const trashedList = await listTrashedOrderRecords();
        const match = trashedList.find((r) => r.id === id);
        if (!match) {
          return { status: 404, payload: { error: 'Order not found in Trash.' } };
        }

        const rawOrder = { ...match.order };
        const wasDeducted = Boolean(rawOrder.stock_deducted);
        const status = String(rawOrder.order_status || 'Order Placed');
        const isNegative = status === 'Cancelled' || status === 'Returned';
        const items = Array.isArray(rawOrder.items) ? (rawOrder.items as Record<string, unknown>[]) : [];

        // Re-insert into Supabase first so a transient DB error never loses the trashed copy
        rawOrder.stock_deducted = false;
        rawOrder.updated_at = new Date().toISOString();
        const { error: insErr } = await client.from('orders').insert(rawOrder);
        if (insErr) return { status: 500, payload: { error: insErr.message } };

        if (wasDeducted && !isNegative && items.length > 0) {
          await adjustStockForOrderItems({
            client,
            items,
            direction: 'deduct',
            orderId: id,
            actor: actorName,
          });
          await client.from('orders').update({ stock_deducted: true }).eq('id', id);
        }

        const trackRow: Record<string, unknown> = match.tracking
          ? { ...match.tracking, updated_at: rawOrder.updated_at }
          : {
              id,
              order_status: status,
              payment_status: String(rawOrder.payment_status || 'Pending'),
              courier: typeof rawOrder.courier === 'string' ? rawOrder.courier : null,
              tracking_number: typeof rawOrder.tracking_number === 'string' ? rawOrder.tracking_number : null,
              item_count: items.reduce((s, i) => s + Number(i.quantity || 0), 0) || 1,
              total: Number(rawOrder.total ?? 0),
              customer_phone: typeof rawOrder.phone === 'string' ? rawOrder.phone : null,
              updated_at: rawOrder.updated_at,
              status_history: Array.isArray(rawOrder.status_history) ? rawOrder.status_history : [],
            };
        await client.from('order_tracking').upsert(trackRow, { onConflict: 'id' });

        await removeTrashedOrderRecord(id, actorName);
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_trashed_order': {
        const id = typeof body.id === 'string' ? body.id.trim() : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid order ID.' } };
        const res = await removeTrashedOrderRecord(id, actorName);
        if (!res.ok) return { status: 404, payload: { error: res.error || 'Order not found in Trash.' } };
        return { status: 200, payload: { synced: true } };
      }

      case 'empty_order_trash': {
        const res = await clearAllTrashedOrders(actorName);
        if (!res.ok) return { status: 500, payload: { error: res.error || 'Could not empty Trash.' } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_order': {
        const id = typeof body.id === 'string' ? body.id.trim() : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid order ID.' } };
        const { data: existingOrder, error: fetchErr } = await client
          .from('orders')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (fetchErr) return { status: 500, payload: { error: fetchErr.message } };
        if (!existingOrder) return { status: 404, payload: { error: 'Order not found.' } };

        const status = String(existingOrder.order_status || '');
        const isNegative = status === 'Cancelled' || status === 'Returned';
        const items = Array.isArray(existingOrder.items)
          ? (existingOrder.items as Record<string, unknown>[])
          : [];
        if (!isNegative && existingOrder.stock_deducted && items.length > 0) {
          await adjustStockForOrderItems({
            client,
            items,
            direction: 'restore',
            orderId: id,
            actor: actorName,
          });
        }

        await client.from('order_tracking').delete().eq('id', id);
        await client.from('courier_shipments').delete().eq('order_id', id);
        const { error: delErr } = await client.from('orders').delete().eq('id', id);
        if (delErr) return { status: 500, payload: { error: delErr.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'create_shipment': {
        const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
        const provider = typeof body.provider === 'string' ? body.provider : '';
        if (!VALID_ID_RE.test(orderId) || !ALLOWED_COURIERS.has(provider as CourierProvider)) {
          return { status: 400, payload: { error: 'Invalid order ID or courier provider.' } };
        }
        const { data: order, error: ordErr } = await client.from('orders').select('*').eq('id', orderId).maybeSingle();
        if (ordErr || !order) return { status: 404, payload: { error: 'Order not found.' } };

        const apiResult = await createCourierShipmentApi({
          provider: provider as CourierProvider,
          order: order as Record<string, unknown>,
        });

        if (!apiResult.ok) {
          return {
            status: apiResult.notConfigured ? 400 : 502,
            payload: {
              ok: false,
              notConfigured: Boolean(apiResult.notConfigured),
              missingVars: apiResult.missingVars || [],
              error: apiResult.error || 'Courier API error',
            },
          };
        }

        const shipmentId = `ship-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nowIso = new Date().toISOString();
        const codAmount =
          order.payment_method === 'COD'
            ? Number(order.due_on_delivery ?? order.total ?? 0)
            : 0;
        const { data: inserted } = await client
          .from('courier_shipments')
          .insert({
            id: shipmentId,
            order_id: orderId,
            provider,
            consignment_id: apiResult.consignmentId || null,
            tracking_code: apiResult.trackingCode || null,
            status: apiResult.status || 'created',
            cod_amount: codAmount,
            delivery_charge: apiResult.deliveryCharge ?? Number(order.delivery_fee ?? 0),
            response_summary: apiResult.raw || {},
            updated_at: nowIso,
          })
          .select('*')
          .single();

        await client
          .from('orders')
          .update({
            courier: provider.toUpperCase(),
            tracking_number: apiResult.trackingCode || apiResult.consignmentId || null,
            courier_consignment_id: apiResult.consignmentId || null,
            courier_status: apiResult.status || 'created',
            updated_at: nowIso,
          })
          .eq('id', orderId);

        await client
          .from('order_tracking')
          .update({
            courier: provider.toUpperCase(),
            tracking_number: apiResult.trackingCode || apiResult.consignmentId || null,
            updated_at: nowIso,
          })
          .eq('id', orderId);

        return {
          status: 200,
          payload: {
            synced: true,
            shipment: inserted ? fromShipmentRow(inserted as Record<string, unknown>) : null,
            consignmentId: apiResult.consignmentId,
            trackingCode: apiResult.trackingCode,
            courierStatus: apiResult.status,
          },
        };
      }

      case 'track_shipment': {
        const shipmentId = typeof body.shipmentId === 'string' ? body.shipmentId.trim() : '';
        if (!VALID_ID_RE.test(shipmentId)) return { status: 400, payload: { error: 'Invalid shipment ID.' } };
        const { data: ship } = await client.from('courier_shipments').select('*').eq('id', shipmentId).maybeSingle();
        if (!ship) return { status: 404, payload: { error: 'Shipment not found.' } };

        const apiResult = await trackCourierShipmentApi({
          provider: ship.provider as CourierProvider,
          consignmentId: String(ship.consignment_id || ship.tracking_code || ''),
        });
        if (!apiResult.ok) {
          return { status: 502, payload: { ok: false, error: apiResult.error || 'Unable to track shipment.' } };
        }
        const nowIso = new Date().toISOString();
        await client
          .from('courier_shipments')
          .update({ status: apiResult.status || ship.status, updated_at: nowIso })
          .eq('id', shipmentId);
        await client
          .from('orders')
          .update({ courier_status: apiResult.status || ship.status, updated_at: nowIso })
          .eq('id', ship.order_id);
        return { status: 200, payload: { synced: true, status: apiResult.status } };
      }

      case 'upsert_coupon': {
        const coupon = body.coupon && typeof body.coupon === 'object' ? (body.coupon as Record<string, unknown>) : null;
        if (!coupon || typeof coupon.id !== 'string' || !VALID_ID_RE.test(coupon.id)) {
          return { status: 400, payload: { error: 'Invalid coupon payload.' } };
        }
        const { error } = await client.from('coupons').upsert(toCouponRow(coupon), { onConflict: 'id' });
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_coupon': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid coupon ID.' } };
        const { error } = await client.from('coupons').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_category': {
        const c = body.category && typeof body.category === 'object' ? (body.category as Record<string, unknown>) : null;
        if (!c || typeof c.id !== 'string' || !VALID_ID_RE.test(c.id) || typeof c.name !== 'string') {
          return { status: 400, payload: { error: 'Invalid category payload.' } };
        }
        const slug = String(c.slug || c.name).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
        const { error } = await client.from('categories').upsert(
          {
            id: c.id,
            name: c.name.trim().slice(0, 100),
            name_bn: typeof c.nameBn === 'string' ? c.nameBn.slice(0, 100) : null,
            slug: slug || c.id,
            image_url: sanitizeSafeUrl(c.imageUrl) || null,
            banner_url: sanitizeSafeUrl(c.bannerUrl) || null,
            description: typeof c.description === 'string' ? c.description.slice(0, 600) : '',
            description_bn: typeof c.descriptionBn === 'string' ? c.descriptionBn.slice(0, 600) : null,
            display_order: Math.round(Number(c.displayOrder ?? 0)),
            enabled: Boolean(c.enabled),
          },
          { onConflict: 'id' }
        );
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_category': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid category ID.' } };
        const { error } = await client.from('categories').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_banner': {
        const b = body.banner && typeof body.banner === 'object' ? (body.banner as Record<string, unknown>) : null;
        if (!b || typeof b.id !== 'string' || !VALID_ID_RE.test(b.id) || typeof b.title !== 'string') {
          return { status: 400, payload: { error: 'Invalid banner payload.' } };
        }
        const imgUrl = sanitizeSafeUrl(b.imageUrl);
        if (!imgUrl) return { status: 400, payload: { error: 'A valid banner image URL is required.' } };
        const { error } = await client.from('banners').upsert(
          {
            id: b.id,
            title: b.title.trim().slice(0, 180),
            title_bn: typeof b.titleBn === 'string' ? b.titleBn.slice(0, 180) : null,
            subtitle: typeof b.subtitle === 'string' ? b.subtitle.slice(0, 400) : '',
            subtitle_bn: typeof b.subtitleBn === 'string' ? b.subtitleBn.slice(0, 400) : null,
            image_url: imgUrl,
            link_url: sanitizeSafeUrl(b.linkUrl) || '/shop',
            cta_label: typeof b.ctaLabel === 'string' ? b.ctaLabel.slice(0, 60) : 'Explore',
            cta_label_bn: typeof b.ctaLabelBn === 'string' ? b.ctaLabelBn.slice(0, 60) : 'দেখুন',
            display_order: Math.round(Number(b.displayOrder ?? 0)),
            active: Boolean(b.active),
          },
          { onConflict: 'id' }
        );
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_banner': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid banner ID.' } };
        const { error } = await client.from('banners').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'update_abandoned': {
        const id = typeof body.id === 'string' ? body.id : '';
        const status = typeof body.status === 'string' ? body.status : '';
        if (!VALID_ID_RE.test(id) || !ALLOWED_ABANDONED_STATUSES.has(status)) {
          return { status: 400, payload: { error: 'Invalid abandoned checkout update.' } };
        }
        const { error } = await client
          .from('abandoned_checkouts')
          .update({
            status,
            notes: typeof body.notes === 'string' ? body.notes.slice(0, 1000) : '',
            updated_at: new Date().toISOString(),
          })
          .eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_abandoned': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid ID.' } };
        const { error } = await client.from('abandoned_checkouts').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'clear_abandoned': {
        const scope = body.scope === 'dismissed' ? 'dismissed' : 'all';
        const q = client.from('abandoned_checkouts').delete();
        const { error } =
          scope === 'dismissed' ? await q.eq('status', 'dismissed') : await q.not('id', 'is', null);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'clear_search_logs': {
        const { error } = await client.from('search_logs').delete().not('id', 'is', null);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_expense': {
        const e = body.expense && typeof body.expense === 'object' ? (body.expense as Record<string, unknown>) : null;
        if (!e || typeof e.id !== 'string' || !VALID_ID_RE.test(e.id) || !ALLOWED_EXPENSE_CATS.has(String(e.category))) {
          return { status: 400, payload: { error: 'Invalid expense payload.' } };
        }
        const amount = Number(e.amount ?? 0);
        if (!Number.isFinite(amount) || amount < 0) return { status: 400, payload: { error: 'Invalid expense amount.' } };
        const { error } = await client.from('expenses').upsert(
          {
            id: e.id,
            category: String(e.category),
            amount,
            description: String(e.description || '').slice(0, 400),
            expense_date: String(e.expenseDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
            created_by: actorName,
          },
          { onConflict: 'id' }
        );
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_expense': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid expense ID.' } };
        const { error } = await client.from('expenses').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_income': {
        const inc = body.income && typeof body.income === 'object' ? (body.income as Record<string, unknown>) : null;
        if (!inc || typeof inc.id !== 'string' || !VALID_ID_RE.test(inc.id) || !ALLOWED_INCOME_CATS.has(String(inc.category || 'other'))) {
          return { status: 400, payload: { error: 'Invalid income payload.' } };
        }
        const amount = Number(inc.amount ?? 0);
        if (!Number.isFinite(amount) || amount < 0) return { status: 400, payload: { error: 'Invalid income amount.' } };
        const { error } = await client.from('income_entries').upsert(
          {
            id: inc.id,
            category: String(inc.category || 'other'),
            amount,
            description: String(inc.description || '').slice(0, 400),
            entry_date: String(inc.entryDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
            created_by: actorName,
          },
          { onConflict: 'id' }
        );
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_income': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid income ID.' } };
        const { error } = await client.from('income_entries').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_redirect': {
        const r = body.redirect && typeof body.redirect === 'object' ? (body.redirect as Record<string, unknown>) : null;
        if (!r || typeof r.id !== 'string' || !VALID_ID_RE.test(r.id)) {
          return { status: 400, payload: { error: 'Invalid redirect payload.' } };
        }
        const rawSrc = String(r.sourcePath || '').trim();
        const sourcePath = (rawSrc.startsWith('/') ? rawSrc : `/${rawSrc}`).replace(/\/+$/, '') || '/';
        const dest = sanitizeSafeUrl(r.destinationUrl);
        if (!dest) return { status: 400, payload: { error: 'Enter a valid destination URL or relative path.' } };
        if (dest === sourcePath || dest.replace(/\/+$/, '') === sourcePath) {
          return { status: 400, payload: { error: 'Redirect loop detected: source and destination cannot match.' } };
        }
        // Check indirect loop (destination redirects back to source)
        const { data: conflict } = await client
          .from('redirects')
          .select('id, destination_url')
          .eq('source_path', dest)
          .maybeSingle();
        if (conflict && String(conflict.destination_url).replace(/\/+$/, '') === sourcePath) {
          return { status: 400, payload: { error: 'Indirect redirect loop detected with an existing rule.' } };
        }
        const { error } = await client.from('redirects').upsert(
          {
            id: r.id,
            source_path: sourcePath,
            destination_url: dest,
            status_code: Number(r.statusCode) === 302 ? 302 : 301,
            active: Boolean(r.active),
          },
          { onConflict: 'id' }
        );
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_redirect': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid redirect ID.' } };
        const { error } = await client.from('redirects').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'upsert_staff': {
        const st = body.staff && typeof body.staff === 'object' ? (body.staff as Record<string, unknown>) : null;
        if (!st || typeof st.id !== 'string' || !VALID_ID_RE.test(st.id)) {
          return { status: 400, payload: { error: 'Invalid staff payload.' } };
        }
        const username = String(st.username || '').trim().toLowerCase();
        if (username.length < 3 || !/^[a-z0-9._-]{3,40}$/.test(username)) {
          return { status: 400, payload: { error: 'Username must be 3–40 characters (letters, numbers, ., _, -).' } };
        }
        const role: StaffRole = isValidRole(st.role) ? st.role : 'moderator';
        const permissions = sanitizePermissions(st.permissions, role);

        const { data: existing } = await client.from('staff_users').select('id, password_salt, password_hash, token_version').eq('id', st.id).maybeSingle();
        let salt = existing?.password_salt as string | undefined;
        let hash = existing?.password_hash as string | undefined;
        if (typeof st.password === 'string' && st.password.length > 0) {
          if (st.password.length < 8) {
            return { status: 400, payload: { error: 'Staff password must be at least 8 characters.' } };
          }
          const hashed = hashPassword(st.password);
          salt = hashed.salt;
          hash = hashed.hash;
        }
        if (!salt || !hash) {
          return { status: 400, payload: { error: 'A password (min 8 chars) is required for new staff accounts.' } };
        }

        const { data: saved, error } = await client
          .from('staff_users')
          .upsert(
            {
              id: st.id,
              username,
              display_name: String(st.displayName || username).slice(0, 100),
              email: typeof st.email === 'string' ? st.email.slice(0, 120) : null,
              role,
              permissions,
              password_salt: salt,
              password_hash: hash,
              active: st.active !== false,
              token_version: Number(existing?.token_version ?? 1),
            },
            { onConflict: 'id' }
          )
          .select('id, username, display_name, email, role, permissions, active, token_version, last_login_at, created_at')
          .single();
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true, staff: fromStaffRowPublic(saved as Record<string, unknown>) } };
      }

      case 'revoke_staff': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid staff ID.' } };
        const { data: existing } = await client.from('staff_users').select('token_version').eq('id', id).maybeSingle();
        if (!existing) return { status: 404, payload: { error: 'Staff account not found.' } };
        const { error } = await client
          .from('staff_users')
          .update({ token_version: Number(existing.token_version ?? 1) + 1 })
          .eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'delete_staff': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!VALID_ID_RE.test(id)) return { status: 400, payload: { error: 'Invalid staff ID.' } };
        const { error } = await client.from('staff_users').delete().eq('id', id);
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      case 'save_settings':
      case 'save_cms':
      case 'save_integrations': {
        const settings = body.settings && typeof body.settings === 'object' ? (body.settings as Record<string, unknown>) : null;
        if (!settings) return { status: 400, payload: { error: 'Invalid settings payload.' } };
        const { error } = await client.from('settings').upsert(toSettingsRow(settings), { onConflict: 'id' });
        if (error) return { status: 500, payload: { error: error.message } };
        return { status: 200, payload: { synced: true } };
      }

      default:
        return { status: 400, payload: { error: 'Unsupported admin store action.' } };
    }
  } catch (error) {
    return {
      status: 500,
      payload: { error: error instanceof Error ? error.message : 'Database sync failed.' },
    };
  }
}
