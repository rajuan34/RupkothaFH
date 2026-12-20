import { AppView, CategoryFilter, Language, Product } from '../types';

export interface ParsedRoute {
  view: AppView;
  category: CategoryFilter;
  subcategory: string;
  searchQuery: string;
  productToken: string | null;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function getProductPath(product: Pick<Product, 'id' | 'name'>): string {
  const slug = slugify(product.name);
  const encodedId = encodeURIComponent(product.id);
  return slug ? `/product/${slug}--${encodedId}` : `/product/${encodedId}`;
}

export function findProductByToken(products: Product[], token: string): Product | null {
  if (!token) return null;

  let decoded = token;
  try {
    decoded = decodeURIComponent(token);
  } catch {
    decoded = token;
  }

  const clean = decoded.trim();
  if (!clean) return null;

  const exactId = products.find((p) => p.id === clean);
  if (exactId) return exactId;

  const separatorIdx = clean.lastIndexOf('--');
  if (separatorIdx !== -1) {
    const idPart = clean.slice(separatorIdx + 2);
    const bySuffix = products.find(
      (p) => p.id === idPart || p.id.toLowerCase() === idPart.toLowerCase()
    );
    if (bySuffix) return bySuffix;
  }

  const lower = clean.toLowerCase();
  const slug = slugify(clean);

  return (
    products.find(
      (p) =>
        p.id.toLowerCase() === lower ||
        p.sku.toLowerCase() === lower ||
        (slug !== '' && slugify(p.name) === slug)
    ) || null
  );
}

export function getViewPath(
  view: AppView,
  opts?: {
    category?: CategoryFilter;
    subcategory?: string;
    searchQuery?: string;
    product?: Product | null;
  }
): string {
  switch (view) {
    case 'home':
      return '/';
    case 'product':
      return opts?.product ? getProductPath(opts.product) : '/shop';
    case 'checkout':
      return '/checkout';
    case 'tracking':
      return '/track-order';
    case 'account':
      return '/account';
    case 'admin':
      return '/admin';
    case 'catalog': {
      const cat = opts?.category || 'all';
      const base =
        cat === 'women'
          ? '/shop/women'
          : cat === 'baby'
          ? '/shop/baby'
          : cat === 'wishlist'
          ? '/wishlist'
          : '/shop';

      const params = new URLSearchParams();
      if (opts?.subcategory && opts.subcategory !== 'all') {
        params.set('sub', opts.subcategory);
      }
      if (opts?.searchQuery && opts.searchQuery.trim()) {
        params.set('q', opts.searchQuery.trim());
      }
      const qs = params.toString();
      return qs ? `${base}?${qs}` : base;
    }
  }
}

export function parseLocation(pathname: string, search: string): ParsedRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const lower = cleanPath.toLowerCase();
  const params = new URLSearchParams(search);
  const subcategory = params.get('sub') || 'all';
  const searchQuery = params.get('q') || '';

  if (lower === '/admin' || lower === '/wp-admin') {
    return {
      view: 'admin',
      category: 'all',
      subcategory: 'all',
      searchQuery: '',
      productToken: null,
    };
  }

  if (lower === '/checkout') {
    return {
      view: 'checkout',
      category: 'all',
      subcategory: 'all',
      searchQuery: '',
      productToken: null,
    };
  }

  if (lower === '/track-order' || lower === '/tracking') {
    return {
      view: 'tracking',
      category: 'all',
      subcategory: 'all',
      searchQuery: '',
      productToken: null,
    };
  }

  if (lower === '/account' || lower === '/orders' || lower === '/profile') {
    return {
      view: 'account',
      category: 'all',
      subcategory: 'all',
      searchQuery: '',
      productToken: null,
    };
  }

  if (lower === '/wishlist') {
    return {
      view: 'catalog',
      category: 'wishlist',
      subcategory,
      searchQuery,
      productToken: null,
    };
  }

  if (lower === '/shop/women' || lower === '/women') {
    return {
      view: 'catalog',
      category: 'women',
      subcategory,
      searchQuery,
      productToken: null,
    };
  }

  if (lower === '/shop/baby' || lower === '/baby') {
    return {
      view: 'catalog',
      category: 'baby',
      subcategory,
      searchQuery,
      productToken: null,
    };
  }

  if (lower === '/shop' || lower === '/catalog' || lower === '/products') {
    return {
      view: 'catalog',
      category: 'all',
      subcategory,
      searchQuery,
      productToken: null,
    };
  }

  if (lower.startsWith('/product/') || lower.startsWith('/products/')) {
    const rawSegment = cleanPath.replace(/^\/products?\//i, '').split('/')[0] || '';
    if (rawSegment) {
      return {
        view: 'product',
        category: 'all',
        subcategory: 'all',
        searchQuery: '',
        productToken: rawSegment,
      };
    }
    return {
      view: 'catalog',
      category: 'all',
      subcategory: 'all',
      searchQuery: '',
      productToken: null,
    };
  }

  return {
    view: 'home',
    category: 'all',
    subcategory: 'all',
    searchQuery: '',
    productToken: null,
  };
}

export function getDocumentTitle(
  view: AppView,
  lang: Language,
  opts?: { category?: CategoryFilter; product?: Product | null }
): string {
  const brand = lang === 'bn' ? 'রূপকথা ফ্যাশন হাউজ' : 'Rupkotha Fashion House';
  switch (view) {
    case 'product':
      if (opts?.product) {
        const name = lang === 'bn' ? opts.product.nameBn || opts.product.name : opts.product.name;
        return `${name} — ${brand}`;
      }
      return `${lang === 'bn' ? 'পণ্য' : 'Product'} — ${brand}`;
    case 'catalog':
      if (opts?.category === 'women') {
        return `${lang === 'bn' ? 'নারীদের কালেকশন' : "Women's Collection"} — ${brand}`;
      }
      if (opts?.category === 'baby') {
        return `${lang === 'bn' ? 'শিশুদের কালেকশন' : 'Baby Collection'} — ${brand}`;
      }
      if (opts?.category === 'wishlist') {
        return `${lang === 'bn' ? 'পছন্দের তালিকা' : 'Wishlist'} — ${brand}`;
      }
      return `${lang === 'bn' ? 'সব কালেকশন' : 'Shop All'} — ${brand}`;
    case 'checkout':
      return `${lang === 'bn' ? 'চেকআউট' : 'Checkout'} — ${brand}`;
    case 'tracking':
      return `${lang === 'bn' ? 'অর্ডার ট্র্যাক' : 'Track Order'} — ${brand}`;
    case 'account':
      return `${lang === 'bn' ? 'আমার অ্যাকাউন্ট' : 'My Account'} — ${brand}`;
    case 'admin':
      return `${lang === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Dashboard'} — ${brand}`;
    case 'home':
    default:
      return `${brand} — ${lang === 'bn' ? 'নারী ও শিশুদের পোশাক' : "Women's & Baby Wear"}`;
  }
}
