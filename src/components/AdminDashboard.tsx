import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, LogOut, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  ALL_ORDER_STATUSES,
  AuthUser,
  BABY_SUBCATEGORIES,
  Coupon,
  Language,
  Order,
  OrderStatus,
  OrderTracking,
  PaymentStatus,
  Product,
  WebsiteSettings,
  WOMEN_SUBCATEGORIES,
} from '../types';
import { getStatusLabel, getSubcategoryLabel, TranslationSet } from '../utils/translations';
import { formatBDT, sanitizeUrl } from '../utils/validation';
import {
  couponToRow,
  isAdminUser,
  productToRow,
  settingsToRow,
  supabase,
  trackingToRow,
} from '../lib/supabase';
import { INITIAL_COUPONS, INITIAL_PRODUCTS, INITIAL_SETTINGS } from '../data/catalog';
import { SafeImage } from './SafeImage';
import { AdminLoginView, AdminSession } from './AdminLoginView';

interface AdminDashboardProps {
  user: AuthUser | null;
  adminSession: AdminSession | null;
  adminAuthChecking: boolean;
  onAdminLogin: (session: AdminSession) => void;
  onAdminLogout: () => void;
  onSessionExpired: () => void;
  onPersistLocal: (
    kind: 'products' | 'coupons' | 'settings',
    value: Product[] | Coupon[] | WebsiteSettings
  ) => void;
  lang: Language;
  t: TranslationSet;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  coupons: Coupon[];
  setCoupons: React.Dispatch<React.SetStateAction<Coupon[]>>;
  settings: WebsiteSettings;
  setSettings: React.Dispatch<React.SetStateAction<WebsiteSettings>>;
  onViewInvoice: (order: Order) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onBackToStore: () => void;
}

type AdminTab = 'overview' | 'products' | 'orders' | 'coupons' | 'settings';

