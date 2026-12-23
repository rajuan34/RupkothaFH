export type CourierProvider = 'steadfast' | 'redx' | 'pathao';

export interface IntegrationStatusSummary {
  couriers: Record<CourierProvider, { configured: boolean; missingVars: string[] }>;
}

export function getIntegrationStatus(): IntegrationStatusSummary {
  const steadfastMissing: string[] = [];
  if (!(process.env.STEADFAST_API_KEY || '').trim()) steadfastMissing.push('STEADFAST_API_KEY');
  if (!(process.env.STEADFAST_SECRET_KEY || '').trim()) steadfastMissing.push('STEADFAST_SECRET_KEY');

  const redxMissing: string[] = [];
  if (!(process.env.REDX_API_TOKEN || '').trim()) redxMissing.push('REDX_API_TOKEN');

  const pathaoMissing: string[] = [];
  if (!(process.env.PATHAO_CLIENT_ID || '').trim()) pathaoMissing.push('PATHAO_CLIENT_ID');
  if (!(process.env.PATHAO_CLIENT_SECRET || '').trim()) pathaoMissing.push('PATHAO_CLIENT_SECRET');
  if (!(process.env.PATHAO_USERNAME || '').trim()) pathaoMissing.push('PATHAO_USERNAME');
  if (!(process.env.PATHAO_PASSWORD || '').trim()) pathaoMissing.push('PATHAO_PASSWORD');
  if (!(process.env.PATHAO_STORE_ID || '').trim()) pathaoMissing.push('PATHAO_STORE_ID');

  return {
    couriers: {
      steadfast: { configured: steadfastMissing.length === 0, missingVars: steadfastMissing },
      redx: { configured: redxMissing.length === 0, missingVars: redxMissing },
      pathao: { configured: pathaoMissing.length === 0, missingVars: pathaoMissing },
    },
  };
}

