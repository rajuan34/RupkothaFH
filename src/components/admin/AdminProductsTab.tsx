import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Database,
  Edit3,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  BABY_SUBCATEGORIES,
  InventoryMovement,
  ManagedCategory,
  Order,
  Product,
  WOMEN_SUBCATEGORIES,
} from '../../types';
import {
  makeSubcategoryId,
  resolveSubcategories,
  toSubcategoryCategoryRow,
} from '../../utils/subcategories';
import { formatBDT } from '../../utils/validation';
import { SafeImage } from '../SafeImage';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminProductsTabProps {
  products: Product[];
  orders: Order[];
  movements: InventoryMovement[];
  categories?: ManagedCategory[];
  canManageProducts: boolean;
  canManageInventory: boolean;
  canManageCategories?: boolean;
  isSyncing: boolean;
  authToken?: string;
  onSessionExpired?: () => void;
  onSyncDefaultCatalog: () => void;
  onSaveProduct: (product: Product, isNew: boolean) => Promise<void>;
  onDeleteProduct: (product: Product) => void;
  onSaveCategory?: (category: ManagedCategory) => Promise<void>;
  onDeleteCategory?: (id: string) => Promise<void>;
  onAdjustStock: (
    productId: string,
    variantKey: string,
    delta: number,
    reason: string
  ) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EMPTY_PRODUCT = (): Product => ({
  id: `prod-${Date.now()}`,
  name: '',
  nameBn: '',
  description: '',
  descriptionBn: '',
  category: 'women',
  subcategory: WOMEN_SUBCATEGORIES[0],
  regularPrice: 0,
  discountPrice: undefined,
  costPrice: 0,
  sku: `RFH-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
  colors: ['Maroon'],
  sizes: ['M', 'L', 'XL'],
  variantStock: { 'Maroon-M': 5, 'Maroon-L': 5, 'Maroon-XL': 5 },
  fabric: '',
  material: '',
  careInstructions: 'Dry clean recommended.',
  images: [''],
  isFeatured: false,
  isNewArrival: true,
  isBestSeller: false,
  published: true,
  createdAt: new Date().toISOString(),
});

function getTotalStock(product: Product): number {
  return Object.values(product.variantStock || {}).reduce(
    (sum, qty) => sum + (typeof qty === 'number' && Number.isFinite(qty) ? qty : 0),
    0
  );
}

export function AdminProductsTab({
  products,
  orders,
  movements,
  categories = [],
  canManageProducts,
  canManageInventory,
  canManageCategories = false,
  isSyncing,
  authToken,
  onSessionExpired,
  onSyncDefaultCatalog,
  onSaveProduct,
  onDeleteProduct,
  onSaveCategory,
  onDeleteCategory,
  onAdjustStock,
  onShowToast,
}: AdminProductsTabProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'reports' | 'movements'>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'women' | 'baby'>('all');
  const [editing, setEditing] = useState<Product | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [colorsText, setColorsText] = useState('');
  const [sizesText, setSizesText] = useState('');
  const [imagesText, setImagesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [showAddSub, setShowAddSub] = useState(false);
  const [newSubName, setNewSubName] = useState('');
  const [newSubNameBn, setNewSubNameBn] = useState('');
  const [subBusy, setSubBusy] = useState(false);

  const { active: activeSubcategories } = useMemo(
    () => resolveSubcategories(categories),
    [categories]
  );

  const getSubOptionsFor = (cat: 'women' | 'baby') => {
    const dynamic = activeSubcategories.filter((s) => s.parent === cat);
    if (dynamic.length > 0) return dynamic;
    const fallback = cat === 'women' ? WOMEN_SUBCATEGORIES : BABY_SUBCATEGORIES;
    return fallback.map((name, idx) => ({
      id: makeSubcategoryId(cat, name),
      parent: cat,
      name,
      displayOrder: idx + 1,
      isDefault: true,
      enabled: true,
    }));
  };

  const handleQuickAddSubcategory = async () => {
    if (!editing || !onSaveCategory) return;
    const clean = newSubName.trim();
    if (!clean) {
      onShowToast('error', 'Enter a subcategory name.');
      return;
    }
    const existing = activeSubcategories.find(
      (s) => s.parent === editing.category && s.name.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      setEditing({ ...editing, subcategory: existing.name });
      setShowAddSub(false);
      setNewSubName('');
      setNewSubNameBn('');
      return;
    }
    setSubBusy(true);
    try {
      await onSaveCategory(
        toSubcategoryCategoryRow({
          parent: editing.category,
          name: clean,
          nameBn: newSubNameBn.trim(),
          displayOrder: activeSubcategories.length + 1,
          enabled: true,
        })
      );
      setEditing({ ...editing, subcategory: clean });
      setShowAddSub(false);
      setNewSubName('');
      setNewSubNameBn('');
    } finally {
      setSubBusy(false);
    }
  };

  const handleQuickDeleteSubcategory = async () => {
    if (!editing || !editing.subcategory) return;
    const target = activeSubcategories.find(
      (s) =>
        s.parent === editing.category &&
        s.name.toLowerCase() === editing.subcategory.trim().toLowerCase()
    );
    if (!target) {
      onShowToast('error', 'Selected subcategory is not in the active list.');
      return;
    }
    setSubBusy(true);
    try {
      if (target.isDefault) {
        if (!onSaveCategory) return;
        await onSaveCategory(
          toSubcategoryCategoryRow({
            id: target.id,
            parent: target.parent,
            name: target.name,
            nameBn: target.nameBn,
            displayOrder: target.displayOrder,
            enabled: false,
          })
        );
      } else {
        if (!onDeleteCategory) return;
        await onDeleteCategory(target.id);
      }
      const remaining = getSubOptionsFor(editing.category).filter((s) => s.id !== target.id);
      setEditing({ ...editing, subcategory: remaining[0]?.name || '' });
    } finally {
      setSubBusy(false);
    }
  };

  // Quick stock adjustment
  const [adjustTarget, setAdjustTarget] = useState<{
    product: Product;
    variantKey: string;
    delta: string;
    reason: string;
  } | null>(null);
  const [adjusting, setAdjusting] = useState(false);

  const openEditor = (product?: Product) => {
    const defaultSub = getSubOptionsFor('women')[0]?.name || WOMEN_SUBCATEGORIES[0];
    const p = product
      ? {
          ...product,
          variantStock: { ...(product.variantStock || {}) },
          colors: [...(product.colors || [])],
          sizes: [...(product.sizes || [])],
          images: [...(product.images || [])],
        }
      : { ...EMPTY_PRODUCT(), subcategory: defaultSub };
    setEditing(p);
    setIsNew(!product);
    setColorsText(p.colors.join(', '));
    setSizesText(p.sizes.join(', '));
    setImagesText(p.images.join('\n'));
    setShowAddSub(false);
    setNewSubName('');
    setNewSubNameBn('');
  };

  const regenerateVariants = () => {
    if (!editing) return;
    const colors = colorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextStock: Record<string, number> = {};
    for (const c of colors) {
      for (const s of sizes) {
        const key = `${c}-${s}`;
        nextStock[key] = editing.variantStock[key] ?? 5;
      }
    }
    setEditing({ ...editing, colors, sizes, variantStock: nextStock });
  };

  const handleSave = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      onShowToast('error', 'Product name is required.');
      return;
    }
    const colors = colorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const sizes = sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const images = imagesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (colors.length === 0 || sizes.length === 0) {
      onShowToast('error', 'Provide at least one color and one size.');
      return;
    }
    if (images.length === 0) {
      onShowToast('error', 'Provide at least one product image URL.');
      return;
    }
    const variantStock: Record<string, number> = {};
    for (const c of colors) {
      for (const s of sizes) {
        const k = `${c}-${s}`;
        const raw = Number(editing.variantStock[k] ?? 0);
        variantStock[k] = Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
      }
    }

    const payload: Product = {
      ...editing,
      name: editing.name.trim(),
      colors,
      sizes,
      images,
      variantStock,
      regularPrice: Math.max(0, Number(editing.regularPrice || 0)),
      discountPrice:
        editing.discountPrice && Number(editing.discountPrice) > 0
          ? Number(editing.discountPrice)
          : undefined,
      costPrice:
        editing.costPrice !== undefined && Number(editing.costPrice) >= 0
          ? Number(editing.costPrice)
          : 0,
    };

    setSaving(true);
    try {
      await onSaveProduct(payload, isNew);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAdjust = async () => {
    if (!adjustTarget) return;
    const delta = Math.round(Number(adjustTarget.delta));
    if (!Number.isFinite(delta) || delta === 0) {
      onShowToast('error', 'Enter a non-zero stock adjustment (e.g. 5 or -2).');
      return;
    }
    setAdjusting(true);
    try {
      await onAdjustStock(
        adjustTarget.product.id,
        adjustTarget.variantKey,
        delta,
        adjustTarget.reason || 'manual_adjustment'
      );
      setAdjustTarget(null);
    } finally {
      setAdjusting(false);
    }
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.nameBn || '').toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
      );
    });
  }, [products, search, categoryFilter]);

  const inventoryReport = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const sales30Map = new Map<string, number>();
    const totalSalesMap = new Map<string, number>();

    for (const o of orders) {
      if (o.orderStatus === 'Cancelled' || o.orderStatus === 'Returned') continue;
      const in30 = new Date(o.createdAt).getTime() >= thirtyDaysAgo;
      for (const item of o.items) {
        totalSalesMap.set(item.productId, (totalSalesMap.get(item.productId) || 0) + item.quantity);
        if (in30) {
          sales30Map.set(item.productId, (sales30Map.get(item.productId) || 0) + item.quantity);
        }
      }
    }

    const rows = products.map((p) => {
      const stock = getTotalStock(p);
      const sold30 = sales30Map.get(p.id) || 0;
      const soldTotal = totalSalesMap.get(p.id) || 0;
      const dailyRate = sold30 / 30;
      const estDaysLeft = dailyRate > 0 ? Math.floor(stock / dailyRate) : null;
      const sellingPrice = p.discountPrice && p.discountPrice > 0 ? p.discountPrice : p.regularPrice;
      const cost = p.costPrice ?? 0;
      const profit = sellingPrice - cost;
      const marginPct = sellingPrice > 0 ? (profit / sellingPrice) * 100 : 0;
      return {
        product: p,
        stock,
        sold30,
        soldTotal,
        estDaysLeft,
        sellingPrice,
        cost,
        profit,
        marginPct,
        isOut: stock <= 0,
      };
    });

    return {
      rows,
      outOfStock: rows.filter((r) => r.isOut),
      bestSelling: [...rows].sort((a, b) => b.sold30 - a.sold30).filter((r) => r.sold30 > 0).slice(0, 10),
      slowMoving: [...rows].filter((r) => r.stock > 0 && r.sold30 > 0 && r.sold30 <= 2),
      noRecentSales: rows.filter((r) => r.stock > 0 && r.sold30 === 0),
    };
  }, [products, orders]);

  const productNameMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [products]);

  const editingSellPrice =
    editing && editing.discountPrice && editing.discountPrice > 0
      ? editing.discountPrice
      : editing?.regularPrice || 0;
  const editingProfit = editingSellPrice - (editing?.costPrice || 0);
  const editingMargin = editingSellPrice > 0 ? (editingProfit / editingSellPrice) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            ['catalog', `Products (${products.length})`],
            ['reports', 'Inventory Reports'],
            ['movements', `Stock Log (${movements.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id as typeof subTab)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === id
                  ? 'bg-[#141413] text-white'
                  : 'bg-[#F4F2EE] text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageProducts && (
            <>
              <button
                type="button"
                disabled={isSyncing}
                onClick={onSyncDefaultCatalog}
                className="h-9 px-3 border border-[#E6E3DD] text-xs font-medium text-[#141413] hover:border-[#141413] flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                Sync Default Catalog
              </button>
              <button
                type="button"
                onClick={() => openEditor()}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </button>
            </>
          )}
        </div>
      </div>

      {/* Catalog View */}
      {subTab === 'catalog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, or subcategory..."
              className="flex-1 min-w-[220px] h-10 px-3 bg-white border border-[#E6E3DD] text-sm focus:outline-none focus:border-[#141413]"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
              className="h-10 px-3 bg-white border border-[#E6E3DD] text-sm focus:outline-none focus:border-[#141413]"
            >
              <option value="all">All Categories</option>
              <option value="women">Women</option>
              <option value="baby">Baby</option>
            </select>
          </div>

          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-xs text-[#66635D]">
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Cost / Margin</th>
                  <th className="px-4 py-3 font-medium">Stock</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {filteredProducts.map((p) => {
                  const stock = getTotalStock(p);
                  const sell = p.discountPrice && p.discountPrice > 0 ? p.discountPrice : p.regularPrice;
                  const cost = p.costPrice ?? 0;
                  const profit = sell - cost;
                  const margin = sell > 0 ? (profit / sell) * 100 : 0;
                  const firstKey = Object.keys(p.variantStock || {})[0] || '';
                  return (
                    <tr key={p.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="w-10 h-12 object-cover bg-[#F4F2EE] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#141413] truncate">{p.name}</p>
                            <p className="text-xs text-[#66635D] truncate">
                              {p.category} · {p.subcategory}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#66635D]">{p.sku}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#141413]">{formatBDT(sell)}</p>
                        {p.discountPrice ? (
                          <p className="text-xs text-[#9A968E] line-through">
                            {formatBDT(p.regularPrice)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {cost > 0 ? (
                          <>
                            <p className="text-[#141413]">Cost: {formatBDT(cost)}</p>
                            <p className={profit >= 0 ? 'text-[#2D6247]' : 'text-[#7C1D28]'}>
                              {formatBDT(profit)} ({margin.toFixed(0)}%)
                            </p>
                          </>
                        ) : (
                          <span className="text-[#9A968E]">Not set</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-medium ${
                              stock <= 0 ? 'text-[#7C1D28]' : 'text-[#2D6247]'
                            }`}
                          >
                            {stock} units
                          </span>
                          {canManageInventory && firstKey && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdjustTarget({
                                  product: p,
                                  variantKey: firstKey,
                                  delta: '5',
                                  reason: 'restock',
                                })
                              }
                              className="text-[11px] px-1.5 py-0.5 border border-[#E6E3DD] hover:border-[#141413] text-[#66635D] hover:text-[#141413]"
                            >
                              Adjust
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs font-medium ${
                            p.published ? 'text-[#2D6247]' : 'text-[#66635D]'
                          }`}
                        >
                          {p.published ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canManageProducts && (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditor(p)}
                              className="p-1.5 text-[#66635D] hover:text-[#141413]"
                              title="Edit product"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProduct(p)}
                              className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                              title="Delete product"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-sm text-[#66635D]">
                      No products match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inventory Reports */}
      {subTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">Out of Stock</p>
              <p className="font-serif text-2xl text-[#7C1D28] mt-1">
                {inventoryReport.outOfStock.length}
              </p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">Best-Selling (30d)</p>
              <p className="font-serif text-2xl text-[#2D6247] mt-1">
                {inventoryReport.bestSelling.length}
              </p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">Slow-Moving (30d)</p>
              <p className="font-serif text-2xl text-[#141413] mt-1">
                {inventoryReport.slowMoving.length}
              </p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">No Sales (30d)</p>
              <p className="font-serif text-2xl text-[#66635D] mt-1">
                {inventoryReport.noRecentSales.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Out of Stock */}
            <div className="bg-white border border-[#E6E3DD]">
              <div className="px-5 py-3.5 border-b border-[#E6E3DD] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#7C1D28]" />
                <h3 className="text-sm font-semibold">Out-of-Stock Products</h3>
              </div>
              <div className="divide-y divide-[#F0EDE7] max-h-80 overflow-y-auto">
                {inventoryReport.outOfStock.length === 0 ? (
                  <p className="p-6 text-xs text-[#66635D]">No out-of-stock products.</p>
                ) : (
                  inventoryReport.outOfStock.map((r) => (
                    <div
                      key={r.product.id}
                      className="px-5 py-3 flex items-center justify-between text-xs tabular-nums"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="font-medium text-[#141413] truncate">{r.product.name}</p>
                        <p className="text-[#66635D]">SKU {r.product.sku}</p>
                      </div>
                      <span className="font-semibold whitespace-nowrap text-[#7C1D28]">
                        0 left
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Best Selling */}
            <div className="bg-white border border-[#E6E3DD]">
              <div className="px-5 py-3.5 border-b border-[#E6E3DD] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#2D6247]" />
                <h3 className="text-sm font-semibold">Best-Selling (Last 30 Days)</h3>
              </div>
              <div className="divide-y divide-[#F0EDE7] max-h-80 overflow-y-auto">
                {inventoryReport.bestSelling.length === 0 ? (
                  <p className="p-6 text-xs text-[#66635D]">No completed sales in the last 30 days.</p>
                ) : (
                  inventoryReport.bestSelling.map((r) => (
                    <div
                      key={r.product.id}
                      className="px-5 py-3 flex items-center justify-between text-xs tabular-nums"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="font-medium text-[#141413] truncate">{r.product.name}</p>
                        <p className="text-[#66635D]">
                          Stock: {r.stock}
                          {r.estDaysLeft !== null ? ` · ~${r.estDaysLeft}d remaining` : ''}
                        </p>
                      </div>
                      <span className="font-semibold text-[#2D6247] whitespace-nowrap">
                        {r.sold30} sold
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Full Inventory Table */}
          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3 font-medium text-right">30d Sales</th>
                  <th className="px-4 py-3 font-medium text-right">All-Time</th>
                  <th className="px-4 py-3 font-medium text-right">Est. Days Left</th>
                  <th className="px-4 py-3 font-medium text-right">Unit Profit</th>
                  <th className="px-4 py-3 font-medium text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {inventoryReport.rows.map((r) => (
                  <tr key={r.product.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-4 py-2.5 font-medium text-[#141413]">{r.product.name}</td>
                    <td className="px-4 py-2.5 text-right">{r.stock}</td>
                    <td className="px-4 py-2.5 text-right">{r.sold30}</td>
                    <td className="px-4 py-2.5 text-right">{r.soldTotal}</td>
                    <td className="px-4 py-2.5 text-right">
                      {r.estDaysLeft !== null ? `${r.estDaysLeft}d` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {r.cost > 0 ? formatBDT(r.profit) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {r.cost > 0 ? `${r.marginPct.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stock Movement Log */}
      {subTab === 'movements' && (
        <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-[#E6E3DD] flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#141413]" />
            <h3 className="text-sm font-semibold">Inventory Movement History</h3>
          </div>
          {movements.length === 0 ? (
            <p className="p-8 text-sm text-[#66635D]">
              No stock movements logged yet. Deductions, restorations, and manual adjustments appear here automatically.
            </p>
          ) : (
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Product</th>
                  <th className="px-4 py-3 font-medium">Variant</th>
                  <th className="px-4 py-3 font-medium text-right">Delta</th>
                  <th className="px-4 py-3 font-medium text-right">Qty</th>
                  <th className="px-4 py-3 font-medium">Reason</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-4 py-2.5 text-[#66635D] whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-[#141413]">
                      {productNameMap.get(m.productId) || m.productId}
                    </td>
                    <td className="px-4 py-2.5 font-mono">{m.variantKey}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-semibold ${
                        m.delta >= 0 ? 'text-[#2D6247]' : 'text-[#7C1D28]'
                      }`}
                    >
                      {m.delta >= 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#66635D]">
                      {m.previousQty ?? '—'} → {m.newQty ?? '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      {m.reason}
                      {m.orderId ? ` (${m.orderId})` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-[#66635D]">{m.createdBy || 'system'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Product Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-[#E6E3DD] px-6 py-4 flex items-center justify-between z-10">
              <h3 className="font-serif text-lg text-[#141413]">
                {isNew ? 'Add New Product' : `Edit Product: ${editing.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-[#66635D] hover:text-[#141413]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Name (English) *</label>
                  <input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Name (Bangla)</label>
                  <input
                    value={editing.nameBn || ''}
                    onChange={(e) => setEditing({ ...editing, nameBn: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">SKU *</label>
                  <input
                    value={editing.sku}
                    onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Category</label>
                  <select
                    value={editing.category}
                    onChange={(e) => {
                      const cat = e.target.value as 'women' | 'baby';
                      const nextSubs = getSubOptionsFor(cat);
                      setEditing({
                        ...editing,
                        category: cat,
                        subcategory: nextSubs[0]?.name || '',
                      });
                    }}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  >
                    <option value="women">Women</option>
                    <option value="baby">Baby</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs text-[#66635D]">Subcategory</label>
                    {canManageCategories && (onSaveCategory || onDeleteCategory) && (
                      <div className="flex items-center gap-2">
                        {onSaveCategory && (
                          <button
                            type="button"
                            onClick={() => setShowAddSub((prev) => !prev)}
                            className="text-[11px] font-medium text-[#141413] hover:text-[#7C1D28] inline-flex items-center gap-0.5"
                          >
                            <Plus className="w-3 h-3" />
                            Add
                          </button>
                        )}
                        {(onDeleteCategory || onSaveCategory) &&
                          activeSubcategories.some(
                            (s) =>
                              s.parent === editing.category &&
                              s.name.toLowerCase() === editing.subcategory.trim().toLowerCase()
                          ) && (
                            <button
                              type="button"
                              disabled={subBusy}
                              onClick={() => void handleQuickDeleteSubcategory()}
                              title="Delete selected subcategory"
                              className="text-[11px] text-[#66635D] hover:text-[#7C1D28] inline-flex items-center gap-0.5 disabled:opacity-40"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                  <select
                    value={editing.subcategory}
                    onChange={(e) => setEditing({ ...editing, subcategory: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  >
                    {(() => {
                      const opts = getSubOptionsFor(editing.category).map((s) => s.name);
                      if (
                        editing.subcategory &&
                        !opts.some((n) => n.toLowerCase() === editing.subcategory.toLowerCase())
                      ) {
                        opts.unshift(editing.subcategory);
                      }
                      return opts.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ));
                    })()}
                  </select>
                </div>
              </div>

              {showAddSub && canManageCategories && onSaveCategory && (
                <div className="p-3.5 bg-[#FAFAF8] border border-[#E6E3DD] grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-end">
                  <div>
                    <label className="block text-[11px] text-[#66635D] mb-1">
                      New {editing.category === 'women' ? 'Women' : 'Baby'} Subcategory (EN) *
                    </label>
                    <input
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      placeholder="e.g. Bridal Sarees"
                      className="w-full h-9 px-3 bg-white border border-[#E6E3DD] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#66635D] mb-1">Name (BN)</label>
                    <input
                      value={newSubNameBn}
                      onChange={(e) => setNewSubNameBn(e.target.value)}
                      placeholder="বাংলা নাম (ঐচ্ছিক)"
                      className="w-full h-9 px-3 bg-white border border-[#E6E3DD] text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={subBusy}
                      onClick={() => void handleQuickAddSubcategory()}
                      className="h-9 px-3 bg-[#141413] text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                    >
                      {subBusy ? 'Adding...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddSub(false);
                        setNewSubName('');
                        setNewSubNameBn('');
                      }}
                      className="h-9 px-2.5 border border-[#E6E3DD] bg-white text-xs text-[#66635D] hover:text-[#141413]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Pricing + Cost / Margin */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-[#FAFAF8] border border-[#E6E3DD]">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Regular Price (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.regularPrice}
                    onChange={(e) =>
                      setEditing({ ...editing, regularPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Discount Price (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.discountPrice ?? ''}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        discountPrice: e.target.value ? Number(e.target.value) : undefined,
                      })
                    }
                    placeholder="Optional"
                    className="w-full h-10 px-3 border border-[#E6E3DD] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Cost Price (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.costPrice ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, costPrice: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD] bg-white"
                  />
                </div>
                <div className="sm:col-span-3 text-xs flex flex-wrap items-center gap-4 pt-1 border-t border-[#E6E3DD]">
                  <span>
                    Effective Selling Price: <strong>{formatBDT(editingSellPrice)}</strong>
                  </span>
                  <span className={editingProfit >= 0 ? 'text-[#2D6247]' : 'text-[#7C1D28]'}>
                    Profit / Unit: <strong>{formatBDT(editingProfit)}</strong> (
                    {editingMargin.toFixed(1)}% margin)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Description (EN)</label>
                  <textarea
                    rows={3}
                    value={editing.description}
                    onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                    className="w-full p-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Description (BN)</label>
                  <textarea
                    rows={3}
                    value={editing.descriptionBn || ''}
                    onChange={(e) => setEditing({ ...editing, descriptionBn: e.target.value })}
                    className="w-full p-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">
                    Colors (comma separated)
                  </label>
                  <input
                    value={colorsText}
                    onChange={(e) => setColorsText(e.target.value)}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">
                    Sizes (comma separated)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={sizesText}
                      onChange={(e) => setSizesText(e.target.value)}
                      className="flex-1 h-10 px-3 border border-[#E6E3DD]"
                    />
                    <button
                      type="button"
                      onClick={regenerateVariants}
                      className="px-3 h-10 border border-[#E6E3DD] text-xs hover:border-[#141413] whitespace-nowrap"
                    >
                      Sync Grid
                    </button>
                  </div>
                </div>
              </div>

              {/* Variant Stock Grid */}
              <div>
                <p className="text-xs text-[#66635D] mb-2">Variant Stock Quantities</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(editing.variantStock).map(([key, qty]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 border border-[#E6E3DD] text-xs"
                    >
                      <span className="truncate font-mono">{key}</span>
                      <input
                        type="number"
                        min="0"
                        value={qty}
                        onChange={(e) =>
                          setEditing({
                            ...editing,
                            variantStock: {
                              ...editing.variantStock,
                              [key]: Math.max(0, Math.round(Number(e.target.value))),
                            },
                          })
                        }
                        className="w-16 h-7 px-2 border border-[#E6E3DD] text-right"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs text-[#66635D]">
                    Product Images (upload photos or paste URLs, one per line) *
                  </label>
                  <ImageUploadButton
                    folder="products"
                    authToken={authToken}
                    multiple
                    label="Upload Photos"
                    onSessionExpired={onSessionExpired}
                    onUploaded={(url) => {
                      setImagesText((prev) => {
                        const existing = prev
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        return [...existing, url].join('\n');
                      });
                      onShowToast('success', 'Product photo uploaded.');
                    }}
                    onError={(msg) => onShowToast('error', msg)}
                    className="h-8 px-3"
                  />
                </div>
                {(() => {
                  const previewUrls = imagesText
                    .split('\n')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (previewUrls.length === 0) return null;
                  return (
                    <div className="flex flex-wrap gap-2">
                      {previewUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative w-16 h-20 border border-[#E6E3DD] bg-[#F4F2EE] overflow-hidden group"
                        >
                          <SafeImage
                            src={url}
                            alt={`Product ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label="Remove image"
                            onClick={() => {
                              const next = previewUrls.filter((_, i) => i !== idx);
                              setImagesText(next.join('\n'));
                            }}
                            className="absolute top-0.5 right-0.5 w-5 h-5 bg-[#141413]/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()}
                <textarea
                  rows={3}
                  value={imagesText}
                  onChange={(e) => setImagesText(e.target.value)}
                  className="w-full p-3 border border-[#E6E3DD] font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Fabric</label>
                  <input
                    value={editing.fabric}
                    onChange={(e) => setEditing({ ...editing, fabric: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Material</label>
                  <input
                    value={editing.material}
                    onChange={(e) => setEditing({ ...editing, material: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Care Instructions</label>
                  <input
                    value={editing.careInstructions}
                    onChange={(e) => setEditing({ ...editing, careInstructions: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-2">
                {[
                  ['published', 'Published'],
                  ['isFeatured', 'Featured'],
                  ['isNewArrival', 'New Arrival'],
                  ['isBestSeller', 'Best Seller'],
                ].map(([field, label]) => (
                  <label key={field} className="inline-flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(editing[field as keyof Product])}
                      onChange={(e) => setEditing({ ...editing, [field]: e.target.checked })}
                      className="accent-[#141413]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            <div className="sticky bottom-0 bg-[#FAFAF8] border-t border-[#E6E3DD] px-6 py-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-10 px-4 border border-[#E6E3DD] text-xs font-medium hover:border-[#141413]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] disabled:opacity-50 flex items-center gap-2"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : isNew ? 'Create Product' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Stock Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg">Adjust Stock</h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="text-[#66635D] hover:text-[#141413]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#66635D]">{adjustTarget.product.name}</p>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Variant</label>
                <select
                  value={adjustTarget.variantKey}
                  onChange={(e) =>
                    setAdjustTarget({ ...adjustTarget, variantKey: e.target.value })
                  }
                  className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                >
                  {Object.entries(adjustTarget.product.variantStock || {}).map(([k, v]) => (
                    <option key={k} value={k}>
                      {k} (current: {v})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">
                  Delta (+ to add, - to remove)
                </label>
                <input
                  type="number"
                  value={adjustTarget.delta}
                  onChange={(e) => setAdjustTarget({ ...adjustTarget, delta: e.target.value })}
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Reason</label>
                <select
                  value={adjustTarget.reason}
                  onChange={(e) => setAdjustTarget({ ...adjustTarget, reason: e.target.value })}
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                >
                  <option value="restock">Restock</option>
                  <option value="manual_adjustment">Manual Adjustment</option>
                  <option value="damaged">Damaged / Write-off</option>
                  <option value="return_restock">Return Restock</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={adjusting}
                onClick={handleConfirmAdjust}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium disabled:opacity-50"
              >
                {adjusting ? 'Updating...' : 'Apply Adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
