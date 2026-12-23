import { Order } from '../types';

export type CustomerRiskLevel = 'new' | 'trusted' | 'moderate' | 'review';

export interface CustomerDeliveryProfile {
  phone: string;
  customerName: string;
  district: string;
  address: string;
  totalOrders: number;
  delivered: number;
  cancelled: number;
  returned: number;
  active: number;
  totalSpent: number;
  deliveryRate: number | null;
  lastOrderAt: string;
  riskLevel: CustomerRiskLevel;
  riskLabel: string;
  explanation: string;
  orders: Order[];
}

export function normalizePhoneKey(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function buildCustomerProfiles(orders: Order[]): CustomerDeliveryProfile[] {
  const grouped = new Map<string, Order[]>();
  for (const order of orders) {
    const key = normalizePhoneKey(order.phone || '');
    if (!key) continue;
    const list = grouped.get(key) || [];
    list.push(order);
    grouped.set(key, list);
  }

  const profiles: CustomerDeliveryProfile[] = [];
  grouped.forEach((list) => {
    const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latest = sorted[0];
    let delivered = 0;
    let cancelled = 0;
    let returned = 0;
    let active = 0;
    let totalSpent = 0;

    for (const o of sorted) {
      if (o.orderStatus === 'Delivered') {
        delivered += 1;
        totalSpent += o.total;
      } else if (o.orderStatus === 'Cancelled') {
        cancelled += 1;
      } else if (o.orderStatus === 'Returned') {
        returned += 1;
      } else {
        active += 1;
        totalSpent += o.total;
      }
    }

    const completed = delivered + cancelled + returned;
    const deliveryRate = completed > 0 ? Math.round((delivered / completed) * 100) : null;

    let riskLevel: CustomerRiskLevel = 'new';
    let riskLabel = 'New Customer';
    let explanation = 'Not enough completed deliveries yet to classify delivery reliability.';

    if (completed >= 2) {
      if (deliveryRate !== null && deliveryRate >= 80 && returned === 0) {
        riskLevel = 'trusted';
        riskLabel = 'Trusted';
        explanation = `${delivered} of ${completed} completed orders delivered (${deliveryRate}% success rate).`;
      } else if (deliveryRate !== null && deliveryRate >= 50) {
        riskLevel = 'moderate';
        riskLabel = 'Moderate History';
        explanation = `${delivered} delivered, ${cancelled} cancelled, ${returned} returned (${deliveryRate}% success).`;
      } else {
        riskLevel = 'review';
        riskLabel = 'Confirm by Phone';
        explanation = `${cancelled + returned} of ${completed} completed orders were cancelled or returned. Recommend a quick confirmation call before dispatch.`;
      }
    } else if (returned >= 1) {
      riskLevel = 'moderate';
      riskLabel = 'Limited History';
      explanation = `1 previous returned order on file. Verify address and phone before dispatch.`;
    } else if (delivered === 1) {
      riskLevel = 'trusted';
      riskLabel = 'Verified Buyer';
      explanation = `1 completed delivery on file with no returns or cancellations.`;
    }

    profiles.push({
      phone: latest.phone,
      customerName: latest.customerName,
      district: latest.district,
      address: latest.address,
      totalOrders: sorted.length,
      delivered,
      cancelled,
      returned,
      active,
      totalSpent,
      deliveryRate,
      lastOrderAt: latest.createdAt,
      riskLevel,
      riskLabel,
      explanation,
      orders: sorted,
    });
  });

  return profiles.sort((a, b) => b.totalOrders - a.totalOrders || b.totalSpent - a.totalSpent);
}

export function getWhatsAppUrl(phone: string, message?: string): string {
  const digits = phone.replace(/[^0-9]/g, '');
  const bdPhone = digits.startsWith('880') ? digits : digits.startsWith('0') ? `88${digits}` : `880${digits}`;
  const qs = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${bdPhone}${qs}`;
}
