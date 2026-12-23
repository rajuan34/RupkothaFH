import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  MessageCircle,
  Phone,
  Printer,
  RotateCcw,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  ALL_ORDER_STATUSES,
  CourierProvider,
  Language,
  Order,
  OrderStatus,
  PaymentStatus,
  Product,
  TrashedOrder,
} from '../../types';
import { getStatusLabel } from '../../utils/translations';
import { formatBDT } from '../../utils/validation';
import { exportOrdersToCsv } from '../../utils/csv';
import {
  buildCustomerProfiles,
  getWhatsAppUrl,
  normalizePhoneKey,
} from '../../utils/customerRisk';
import { SafeImage } from '../SafeImage';

interface AdminOrdersTabProps {
  lang: Language;
  orders: Order[];
  trashedOrders: TrashedOrder[];
  products: Product[];
  canManageCouriers: boolean;
  canDeleteOrders: boolean;
  onUpdateOrder: (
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
  ) => Promise<void>;
  onBulkUpdateStatus: (ids: string[], status: OrderStatus) => Promise<void>;
  onTrashOrder: (order: Order) => void;
  onBulkTrashOrders: (ids: string[]) => void;
  onRestoreOrder: (id: string) => Promise<void>;
  onDeleteOrderPermanent: (order: Order) => void;
  onDeleteTrashedOrder: (id: string) => void;
  onEmptyTrash: () => void;
  onRequestCancelOrder: (order: Order) => void;
  onCreateShipment: (orderId: string, provider: CourierProvider) => Promise<void>;
  onViewInvoice: (order: Order) => void;
  onViewLabel: (order: Order) => void;
  selectedOrderFromOutside?: Order | null;
  onClearExternalOrder?: () => void;
}

const PAGE_SIZE = 15;

