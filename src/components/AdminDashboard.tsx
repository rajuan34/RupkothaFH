import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  FileText,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AbandonedCheckout,
  AbandonedStatus,
  AdminPermission,
  AuthUser,
  Banner,
  Coupon,
  CourierProvider,
  CourierShipment,
  ExpenseEntry,
  IncomeEntry,
  IntegrationStatus,
  InventoryMovement,
  Language,
  ManagedCategory,
  Order,
  OrderStatus,
  OrderTracking,
  Product,
  SearchLogEntry,
  StaffRole,
  StaffUserPublic,
  TrashedOrder,
  UrlRedirect,
  WebsiteSettings,
} from '../types';
import { TranslationSet } from '../utils/translations';
import {
  couponToRow,
  isAdminUser,
  productToRow,
  rowToCoupon,
  rowToProduct,
  rowToSettings,
  settingsToRow,
  supabase,
  trackingToRow,
} from '../lib/supabase';
import { AdminLoginView, AdminSession } from './AdminLoginView';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminAbandonedTab } from './admin/AdminAbandonedTab';
import { AdminCustomersTab } from './admin/AdminCustomersTab';
import { AdminCategoriesTab } from './admin/AdminCategoriesTab';
import { AdminBannersTab } from './admin/AdminBannersTab';
import { AdminCouponsTab } from './admin/AdminCouponsTab';
import { AdminFinanceTab } from './admin/AdminFinanceTab';
import { AdminCouriersTab } from './admin/AdminCouriersTab';
import { AdminSearchAnalyticsTab } from './admin/AdminSearchAnalyticsTab';
import { AdminCmsTab } from './admin/AdminCmsTab';
import { AdminRedirectsTab } from './admin/AdminRedirectsTab';
import { AdminStaffTab } from './admin/AdminStaffTab';
import { AdminSettingsTab } from './admin/AdminSettingsTab';
import { AdminReviewsTab } from './admin/AdminReviewsTab';
import { ShippingLabelModal } from './ShippingLabelModal';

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
  onStorefrontMetaChanged?: () => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'abandoned'
  | 'customers'
  | 'products'
  | 'categories'
  | 'banners'
  | 'reviews'
  | 'coupons'
  | 'couriers'
  | 'finance'
  | 'search'
  | 'cms'
  | 'redirects'
  | 'staff'
  | 'settings';

interface StoreSnapshotResponse {
  products?: Product[];
  orders?: Order[];
  trashedOrders?: TrashedOrder[];
  coupons?: Coupon[];
  settings?: Partial<WebsiteSettings> | null;
  categories?: ManagedCategory[];
  banners?: Banner[];
  abandonedCheckouts?: AbandonedCheckout[];
  expenses?: ExpenseEntry[];
  incomeEntries?: IncomeEntry[];
  searchLogs?: SearchLogEntry[];
  redirects?: UrlRedirect[];
  shipments?: CourierShipment[];
  inventoryMovements?: InventoryMovement[];
  staffUsers?: StaffUserPublic[];
  integrationStatus?: IntegrationStatus | null;
}