export function AdminDashboard({
  user,
  adminSession,
  adminAuthChecking,
  onAdminLogin,
  onAdminLogout,
  onSessionExpired,
  onPersistLocal,
  lang,
  t,
  products,
  setProducts,
  orders,
  setOrders,
  coupons,
  setCoupons,
  settings,
  setSettings,
  onViewInvoice,
  onNotify,
  onBackToStore,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [syncing, setSyncing] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [stockModified, setStockModified] = useState(false);

  // Product form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    nameBn: '',
    description: '',
    category: 'women' as 'women' | 'baby',
    subcategory: 'Three-Piece Collections',
    regularPrice: '',
    discountPrice: '',
    sku: '',
    colorsText: 'Ivory, Crimson',
    sizesText: 'S, M, L, XL',
    defaultStock: '10',
    fabric: 'Pure Cotton',
    material: 'Cotton',
    careInstructions: 'Dry clean or gentle hand wash.',
    imageUrl: '',
    published: true,
    isFeatured: true,
  });

  // Order filter state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [courierDrafts, setCourierDrafts] = useState<Record<string, { courier: string; trackingNumber: string }>>({});

  // Coupon form state
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: '',
    minOrderValue: '0',
    expiryDate: '2027-12-31',
    usageLimit: '100',
  });

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState<WebsiteSettings>(settings);

  const [serverSyncActive, setServerSyncActive] = useState(false);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  const isCloudAdmin = isAdminUser(user);
  const cloudSyncReady = serverSyncActive || isCloudAdmin;

  const buildAdminHeaders = useCallback(
    (includeJsonContentType = false): HeadersInit => ({
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(includeJsonContentType ? { 'Content-Type': 'application/json' } : {}),
      ...(adminSession?.token ? { Authorization: `Bearer ${adminSession.token}` } : {}),
    }),
    [adminSession?.token]
  );

  const loadAdminSnapshot = useCallback(
    async (showFeedback = false) => {
      if (!adminSession) {
        setServerSyncActive(false);
        return;
      }
      if (showFeedback) setRefreshingData(true);
      try {
        const res = await fetch('/api/admin/store', {
          method: 'GET',
          credentials: 'same-origin',
          headers: buildAdminHeaders(false),
          cache: 'no-store',
        });
        if (res.status === 401) {
          onSessionExpired();
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          configured?: boolean;
          products?: Product[] | null;
          coupons?: Coupon[] | null;
          orders?: Order[] | null;
          settings?: Partial<WebsiteSettings> | null;
        };
        setServerSyncActive(Boolean(data.configured));
        if (Array.isArray(data.products) && data.products.length > 0) {
          setProducts(data.products);
        }
        if (Array.isArray(data.coupons) && data.coupons.length > 0) {
          setCoupons(data.coupons);
        }
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
        if (data.settings) {
          setSettings((prev) => ({ ...prev, ...data.settings }));
        }
        if (showFeedback) {
          onNotify('info', lang === 'bn' ? 'ডেটা রিফ্রেশ হয়েছে।' : 'Store data refreshed.');
        }
      } catch {
        // Gracefully preserve local admin view when server DB is not configured yet
      } finally {
        if (showFeedback) setRefreshingData(false);
      }
    },
    [
      adminSession,
      buildAdminHeaders,
      lang,
      onNotify,
      onSessionExpired,
      setCoupons,
      setOrders,
      setProducts,
      setSettings,
    ]
  );

  useEffect(() => {
    if (!adminSession) {
      setServerSyncActive(false);
      return;
    }
    loadAdminSnapshot(false);
  }, [adminSession, loadAdminSnapshot]);

  const postAdminSync = async (payload: Record<string, unknown>): Promise<boolean> => {
    if (!adminSession) return false;
    const res = await fetch('/api/admin/store', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAdminHeaders(true),
      body: JSON.stringify(payload),
    });
    if (res.status === 401) {
      onSessionExpired();
      throw new Error('Admin session expired. Please sign in again.');
    }
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `Sync failed (${res.status})`);
    }
    const data = (await res.json()) as { synced?: boolean };
    return Boolean(data?.synced);
  };

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned')
        .reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const lowStockCount = useMemo(() => {
    let count = 0;
    products.forEach((p) => {
      Object.values(p.variantStock || {}).forEach((qty) => {
        if (typeof qty === 'number' && qty <= 4) count += 1;
      });
    });
    return count;
  }, [products]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.orderStatus !== orderStatusFilter) return false;
      if (q) {
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, orderSearch, orderStatusFilter]);

  // Wait for cookie session check before showing login gate
  if (adminAuthChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <p className="text-sm text-[#66635D]">{t.loading}</p>
      </div>
    );
  }

  // WordPress-style Username & Password Auth Gate
  if (!adminSession) {
    return (
      <AdminLoginView
        t={t}
        onAuthenticated={onAdminLogin}
        onBackToStore={onBackToStore}
      />
    );
  }

  const resetProdForm = () => {
    setEditingProductId(null);
    setStockModified(false);
    setProdForm({
      name: '',
      nameBn: '',
      description: '',
      category: 'women',
      subcategory: 'Three-Piece Collections',
      regularPrice: '',
      discountPrice: '',
      sku: '',
      colorsText: 'Ivory, Crimson',
      sizesText: 'S, M, L, XL',
      defaultStock: '10',
      fabric: 'Pure Cotton',
      material: 'Cotton',
      careInstructions: 'Dry clean or gentle hand wash.',
      imageUrl: '',
      published: true,
      isFeatured: true,
    });
  };

  const handleSeedCatalog = async () => {
    setSyncing(true);
    try {
      let synced = await postAdminSync({
        action: 'seed',
        products: INITIAL_PRODUCTS,
        coupons: INITIAL_COUPONS,
        settings: INITIAL_SETTINGS,
      });
      if (!synced && isCloudAdmin && supabase) {
        await supabase.from('products').upsert(INITIAL_PRODUCTS.map(productToRow), { onConflict: 'id' });
        await supabase.from('coupons').upsert(INITIAL_COUPONS.map(couponToRow), { onConflict: 'id' });
        await supabase.from('settings').upsert(settingsToRow(INITIAL_SETTINGS), { onConflict: 'id' });
        synced = true;
      }
      setProducts(INITIAL_PRODUCTS);
      setCoupons(INITIAL_COUPONS);
      setSettings(INITIAL_SETTINGS);
      setSettingsDraft(INITIAL_SETTINGS);
      onPersistLocal('products', INITIAL_PRODUCTS);
      onPersistLocal('coupons', INITIAL_COUPONS);
      onPersistLocal('settings', INITIAL_SETTINGS);
      onNotify(
        'success',
        synced
          ? 'Default catalog, coupons, and settings synced to Supabase.'
          : 'Default catalog, coupons, and settings restored locally.'
      );
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const regularPrice = Number(prodForm.regularPrice);
    const discountPrice = prodForm.discountPrice ? Number(prodForm.discountPrice) : undefined;
    if (!prodForm.name.trim() || !Number.isFinite(regularPrice) || regularPrice <= 0) {
      onNotify('error', 'Enter a valid product name and regular price.');
      return;
    }

    const colors = prodForm.colorsText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const sizes = prodForm.sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const qty = Math.max(0, Math.round(Number(prodForm.defaultStock) || 0));

    const existingProduct = editingProductId
      ? products.find((p) => p.id === editingProductId)
      : undefined;

    const variantStock: Record<string, number> = {};
    (colors.length ? colors : ['Standard']).forEach((color) => {
      (sizes.length ? sizes : ['Free Size']).forEach((size) => {
        const key = `${color}-${size}`;
        variantStock[key] =
          editingProductId && !stockModified
            ? existingProduct?.variantStock?.[key] ?? qty
            : qty;
      });
    });

    const parsedImages = prodForm.imageUrl
      .split(',')
      .map((u) => sanitizeUrl(u))
      .filter(Boolean);
    const id = editingProductId || `prod-${Date.now()}`;
    const payload: Product = {
      id,
      name: prodForm.name.trim().slice(0, 200),
      ...(prodForm.nameBn.trim() ? { nameBn: prodForm.nameBn.trim().slice(0, 200) } : {}),
      description:
        prodForm.description.trim().slice(0, 3000) ||
        'Tailored garment from Rupkotha Fashion House.',
      category: prodForm.category,
      subcategory: prodForm.subcategory,
      regularPrice,
      ...(typeof discountPrice === 'number' && discountPrice > 0 && discountPrice < regularPrice
        ? { discountPrice }
        : {}),
      sku:
        prodForm.sku.trim().slice(0, 50) ||
        `RK-${Math.floor(1000 + Math.random() * 9000)}`,
      colors: colors.length ? colors : ['Standard'],
      sizes: sizes.length ? sizes : ['Free Size'],
      variantStock,
      fabric: prodForm.fabric.trim().slice(0, 150),
      material: prodForm.material.trim().slice(0, 150),
      careInstructions: prodForm.careInstructions.trim().slice(0, 500),
      images: parsedImages.length > 0 ? parsedImages : existingProduct?.images || [],
      isFeatured: prodForm.isFeatured,
      isNewArrival: existingProduct?.isNewArrival ?? true,
      isBestSeller: existingProduct?.isBestSeller ?? false,
      published: prodForm.published,
      createdAt: existingProduct?.createdAt || new Date().toISOString(),
    };

    const nextProducts = editingProductId
      ? products.map((p) => (p.id === id ? payload : p))
      : [payload, ...products];

    try {
      let synced = await postAdminSync({ action: 'upsert_product', product: payload });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase
          .from('products')
          .upsert(productToRow(payload), { onConflict: 'id' });
        if (error) throw new Error(error.message);
        synced = true;
      }
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      resetProdForm();
      onNotify(
        synced ? 'success' : 'info',
        synced
          ? editingProductId
            ? 'Product updated and synced to Supabase.'
            : 'Product added and synced to Supabase.'
          : editingProductId
          ? 'Product updated locally.'
          : 'Product added locally.'
      );
    } catch (error) {
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      resetProdForm();
      onNotify(
        'info',
        error instanceof Error
          ? `Saved locally. Cloud sync skipped: ${error.message}`
          : 'Saved locally.'
      );
    }
  };

  const handleEditProduct = (product: Product) => {
    const firstStock = Object.values(product.variantStock || {})[0];
    setEditingProductId(product.id);
    setStockModified(false);
    setProdForm({
      name: product.name,
      nameBn: product.nameBn || '',
      description: product.description,
      category: product.category,
      subcategory: product.subcategory,
      regularPrice: String(product.regularPrice),
      discountPrice: product.discountPrice ? String(product.discountPrice) : '',
      sku: product.sku,
      colorsText: product.colors.join(', '),
      sizesText: product.sizes.join(', '),
      defaultStock: String(typeof firstStock === 'number' ? firstStock : 10),
      fabric: product.fabric,
      material: product.material,
      careInstructions: product.careInstructions,
      imageUrl: product.images.join(', '),
      published: product.published,
      isFeatured: Boolean(product.isFeatured),
    });
    setActiveTab('products');
  };

  const handleTogglePublished = async (product: Product) => {
    const updated: Product = { ...product, published: !product.published };
    const nextProducts = products.map((p) => (p.id === product.id ? updated : p));
    try {
      let synced = await postAdminSync({ action: 'upsert_product', product: updated });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase
          .from('products')
          .upsert(productToRow(updated), { onConflict: 'id' });
        if (error) throw new Error(error.message);
        synced = true;
      }
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      onNotify(
        'info',
        synced
          ? updated.published
            ? 'Product published.'
            : 'Product moved to draft.'
          : updated.published
          ? 'Product published locally.'
          : 'Product moved to draft locally.'
      );
    } catch {
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      onNotify('info', updated.published ? 'Product published locally.' : 'Product moved to draft locally.');
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const nextProducts = products.filter((p) => p.id !== productId);
    try {
      let synced = await postAdminSync({ action: 'delete_product', id: productId });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase.from('products').delete().eq('id', productId);
        if (error) throw new Error(error.message);
        synced = true;
      }
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      onNotify('info', synced ? 'Product deleted.' : 'Product deleted locally.');
    } catch {
      setProducts(nextProducts);
      onPersistLocal('products', nextProducts);
      onNotify('info', 'Product deleted locally.');
    }
  };

  const handleUpdateOrder = async (
    order: Order,
    updates: {
      orderStatus?: OrderStatus;
      paymentStatus?: PaymentStatus;
      courier?: string;
      trackingNumber?: string;
    }
  ) => {
    const nowIso = new Date().toISOString();
    const nextOrderStatus = updates.orderStatus ?? order.orderStatus;
    const nextPaymentStatus = updates.paymentStatus ?? order.paymentStatus;
    const nextCourier = updates.courier !== undefined ? updates.courier.trim().slice(0, 80) : order.courier;
    const nextTracking =
      updates.trackingNumber !== undefined
        ? updates.trackingNumber.trim().slice(0, 80)
        : order.trackingNumber;

    const history =
      updates.orderStatus && updates.orderStatus !== order.orderStatus
        ? [
            ...order.statusHistory,
            {
              status: updates.orderStatus,
              timestamp: nowIso,
              note: nextCourier
                ? `Updated via admin (${nextCourier}${nextTracking ? ` · ${nextTracking}` : ''}).`
                : 'Updated by store administrator.',
            },
          ]
        : order.statusHistory;

    const updatedOrder: Order = {
      ...order,
      orderStatus: nextOrderStatus,
      paymentStatus: nextPaymentStatus,
      ...(nextCourier ? { courier: nextCourier } : {}),
      ...(nextTracking ? { trackingNumber: nextTracking } : {}),
      statusHistory: history,
    };

    const updatedTracking: OrderTracking = {
      id: order.id,
      orderStatus: nextOrderStatus,
      paymentStatus: nextPaymentStatus,
      ...(nextCourier ? { courier: nextCourier } : {}),
      ...(nextTracking ? { trackingNumber: nextTracking } : {}),
      itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
      total: order.total,
      updatedAt: nowIso,
      statusHistory: history,
    };

    try {
      let synced = await postAdminSync({
        action: 'update_order',
        order: updatedOrder,
        tracking: updatedTracking,
      });
      if (!synced && isCloudAdmin && supabase) {
        const { error: ordErr } = await supabase
          .from('orders')
          .update({
            order_status: nextOrderStatus,
            payment_status: nextPaymentStatus,
            courier: nextCourier || null,
            tracking_number: nextTracking || null,
            status_history: history,
          })
          .eq('id', order.id);
        if (ordErr) throw new Error(ordErr.message);
        await supabase.from('order_tracking').upsert(trackingToRow(updatedTracking), { onConflict: 'id' });
        synced = true;
      }
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
      onNotify(
        synced ? 'success' : 'info',
        synced ? `Order ${order.id} updated.` : `Order ${order.id} updated locally.`
      );
    } catch {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
      onNotify('info', `Order ${order.id} updated locally.`);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponForm.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const value = Number(couponForm.discountValue);
    if (code.length < 2 || !Number.isFinite(value) || value <= 0) {
      onNotify('error', 'Enter a valid coupon code and positive value.');
      return;
    }

    const id = `coup-${code.toLowerCase()}`;
    const newCoupon: Coupon = {
      id,
      code,
      discountType: couponForm.discountType,
      discountValue: value,
      minOrderValue: Math.max(0, Number(couponForm.minOrderValue) || 0),
      expiryDate: couponForm.expiryDate || '2027-12-31',
      usageLimit: Math.max(1, Number(couponForm.usageLimit) || 100),
      usedCount: 0,
      active: true,
    };

    const nextCoupons = [newCoupon, ...coupons.filter((c) => c.id !== id)];
    try {
      let synced = await postAdminSync({ action: 'upsert_coupon', coupon: newCoupon });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase
          .from('coupons')
          .upsert(couponToRow(newCoupon), { onConflict: 'id' });
        if (error) throw new Error(error.message);
        synced = true;
      }
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      setCouponForm({
        code: '',
        discountType: 'percentage',
        discountValue: '',
        minOrderValue: '0',
        expiryDate: '2027-12-31',
        usageLimit: '100',
      });
      onNotify(
        synced ? 'success' : 'info',
        synced ? `Coupon ${code} created.` : `Coupon ${code} saved locally.`
      );
    } catch {
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      setCouponForm({
        code: '',
        discountType: 'percentage',
        discountValue: '',
        minOrderValue: '0',
        expiryDate: '2027-12-31',
        usageLimit: '100',
      });
      onNotify('info', `Coupon ${code} saved locally.`);
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    const updated: Coupon = { ...coupon, active: !coupon.active };
    const nextCoupons = coupons.map((c) => (c.id === coupon.id ? updated : c));
    try {
      let synced = await postAdminSync({ action: 'upsert_coupon', coupon: updated });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase
          .from('coupons')
          .upsert(couponToRow(updated), { onConflict: 'id' });
        if (error) throw new Error(error.message);
        synced = true;
      }
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      onNotify(
        'info',
        synced
          ? `${coupon.code} ${updated.active ? 'activated' : 'paused'}.`
          : `${coupon.code} ${updated.active ? 'activated' : 'paused'} locally.`
      );
    } catch {
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      onNotify('info', `${coupon.code} ${updated.active ? 'activated' : 'paused'} locally.`);
    }
  };

  const handleDeleteCoupon = async (couponId: string) => {
    const nextCoupons = coupons.filter((c) => c.id !== couponId);
    try {
      let synced = await postAdminSync({ action: 'delete_coupon', id: couponId });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase.from('coupons').delete().eq('id', couponId);
        if (error) throw new Error(error.message);
        synced = true;
      }
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      onNotify('info', synced ? 'Coupon removed.' : 'Coupon removed locally.');
    } catch {
      setCoupons(nextCoupons);
      onPersistLocal('coupons', nextCoupons);
      onNotify('info', 'Coupon removed locally.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let synced = await postAdminSync({ action: 'save_settings', settings: settingsDraft });
      if (!synced && isCloudAdmin && supabase) {
        const { error } = await supabase
          .from('settings')
          .upsert(settingsToRow(settingsDraft), { onConflict: 'id' });
        if (error) throw new Error(error.message);
        synced = true;
      }
      setSettings(settingsDraft);
      onPersistLocal('settings', settingsDraft);
      onNotify(
        'success',
        synced
          ? 'Storefront settings saved to Supabase.'
          : 'Storefront settings saved locally.'
      );
    } catch {
      setSettings(settingsDraft);
      onPersistLocal('settings', settingsDraft);
      onNotify('info', 'Storefront settings saved locally.');
    }
  };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: t.tabOverview },
    { id: 'products', label: t.tabProducts },
    { id: 'orders', label: t.tabOrders },
    { id: 'coupons', label: t.tabCoupons },
    { id: 'settings', label: t.tabSettings },
  ];

  const availableSubcategories =
    prodForm.category === 'women' ? WOMEN_SUBCATEGORIES : BABY_SUBCATEGORIES;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 lg:py-14 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E6E3DD]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413]">
            {t.adminTitle}
          </h1>
          <p className="text-sm text-[#66635D] mt-1">{t.adminSubtitle}</p>
          <p className="text-xs text-[#66635D] mt-2">
            {t.adminSignedInAs}{' '}
            <span className="font-mono font-medium text-[#141413]">{adminSession.username}</span>
            {' · '}
            {cloudSyncReady ? t.adminCloudModeNote : t.adminLocalModeNote}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={refreshingData}
            onClick={() => loadAdminSnapshot(true)}
            className="h-9 px-3.5 border border-[#E6E3DD] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingData ? 'animate-spin' : ''}`} />
            {t.refreshStatus}
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleSeedCatalog}
            className="h-9 px-4 border border-[#E6E3DD] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] disabled:opacity-50"
          >
            {syncing ? t.loading : t.seedCatalog}
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
          >
            {t.storefront}
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="h-9 px-3.5 border border-[#E6E3DD] bg-white text-xs font-medium text-[#7C1D28] hover:border-[#7C1D28] inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.adminLogOut}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F4F2EE] overflow-x-auto w-fit max-w-full">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-[#66635D] hover:text-[#141413]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums">
            <div className="bg-white border border-[#E6E3DD] p-6">
              <p className="text-xs text-[#66635D]">{t.totalRevenue}</p>
              <p className="font-serif text-3xl text-[#141413] mt-2">{formatBDT(totalRevenue)}</p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-6">
              <p className="text-xs text-[#66635D]">{t.totalOrders}</p>
              <p className="font-serif text-3xl text-[#141413] mt-2">{orders.length}</p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-6">
              <p className="text-xs text-[#66635D]">{t.totalProducts}</p>
              <p className="font-serif text-3xl text-[#141413] mt-2">{products.length}</p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-6">
              <p className="text-xs text-[#66635D]">{t.lowStock}</p>
              <p className="font-serif text-3xl text-[#7C1D28] mt-2">{lowStockCount}</p>
            </div>
          </div>

          <div className="bg-white border border-[#E6E3DD]">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#141413]">Recent Orders</h2>
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="text-xs text-[#66635D] hover:text-[#141413]"
              >
                {t.viewAll}
              </button>
            </div>
            {orders.length === 0 ? (
              <p className="p-8 text-sm text-[#66635D]">No orders recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E6E3DD] text-xs text-[#66635D]">
                      <th className="px-6 py-3 font-medium">Order</th>
                      <th className="px-6 py-3 font-medium">Customer</th>
                      <th className="px-6 py-3 font-medium">Payment</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE7]">
                    {orders.slice(0, 6).map((o) => (
                      <tr key={o.id}>
                        <td className="px-6 py-3.5 font-mono text-xs font-medium">{o.id}</td>
                        <td className="px-6 py-3.5">{o.customerName}</td>
                        <td className="px-6 py-3.5 text-xs text-[#66635D]">
                          {o.paymentMethod} · {o.paymentStatus}
                        </td>
                        <td className="px-6 py-3.5 text-xs">{getStatusLabel(o.orderStatus, lang)}</td>
                        <td className="px-6 py-3.5 text-right font-medium">{formatBDT(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Products CRUD */}
      {activeTab === 'products' && (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-[#E6E3DD] p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#E6E3DD] pb-4">
              <h2 className="font-serif text-xl font-normal text-[#141413]">
                {editingProductId ? t.editProduct : t.addProduct}
              </h2>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetProdForm}
                  className="text-xs text-[#66635D] hover:text-[#141413]"
                >
                  {t.cancel}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <input
                type="text"
                required
                placeholder="Name (English)"
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
              <input
                type="text"
                placeholder="Name (Bangla, optional)"
                value={prodForm.nameBn}
                onChange={(e) => setProdForm({ ...prodForm, nameBn: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
              <input
                type="text"
                placeholder="SKU (e.g. RK-SR-010)"
                value={prodForm.sku}
                onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm font-mono"
              />
              <select
                value={prodForm.category}
                onChange={(e) => {
                  const cat = e.target.value as 'women' | 'baby';
                  setProdForm({
                    ...prodForm,
                    category: cat,
                    subcategory:
                      cat === 'women' ? WOMEN_SUBCATEGORIES[0] : BABY_SUBCATEGORIES[0],
                  });
                }}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              >
                <option value="women">Women</option>
                <option value="baby">Baby</option>
              </select>
              <select
                value={prodForm.subcategory}
                onChange={(e) => setProdForm({ ...prodForm, subcategory: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              >
                {availableSubcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {getSubcategoryLabel(sub, lang)}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Price (৳)"
                  value={prodForm.regularPrice}
                  onChange={(e) => setProdForm({ ...prodForm, regularPrice: e.target.value })}
                  className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Sale (৳)"
                  value={prodForm.discountPrice}
                  onChange={(e) => setProdForm({ ...prodForm, discountPrice: e.target.value })}
                  className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm tabular-nums"
                />
              </div>
              <input
                type="text"
                placeholder="Colors (comma-separated)"
                value={prodForm.colorsText}
                onChange={(e) => setProdForm({ ...prodForm, colorsText: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
              <input
                type="text"
                placeholder="Sizes (comma-separated)"
                value={prodForm.sizesText}
                onChange={(e) => setProdForm({ ...prodForm, sizesText: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
              <input
                type="number"
                min={0}
                placeholder="Stock per variant"
                value={prodForm.defaultStock}
                onChange={(e) => {
                  setStockModified(true);
                  setProdForm({ ...prodForm, defaultStock: e.target.value });
                }}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm tabular-nums"
              />
              <input
                type="text"
                placeholder="Fabric"
                value={prodForm.fabric}
                onChange={(e) => setProdForm({ ...prodForm, fabric: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
              <input
                type="text"
                placeholder="Image URL (/src/assets/... or https://)"
                value={prodForm.imageUrl}
                onChange={(e) => setProdForm({ ...prodForm, imageUrl: e.target.value })}
                className="h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm lg:col-span-2"
              />
            </div>

            <textarea
              rows={2}
              placeholder="Product description"
              value={prodForm.description}
              onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
              className="w-full p-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
            />

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-6 text-xs text-[#141413]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodForm.published}
                    onChange={(e) => setProdForm({ ...prodForm, published: e.target.checked })}
                    className="accent-[#141413]"
                  />
                  {t.publishStatus}
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodForm.isFeatured}
                    onChange={(e) => setProdForm({ ...prodForm, isFeatured: e.target.checked })}
                    className="accent-[#141413]"
                  />
                  Featured
                </label>
              </div>
              <button
                type="submit"
                className="h-10 px-6 bg-[#141413] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#2A2927]"
              >
                <Plus className="w-3.5 h-3.5" />
                {editingProductId ? t.save : t.addProduct}
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] text-xs text-[#66635D] bg-[#FAFAF8]">
                  <th className="px-5 py-3 font-medium">Piece</th>
                  <th className="px-5 py-3 font-medium">SKU</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <SafeImage
                          src={p.images[0]}
                          alt={p.name}
                          className="w-10 h-12 object-cover bg-[#F4F2EE] border border-[#E6E3DD] shrink-0"
                        />
                        <div>
                          <p className="font-medium text-[#141413]">{p.name}</p>
                          <p className="text-xs text-[#66635D]">
                            {p.category} · {getSubcategoryLabel(p.subcategory, lang)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#66635D]">{p.sku}</td>
                    <td className="px-5 py-3.5 font-medium">
                      {formatBDT(p.discountPrice ?? p.regularPrice)}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleTogglePublished(p)}
                        className="text-xs underline underline-offset-4 text-[#141413]"
                      >
                        {p.published ? t.publishStatus : t.draftStatus}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditProduct(p)}
                        aria-label={t.edit}
                        className="p-2 text-[#66635D] hover:text-[#141413]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        aria-label={t.delete}
                        className="p-2 text-[#66635D] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Orders Management */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              placeholder="Search order ID, name, or phone..."
              value={orderSearch}
              onChange={(e) => setOrderSearch(e.target.value)}
              className="flex-1 h-10 px-3.5 bg-white border border-[#E6E3DD] text-sm"
            />
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value as 'all' | OrderStatus)}
              className="h-10 px-3 bg-white border border-[#E6E3DD] text-xs"
            >
              <option value="all">All Statuses</option>
              {ALL_ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {getStatusLabel(s, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-[#E6E3DD] divide-y divide-[#E6E3DD]">
            {filteredOrders.length === 0 ? (
              <p className="p-8 text-sm text-[#66635D]">No matching orders found.</p>
            ) : (
              filteredOrders.map((order) => {
                const draft = courierDrafts[order.id] ?? {
                  courier: order.courier || '',
                  trackingNumber: order.trackingNumber || '',
                };
                return (
                  <div key={order.id} className="p-6 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-mono font-medium text-[#141413]">{order.id}</span>
                          <span className="text-[#9E9B94]">·</span>
                          <span className="font-medium text-[#141413]">{order.customerName}</span>
                          <span className="text-[#9E9B94]">·</span>
                          <span className="text-[#66635D] tabular-nums">{order.phone}</span>
                        </div>
                        <p className="text-xs text-[#66635D]">
                          {order.address}, {order.district} · {order.paymentMethod}
                          {order.paymentMethod === 'COD' && order.advancePaid
                            ? ` (৳${order.advancePaid} advance via ${order.advanceMethod || 'bKash'})`
                            : ''}
                          {order.paymentTrxId ? ` · TrxID: ${order.paymentTrxId}` : ''} ·{' '}
                          <strong className="text-[#141413] tabular-nums">
                            {formatBDT(order.total)}
                          </strong>
                          {order.paymentMethod === 'COD' && typeof order.dueOnDelivery === 'number'
                            ? ` (COD due: ${formatBDT(order.dueOnDelivery)})`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={order.orderStatus}
                          onChange={(e) =>
                            handleUpdateOrder(order, {
                              orderStatus: e.target.value as OrderStatus,
                            })
                          }
                          className="h-9 px-2.5 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
                        >
                          {ALL_ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {getStatusLabel(s, lang)}
                            </option>
                          ))}
                        </select>

                        <select
                          value={order.paymentStatus}
                          onChange={(e) =>
                            handleUpdateOrder(order, {
                              paymentStatus: e.target.value as PaymentStatus,
                            })
                          }
                          className="h-9 px-2.5 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Verified">Verified</option>
                          <option value="Failed">Failed</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => onViewInvoice(order)}
                          className="h-9 px-3 border border-[#E6E3DD] text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#141413]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {t.viewInvoice}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        placeholder="Courier (e.g. Pathao, Steadfast)"
                        value={draft.courier}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, courier: e.target.value },
                          }))
                        }
                        className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs sm:w-56"
                      />
                      <input
                        type="text"
                        placeholder="Tracking reference"
                        value={draft.trackingNumber}
                        onChange={(e) =>
                          setCourierDrafts((prev) => ({
                            ...prev,
                            [order.id]: { ...draft, trackingNumber: e.target.value },
                          }))
                        }
                        className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs font-mono sm:w-56"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateOrder(order, {
                            courier: draft.courier,
                            trackingNumber: draft.trackingNumber,
                          })
                        }
                        className="h-9 px-4 border border-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors"
                      >
                        Save Courier
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Coupons Management */}
      {activeTab === 'coupons' && (
        <div className="space-y-8">
          <form
            onSubmit={handleCreateCoupon}
            className="bg-white border border-[#E6E3DD] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="space-y-1">
              <label className="block text-xs text-[#66635D]">Code</label>
              <input
                type="text"
                required
                placeholder="WELCOME15"
                value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value })}
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs font-mono uppercase"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[#66635D]">Type</label>
              <select
                value={couponForm.discountType}
                onChange={(e) =>
                  setCouponForm({
                    ...couponForm,
                    discountType: e.target.value as 'percentage' | 'fixed',
                  })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed (৳)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[#66635D]">Value</label>
              <input
                type="number"
                required
                min={1}
                placeholder="10"
                value={couponForm.discountValue}
                onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[#66635D]">Min Order (৳)</label>
              <input
                type="number"
                min={0}
                value={couponForm.minOrderValue}
                onChange={(e) => setCouponForm({ ...couponForm, minOrderValue: e.target.value })}
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs text-[#66635D]">Expiry</label>
              <input
                type="date"
                value={couponForm.expiryDate}
                onChange={(e) => setCouponForm({ ...couponForm, expiryDate: e.target.value })}
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
            >
              {t.addCoupon}
            </button>
          </form>

          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] text-xs text-[#66635D] bg-[#FAFAF8]">
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">Discount</th>
                  <th className="px-5 py-3 font-medium">Min Order</th>
                  <th className="px-5 py-3 font-medium">Usage</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3.5 font-mono text-xs font-medium">{c.code}</td>
                    <td className="px-5 py-3.5">
                      {c.discountType === 'percentage'
                        ? `${c.discountValue}%`
                        : formatBDT(c.discountValue)}
                    </td>
                    <td className="px-5 py-3.5">{formatBDT(c.minOrderValue)}</td>
                    <td className="px-5 py-3.5 text-xs text-[#66635D]">
                      {c.usedCount} / {c.usageLimit}
                    </td>
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(c)}
                        className="text-xs underline underline-offset-4"
                      >
                        {c.active ? 'Active' : 'Paused'}
                      </button>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        aria-label={t.delete}
                        className="p-2 text-[#66635D] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Store Settings */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-[#E6E3DD] p-6 sm:p-8 max-w-3xl space-y-5"
        >
          <h2 className="font-serif text-xl font-normal text-[#141413] pb-4 border-b border-[#E6E3DD]">
            Storefront Content &amp; Delivery Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Hero Title (EN)</label>
              <input
                type="text"
                value={settingsDraft.heroTitle}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, heroTitle: e.target.value })}
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Hero Title (BN)</label>
              <input
                type="text"
                value={settingsDraft.heroTitleBn || ''}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, heroTitleBn: e.target.value })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#141413]">Hero Subtitle (EN)</label>
            <textarea
              rows={2}
              value={settingsDraft.heroSubtitle}
              onChange={(e) =>
                setSettingsDraft({ ...settingsDraft, heroSubtitle: e.target.value })
              }
              className="w-full p-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#141413]">About Us (EN)</label>
            <textarea
              rows={3}
              value={settingsDraft.aboutUs}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, aboutUs: e.target.value })}
              className="w-full p-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Dhaka Delivery (৳)</label>
              <input
                type="number"
                min={0}
                value={settingsDraft.dhakaDeliveryFee}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    dhakaDeliveryFee: Number(e.target.value) || 0,
                  })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Outside Dhaka (৳)</label>
              <input
                type="number"
                min={0}
                value={settingsDraft.outsideDhakaDeliveryFee}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    outsideDhakaDeliveryFee: Number(e.target.value) || 0,
                  })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Free Threshold (৳)</label>
              <input
                type="number"
                min={0}
                value={settingsDraft.freeDeliveryThreshold}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    freeDeliveryThreshold: Number(e.target.value) || 0,
                  })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">
                bKash / Nagad Personal Number
              </label>
              <input
                type="text"
                value={settingsDraft.merchantPhone}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, merchantPhone: e.target.value })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">Support Email</label>
              <input
                type="email"
                value={settingsDraft.supportEmail}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })
                }
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="h-11 px-7 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
          >
            {t.saveSettings}
          </button>
        </form>
      )}
    </div>
  );
}
