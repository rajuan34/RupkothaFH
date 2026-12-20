import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient | null {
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
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  return Boolean(url && serviceKey);
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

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
  return {
    id: 'main',
    hero_title: typeof s.heroTitle === 'string' ? s.heroTitle.slice(0, 200) : null,
    hero_title_bn: typeof s.heroTitleBn === 'string' ? s.heroTitleBn.slice(0, 200) : null,
    hero_subtitle: typeof s.heroSubtitle === 'string' ? s.heroSubtitle.slice(0, 500) : null,
    hero_subtitle_bn: typeof s.heroSubtitleBn === 'string' ? s.heroSubtitleBn.slice(0, 500) : null,
    hero_image: typeof s.heroImage === 'string' ? s.heroImage.slice(0, 500) : null,
    about_us: typeof s.aboutUs === 'string' ? s.aboutUs.slice(0, 1200) : null,
    about_us_bn: typeof s.aboutUsBn === 'string' ? s.aboutUsBn.slice(0, 1200) : null,
    return_policy: typeof s.returnPolicy === 'string' ? s.returnPolicy.slice(0, 600) : null,
    return_policy_bn: typeof s.returnPolicyBn === 'string' ? s.returnPolicyBn.slice(0, 600) : null,
    delivery_info: typeof s.deliveryInfo === 'string' ? s.deliveryInfo.slice(0, 400) : null,
    delivery_info_bn: typeof s.deliveryInfoBn === 'string' ? s.deliveryInfoBn.slice(0, 400) : null,
    free_delivery_threshold: Number(s.freeDeliveryThreshold ?? 0),
    dhaka_delivery_fee: Number(s.dhakaDeliveryFee ?? 160),
    outside_dhaka_delivery_fee: Number(s.outsideDhakaDeliveryFee ?? 160),
    merchant_phone: typeof s.merchantPhone === 'string' ? s.merchantPhone.slice(0, 30) : null,
    support_email: typeof s.supportEmail === 'string' ? s.supportEmail.slice(0, 120) : null,
  };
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
    items: Array.isArray(r.items) ? r.items : [],
    subtotal: Number(r.subtotal ?? 0),
    deliveryFee: Number(r.delivery_fee ?? 0),
    discount: Number(r.discount ?? 0),
    ...(r.coupon_code ? { couponCode: String(r.coupon_code) } : {}),
    total: Number(r.total ?? 0),
    paymentMethod: r.payment_method,
    ...(r.advance_method ? { advanceMethod: r.advance_method } : {}),
    ...(r.advance_paid !== null && r.advance_paid !== undefined
      ? { advancePaid: Number(r.advance_paid) }
      : {}),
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
    createdAt: String(r.created_at ?? new Date().toISOString()),
    statusHistory: Array.isArray(r.status_history) ? r.status_history : [],
  };
}

export async function fetchAdminSnapshot(): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { status: 200, payload: { configured: false } };
  }

  const [prodRes, coupRes, ordRes] = await Promise.all([
    client.from('products').select('*').order('created_at', { ascending: false }).limit(200),
    client.from('coupons').select('*').limit(100),
    client.from('orders').select('*').order('created_at', { ascending: false }).limit(200),
  ]);

  return {
    status: 200,
    payload: {
      configured: true,
      products: !prodRes.error && prodRes.data ? prodRes.data.map((r) => fromProductRow(r as Record<string, unknown>)) : null,
      coupons: !coupRes.error && coupRes.data ? coupRes.data.map((r) => fromCouponRow(r as Record<string, unknown>)) : null,
      orders: !ordRes.error && ordRes.data ? ordRes.data.map((r) => fromOrderRow(r as Record<string, unknown>)) : null,
    },
  };
}

export async function handleAdminStoreMutation(body: Record<string, unknown>): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { status: 200, payload: { synced: false, configured: false } };
  }

  const action = typeof body.action === 'string' ? body.action : '';

  try {
    switch (action) {
      case 'seed': {
        const products = Array.isArray(body.products) ? body.products : [];
        const coupons = Array.isArray(body.coupons) ? body.coupons : [];
        const settings = body.settings && typeof body.settings === 'object' ? (body.settings as Record<string, unknown>) : null;

        if (products.length > 0) {
          const { error } = await client
            .from('products')
            .upsert(products.map((p) => toProductRow(p as Record<string, unknown>)), { onConflict: 'id' });
          if (error) return { status: 500, payload: { error: error.message } };
        }
        if (coupons.length > 0) {
          const { error } = await client
            .from('coupons')
            .upsert(coupons.map((c) => toCouponRow(c as Record<string, unknown>)), { onConflict: 'id' });
          if (error) return { status: 500, payload: { error: error.message } };
        }
        if (settings) {
          const { error } = await client
            .from('settings')
            .upsert(toSettingsRow(settings), { onConflict: 'id' });
          if (error) return { status: 500, payload: { error: error.message } };
        }
        return { status: 200, payload: { synced: true } };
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

      case 'update_order': {
        const order = body.order && typeof body.order === 'object' ? (body.order as Record<string, unknown>) : null;
        const tracking = body.tracking && typeof body.tracking === 'object' ? (body.tracking as Record<string, unknown>) : null;
        if (!order || typeof order.id !== 'string' || !VALID_ID_RE.test(order.id)) {
          return { status: 400, payload: { error: 'Invalid order payload.' } };
        }
        const { error: ordErr } = await client
          .from('orders')
          .update({
            order_status: order.orderStatus,
            payment_status: order.paymentStatus,
            courier: typeof order.courier === 'string' ? order.courier : null,
            tracking_number: typeof order.trackingNumber === 'string' ? order.trackingNumber : null,
            status_history: Array.isArray(order.statusHistory) ? order.statusHistory : [],
          })
          .eq('id', order.id);
        if (ordErr) return { status: 500, payload: { error: ordErr.message } };

        if (tracking) {
          await client
            .from('order_tracking')
            .upsert(
              {
                id: order.id,
                order_status: tracking.orderStatus,
                payment_status: tracking.paymentStatus,
                courier: typeof tracking.courier === 'string' ? tracking.courier : null,
                tracking_number: typeof tracking.trackingNumber === 'string' ? tracking.trackingNumber : null,
                item_count: Number(tracking.itemCount ?? 1),
                total: Number(tracking.total ?? 0),
                updated_at: typeof tracking.updatedAt === 'string' ? tracking.updatedAt : new Date().toISOString(),
                status_history: Array.isArray(tracking.statusHistory) ? tracking.statusHistory : [],
              },
              { onConflict: 'id' }
            );
        }
        return { status: 200, payload: { synced: true } };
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

      case 'save_settings': {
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