interface NavItem {
  id: AdminTab;
  label: string;
  group: string;
  permission: AdminPermission;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Dashboard', group: 'Main', permission: 'dashboard.view', icon: LayoutDashboard },
  { id: 'orders', label: 'Orders', group: 'Sales', permission: 'orders.manage', icon: ShoppingBag },
  { id: 'abandoned', label: 'Abandoned', group: 'Sales', permission: 'abandoned.manage', icon: ShoppingCart },
  { id: 'customers', label: 'Customers', group: 'Sales', permission: 'customers.view', icon: Users },
  { id: 'couriers', label: 'Couriers', group: 'Sales', permission: 'couriers.manage', icon: Truck },
  { id: 'products', label: 'Products & Stock', group: 'Catalog', permission: 'products.manage', icon: Package },
  { id: 'categories', label: 'Categories', group: 'Catalog', permission: 'categories.manage', icon: FolderTree },
  { id: 'banners', label: 'Banners', group: 'Catalog', permission: 'banners.manage', icon: ImageIcon },
  { id: 'reviews', label: 'Reviews', group: 'Catalog', permission: 'products.manage', icon: MessageSquare },
  { id: 'coupons', label: 'Coupons', group: 'Catalog', permission: 'coupons.manage', icon: Tag },
  { id: 'finance', label: 'Profit & Loss', group: 'Growth', permission: 'finance.view', icon: BarChart3 },
  { id: 'search', label: 'Search Insights', group: 'Growth', permission: 'analytics.view', icon: Search },
  { id: 'cms', label: 'Website CMS', group: 'Store', permission: 'cms.manage', icon: FileText },
  { id: 'redirects', label: 'URL Redirects', group: 'Store', permission: 'redirects.manage', icon: ArrowRightLeft },
  { id: 'staff', label: 'Staff & Roles', group: 'System', permission: 'staff.manage', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', group: 'System', permission: 'settings.manage', icon: Settings },
];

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
  onStorefrontMetaChanged,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [refreshingData, setRefreshingData] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Extended management collections
  const [categories, setCategories] = useState<ManagedCategory[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [trashedOrders, setTrashedOrders] = useState<TrashedOrder[]>([]);
  const [abandonedCheckouts, setAbandonedCheckouts] = useState<AbandonedCheckout[]>([]);
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [incomeEntries, setIncomeEntries] = useState<IncomeEntry[]>([]);
  const [searchLogs, setSearchLogs] = useState<SearchLogEntry[]>([]);
  const [redirects, setRedirects] = useState<UrlRedirect[]>([]);
  const [shipments, setShipments] = useState<CourierShipment[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [staffUsers, setStaffUsers] = useState<StaffUserPublic[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);

  // Cross-tab modals / jumps
  const [labelOrder, setLabelOrder] = useState<Order | null>(null);
  const [externalOrder, setExternalOrder] = useState<Order | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    body: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const isCloudAdmin = Boolean(user && isAdminUser(user));

  const hasPermission = useCallback(
    (perm: AdminPermission): boolean => {
      if (!adminSession) return false;
      const role = adminSession.role || 'super_admin';
      if (role === 'super_admin') return true;
      const perms = adminSession.permissions || [];
      return perms.includes(perm);
    },
    [adminSession]
  );

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => hasPermission(item.permission)),
    [hasPermission]
  );

  useEffect(() => {
    if (adminSession && visibleNav.length > 0 && !visibleNav.some((n) => n.id === activeTab)) {
      setActiveTab(visibleNav[0].id);
    }
  }, [adminSession, visibleNav, activeTab]);

  const buildAdminHeaders = useCallback(
    (withJson = false): HeadersInit => {
      const headers: Record<string, string> = {};
      if (withJson) headers['Content-Type'] = 'application/json';
      if (adminSession?.token) headers.Authorization = `Bearer ${adminSession.token}`;
      return headers;
    },
    [adminSession]
  );

