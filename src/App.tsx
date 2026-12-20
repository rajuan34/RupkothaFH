import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import {
  AppView,
  CartItem,
  CategoryFilter,
  Coupon,
  Language,
  Order,
  Product,
  ToastMessage,
  WebsiteSettings,
} from './types';
import { INITIAL_COUPONS, INITIAL_PRODUCTS, INITIAL_SETTINGS } from './data/catalog';
import { translations } from './utils/translations';
import { calculateDiscount, formatBDT } from './utils/validation';
import { auth, db, isAdminUser } from './lib/firebase';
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

  const [currentView, setCurrentView] = useState<AppView>(() => {
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    return path === '/admin' || path === '/wp-admin' ? 'admin' : 'home';
  });
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [products, setProducts] = useState<Product[]>(() =>
    readLocalStorage<Product[]>('rupkotha_admin_products', INITIAL_PRODUCTS)
  );
  const [coupons, setCoupons] = useState<Coupon[]>(() =>
    readLocalStorage<Coupon[]>('rupkotha_admin_coupons', INITIAL_COUPONS)
  );
  const [settings, setSettings] = useState<WebsiteSettings>(() => {
    const saved = readLocalStorage<Partial<WebsiteSettings>>('rupkotha_admin_settings', {});
    const merged = { ...INITIAL_SETTINGS, ...saved };
    if (!merged.merchantPhone || merged.merchantPhone === '01700-000000') {
      merged.merchantPhone = INITIAL_SETTINGS.merchantPhone;
    }
    if (merged.dhakaDeliveryFee === 80 && merged.outsideDhakaDeliveryFee === 150) {
      merged.dhakaDeliveryFee = 160;
      merged.outsideDhakaDeliveryFee = 160;
      merged.freeDeliveryThreshold = 0;
      merged.deliveryInfo = INITIAL_SETTINGS.deliveryInfo;
      merged.deliveryInfoBn = INITIAL_SETTINGS.deliveryInfoBn;
    }
    if (merged.aboutUs?.includes('Dhanmondi') || merged.aboutUsBn?.includes('ধানমন্ডি')) {
      merged.aboutUs = INITIAL_SETTINGS.aboutUs;
      merged.aboutUsBn = INITIAL_SETTINGS.aboutUsBn;
    }
    return merged;
  });
  const [orders, setOrders] = useState<Order[]>(() => readLocalStorage<Order[]>('rupkotha_orders', []));

  const [cart, setCart] = useState<CartItem[]>(() => readLocalStorage<CartItem[]>('rupkotha_cart', []));
  const [wishlist, setWishlist] = useState<string[]>(() =>
    readLocalStorage<string[]>('rupkotha_wishlist', [])
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // WordPress-style admin session stored strictly in React memory (never localStorage/sessionStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);

  const [deliveryLocation, setDeliveryLocation] = useState<'dhaka' | 'outside'>('dhaka');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponInput, setCouponInput] = useState('');

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const isCloudAdmin = isAdminUser(user);
  const isAdmin = Boolean(adminSession) || isCloudAdmin;

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  useEffect(() => {
    localStorage.setItem('rupkotha_lang', JSON.stringify(lang));
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('rupkotha_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('rupkotha_wishlist', JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    localStorage.setItem('rupkotha_orders', JSON.stringify(orders.slice(0, 30)));
  }, [orders]);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshAuth = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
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

  const handleAdminLogout = useCallback(() => {
    setAdminSession(null);
    setCurrentView('home');
    const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
    if (path === '/admin' || path === '/wp-admin') {
      window.history.replaceState({}, '', '/');
    }
    notify('info', lang === 'bn' ? 'অ্যাডমিন প্যানেল থেকে লগ আউট হয়েছে।' : 'Signed out of admin.');
  }, [lang, notify]);

  // Load public catalog, coupons, and settings cleanly with bounded queries
  useEffect(() => {
    if (!authReady) return;
    let active = true;

    async function loadStorefront() {
      try {
        const prodQuery = isCloudAdmin
          ? query(collection(db, 'products'), limit(100))
          : query(collection(db, 'products'), where('published', '==', true), limit(100));
        const prodSnap = await getDocs(prodQuery);
        if (active && !prodSnap.empty) {
          const loaded = prodSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Product));
          setProducts(loaded);
        }
      } catch {
        // Keep bundled/local catalog gracefully if Firestore is unseeded or rules restrict read
      }

      try {
        const coupQuery = isCloudAdmin
          ? query(collection(db, 'coupons'), limit(50))
          : query(collection(db, 'coupons'), where('active', '==', true), limit(50));
        const coupSnap = await getDocs(coupQuery);
        if (active && !coupSnap.empty) {
          const loaded = coupSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Coupon));
          setCoupons(loaded);
        }
      } catch {
        // Keep initial/local coupons gracefully
      }

      try {
        const settingsSnap = await getDoc(doc(db, 'settings', 'main'));
        if (active && settingsSnap.exists()) {
          const remote = settingsSnap.data() as Partial<WebsiteSettings>;
          setSettings((prev) => {
            const merged = { ...prev, ...remote };
            if (!merged.merchantPhone || merged.merchantPhone === '01700-000000') {
              merged.merchantPhone = INITIAL_SETTINGS.merchantPhone;
            }
            if (merged.dhakaDeliveryFee === 80 && merged.outsideDhakaDeliveryFee === 150) {
              merged.dhakaDeliveryFee = 160;
              merged.outsideDhakaDeliveryFee = 160;
              merged.freeDeliveryThreshold = 0;
              merged.deliveryInfo = INITIAL_SETTINGS.deliveryInfo;
              merged.deliveryInfoBn = INITIAL_SETTINGS.deliveryInfoBn;
            }
            if (merged.aboutUs?.includes('Dhanmondi') || merged.aboutUsBn?.includes('ধানমন্ডি')) {
              merged.aboutUs = INITIAL_SETTINGS.aboutUs;
              merged.aboutUsBn = INITIAL_SETTINGS.aboutUsBn;
            }
            return merged;
          });
        }
      } catch {
        // Keep initial/local settings gracefully
      }
    }

    loadStorefront();
    return () => {
      active = false;
    };
  }, [authReady, isCloudAdmin]);

  // Load orders scoped securely to owner or cloud admin
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;

    async function loadOrders() {
      try {
        const ordQuery = isCloudAdmin
          ? query(collection(db, 'orders'), limit(100))
          : query(collection(db, 'orders'), where('userId', '==', user!.uid), limit(50));
        const ordSnap = await getDocs(ordQuery);
        if (active && !ordSnap.empty) {
          const loaded = ordSnap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Order))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          setOrders(loaded);
        }
      } catch {
        // Silently preserve local order history if permissions aren't yet deployed
      }
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, [authReady, user, isCloudAdmin]);

  const navigate = (view: AppView, category?: CategoryFilter) => {
    if (category) {
      setSelectedCategory(category);
      setSelectedSubcategory('all');
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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

    setIsCartOpen(true);
    notify('success', t.addedToBag);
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

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    setCurrentView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderComplete = (order: Order, syncedToCloud: boolean) => {
    setOrders((prev) => [order, ...prev.filter((o) => o.id !== order.id)]);
    setCart([]);
    setAppliedCoupon(null);
    setInvoiceOrder(order);
    setCurrentView('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify(
      'success',
      syncedToCloud
        ? `${t.orderConfirmedTitle}: ${order.id}`
        : `${t.orderConfirmedTitle}: ${order.id}`
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryInfo =
    lang === 'bn' ? settings.deliveryInfoBn || settings.deliveryInfo : settings.deliveryInfo;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#141413] overflow-x-hidden">
      <Header
        lang={lang}
        setLang={setLang}
        t={t}
        currentView={currentView}
        selectedCategory={selectedCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onNavigate={navigate}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
        isAdmin={isAdmin}
      />

      <main className="flex-1">
        {currentView === 'home' && (
          <HomeView
            lang={lang}
            t={t}
            settings={settings}
            products={products}
            wishlist={wishlist}
            onToggleWishlist={toggleWishlist}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={addToCart}
            onNavigate={navigate}
            onOpenSupport={() => setIsSupportOpen(true)}
          />
        )}

        {currentView === 'catalog' && (
          <CatalogView
            products={products}
            lang={lang}
            t={t}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            selectedSubcategory={selectedSubcategory}
            setSelectedSubcategory={setSelectedSubcategory}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            wishlist={wishlist}
            onToggleWishlist={toggleWishlist}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={addToCart}
          />
        )}

        {currentView === 'product' && selectedProduct && (
          <ProductDetailView
            product={selectedProduct}
            lang={lang}
            t={t}
            isWishlisted={wishlist.includes(selectedProduct.id)}
            onToggleWishlist={toggleWishlist}
            onAddToCart={addToCart}
            onBack={() => navigate('catalog', selectedProduct.category)}
            onOpenSizeGuide={() => setSizeGuideOpen(true)}
            deliveryInfo={deliveryInfo}
          />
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
            onAdminLogin={handleAdminLogin}
            onAdminLogout={handleAdminLogout}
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
          />
        )}
      </main>

      <Footer lang={lang} t={t} settings={settings} onNavigate={navigate} />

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
