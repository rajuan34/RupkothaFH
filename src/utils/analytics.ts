declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

let loadedGa4Id = '';
let loadedPixelId = '';
const PURCHASE_STORAGE_KEY = 'rfh_tracked_purchases';

export function initAnalytics(ga4MeasurementId?: string, metaPixelId?: string) {
  if (typeof window === 'undefined') return;
  const cleanGa4 = (ga4MeasurementId || '').trim();
  if (cleanGa4 && /^G-[A-Z0-9]{4,20}$/i.test(cleanGa4) && loadedGa4Id !== cleanGa4) {
    loadedGa4Id = cleanGa4;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
    window.gtag('js', new Date());
    window.gtag('config', cleanGa4, { send_page_view: false });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanGa4)}`;
    document.head.appendChild(script);
  }

  const cleanPixel = (metaPixelId || '').trim();
  if (cleanPixel && /^\d{6,24}$/.test(cleanPixel) && loadedPixelId !== cleanPixel) {
    loadedPixelId = cleanPixel;
    if (!window.fbq) {
      const fbqFn = function (...args: unknown[]) {
        (fbqFn as unknown as { queue: unknown[] }).queue.push(args);
      };
      (fbqFn as unknown as { queue: unknown[]; loaded: boolean; version: string }).queue = [];
      (fbqFn as unknown as { loaded: boolean }).loaded = true;
      (fbqFn as unknown as { version: string }).version = '2.0';
      window.fbq = fbqFn;
      window._fbq = fbqFn;
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    }
    window.fbq('init', cleanPixel);
  }
}

export function trackPageView(path: string, title?: string) {
  if (typeof window === 'undefined') return;
  if (loadedGa4Id && window.gtag) {
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title || document.title,
    });
  }
  if (loadedPixelId && window.fbq) {
    window.fbq('track', 'PageView');
  }
}

export function trackViewProduct(product: {
  id: string;
  name: string;
  category: string;
  price: number;
}) {
  if (loadedGa4Id && window.gtag) {
    window.gtag('event', 'view_item', {
      currency: 'BDT',
      value: product.price,
      items: [{ item_id: product.id, item_name: product.name, item_category: product.category, price: product.price }],
    });
  }
  if (loadedPixelId && window.fbq) {
    window.fbq('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value: product.price,
      currency: 'BDT',
    });
  }
}

export function trackAddToCart(item: {
  id: string;
  name: string;
  price: number;
  quantity: number;
}) {
  if (loadedGa4Id && window.gtag) {
    window.gtag('event', 'add_to_cart', {
      currency: 'BDT',
      value: item.price * item.quantity,
      items: [{ item_id: item.id, item_name: item.name, price: item.price, quantity: item.quantity }],
    });
  }
  if (loadedPixelId && window.fbq) {
    window.fbq('track', 'AddToCart', {
      content_ids: [item.id],
      content_name: item.name,
      content_type: 'product',
      value: item.price * item.quantity,
      currency: 'BDT',
    });
  }
}

export function trackBeginCheckout(total: number, itemCount: number) {
  if (loadedGa4Id && window.gtag) {
    window.gtag('event', 'begin_checkout', {
      currency: 'BDT',
      value: total,
      num_items: itemCount,
    });
  }
  if (loadedPixelId && window.fbq) {
    window.fbq('track', 'InitiateCheckout', {
      value: total,
      currency: 'BDT',
      num_items: itemCount,
    });
  }
}

export function trackPurchaseOnce(order: {
  id: string;
  total: number;
  items: { productId: string; name: string; price: number; quantity: number }[];
}) {
  try {
    const raw = sessionStorage.getItem(PURCHASE_STORAGE_KEY);
    const seen = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    if (seen.has(order.id)) return;
    seen.add(order.id);
    sessionStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(Array.from(seen).slice(-100)));
  } catch {
    // Proceed without persistent dedupe if storage blocked
  }

  if (loadedGa4Id && window.gtag) {
    window.gtag('event', 'purchase', {
      transaction_id: order.id,
      currency: 'BDT',
      value: order.total,
      items: order.items.map((i) => ({
        item_id: i.productId,
        item_name: i.name,
        price: i.price,
        quantity: i.quantity,
      })),
    });
  }
  if (loadedPixelId && window.fbq) {
    window.fbq('track', 'Purchase', {
      content_ids: order.items.map((i) => i.productId),
      content_type: 'product',
      value: order.total,
      currency: 'BDT',
      order_id: order.id,
    });
  }
}
