import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminPermission,
  AppView,
  AuthUser,
  Banner,
  CartItem,
  CategoryFilter,
  CmsPageSlug,
  Coupon,
  Language,
  ManagedCategory,
  Order,
  Product,
  StaffRole,
  ToastMessage,
  UrlRedirect,
  WebsiteSettings,
} from './types';
import { INITIAL_COUPONS, INITIAL_PRODUCTS, INITIAL_SETTINGS } from './data/catalog';
import {
  initAnalytics,
  trackAddToCart,
  trackPageView,
  trackPurchaseOnce,
  trackViewProduct,
} from './utils/analytics';
import { translations } from './utils/translations';
import { calculateDiscount, formatBDT } from './utils/validation';
import {
  findProductByToken,
  getDocumentTitle,
  getViewPath,
  parseLocation,
} from './utils/routing';
import {
  fetchOrdersFromSupabase,
  fetchStorefrontFromSupabase,
  isAdminUser,
  refreshCurrentUser,
  supabase,
  toAuthUser,
} from './lib/supabase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/Toast';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { CatalogView } from './components/CatalogView';
import { ProductDetailView } from './components/ProductDetailView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import { OrderTrackingView } from './components/OrderTrackingView';
import { CustomerAccountView } from './components/CustomerAccountView';
import { InvoiceModal } from './components/InvoiceModal';
import { SizeGuideModal } from './components/SizeGuideModal';
import { SupportWidget } from './components/SupportWidget';
import type { AdminSession } from './components/AdminLoginView';
import { AdminDashboard } from './components/AdminDashboard';
import { CmsPageView } from './components/CmsPageView';

function readLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function StorefrontApp() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = readLocalStorage<string>('rupkotha_lang', 'en');
    return saved === 'bn' ? 'bn' : 'en';
  });
  const t = translations[lang];

  const [products, setProducts] = useState<Product[]>(() =>
    readLocalStorage<Product[]>('rupkotha_admin_products', INITIAL_PRODUCTS)
  );
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    readLocalStorage<Coupon[]>('rupkotha_admin_coupons', INITIAL_COUPONS)
  );
  const [settings, setSettings] = useState<WebsiteSettings>(() => {
    const saved = readLocalStorage<Partial<WebsiteSettings>>('rupkotha_admin_settings', {});
    return { ...INITIAL_SETTINGS, ...saved };
  });

  const initialRoute = parseLocation(window.location.pathname, window.location.search);
  const initialProduct = initialRoute.productToken
    ? findProductByToken(products, initialRoute.productToken)
    : null;

  const [currentView, setCurrentView] = useState<AppView>(initialRoute.view);
  const [cmsSlug, setCmsSlug] = useState<CmsPageSlug>(initialRoute.pageSlug || 'about');
  const [banners, setBanners] = useState<Banner[]>([]);
  const [storefrontCategories, setStorefrontCategories] = useState<ManagedCategory[]>([]);
  const [disabledSubcategories, setDisabledSubcategories] = useState<ManagedCategory[]>([]);
  const [redirects, setRedirects] = useState<UrlRedirect[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(initialRoute.category);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(initialRoute.subcategory);
  const [searchQuery, setSearchQuery] = useState<string>(initialRoute.searchQuery);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(initialProduct);
  const [pendingProductToken, setPendingProductToken] = useState<string | null>(
    initialRoute.view === 'product' && !initialProduct ? initialRoute.productToken : null
  );
  const [storefrontLoaded, setStorefrontLoaded] = useState(false);

  const [orders, setOrders] = useState<Order[]>(() => readLocalStorage<Order[]>('rupkotha_orders', []));
  const [cart, setCart] = useState<CartItem[]>(() => readLocalStorage<CartItem[]>('rupkotha_cart', []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readLocalStorage<string[]>('rupkotha_wishlist', [])
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Admin session persisted safely via HttpOnly server cookie (restored automatically on refresh)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminAuthChecking, setAdminAuthChecking] = useState(true);

  const [deliveryLocation, setDeliveryLocation] = useState<'dhaka' | 'outside'>('dhaka');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponInput, setCouponInput] = useState('');

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;

  const prevUserUidRef = useRef<string | null>(null);

  const isCloudAdmin = isAdminUser(user);
  const isAdmin = Boolean(adminSession) || isCloudAdmin;

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  const pushRouteUrl = useCallback(
    (path: string, replace = false) => {
      const current = `${window.location.pathname}${window.location.search}`;
      if (current === path) return;
      if (replace) {
        window.history.replaceState({}, '', path);
      } else {
        window.history.pushState({}, '', path);
      }
    },
    []
  );

  useEffect(() => {
    localStorage.setItem('rupkotha_lang', JSON.stringify(lang));
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.title = getDocumentTitle(currentView, lang, {
      category: selectedCategory,
      product: selectedProduct,
      pageSlug: cmsSlug,
    });
  }, [currentView, lang, selectedCategory, selectedProduct, cmsSlug]);

  // Load public storefront meta (banners, redirects, settings/analytics IDs)
  const loadStorefrontMeta = useCallback(() => {
    fetch('/api/storefront-meta', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(async (res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            banners?: Banner[];
            categories?: ManagedCategory[];
            disabledSubcategories?: ManagedCategory[];
            redirects?: UrlRedirect[];
            settings?: Partial<WebsiteSettings>;
          } | null
        ) => {
          if (!data) return;
          if (Array.isArray(data.banners)) setBanners(data.banners);
          if (Array.isArray(data.categories)) setStorefrontCategories(data.categories);
          if (Array.isArray(data.disabledSubcategories)) {
            setDisabledSubcategories(data.disabledSubcategories);
          }
          if (Array.isArray(data.redirects)) setRedirects(data.redirects);
        if (data.settings) {
          const nextMetaSettings = data.settings;
          setSettings((prev) => {
            const merged = { ...prev, ...nextMetaSettings };
            try {
              localStorage.setItem('rupkotha_admin_settings', JSON.stringify(merged));
            } catch {
              // Ignore quota errors
            }
            return merged;
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadStorefrontMeta();
  }, [loadStorefrontMeta]);

  // Initialize GA4 & Meta Pixel whenever valid IDs exist
  useEffect(() => {
    initAnalytics(settings.ga4MeasurementId, settings.metaPixelId);
  }, [settings.ga4MeasurementId, settings.metaPixelId]);

  // Track virtual page views
  useEffect(() => {
    trackPageView(`${window.location.pathname}${window.location.search}`, document.title);
  }, [currentView, selectedCategory, selectedProduct, cmsSlug]);

  // Enforce active URL redirects with single-hop loop guard
  useEffect(() => {
    if (redirects.length === 0) return;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const rule = redirects.find(
      (r) => r.active && (r.sourcePath.replace(/\/+$/, '') || '/') === currentPath
    );
    if (!rule) return;
    const dest = rule.destinationUrl.trim();
    if (!dest || dest === currentPath) return;
    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'redirect_hit', id: rule.id }),
    }).catch(() => {});
    if (/^https?:\/\//i.test(dest)) {
      window.location.replace(dest);
    } else {
      window.history.replaceState({}, '', dest);
      const parsed = parseLocation(dest, window.location.search);
      setCurrentView(parsed.view);
      setSelectedCategory(parsed.category);
      setSelectedSubcategory(parsed.subcategory);
      setSearchQuery(parsed.searchQuery);
      if (parsed.pageSlug) setCmsSlug(parsed.pageSlug);
    }
  }, [redirects]);

  useEffect(() => {
    localStorage.setItem('rupkotha_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('rupkotha_wishlist', JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    localStorage.setItem('rupkotha_orders', JSON.stringify(orders.slice(0, 30)));
  }, [orders]);

  // Restore WordPress-style admin cookie session on mount / refresh
  useEffect(() => {
    let active = true;
    fetch('/api/admin/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          valid?: boolean;
          username?: string;
          expiresAt?: number;
          role?: StaffRole;
          staffId?: string;
          permissions?: AdminPermission[];
        };
      })
      .then((data) => {
        if (!active) return;
        if (data?.valid && data.username) {
          setAdminSession({
            username: data.username,
            expiresAt: data.expiresAt,
            role: data.role,
            staffId: data.staffId,
            permissions: data.permissions,
          });
        }
      })
      .catch(() => {
        // Ignore network errors during silent session check
      })
      .finally(() => {
        if (active) setAdminAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Restore & subscribe to Supabase customer auth session
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const nextUser = toAuthUser(data.session?.user ?? null);
      prevUserUidRef.current = nextUser?.uid ?? null;
      setUser(nextUser);
      setAuthReady(true);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const nextUser = toAuthUser(session?.user ?? null);
      const prevUid = prevUserUidRef.current;
      prevUserUidRef.current = nextUser?.uid ?? null;
      setUser(nextUser);
      setAuthReady(true);

      if (event === 'SIGNED_OUT' && prevUid) {
        setOrders([]);
        try {
          localStorage.removeItem('rupkotha_orders');
        } catch {
          // Ignore
        }
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const refreshAuth = useCallback(async () => {
    const nextUser = await refreshCurrentUser();
    setUser(nextUser);
    return nextUser;
  }, []);

  const persistLocalAdmin = useCallback(
    (kind: 'products' | 'coupons' | 'settings', value: Product[] | Coupon[] | WebsiteSettings) => {
      try {
        localStorage.setItem(`rupkotha_admin_${kind}`, JSON.stringify(value));
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const handleAdminLogin = useCallback(
    (session: AdminSession) => {
      setAdminSession(session);
      notify('success', `${t.adminSignedInAs} ${session.username}`);
    },
    [notify, t.adminSignedInAs]
  );

  const handleAdminLogout = useCallback(async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Ignore network errors while logging out locally
    }
    setAdminSession(null);
    setCurrentView('home');
    pushRouteUrl('/', true);
    notify('info', lang === 'bn' ? 'অ্যাডমিন প্যানেল থেকে লগ আউট হয়েছে।' : 'Signed out of admin.');
  }, [lang, notify, pushRouteUrl]);

  const handleAdminSessionExpired = useCallback(() => {
    setAdminSession(null);
    notify(
      'error',
      lang === 'bn'
        ? 'অ্যাডমিন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার সাইন ইন করুন।'
        : 'Admin session expired. Please sign in again.'
    );
  }, [lang, notify]);

  // Load public catalog, coupons, banners, and settings directly from Supabase (works even if API meta endpoint is unavailable)
  const adminSessionActiveRef = useRef(Boolean(adminSession));
  adminSessionActiveRef.current = Boolean(adminSession);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    async function loadStorefront() {
      try {
        const remote = await fetchStorefrontFromSupabase(isCloudAdmin);
        if (!active) return;

        if (remote.products !== null) {
          setProducts(remote.products);
          if (!adminSessionActiveRef.current) {
            persistLocalAdmin('products', remote.products);
          }
        }
        if (remote.coupons !== null) {
          setCoupons(remote.coupons);
          if (!adminSessionActiveRef.current) {
            persistLocalAdmin('coupons', remote.coupons);
          }
        }
        if (remote.banners !== null) {
          setBanners(remote.banners);
        }
        if (remote.settings) {
          const remoteSettings = remote.settings;
          setSettings((prev) => {
            const merged = { ...prev, ...remoteSettings };
            persistLocalAdmin('settings', merged);
            return merged;
          });
        }
      } finally {
        if (active) setStorefrontLoaded(true);
      }
    }

    loadStorefront();
    return () => {
      active = false;
    };
  }, [authReady, isCloudAdmin, persistLocalAdmin]);

  // Resolve pending /product/:slug--id deep link once catalog finishes loading
  useEffect(() => {
    if (!pendingProductToken) return;
    const match = findProductByToken(products, pendingProductToken);
    if (match) {
      setSelectedProduct(match);
      setPendingProductToken(null);
      return;
    }
    if (storefrontLoaded) {
      setPendingProductToken(null);
      setSelectedProduct(null);
      setCurrentView('catalog');
      setSelectedCategory('all');
      pushRouteUrl('/shop', true);
      notify(
        'info',
        lang === 'bn'
          ? 'পণ্যটি পাওয়া যায়নি; সম্পূর্ণ কালেকশন দেখানো হচ্ছে।'
          : 'Product not found — showing all collections.'
      );
    }
  }, [pendingProductToken, products, storefrontLoaded, pushRouteUrl, notify, lang]);

  // Browser Back / Forward navigation handler
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseLocation(window.location.pathname, window.location.search);
      setSelectedCategory(parsed.category);
      setSelectedSubcategory(parsed.subcategory);
      setSearchQuery(parsed.searchQuery);
      setCurrentView(parsed.view);
      if (parsed.pageSlug) setCmsSlug(parsed.pageSlug);
      if (parsed.view === 'product' && parsed.productToken) {
        const found = findProductByToken(productsRef.current, parsed.productToken);
        setSelectedProduct(found);
        setPendingProductToken(found ? null : parsed.productToken);
      } else {
        setSelectedProduct(null);
        setPendingProductToken(null);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Load orders scoped securely to owner or cloud admin
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;

    async function loadOrders() {
      try {
        const loaded = await fetchOrdersFromSupabase(user!, isCloudAdmin);
        if (active && loaded) {
          setOrders((prev) => {
            const byId = new Map<string, Order>();
            loaded.forEach((o) => byId.set(o.id, o));
            // Preserve guest orders created in this browser session owned by user or unlinked
            prev.forEach((o) => {
              if (!byId.has(o.id) && (!o.userId || o.userId === user!.uid)) {
                byId.set(o.id, o);
              }
            });
            return Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            );
          });
        }
      } catch {
        // Silently preserve local order history if Supabase isn't configured yet
      }
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, [authReady, user, isCloudAdmin]);

  const navigate = useCallback(
    (view: AppView, category?: CategoryFilter) => {
      const nextCategory = category ?? (view === 'catalog' ? selectedCategory : 'all');
      const nextSub = category ? 'all' : selectedSubcategory;

      if (category) {
        setSelectedCategory(category);
        setSelectedSubcategory('all');
      }
      if (view !== 'product') {
        setSelectedProduct(null);
        setPendingProductToken(null);
      }
      setCurrentView(view);

      const nextPath = getViewPath(view, {
        category: nextCategory,
        subcategory: view === 'catalog' ? nextSub : 'all',
        searchQuery: view === 'catalog' ? searchQuery : '',
        product: view === 'product' ? selectedProduct : null,
        pageSlug: view === 'page' ? cmsSlug : undefined,
      });
      pushRouteUrl(nextPath, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [cmsSlug, pushRouteUrl, searchQuery, selectedCategory, selectedProduct, selectedSubcategory]
  );

  const handleOpenPage = useCallback(
    (slug: CmsPageSlug) => {
      setCmsSlug(slug);
      setSelectedProduct(null);
      setPendingProductToken(null);
      setCurrentView('page');
      pushRouteUrl(`/${slug}`, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushRouteUrl]
  );

  const handleNavigateUrl = useCallback(
    (rawUrl: string) => {
      const target = (rawUrl || '/shop').trim();
      if (/^https?:\/\//i.test(target)) {
        window.location.href = target;
        return;
      }
      const pathPart = target.startsWith('/') ? target : `/${target}`;
      const [pathname, searchPart = ''] = pathPart.split('?');
      const parsed = parseLocation(pathname, searchPart ? `?${searchPart}` : '');
      setSelectedCategory(parsed.category);
      setSelectedSubcategory(parsed.subcategory);
      setSearchQuery(parsed.searchQuery);
      setCurrentView(parsed.view);
      if (parsed.pageSlug) setCmsSlug(parsed.pageSlug);
      if (parsed.view === 'product' && parsed.productToken) {
        const found = findProductByToken(productsRef.current, parsed.productToken);
        setSelectedProduct(found);
        setPendingProductToken(found ? null : parsed.productToken);
      } else {
        setSelectedProduct(null);
        setPendingProductToken(null);
      }
      pushRouteUrl(pathPart, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushRouteUrl]
  );

  const handleCatalogCategoryChange = useCallback(
    (cat: CategoryFilter) => {
      setSelectedCategory(cat);
      setSelectedSubcategory('all');
      if (currentView === 'catalog') {
        pushRouteUrl(
          getViewPath('catalog', { category: cat, subcategory: 'all', searchQuery }),
          false
        );
      }
    },
    [currentView, pushRouteUrl, searchQuery]
  );

  const handleCatalogSubcategoryChange = useCallback(
    (sub: string) => {
      setSelectedSubcategory(sub);
      if (currentView === 'catalog') {
        pushRouteUrl(
          getViewPath('catalog', {
            category: selectedCategory,
            subcategory: sub,
            searchQuery,
          }),
          false
        );
      }
    },
    [currentView, pushRouteUrl, searchQuery, selectedCategory]
  );

  const handleSearchChange = useCallback(
    (q: string) => {
      setSearchQuery(q);
      if (currentView === 'catalog') {
        pushRouteUrl(
          getViewPath('catalog', {
            category: selectedCategory,
            subcategory: selectedSubcategory,
            searchQuery: q,
          }),
          true
        );
      }
    },
    [currentView, pushRouteUrl, selectedCategory, selectedSubcategory]
  );

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      notify(
        'info',
        exists
          ? lang === 'bn'
            ? 'পছন্দের তালিকা থেকে সরানো হয়েছে'
            : 'Removed from wishlist'
          : lang === 'bn'
          ? 'পছন্দের তালিকায় সংরক্ষিত হয়েছে'
          : 'Saved to wishlist'
      );
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const addToCart = (product: Product, color: string, size: string, qty: number = 1) => {
    const maxStock = product.variantStock?.[`${color}-${size}`] ?? 0;
    if (maxStock <= 0) {
      notify('error', t.selectVariant);
      return;
    }

    const cartId = `${product.id}-${color}-${size}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.cartId === cartId);
      if (existing) {
        return prev.map((item) =>
          item.cartId === cartId
            ? { ...item, quantity: Math.min(item.quantity + qty, maxStock), maxStock }
            : item
        );
      }
      return [
        ...prev,
        {
          cartId,
          productId: product.id,
          name: product.name,
          nameBn: product.nameBn,
          price: product.discountPrice ?? product.regularPrice,
          image: product.images[0] || '',
          selectedColor: color,
          selectedSize: size,
          quantity: Math.min(qty, maxStock),
          maxStock,
        },
      ];
    });

    trackAddToCart({
      id: product.id,
      name: product.name,
      price: product.discountPrice ?? product.regularPrice,
      quantity: qty,
    });
    setIsCartOpen(true);
    notify('success', t.addedToBag);
  };

  const buyNow = (product: Product, color: string, size: string, qty: number = 1) => {
    const maxStock = product.variantStock?.[`${color}-${size}`] ?? 0;
    if (maxStock <= 0) {
      notify('error', t.selectVariant);
      return;
    }

    const cartId = `${product.id}-${color}-${size}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.cartId === cartId);
      if (existing) {
        return prev.map((item) =>
          item.cartId === cartId
            ? { ...item, quantity: Math.min(item.quantity + qty, maxStock), maxStock }
            : item
        );
      }
      return [
        ...prev,
        {
          cartId,
          productId: product.id,
          name: product.name,
          nameBn: product.nameBn,
          price: product.discountPrice ?? product.regularPrice,
          image: product.images[0] || '',
          selectedColor: color,
          selectedSize: size,
          quantity: Math.min(qty, maxStock),
          maxStock,
        },
      ];
    });

    trackAddToCart({
      id: product.id,
      name: product.name,
      price: product.discountPrice ?? product.regularPrice,
      quantity: qty,
    });
    setIsCartOpen(false);
    setCurrentView('checkout');
    pushRouteUrl('/checkout', false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const removeFromCart = (cartId: string) => {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const updateQuantity = (cartId: string, qty: number) => {
    if (qty <= 0) {
      removeFromCart(cartId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.cartId === cartId ? { ...item, quantity: Math.min(qty, item.maxStock) } : item
      )
    );
  };

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const matched = coupons.find((c) => c.code.toUpperCase() === code && c.active);

    if (!matched) {
      notify('error', lang === 'bn' ? 'কুপন কোডটি সঠিক নয়।' : 'Invalid or inactive coupon code.');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    if (matched.expiryDate && matched.expiryDate < today) {
      notify('error', lang === 'bn' ? 'কুপন কোডটির মেয়াদ শেষ হয়েছে।' : 'This coupon has expired.');
      return;
    }

    if (subtotal < matched.minOrderValue) {
      notify(
        'error',
        lang === 'bn'
          ? `এই কুপনের জন্য ন্যূনতম ${formatBDT(matched.minOrderValue)} অর্ডার প্রয়োজন।`
          : `Minimum order of ${formatBDT(matched.minOrderValue)} required for ${matched.code}.`
      );
      return;
    }

    const amount = calculateDiscount(matched, subtotal);
    if (amount <= 0) {
      notify('error', lang === 'bn' ? 'কুপন প্রয়োগ করা যায়নি।' : 'Coupon cannot be applied.');
      return;
    }

    setAppliedCoupon(matched);
    setCouponInput('');
    notify('success', `${t.couponApplied}: ${matched.code} (−${formatBDT(amount)})`);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    notify('info', t.couponRemoved);
  };

  const handleSelectProduct = useCallback(
    (product: Product) => {
      trackViewProduct({
        id: product.id,
        name: product.name,
        category: product.category,
        price: product.discountPrice ?? product.regularPrice,
      });
      setSelectedProduct(product);
      setPendingProductToken(null);
      setCurrentView('product');
      pushRouteUrl(getViewPath('product', { product }), false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [pushRouteUrl]
  );

  const handleOrderComplete = (order: Order, syncedToCloud: boolean) => {
    trackPurchaseOnce(order);
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    setCart([]);
    setAppliedCoupon(null);
    setInvoiceOrder(order);
    setCurrentView('account');
    pushRouteUrl('/account', false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify(
      'success',
      syncedToCloud
        ? `${t.orderConfirmedTitle}: ${order.id}`
        : `${t.orderConfirmedTitle}: ${order.id} (Saved locally)`
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryInfo =
    lang === 'bn' ? settings.deliveryInfoBn || settings.deliveryInfo : settings.deliveryInfo;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#141413] overflow-x-hidden">
      {currentView !== 'admin' && (
        <Header
          lang={lang}
          setLang={setLang}
          t={t}
          currentView={currentView}
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          onSearchChange={handleSearchChange}
          onNavigate={navigate}
          cartCount={cartCount}
          onOpenCart={() => setIsCartOpen(true)}
          user={user}
          isAdmin={isAdmin}
          promoBarText={
            settings.promoBarEnabled
              ? (lang === 'bn'
                  ? settings.promoBarTextBn || settings.promoBarText
                  : settings.promoBarText
                )?.trim() || undefined
              : undefined
          }
          storeName={settings.storeName}
          logoUrl={settings.logoUrl}
        />
      )}

      <main className="flex-1">
        {currentView === 'home' && (
          <HomeView
            lang={lang}
            t={t}
            settings={settings}
            products={products}
            banners={banners}
            wishlist={wishlist}
            onToggleWishlist={toggleWishlist}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={addToCart}
            onNavigate={navigate}
            onNavigateUrl={handleNavigateUrl}
            onOpenSupport={() => setIsSupportOpen(true)}
          />
        )}

        {currentView === 'page' && (
          <CmsPageView
            slug={cmsSlug}
            lang={lang}
            settings={settings}
            onBack={() => navigate('home', 'all')}
          />
        )}

        {currentView === 'catalog' && (
          <CatalogView
            products={products}
            categories={storefrontCategories}
            disabledSubcategories={disabledSubcategories}
            lang={lang}
            t={t}
            selectedCategory={selectedCategory}
            setSelectedCategory={handleCatalogCategoryChange}
            selectedSubcategory={selectedSubcategory}
            setSelectedSubcategory={handleCatalogSubcategoryChange}
            searchQuery={searchQuery}
            setSearchQuery={handleSearchChange}
            wishlist={wishlist}
            onToggleWishlist={toggleWishlist}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={addToCart}
          />
        )}

        {currentView === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            allProducts={products}
            wishlist={wishlist}
            settings={settings}
            lang={lang}
            t={t}
            isWishlisted={wishlist.includes(selectedProduct.id)}
            onToggleWishlist={toggleWishlist}
            onAddToCart={addToCart}
            onBuyNow={buyNow}
            onSelectProduct={handleSelectProduct}
            onBack={() => navigate('catalog', selectedProduct.category)}
            onNavigateHome={() => navigate('home')}
            onNavigateCategory={(cat) => navigate('catalog', cat)}
            onNavigateSubcategory={(cat, sub) => {
              setSelectedCategory(cat);
              setSelectedSubcategory(sub);
              setCurrentView('catalog');
              pushRouteUrl(
                getViewPath('catalog', { category: cat, subcategory: sub, searchQuery: '' }),
                false
              );
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenSizeGuide={() => setSizeGuideOpen(true)}
            deliveryInfo={deliveryInfo}
            returnPolicy={
              lang === 'bn'
                ? settings.returnPolicyBn || settings.returnPolicy
                : settings.returnPolicy
            }
            defaultReviewerName={user?.displayName || ''}
          />
        )}

        {currentView === 'product' && !selectedProduct && (
          <div className="min-h-[55vh] flex items-center justify-center px-4">
            <p className="text-sm text-[#66635D]">{t.loading}</p>
          </div>
        )}

        {currentView === 'checkout' && (
          <CheckoutView
            lang={lang}
            t={t}
            settings={settings}
            user={user}
            cart={cart}
            deliveryLocation={deliveryLocation}
            setDeliveryLocation={setDeliveryLocation}
            appliedCoupon={appliedCoupon}
            couponInput={couponInput}
            setCouponInput={setCouponInput}
            onApplyCoupon={handleApplyCoupon}
            onRemoveCoupon={handleRemoveCoupon}
            onBackToCatalog={() => navigate('catalog', 'all')}
            onOrderComplete={handleOrderComplete}
            onNotify={notify}
          />
        )}

        {currentView === 'tracking' && (
          <OrderTrackingView orders={orders} lang={lang} t={t} />
        )}

        {currentView === 'account' && (
          <CustomerAccountView
            user={user}
            authReady={authReady}
            orders={orders}
            products={products}
            wishlist={wishlist}
            lang={lang}
            t={t}
            onViewInvoice={setInvoiceOrder}
            onSelectProduct={handleSelectProduct}
            onNotify={notify}
            onRefreshAuth={refreshAuth}
          />
        )}

        {currentView === 'admin' && (
          <AdminDashboard
            user={user}
            adminSession={adminSession}
            adminAuthChecking={adminAuthChecking}
            onAdminLogin={handleAdminLogin}
            onAdminLogout={handleAdminLogout}
            onSessionExpired={handleAdminSessionExpired}
            onPersistLocal={persistLocalAdmin}
            lang={lang}
            t={t}
            products={products}
            setProducts={setProducts}
            orders={orders}
            setOrders={setOrders}
            coupons={coupons}
            setCoupons={setCoupons}
            settings={settings}
            setSettings={setSettings}
            onViewInvoice={setInvoiceOrder}
            onNotify={notify}
            onBackToStore={() => navigate('home', 'all')}
            onStorefrontMetaChanged={loadStorefrontMeta}
          />
        )}
      </main>

      {currentView !== 'admin' && (
        <Footer
          lang={lang}
          t={t}
          settings={settings}
          onNavigate={navigate}
          onOpenPage={handleOpenPage}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        lang={lang}
        t={t}
        settings={settings}
        cart={cart}
        updateQuantity={updateQuantity}
        removeFromCart={removeFromCart}
        deliveryLocation={deliveryLocation}
        setDeliveryLocation={setDeliveryLocation}
        appliedCoupon={appliedCoupon}
        couponInput={couponInput}
        setCouponInput={setCouponInput}
        onApplyCoupon={handleApplyCoupon}
        onRemoveCoupon={handleRemoveCoupon}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          navigate('checkout');
        }}
      />

      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          settings={settings}
          lang={lang}
          t={t}
          onClose={() => setInvoiceOrder(null)}
        />
      )}

      {sizeGuideOpen && (
        <SizeGuideModal lang={lang} t={t} onClose={() => setSizeGuideOpen(false)} />
      )}

      <SupportWidget
        isOpen={isSupportOpen}
        setIsOpen={setIsSupportOpen}
        lang={lang}
        t={t}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
