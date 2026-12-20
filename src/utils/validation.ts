import { Coupon } from '../types';

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-IN')}`;
}

export function isValidBDPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '').replace(/^\+?88/, '');
  return /^01[3-9]\d{8}$/.test(cleaned);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, '').replace(/^\+?88/, '').slice(0, 20);
}

export function sanitizeUrl(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function calculateDiscount(coupon: Coupon | null, subtotal: number): number {
  if (!coupon || !coupon.active) return 0;
  if (subtotal < coupon.minOrderValue) return 0;
  const now = new Date().toISOString().slice(0, 10);
  if (coupon.expiryDate && coupon.expiryDate < now) return 0;
  if (coupon.usedCount >= coupon.usageLimit) return 0;

  if (coupon.discountType === 'percentage') {
    return Math.min(subtotal, Math.round((subtotal * coupon.discountValue) / 100));
  }
  return Math.min(subtotal, Math.round(coupon.discountValue));
}

export function generateOrderId(): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `RK-${digits}`;
}

export function isValidOrderId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,64}$/.test(id.trim());
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe contexts
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