export async function createCourierShipmentApi(params: {
  provider: CourierProvider;
  order: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  notConfigured?: boolean;
  missingVars?: string[];
  consignmentId?: string;
  trackingCode?: string;
  status?: string;
  deliveryCharge?: number;
  raw?: Record<string, unknown>;
  error?: string;
}> {
  const statusInfo = getIntegrationStatus().couriers[params.provider];
  if (!statusInfo.configured) {
    return {
      ok: false,
      notConfigured: true,
      missingVars: statusInfo.missingVars,
      error: `${params.provider.toUpperCase()} API credentials are not configured on the server.`,
    };
  }

  const o = params.order;
  const codAmount =
    o.payment_method === 'COD' || o.paymentMethod === 'COD'
      ? Number(o.due_on_delivery ?? o.dueOnDelivery ?? o.total ?? 0)
      : 0;
  const recipientName = String(o.customer_name ?? o.customerName ?? 'Customer');
  const recipientPhone = String(o.phone ?? '');
  const recipientAddress = [o.address, o.upazila, o.district].filter(Boolean).join(', ');
  const invoice = String(o.id ?? '');

  try {
    if (params.provider === 'steadfast') {
      const baseUrl = (process.env.STEADFAST_BASE_URL || 'https://portal.packzy.com/api/v1').replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/create_order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Api-Key': (process.env.STEADFAST_API_KEY || '').trim(),
          'Secret-Key': (process.env.STEADFAST_SECRET_KEY || '').trim(),
        },
        body: JSON.stringify({
          invoice,
          recipient_name: recipientName,
          recipient_phone: recipientPhone,
          recipient_address: recipientAddress,
          cod_amount: codAmount,
          note: String(o.order_notes ?? o.orderNotes ?? ''),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const consignment = (data.consignment || {}) as Record<string, unknown>;
      if (!res.ok || data.status !== 200) {
        return { ok: false, error: String(data.message || `Steadfast HTTP ${res.status}`), raw: data };
      }
      return {
        ok: true,
        consignmentId: String(consignment.consignment_id ?? ''),
        trackingCode: String(consignment.tracking_code ?? ''),
        status: String(consignment.status ?? 'in_review'),
        deliveryCharge: Number(o.delivery_fee ?? o.deliveryFee ?? 0),
        raw: data,
      };
    }

    if (params.provider === 'redx') {
      const baseUrl = (process.env.REDX_BASE_URL || 'https://openapi.redx.com.bd/v1.0.0-beta').replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/parcel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'API-ACCESS-TOKEN': `Bearer ${(process.env.REDX_API_TOKEN || '').trim()}`,
        },
        body: JSON.stringify({
          customer_name: recipientName,
          customer_phone: recipientPhone,
          delivery_area: String(o.district || 'Dhaka'),
          delivery_area_id: 1,
          customer_address: recipientAddress,
          merchant_invoice_id: invoice,
          cash_collection_amount: codAmount,
          parcel_weight: 500,
          instruction: String(o.order_notes ?? o.orderNotes ?? ''),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || !data.tracking_id) {
        return { ok: false, error: String(data.message || `RedX HTTP ${res.status}`), raw: data };
      }
      return {
        ok: true,
        consignmentId: String(data.tracking_id),
        trackingCode: String(data.tracking_id),
        status: 'pickup-pending',
        deliveryCharge: Number(o.delivery_fee ?? o.deliveryFee ?? 0),
        raw: data,
      };
    }

    // Pathao Courier
    const baseUrl = (process.env.PATHAO_BASE_URL || 'https://api-hermes.pathao.com').replace(/\/+$/, '');
    const tokenRes = await fetch(`${baseUrl}/aladdin/api/v1/issue-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: (process.env.PATHAO_CLIENT_ID || '').trim(),
        client_secret: (process.env.PATHAO_CLIENT_SECRET || '').trim(),
        grant_type: 'password',
        username: (process.env.PATHAO_USERNAME || '').trim(),
        password: (process.env.PATHAO_PASSWORD || '').trim(),
      }),
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string; message?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      return { ok: false, error: tokenData.message || `Pathao token HTTP ${tokenRes.status}` };
    }

    const res = await fetch(`${baseUrl}/aladdin/api/v1/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenData.access_token}`,
      },
      body: JSON.stringify({
        store_id: Number(process.env.PATHAO_STORE_ID),
        merchant_order_id: invoice,
        recipient_name: recipientName,
        recipient_phone: recipientPhone,
        recipient_address: recipientAddress,
        recipient_city: 1,
        recipient_zone: 1,
        delivery_type: 48,
        item_type: 2,
        special_instruction: String(o.order_notes ?? o.orderNotes ?? ''),
        item_quantity: 1,
        item_weight: 0.5,
        amount_to_collect: codAmount,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const payload = (data.data || {}) as Record<string, unknown>;
    if (!res.ok || !payload.consignment_id) {
      return { ok: false, error: String(data.message || `Pathao HTTP ${res.status}`), raw: data };
    }
    return {
      ok: true,
      consignmentId: String(payload.consignment_id),
      trackingCode: String(payload.consignment_id),
      status: String(payload.order_status || 'Pending'),
      deliveryCharge: Number(payload.delivery_fee ?? o.delivery_fee ?? o.deliveryFee ?? 0),
      raw: data,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Courier API request failed' };
  }
}

export async function trackCourierShipmentApi(params: {
  provider: CourierProvider;
  consignmentId: string;
}): Promise<{ ok: boolean; status?: string; raw?: Record<string, unknown>; error?: string }> {
  const statusInfo = getIntegrationStatus().couriers[params.provider];
  if (!statusInfo.configured) {
    return {
      ok: false,
      error: `${params.provider.toUpperCase()} API credentials are not configured.`,
    };
  }

  try {
    if (params.provider === 'steadfast') {
      const baseUrl = (process.env.STEADFAST_BASE_URL || 'https://portal.packzy.com/api/v1').replace(/\/+$/, '');
      const res = await fetch(
        `${baseUrl}/status_by_cid/${encodeURIComponent(params.consignmentId)}`,
        {
          headers: {
            'Api-Key': (process.env.STEADFAST_API_KEY || '').trim(),
            'Secret-Key': (process.env.STEADFAST_SECRET_KEY || '').trim(),
          },
        }
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) return { ok: false, error: String(data.message || `Steadfast HTTP ${res.status}`) };
      return { ok: true, status: String(data.delivery_status || 'unknown'), raw: data };
    }

    if (params.provider === 'redx') {
      const baseUrl = (process.env.REDX_BASE_URL || 'https://openapi.redx.com.bd/v1.0.0-beta').replace(/\/+$/, '');
      const res = await fetch(
        `${baseUrl}/parcel/track/${encodeURIComponent(params.consignmentId)}`,
        {
          headers: {
            'API-ACCESS-TOKEN': `Bearer ${(process.env.REDX_API_TOKEN || '').trim()}`,
          },
        }
      );
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) return { ok: false, error: String(data.message || `RedX HTTP ${res.status}`) };
      const tracking = Array.isArray(data.tracking) ? (data.tracking[0] as Record<string, unknown>) : null;
      return {
        ok: true,
        status: String(tracking?.message_en || data.status || 'in-transit'),
        raw: data,
      };
    }

    return { ok: false, error: 'Pathao live polling requires webhook or order info token configuration.' };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Courier tracking failed' };
  }
}