export function AdminOrdersTab({
  lang,
  orders,
  trashedOrders,
  products,
  canManageCouriers,
  canDeleteOrders,
  onUpdateOrder,
  onBulkUpdateStatus,
  onTrashOrder,
  onBulkTrashOrders,
  onRestoreOrder,
  onDeleteOrderPermanent,
  onDeleteTrashedOrder,
  onEmptyTrash,
  onRequestCancelOrder,
  onCreateShipment,
  onViewInvoice,
  onViewLabel,
  selectedOrderFromOutside,
  onClearExternalOrder,
}: AdminOrdersTabProps) {
  const [subTab, setSubTab] = useState<'active' | 'trash'>('active');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>('Order Confirmed');
  const [bulkApplying, setBulkApplying] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(
    selectedOrderFromOutside?.id || null
  );
  const [editDraft, setEditDraft] = useState<Partial<Order>>({});
  const [shipmentProvider, setShipmentProvider] = useState<CourierProvider>('steadfast');
  const [creatingShip, setCreatingShip] = useState(false);

  // Drop selected IDs that are no longer in the active orders list
  useEffect(() => {
    const activeSet = new Set(orders.map((o) => o.id));
    setSelectedIds((prev) => prev.filter((id) => activeSet.has(id)));
  }, [orders]);

  // Ensure external jump always opens the Active view
  useEffect(() => {
    if (selectedOrderFromOutside) {
      setSubTab('active');
      setActiveOrderId(selectedOrderFromOutside.id);
    }
  }, [selectedOrderFromOutside]);

  const customerProfileMap = useMemo(() => {
    const profiles = buildCustomerProfiles(orders);
    return new Map(profiles.map((p) => [normalizePhoneKey(p.phone), p]));
  }, [orders]);

  const productSkuMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.id, p.sku));
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
      if (dateFrom && o.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && o.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        return (
          o.id.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, search, statusFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allOnPageSelected =
    pagedOrders.length > 0 && pagedOrders.every((o) => selectedSet.has(o.id));

  const toggleAllOnPage = () => {
    if (allOnPageSelected) {
      const pageIds = new Set(pagedOrders.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...pagedOrders.map((o) => o.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeOrder = useMemo(
    () =>
      orders.find((o) => o.id === (activeOrderId || selectedOrderFromOutside?.id)) || null,
    [orders, activeOrderId, selectedOrderFromOutside]
  );

  const openOrderDetail = (o: Order) => {
    setActiveOrderId(o.id);
    setEditDraft({
      customerName: o.customerName,
      phone: o.phone,
      district: o.district,
      address: o.address,
      courier: o.courier || '',
      trackingNumber: o.trackingNumber || '',
      internalNotes: o.internalNotes || '',
      courierCost: o.courierCost || 0,
      refundAmount: o.refundAmount || 0,
      discount: o.discount || 0,
      deliveryFee: o.deliveryFee || 0,
    });
  };

  const closeDetail = () => {
    setActiveOrderId(null);
    onClearExternalOrder?.();
  };

  const handleSaveDetail = async () => {
    if (!activeOrder) return;
    const discount = Math.max(0, Number(editDraft.discount ?? activeOrder.discount ?? 0));
    const deliveryFee = Math.max(0, Number(editDraft.deliveryFee ?? activeOrder.deliveryFee ?? 0));
    const total = Math.max(0, activeOrder.subtotal - discount + deliveryFee);
    await onUpdateOrder(activeOrder, {
      ...editDraft,
      discount,
      deliveryFee,
      total,
    });
  };

  const handleBulkApplyStatus = async () => {
    if (selectedIds.length === 0) return;
    setBulkApplying(true);
    try {
      await onBulkUpdateStatus(selectedIds, bulkStatus);
      setSelectedIds([]);
    } finally {
      setBulkApplying(false);
    }
  };

  const handleRestore = async (id: string) => {
    setRestoringId(id);
    try {
      await onRestoreOrder(id);
    } finally {
      setRestoringId(null);
    }
  };

  const handleDispatchCourier = async () => {
    if (!activeOrder) return;
    setCreatingShip(true);
    try {
      await onCreateShipment(activeOrder.id, shipmentProvider);
    } finally {
      setCreatingShip(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs: Active / Trash */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DD]">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setSubTab('active')}
            className={`pb-3 text-xs font-medium border-b-2 transition-colors ${
              subTab === 'active'
                ? 'border-[#141413] text-[#141413]'
                : 'border-transparent text-[#66635D] hover:text-[#141413]'
            }`}
          >
            Active Orders ({orders.length})
          </button>
          {canDeleteOrders && (
            <button
              type="button"
              onClick={() => setSubTab('trash')}
              className={`pb-3 text-xs font-medium border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                subTab === 'trash'
                  ? 'border-[#7C1D28] text-[#7C1D28]'
                  : 'border-transparent text-[#66635D] hover:text-[#141413]'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Trash ({trashedOrders.length})
            </button>
          )}
        </div>
      </div>

      {subTab === 'trash' && canDeleteOrders ? (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6E3DD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#66635D]">
              Trashed orders are archived safely in your private GitHub repository and removed from revenue and active reports. Restore brings an order back to Active Orders and re-deducts stock.
            </p>
            {trashedOrders.length > 0 && (
              <button
                type="button"
                onClick={onEmptyTrash}
                className="h-9 px-4 bg-[#7C1D28] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Empty Trash
              </button>
            )}
          </div>

          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            {trashedOrders.length === 0 ? (
              <p className="p-8 text-sm text-[#66635D]">Order Trash is empty.</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                    <th className="px-4 py-3 font-medium">Order</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Last Status</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium">Trashed</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE7]">
                  {trashedOrders.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-mono font-semibold text-[#141413]">{entry.id}</p>
                        <p className="text-[11px] text-[#66635D]">
                          {new Date(entry.order.createdAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#141413]">{entry.order.customerName}</p>
                        <p className="text-[11px] text-[#66635D]">
                          {entry.order.phone} · {entry.order.district}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#66635D]">
                        {getStatusLabel(entry.order.orderStatus, lang)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                        {formatBDT(entry.order.total)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#66635D]">
                        <p>{new Date(entry.trashedAt).toLocaleString()}</p>
                        <p className="text-[11px]">by {entry.trashedBy}</p>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={restoringId === entry.id}
                          onClick={() => void handleRestore(entry.id)}
                          className="h-8 px-3 border border-[#141413] text-[#141413] text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[#141413] hover:text-white disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          {restoringId === entry.id ? 'Restoring...' : 'Restore'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTrashedOrder(entry.id)}
                          className="h-8 px-3 border border-[#E5C9CD] text-[#7C1D28] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#7C1D28]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Delete Forever
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Toolbar */}
          <div className="bg-white border border-[#E6E3DD] p-4 flex flex-col lg:flex-row gap-3">
            <input
              type="search"
              placeholder="Search Order ID, customer name, or phone..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="flex-1 h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | OrderStatus);
                setPage(1);
              }}
              className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
            >
              <option value="all">All Statuses</option>
              {ALL_ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {getStatusLabel(s, lang)}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Date from"
              className="h-9 px-2 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Date to"
              className="h-9 px-2 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
            />
            <button
              type="button"
              onClick={() => exportOrdersToCsv(filtered)}
              className="h-9 px-4 border border-[#141413] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#141413] hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV / Excel
            </button>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div className="bg-[#141413] text-white px-4 py-3 flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono font-medium">
                {selectedIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as OrderStatus)}
                  className="h-8 px-2 bg-white text-[#141413] text-xs"
                >
                  {ALL_ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {getStatusLabel(s, lang)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={bulkApplying}
                  onClick={() => void handleBulkApplyStatus()}
                  className="h-8 px-3 bg-white text-[#141413] font-medium hover:bg-[#F4F2EE] disabled:opacity-50"
                >
                  {bulkApplying ? 'Updating...' : 'Apply Status'}
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  exportOrdersToCsv(orders.filter((o) => selectedSet.has(o.id)))
                }
                className="h-8 px-3 border border-white/30 text-white hover:border-white inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export Selected
              </button>
              {canDeleteOrders && (
                <button
                  type="button"
                  onClick={() => onBulkTrashOrders(selectedIds)}
                  className="h-8 px-3 bg-[#7C1D28] text-white font-medium inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Move to Trash
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="ml-auto text-white/70 hover:text-white underline"
              >
                Clear
              </button>
            </div>
          )}

          {/* Orders Table */}
          <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
            {pagedOrders.length === 0 ? (
              <p className="p-8 text-sm text-[#66635D]">No matching orders found.</p>
            ) : (
              <table className="w-full text-left text-xs border-collapse tabular-nums">
                <thead>
                  <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                    <th className="pl-4 pr-2 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleAllOnPage}
                        aria-label="Select all orders on page"
                        className="accent-[#141413]"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Order</th>
                    <th className="px-4 py-3 font-medium">Customer</th>
                    <th className="px-4 py-3 font-medium">Risk</th>
                    <th className="px-4 py-3 font-medium">Payment</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Total</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE7]">
                  {pagedOrders.map((o) => {
                    const profile = customerProfileMap.get(normalizePhoneKey(o.phone));
                    const isChecked = selectedSet.has(o.id);
                    const riskTone =
                      profile?.riskLevel === 'trusted'
                        ? 'text-[#2D6247]'
                        : profile?.riskLevel === 'review'
                        ? 'text-[#7C1D28]'
                        : 'text-[#66635D]';
                    return (
                      <tr key={o.id} className={isChecked ? 'bg-[#F4F2EE]/70' : 'hover:bg-[#FAFAF8]'}>
                        <td className="pl-4 pr-2 py-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleOne(o.id)}
                            aria-label={`Select order ${o.id}`}
                            className="accent-[#141413]"
                          />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono font-semibold text-[#141413]">{o.id}</p>
                          <p className="text-[11px] text-[#66635D]">
                            {new Date(o.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#141413]">{o.customerName}</p>
                          <p className="text-[11px] text-[#66635D]">{o.phone} · {o.district}</p>
                        </td>
                        <td className={`px-4 py-3 font-medium whitespace-nowrap ${riskTone}`}>
                          {profile?.riskLabel || 'New'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={o.paymentStatus}
                            onChange={(e) =>
                              onUpdateOrder(o, { paymentStatus: e.target.value as PaymentStatus })
                            }
                            className="h-8 px-2 bg-white border border-[#E6E3DD] text-[11px]"
                          >
                            <option value="Pending">Pending</option>
                            <option value="Verified">Verified</option>
                            <option value="Failed">Failed</option>
                          </select>
                          <p className="text-[10px] text-[#66635D] mt-0.5">{o.paymentMethod}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <select
                            value={o.orderStatus}
                            onChange={(e) =>
                              onUpdateOrder(o, { orderStatus: e.target.value as OrderStatus })
                            }
                            className="h-8 px-2 bg-white border border-[#E6E3DD] text-[11px]"
                          >
                            {ALL_ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {getStatusLabel(s, lang)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                          {formatBDT(o.total)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => openOrderDetail(o)}
                            title="Order Details"
                            className="p-1.5 border border-[#E6E3DD] hover:border-[#141413] text-[#141413]"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewInvoice(o)}
                            title="Print Invoice"
                            className="p-1.5 border border-[#E6E3DD] hover:border-[#141413] text-[#141413]"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onViewLabel(o)}
                            title="Print Shipping Label"
                            className="p-1.5 border border-[#E6E3DD] hover:border-[#141413] text-[#141413]"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDeleteOrders && (
                            <button
                              type="button"
                              onClick={() => onTrashOrder(o)}
                              title="Move to Trash"
                              className="p-1.5 border border-[#E6E3DD] hover:border-[#7C1D28] text-[#66635D] hover:text-[#7C1D28]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-[#66635D]">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-3 border border-[#E6E3DD] bg-white disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-mono">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 px-3 border border-[#E6E3DD] bg-white disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Order Detail Modal / Drawer */}
      {activeOrder && (() => {
        const profile = customerProfileMap.get(normalizePhoneKey(activeOrder.phone));
        const draftDiscount = Math.max(0, Number(editDraft.discount ?? activeOrder.discount ?? 0));
        const draftDelivery = Math.max(0, Number(editDraft.deliveryFee ?? activeOrder.deliveryFee ?? 0));
        const previewTotal = Math.max(0, activeOrder.subtotal - draftDiscount + draftDelivery);

        return (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-[#E6E3DD] max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-[#E6E3DD] pb-4">
                <div>
                  <h2 className="font-serif text-2xl font-normal text-[#141413]">
                    Order <span className="font-mono">{activeOrder.id}</span>
                  </h2>
                  <p className="text-xs text-[#66635D] mt-0.5">
                    Placed {new Date(activeOrder.createdAt).toLocaleString()} · {activeOrder.paymentMethod} ({activeOrder.paymentStatus})
                    {activeOrder.paymentTrxId ? ` · TrxID: ${activeOrder.paymentTrxId}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onViewInvoice(activeOrder)}
                    className="h-8 px-3 border border-[#E6E3DD] text-xs inline-flex items-center gap-1 hover:border-[#141413]"
                  >
                    <FileText className="w-3.5 h-3.5" /> Invoice
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewLabel(activeOrder)}
                    className="h-8 px-3 border border-[#E6E3DD] text-xs inline-flex items-center gap-1 hover:border-[#141413]"
                  >
                    <Printer className="w-3.5 h-3.5" /> Label
                  </button>
                  <button
                    type="button"
                    onClick={closeDetail}
                    aria-label="Close"
                    className="p-1.5 text-[#66635D] hover:text-[#141413]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Section 1: Product Information & Editable Totals */}
                <div className="border border-[#E6E3DD] p-5 space-y-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D]">
                    Product Information
                  </h3>
                  <div className="divide-y divide-[#F0EDE7]">
                    {activeOrder.items.map((item, idx) => (
                      <div key={`${item.productId}-${idx}`} className="py-3 flex gap-3 items-center">
                        <SafeImage
                          src={item.image}
                          alt={item.name}
                          className="w-12 h-14 object-cover bg-[#F4F2EE] border border-[#E6E3DD] shrink-0"
                        />
                        <div className="flex-1 min-w-0 text-xs">
                          <p className="font-medium text-[#141413] truncate">{item.name}</p>
                          <p className="text-[#66635D] font-mono">
                            SKU: {item.sku || productSkuMap.get(item.productId) || 'N/A'}
                          </p>
                          <p className="text-[#66635D]">
                            {item.color} · {item.size} · {formatBDT(item.price)} × {item.quantity}
                          </p>
                        </div>
                        <span className="text-xs font-semibold tabular-nums">
                          {formatBDT(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-3 border-t border-[#E6E3DD] text-xs space-y-2 tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#66635D]">Subtotal</span>
                      <span>{formatBDT(activeOrder.subtotal)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-[#2D6247]">Discount (৳)</label>
                      <input
                        type="number"
                        min={0}
                        value={draftDiscount}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            discount: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-28 h-8 px-2 bg-[#FAFAF8] border border-[#E6E3DD] text-right tabular-nums"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-[#66635D]">Delivery Charge (৳)</label>
                      <input
                        type="number"
                        min={0}
                        value={draftDelivery}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            deliveryFee: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-28 h-8 px-2 bg-[#FAFAF8] border border-[#E6E3DD] text-right tabular-nums"
                      />
                    </div>
                    <div className="flex justify-between font-semibold text-sm pt-2 border-t border-[#E6E3DD]">
                      <span>Total Amount</span>
                      <span>{formatBDT(previewTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Section 2: Customer Information & Risk */}
                <div className="border border-[#E6E3DD] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D]">
                      Customer Information
                    </h3>
                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${activeOrder.phone}`}
                        className="h-7 px-2.5 border border-[#E6E3DD] text-[11px] font-medium inline-flex items-center gap-1 hover:border-[#141413]"
                      >
                        <Phone className="w-3 h-3" /> Call
                      </a>
                      <a
                        href={getWhatsAppUrl(
                          activeOrder.phone,
                          `Hello ${activeOrder.customerName}, regarding your Rupkotha order ${activeOrder.id}.`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2.5 bg-[#2D6247] text-white text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-90"
                      >
                        <MessageCircle className="w-3 h-3" /> WhatsApp
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <input
                      type="text"
                      value={editDraft.customerName ?? activeOrder.customerName}
                      onChange={(e) => setEditDraft({ ...editDraft, customerName: e.target.value })}
                      placeholder="Customer Name"
                      className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD]"
                    />
                    <input
                      type="text"
                      value={editDraft.phone ?? activeOrder.phone}
                      onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })}
                      placeholder="Phone"
                      className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] font-mono"
                    />
                    <input
                      type="text"
                      value={editDraft.district ?? activeOrder.district}
                      onChange={(e) => setEditDraft({ ...editDraft, district: e.target.value })}
                      placeholder="District"
                      className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD]"
                    />
                    <input
                      type="text"
                      value={editDraft.address ?? activeOrder.address}
                      onChange={(e) => setEditDraft({ ...editDraft, address: e.target.value })}
                      placeholder="Delivery Address"
                      className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD]"
                    />
                  </div>

                  {profile && (
                    <div className="p-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#141413]">{profile.riskLabel}</span>
                        <span className="font-mono text-[#66635D]">
                          {profile.totalOrders} total orders · {profile.delivered} delivered · {profile.cancelled} cancelled · {profile.returned} returned
                        </span>
                      </div>
                      <p className="text-[#66635D]">{profile.explanation}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-[#66635D]">Courier Cost (৳)</span>
                      <input
                        type="number"
                        min={0}
                        value={editDraft.courierCost ?? activeOrder.courierCost ?? 0}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, courierCost: Number(e.target.value) || 0 })
                        }
                        className="w-full h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#66635D]">Refund Amount (৳)</span>
                      <input
                        type="number"
                        min={0}
                        value={editDraft.refundAmount ?? activeOrder.refundAmount ?? 0}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, refundAmount: Number(e.target.value) || 0 })
                        }
                        className="w-full h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="space-y-1 text-xs">
                    <label className="text-[#66635D]">Internal Administrative Notes</label>
                    <textarea
                      rows={2}
                      value={editDraft.internalNotes ?? activeOrder.internalNotes ?? ''}
                      onChange={(e) => setEditDraft({ ...editDraft, internalNotes: e.target.value })}
                      placeholder="Private staff notes (never visible to customers)"
                      className="w-full p-2.5 bg-[#FAFAF8] border border-[#E6E3DD]"
                    />
                  </div>
                </div>
              </div>

              {/* Courier Dispatch & Order Actions */}
              <div className="bg-[#FAFAF8] border border-[#E6E3DD] p-4 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <input
                  type="text"
                  placeholder="Courier name"
                  value={editDraft.courier ?? activeOrder.courier ?? ''}
                  onChange={(e) => setEditDraft({ ...editDraft, courier: e.target.value })}
                  className="h-9 px-3 bg-white border border-[#E6E3DD] text-xs sm:w-44"
                />
                <input
                  type="text"
                  placeholder="Tracking number"
                  value={editDraft.trackingNumber ?? activeOrder.trackingNumber ?? ''}
                  onChange={(e) => setEditDraft({ ...editDraft, trackingNumber: e.target.value })}
                  className="h-9 px-3 bg-white border border-[#E6E3DD] text-xs font-mono sm:w-48"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveDetail()}
                  className="h-9 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
                >
                  Save Changes
                </button>

                {canManageCouriers && (
                  <div className="flex items-center gap-2 sm:ml-auto">
                    <select
                      value={shipmentProvider}
                      onChange={(e) => setShipmentProvider(e.target.value as CourierProvider)}
                      className="h-9 px-2.5 bg-white border border-[#E6E3DD] text-xs"
                    >
                      <option value="steadfast">Steadfast</option>
                      <option value="redx">RedX</option>
                      <option value="pathao">Pathao</option>
                    </select>
                    <button
                      type="button"
                      disabled={creatingShip}
                      onClick={() => void handleDispatchCourier()}
                      className="h-9 px-4 border border-[#141413] bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#141413] hover:text-white disabled:opacity-50"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      {creatingShip ? 'Sending...' : 'Send to Courier'}
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 w-full pt-3 border-t border-[#E6E3DD]">
                  {activeOrder.orderStatus !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => onRequestCancelOrder(activeOrder)}
                      className="h-9 px-4 border border-[#E5C9CD] text-[#7C1D28] bg-white text-xs font-medium hover:border-[#7C1D28]"
                    >
                      Cancel Order
                    </button>
                  )}
                  {canDeleteOrders && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          closeDetail();
                          onTrashOrder(activeOrder);
                        }}
                        className="h-9 px-4 border border-[#E6E3DD] text-[#141413] bg-white text-xs font-medium inline-flex items-center gap-1.5 hover:border-[#7C1D28] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Move to Trash
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeDetail();
                          onDeleteOrderPermanent(activeOrder);
                        }}
                        className="h-9 px-4 bg-[#7C1D28] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 sm:ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Permanently
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Activity Timeline */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D]">
                  Activity Timeline
                </h3>
                <ol className="divide-y divide-[#F0EDE7] border border-[#E6E3DD] text-xs">
                  {[...activeOrder.statusHistory].reverse().map((entry, idx) => (
                    <li key={`${entry.timestamp}-${idx}`} className="px-4 py-2.5 flex justify-between gap-4">
                      <div>
                        <span className="font-medium text-[#141413]">{entry.status}</span>
                        {entry.note && <p className="text-[#66635D] mt-0.5">{entry.note}</p>}
                      </div>
                      <span className="font-mono text-[#66635D] shrink-0">
                        {new Date(entry.timestamp).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