  const applySnapshot = useCallback(
    (data: StoreSnapshotResponse) => {
      if (Array.isArray(data.products)) {
        setProducts(data.products);
        onPersistLocal('products', data.products);
      }
      if (Array.isArray(data.orders)) setOrders(data.orders);
      if (Array.isArray(data.trashedOrders)) setTrashedOrders(data.trashedOrders);
      if (Array.isArray(data.coupons)) {
        setCoupons(data.coupons);
        onPersistLocal('coupons', data.coupons);
      }
      if (data.settings) {
        setSettings((prev) => {
          const next = { ...prev, ...data.settings };
          onPersistLocal('settings', next);
          return next;
        });
      }
      if (Array.isArray(data.categories)) setCategories(data.categories);
      if (Array.isArray(data.banners)) setBanners(data.banners);
      if (Array.isArray(data.abandonedCheckouts)) setAbandonedCheckouts(data.abandonedCheckouts);
      if (Array.isArray(data.expenses)) setExpenses(data.expenses);
      if (Array.isArray(data.incomeEntries)) setIncomeEntries(data.incomeEntries);
      if (Array.isArray(data.searchLogs)) setSearchLogs(data.searchLogs);
      if (Array.isArray(data.redirects)) setRedirects(data.redirects);
      if (Array.isArray(data.shipments)) setShipments(data.shipments);
      if (Array.isArray(data.inventoryMovements)) setInventoryMovements(data.inventoryMovements);
      if (Array.isArray(data.staffUsers)) setStaffUsers(data.staffUsers);
      if (data.integrationStatus) setIntegrationStatus(data.integrationStatus);
    },
    [setProducts, setOrders, setCoupons, setSettings, onPersistLocal]
  );

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!adminSession) return;
      if (!silent) setRefreshingData(true);
      try {
        const res = await fetch('/api/admin/store', {
          method: 'GET',
          credentials: 'same-origin',
          headers: buildAdminHeaders(false),
        });
        if (res.status === 401) {
          onSessionExpired();
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as StoreSnapshotResponse;
          applySnapshot(data);
        } else if (!silent) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          onNotify('error', errBody.error || 'Could not load dashboard data.');
        }
      } catch {
        if (!silent) onNotify('error', 'Network error while refreshing dashboard.');
      } finally {
        if (!silent) setRefreshingData(false);
      }
    },
    [adminSession, buildAdminHeaders, applySnapshot, onSessionExpired, onNotify]
  );

  useEffect(() => {
    if (adminSession) {
      void loadSnapshot(true);
    }
  }, [adminSession, loadSnapshot]);

  const postAdminSyncRaw = useCallback(
    async (payload: Record<string, unknown>): Promise<Record<string, unknown>> => {
      if (!adminSession) return { synced: false };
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
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const missing = Array.isArray(data.missingVars) && data.missingVars.length > 0
          ? ` (Missing env: ${(data.missingVars as string[]).join(', ')})`
          : '';
        throw new Error(String(data.error || `Request failed (${res.status})`) + missing);
      }
      return data;
    },
    [adminSession, buildAdminHeaders, onSessionExpired]
  );

  // Wait for cookie session check before showing login gate
  if (adminAuthChecking) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4">
        <p className="text-sm text-[#66635D]">{t.loading}</p>
      </div>
    );
  }

  if (!adminSession) {
    return (
      <AdminLoginView
        t={t}
        onAuthenticated={onAdminLogin}
        onBackToStore={onBackToStore}
      />
    );
  }

  // Non-destructive Sync Default Catalog (preserves admin edits & deletions)
  const handleSyncDefaultCatalog = async () => {
    setSyncing(true);
    try {
      let synced = false;
      let nextProducts = products;
      let nextCoupons = coupons;
      let nextSettings = settings;

      const serverResult = (await postAdminSyncRaw({
        action: 'sync_catalog',
        products,
        coupons,
        settings,
      })) as {
        synced?: boolean;
        products?: Product[] | null;
        coupons?: Coupon[] | null;
        settings?: Partial<WebsiteSettings> | null;
      };

      if (serverResult.synced) {
        synced = true;
        if (Array.isArray(serverResult.products)) nextProducts = serverResult.products;
        if (Array.isArray(serverResult.coupons)) nextCoupons = serverResult.coupons;
        if (serverResult.settings) nextSettings = { ...settings, ...serverResult.settings };
      } else if (isCloudAdmin && supabase) {
        if (products.length > 0) {
          const { error } = await supabase
            .from('products')
            .upsert(products.map(productToRow), { onConflict: 'id' });
          if (error) throw new Error(error.message);
        }
        const keepProdIds = new Set(products.map((p) => p.id));
        const { data: existingProds } = await supabase.from('products').select('id');
        if (Array.isArray(existingProds)) {
          const removedIds = existingProds
            .map((r) => String((r as Record<string, unknown>).id))
            .filter((id) => !keepProdIds.has(id));
          if (removedIds.length > 0) {
            await supabase.from('products').delete().in('id', removedIds);
          }
        }
        if (coupons.length > 0) {
          await supabase.from('coupons').upsert(coupons.map(couponToRow), { onConflict: 'id' });
        }
        const keepCoupIds = new Set(coupons.map((c) => c.id));
        const { data: existingCoups } = await supabase.from('coupons').select('id');
        if (Array.isArray(existingCoups)) {
          const removedCoupIds = existingCoups
            .map((r) => String((r as Record<string, unknown>).id))
            .filter((id) => !keepCoupIds.has(id));
          if (removedCoupIds.length > 0) {
            await supabase.from('coupons').delete().in('id', removedCoupIds);
          }
        }
        await supabase.from('settings').upsert(settingsToRow(settings), { onConflict: 'id' });
        const [freshProds, freshCoups, freshSet] = await Promise.all([
          supabase.from('products').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('coupons').select('*').limit(100),
          supabase.from('settings').select('*').eq('id', 'main').maybeSingle(),
        ]);
        if (!freshProds.error && Array.isArray(freshProds.data)) {
          nextProducts = freshProds.data.map((r) => rowToProduct(r as Record<string, unknown>));
        }
        if (!freshCoups.error && Array.isArray(freshCoups.data)) {
          nextCoupons = freshCoups.data.map((r) => rowToCoupon(r as Record<string, unknown>));
        }
        if (!freshSet.error && freshSet.data) {
          nextSettings = { ...settings, ...rowToSettings(freshSet.data as Record<string, unknown>) };
        }
        synced = true;
      }

      if (synced) {
        setProducts(nextProducts);
        setCoupons(nextCoupons);
        setSettings(nextSettings);
        onPersistLocal('products', nextProducts);
        onPersistLocal('coupons', nextCoupons);
        onPersistLocal('settings', nextSettings);
        onNotify('success', 'Catalog synced to database while preserving all your edits & deletions.');
      } else {
        onNotify('error', 'Database sync is not configured.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  // Action handlers
  const handleSaveProduct = async (product: Product, isNew: boolean) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_product', product });
      setProducts((prev) => {
        const next = isNew
          ? [product, ...prev]
          : prev.map((p) => (p.id === product.id ? product : p));
        onPersistLocal('products', next);
        return next;
      });
      onNotify('success', isNew ? 'Product created.' : 'Product updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save product.');
      throw err;
    }
  };

  const handleDeleteProduct = (product: Product) => {
    setConfirmState({
      title: 'Delete Product',
      body: `Remove "${product.name}" permanently from the catalog?`,
      onConfirm: async () => {
        await postAdminSyncRaw({ action: 'delete_product', id: product.id });
        setProducts((prev) => {
          const next = prev.filter((p) => p.id !== product.id);
          onPersistLocal('products', next);
          return next;
        });
        onNotify('success', 'Product deleted.');
      },
    });
  };

  const handleAdjustStock = async (
    productId: string,
    variantKey: string,
    delta: number,
    reason: string
  ) => {
    try {
      await postAdminSyncRaw({ action: 'adjust_stock', productId, variantKey, delta, reason });
      await loadSnapshot(true);
      onNotify('success', `Stock adjusted (${delta > 0 ? `+${delta}` : delta}) for ${variantKey}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to adjust stock.');
      throw err;
    }
  };

  const handleUpdateOrder = async (
    order: Order,
    updates: Partial<
      Pick<
        Order,
        | 'orderStatus'
        | 'paymentStatus'
        | 'courier'
        | 'trackingNumber'
        | 'internalNotes'
        | 'customerName'
        | 'phone'
        | 'district'
        | 'address'
        | 'courierCost'
        | 'refundAmount'
        | 'discount'
        | 'deliveryFee'
        | 'total'
      >
    >
  ) => {
    try {
      const nowIso = new Date().toISOString();
      const nextStatus = updates.orderStatus ?? order.orderStatus;
      const nextPayStatus = updates.paymentStatus ?? order.paymentStatus;
      const changed =
        nextStatus !== order.orderStatus ||
        nextPayStatus !== order.paymentStatus ||
        (updates.trackingNumber && updates.trackingNumber !== order.trackingNumber);
      const historyEntry = changed
        ? {
            status: nextStatus,
            timestamp: nowIso,
            note: `Updated by ${adminSession.username} (Payment: ${nextPayStatus})`,
            actor: adminSession.username,
          }
        : null;
      const nextDiscount =
        typeof updates.discount === 'number' ? Math.max(0, updates.discount) : order.discount;
      const nextDeliveryFee =
        typeof updates.deliveryFee === 'number' ? Math.max(0, updates.deliveryFee) : order.deliveryFee;
      const nextTotal =
        typeof updates.discount === 'number' || typeof updates.deliveryFee === 'number'
          ? Math.max(0, order.subtotal - nextDiscount + nextDeliveryFee)
          : order.total;
      const nextDueOnDelivery =
        order.paymentMethod === 'COD'
          ? Math.max(0, nextTotal - Math.max(0, order.advancePaid || 0))
          : order.dueOnDelivery;

      const updatedOrder: Order = {
        ...order,
        ...updates,
        discount: nextDiscount,
        deliveryFee: nextDeliveryFee,
        total: nextTotal,
        dueOnDelivery: nextDueOnDelivery,
        orderStatus: nextStatus,
        paymentStatus: nextPayStatus,
        updatedAt: nowIso,
        statusHistory: historyEntry ? [...(order.statusHistory || []), historyEntry] : order.statusHistory,
      };
      const tracking: OrderTracking = {
        id: updatedOrder.id,
        orderStatus: updatedOrder.orderStatus,
        paymentStatus: updatedOrder.paymentStatus,
        courier: updatedOrder.courier,
        trackingNumber: updatedOrder.trackingNumber,
        itemCount: updatedOrder.items.reduce((s, i) => s + i.quantity, 0),
        total: updatedOrder.total,
        updatedAt: nowIso,
        statusHistory: updatedOrder.statusHistory,
      };

      await postAdminSyncRaw({ action: 'update_order', order: updatedOrder, tracking });
      if (isCloudAdmin && supabase) {
        await supabase.from('order_tracking').upsert(trackingToRow(tracking), { onConflict: 'id' });
      }
      setOrders((prev) => prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)));
      if (nextStatus !== order.orderStatus && (nextStatus === 'Cancelled' || nextStatus === 'Returned')) {
        await loadSnapshot(true);
      }
      onNotify('success', `Order ${updatedOrder.id} updated.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update order.');
      throw err;
    }
  };

  const handleRequestCancelOrder = (order: Order) => {
    setConfirmState({
      title: `Cancel Order ${order.id}`,
      body: `Mark order ${order.id} as Cancelled? Stock will be restored automatically if deducted.`,
      onConfirm: async () => {
        await handleUpdateOrder(order, { orderStatus: 'Cancelled' });
      },
    });
  };

  const handleBulkUpdateOrderStatus = async (ids: string[], status: OrderStatus) => {
    try {
      const res = await postAdminSyncRaw({
        action: 'bulk_update_order_status',
        ids,
        orderStatus: status,
      });
      await loadSnapshot(true);
      onNotify(
        'success',
        `Updated ${Number(res.updatedCount ?? ids.length)} order(s) to ${status}.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Bulk order update failed.');
      throw err;
    }
  };

  const handleTrashOrder = (order: Order) => {
    setConfirmState({
      title: `Move Order ${order.id} to Trash`,
      body: `Move order ${order.id} (${order.customerName}) to Trash? Stock will be restored if deducted, and you can restore it later from Trash.`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'trash_order', id: order.id });
          await loadSnapshot(true);
          onNotify('success', `Order ${order.id} moved to Trash.`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not move order to Trash.');
        }
      },
    });
  };

  const handleBulkTrashOrders = (ids: string[]) => {
    setConfirmState({
      title: `Move ${ids.length} Order(s) to Trash`,
      body: `Move ${ids.length} selected order(s) to Trash? Stock will be restored where deducted, and you can restore them later.`,
      onConfirm: async () => {
        try {
          const res = await postAdminSyncRaw({ action: 'bulk_trash_orders', ids });
          await loadSnapshot(true);
          onNotify('success', `Moved ${Number(res.trashedCount ?? ids.length)} order(s) to Trash.`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Bulk move to Trash failed.');
        }
      },
    });
  };

  const handleRestoreOrder = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'restore_order', id });
      await loadSnapshot(true);
      onNotify('success', `Order ${id} restored to Active Orders.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not restore order.');
      throw err;
    }
  };

  const handleDeleteOrderPermanent = (order: Order) => {
    setConfirmState({
      title: `Delete Order ${order.id} Permanently`,
      body: `Permanently delete order ${order.id} (${order.customerName}) without moving it to Trash? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'delete_order', id: order.id });
          await loadSnapshot(true);
          onNotify('success', `Order ${order.id} permanently deleted.`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not delete order.');
        }
      },
    });
  };

  const handleDeleteTrashedOrder = (id: string) => {
    setConfirmState({
      title: `Delete ${id} Forever`,
      body: `Permanently remove order ${id} from Trash? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'delete_trashed_order', id });
          setTrashedOrders((prev) => prev.filter((t) => t.id !== id));
          onNotify('success', `Order ${id} deleted permanently.`);
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not delete trashed order.');
        }
      },
    });
  };

  const handleEmptyOrderTrash = () => {
    setConfirmState({
      title: 'Empty Order Trash',
      body: `Permanently delete all ${trashedOrders.length} order(s) in Trash? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'empty_order_trash' });
          setTrashedOrders([]);
          onNotify('success', 'Order Trash emptied.');
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not empty Trash.');
        }
      },
    });
  };

  const handleCreateShipment = async (orderId: string, provider: CourierProvider) => {
    try {
      const res = await postAdminSyncRaw({ action: 'create_shipment', orderId, provider });
      await loadSnapshot(true);
      onNotify(
        'success',
        `Parcel sent to ${provider.toUpperCase()} (${String(res.trackingCode || res.consignmentId || 'dispatched')}).`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Courier dispatch failed.');
      throw err;
    }
  };

  const handleTrackShipment = async (shipmentId: string) => {
    try {
      const res = await postAdminSyncRaw({ action: 'track_shipment', shipmentId });
      await loadSnapshot(true);
      onNotify('success', `Courier status updated: ${String(res.status || 'checked')}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Tracking refresh failed.');
    }
  };

  const handleSaveCategory = async (category: ManagedCategory) => {
    const isSub = category.id.startsWith('sub-women-') || category.id.startsWith('sub-baby-');
    try {
      await postAdminSyncRaw({ action: 'upsert_category', category });
      await loadSnapshot(true);
      onStorefrontMetaChanged?.();
      onNotify(
        'success',
        isSub
          ? category.enabled
            ? 'Subcategory saved.'
            : 'Subcategory deleted.'
          : 'Category saved.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : isSub
          ? 'Failed to save subcategory.'
          : 'Failed to save category.'
      );
      throw err;
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const isSub = id.startsWith('sub-women-') || id.startsWith('sub-baby-');
    try {
      await postAdminSyncRaw({ action: 'delete_category', id });
      setCategories((prev) => prev.filter((c) => c.id !== id));
      onStorefrontMetaChanged?.();
      onNotify('success', isSub ? 'Subcategory deleted.' : 'Category deleted.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : isSub
          ? 'Failed to delete subcategory.'
          : 'Failed to delete category.'
      );
    }
  };

  const handleSaveBanner = async (banner: Banner) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_banner', banner });
      await loadSnapshot(true);
      onStorefrontMetaChanged?.();
      onNotify('success', 'Banner saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save banner.');
      throw err;
    }
  };

  const handleDeleteBanner = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_banner', id });
      setBanners((prev) => prev.filter((b) => b.id !== id));
      onStorefrontMetaChanged?.();
      onNotify('success', 'Banner deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete banner.');
    }
  };

  const handleSaveCoupon = async (coupon: Coupon) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_coupon', coupon });
      setCoupons((prev) => {
        const exists = prev.some((c) => c.id === coupon.id);
        const next = exists ? prev.map((c) => (c.id === coupon.id ? coupon : c)) : [coupon, ...prev];
        onPersistLocal('coupons', next);
        return next;
      });
      onNotify('success', `Coupon ${coupon.code} saved.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save coupon.');
      throw err;
    }
  };

  const handleDeleteCoupon = (coupon: Coupon) => {
    setConfirmState({
      title: 'Delete Coupon',
      body: `Delete coupon "${coupon.code}"?`,
      onConfirm: async () => {
        await postAdminSyncRaw({ action: 'delete_coupon', id: coupon.id });
        setCoupons((prev) => {
          const next = prev.filter((c) => c.id !== coupon.id);
          onPersistLocal('coupons', next);
          return next;
        });
        onNotify('success', 'Coupon deleted.');
      },
    });
  };

  const handleUpdateAbandoned = async (id: string, status: AbandonedStatus, notes: string) => {
    try {
      await postAdminSyncRaw({ action: 'update_abandoned', id, status, notes });
      setAbandonedCheckouts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status, notes, updatedAt: new Date().toISOString() } : a))
      );
      onNotify('success', 'Follow-up updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update record.');
    }
  };

  const handleDeleteAbandoned = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_abandoned', id });
      setAbandonedCheckouts((prev) => prev.filter((a) => a.id !== id));
      onNotify('success', 'Record deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete record.');
    }
  };

  const handleClearAbandoned = (scope: 'dismissed' | 'all') => {
    setConfirmState({
      title: scope === 'dismissed' ? 'Clear Dismissed Checkouts' : 'Clear All Abandoned Checkouts',
      body:
        scope === 'dismissed'
          ? 'Remove all dismissed abandoned checkout records permanently?'
          : `Remove all ${abandonedCheckouts.length} abandoned checkout record(s) permanently?`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'clear_abandoned', scope });
          setAbandonedCheckouts((prev) =>
            scope === 'dismissed' ? prev.filter((a) => a.status !== 'dismissed') : []
          );
          onNotify(
            'success',
            scope === 'dismissed' ? 'Dismissed records cleared.' : 'All abandoned checkouts cleared.'
          );
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not clear records.');
        }
      },
    });
  };

  const handleClearSearchLogs = () => {
    setConfirmState({
      title: 'Clear Search Logs',
      body: `Delete all ${searchLogs.length} logged storefront search entries?`,
      onConfirm: async () => {
        try {
          await postAdminSyncRaw({ action: 'clear_search_logs' });
          setSearchLogs([]);
          onNotify('success', 'Search logs cleared.');
        } catch (err) {
          onNotify('error', err instanceof Error ? err.message : 'Could not clear search logs.');
        }
      },
    });
  };

  const handleSaveExpense = async (expense: ExpenseEntry) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_expense', expense });
      await loadSnapshot(true);
      onNotify('success', 'Expense recorded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save expense.');
      throw err;
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_expense', id });
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      onNotify('success', 'Expense deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete expense.');
    }
  };

  const handleSaveIncome = async (income: IncomeEntry) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_income', income });
      await loadSnapshot(true);
      onNotify('success', 'Income recorded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save income.');
      throw err;
    }
  };

  const handleDeleteIncome = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_income', id });
      setIncomeEntries((prev) => prev.filter((e) => e.id !== id));
      onNotify('success', 'Income deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete income.');
    }
  };

  const handleSaveSettings = async (next: WebsiteSettings, action: 'save_settings' | 'save_cms' = 'save_settings') => {
    try {
      await postAdminSyncRaw({ action, settings: next });
      setSettings(next);
      onPersistLocal('settings', next);
      onStorefrontMetaChanged?.();
      onNotify('success', action === 'save_cms' ? 'CMS content published.' : 'Settings saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings.');
      throw err;
    }
  };

  const handleSaveRedirect = async (redirect: UrlRedirect) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_redirect', redirect });
      await loadSnapshot(true);
      onStorefrontMetaChanged?.();
      onNotify('success', 'Redirect rule saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save redirect.');
      throw err;
    }
  };

  const handleDeleteRedirect = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_redirect', id });
      setRedirects((prev) => prev.filter((r) => r.id !== id));
      onStorefrontMetaChanged?.();
      onNotify('success', 'Redirect deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete redirect.');
    }
  };

  const handleSaveStaff = async (
    staff: Partial<StaffUserPublic> & { id: string; username: string; role: StaffRole; password?: string }
  ) => {
    try {
      await postAdminSyncRaw({ action: 'upsert_staff', staff });
      await loadSnapshot(true);
      onNotify('success', `Staff account "${staff.username}" saved.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save staff account.');
      throw err;
    }
  };

  const handleRevokeStaff = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'revoke_staff', id });
      await loadSnapshot(true);
      onNotify('success', 'Active sessions revoked immediately.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to revoke sessions.');
    }
  };

  const handleDeleteStaff = async (id: string) => {
    try {
      await postAdminSyncRaw({ action: 'delete_staff', id });
      setStaffUsers((prev) => prev.filter((s) => s.id !== id));
      onNotify('success', 'Staff account deleted.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete staff account.');
    }
  };

  const groupedNav = visibleNav.reduce<Record<string, NavItem[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const currentNav = visibleNav.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-[#141413] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[#141413] text-[#F4F2EE] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <div>
            <p className="font-serif text-lg leading-none">Rupkotha</p>
            <p className="text-[10px] uppercase tracking-widest text-white/50 mt-1">
              Commerce Admin
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden text-white/70 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {Object.entries(groupedNav).map(([group, items]) => (
            <div key={group} className="space-y-1">
              <p className="px-3 text-[10px] uppercase tracking-widest text-white/40 font-medium">
                {group}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const badgeCount =
                  item.id === 'orders'
                    ? orders.filter((o) => o.orderStatus === 'Order Placed').length
                    : item.id === 'abandoned'
                    ? abandonedCheckouts.filter((a) => a.status === 'new').length
                    : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white text-[#141413]'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {badgeCount > 0 && (
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 ${
                          active ? 'bg-[#7C1D28] text-white' : 'bg-[#7C1D28] text-white'
                        }`}
                      >
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 text-xs shrink-0">
          <div className="px-2 pb-1">
            <p className="font-medium truncate">{adminSession.username}</p>
            <p className="text-[10px] uppercase tracking-wider text-white/50">
              {(adminSession.role || 'super_admin').replace('_', ' ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full h-8 px-3 border border-white/20 text-white/80 hover:text-white hover:border-white/50 flex items-center gap-2"
          >
            <Store className="w-3.5 h-3.5" />
            View Storefront
          </button>
          <button
            type="button"
            onClick={onAdminLogout}
            className="w-full h-8 px-3 text-white/70 hover:text-white flex items-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-[#E6E3DD] px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-[#141413]"
              aria-label="Open admin menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-serif text-xl text-[#141413] truncate">
              {currentNav?.label || 'Dashboard'}
            </h1>
          </div>

          <button
            type="button"
            disabled={refreshingData}
            onClick={() => void loadSnapshot(false)}
            className="h-9 px-3 border border-[#E6E3DD] text-xs font-medium text-[#141413] hover:border-[#141413] flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingData ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <AdminOverviewTab
              lang={lang}
              orders={orders}
              products={products}
              expenses={expenses}
              incomeEntries={incomeEntries}
              searchLogs={searchLogs}
              canViewFinance={hasPermission('finance.view')}
              onNavigateTab={(tab) => setActiveTab(tab as AdminTab)}
              onOpenOrder={(order) => {
                setExternalOrder(order);
                setActiveTab('orders');
              }}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrdersTab
              lang={lang}
              orders={orders}
              trashedOrders={trashedOrders}
              products={products}
              canManageCouriers={hasPermission('couriers.manage')}
              canDeleteOrders={hasPermission('orders.delete')}
              onUpdateOrder={handleUpdateOrder}
              onBulkUpdateStatus={handleBulkUpdateOrderStatus}
              onTrashOrder={handleTrashOrder}
              onBulkTrashOrders={handleBulkTrashOrders}
              onRestoreOrder={handleRestoreOrder}
              onDeleteOrderPermanent={handleDeleteOrderPermanent}
              onDeleteTrashedOrder={handleDeleteTrashedOrder}
              onEmptyTrash={handleEmptyOrderTrash}
              onRequestCancelOrder={handleRequestCancelOrder}
              onCreateShipment={handleCreateShipment}
              onViewInvoice={onViewInvoice}
              onViewLabel={(order) => setLabelOrder(order)}
              selectedOrderFromOutside={externalOrder}
              onClearExternalOrder={() => setExternalOrder(null)}
            />
          )}

          {activeTab === 'abandoned' && (
            <AdminAbandonedTab
              checkouts={abandonedCheckouts}
              onUpdate={handleUpdateAbandoned}
              onDelete={handleDeleteAbandoned}
              onClearAbandoned={handleClearAbandoned}
            />
          )}

          {activeTab === 'customers' && <AdminCustomersTab orders={orders} />}

          {activeTab === 'products' && (
            <AdminProductsTab
              products={products}
              orders={orders}
              movements={inventoryMovements}
              categories={categories}
              canManageProducts={hasPermission('products.manage')}
              canManageInventory={hasPermission('inventory.manage')}
              canManageCategories={hasPermission('categories.manage')}
              isSyncing={syncing}
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onSyncDefaultCatalog={() => void handleSyncDefaultCatalog()}
              onSaveProduct={handleSaveProduct}
              onDeleteProduct={handleDeleteProduct}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={handleDeleteCategory}
              onAdjustStock={handleAdjustStock}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'categories' && (
            <AdminCategoriesTab
              categories={categories}
              products={products}
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onSaveCategory={handleSaveCategory}
              onDeleteCategory={handleDeleteCategory}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'banners' && (
            <AdminBannersTab
              banners={banners}
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onSaveBanner={handleSaveBanner}
              onDeleteBanner={handleDeleteBanner}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'reviews' && (
            <AdminReviewsTab
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              onSaveCoupon={handleSaveCoupon}
              onDeleteCoupon={handleDeleteCoupon}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'couriers' && (
            <AdminCouriersTab
              shipments={shipments}
              integrationStatus={integrationStatus}
              onTrackShipment={handleTrackShipment}
            />
          )}

          {activeTab === 'finance' && (
            <AdminFinanceTab
              orders={orders}
              products={products}
              expenses={expenses}
              incomeEntries={incomeEntries}
              canManageFinance={hasPermission('finance.manage')}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
              onSaveIncome={handleSaveIncome}
              onDeleteIncome={handleDeleteIncome}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'search' && (
            <AdminSearchAnalyticsTab
              searchLogs={searchLogs}
              onClearSearchLogs={handleClearSearchLogs}
            />
          )}

          {activeTab === 'cms' && (
            <AdminCmsTab
              settings={settings}
              activeBannerCount={banners.filter((b) => b.active && b.imageUrl).length}
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onShowToast={onNotify}
              onSaveCms={(next) => handleSaveSettings(next, 'save_cms')}
            />
          )}

          {activeTab === 'redirects' && (
            <AdminRedirectsTab
              redirects={redirects}
              onSaveRedirect={handleSaveRedirect}
              onDeleteRedirect={handleDeleteRedirect}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'staff' && (
            <AdminStaffTab
              staffUsers={staffUsers}
              onSaveStaff={handleSaveStaff}
              onRevokeStaff={handleRevokeStaff}
              onDeleteStaff={handleDeleteStaff}
              onShowToast={onNotify}
            />
          )}

          {activeTab === 'settings' && (
            <AdminSettingsTab
              settings={settings}
              authToken={adminSession.token}
              onSessionExpired={onSessionExpired}
              onShowToast={onNotify}
              onSaveSettings={(next) => handleSaveSettings(next, 'save_settings')}
            />
          )}
        </main>
      </div>

      {/* Printable Shipping Label Modal */}
      {labelOrder && (
        <ShippingLabelModal
          order={labelOrder}
          settings={settings}
          onClose={() => setLabelOrder(null)}
        />
      )}

      {/* Confirmation Modal */}
      {confirmState && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] max-w-sm w-full p-6 space-y-4">
            <h3 className="font-serif text-lg text-[#141413]">{confirmState.title}</h3>
            <p className="text-sm text-[#66635D]">{confirmState.body}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmState.onConfirm;
                  setConfirmState(null);
                  void action();
                }}
                className="h-9 px-4 bg-[#7C1D28] text-white text-xs font-medium"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
