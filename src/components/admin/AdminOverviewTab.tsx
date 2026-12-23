import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Package,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  ExpenseEntry,
  IncomeEntry,
  Language,
  Order,
  Product,
  SearchLogEntry,
} from '../../types';
import { getStatusLabel } from '../../utils/translations';
import { formatBDT } from '../../utils/validation';

interface AdminOverviewTabProps {
  lang: Language;
  orders: Order[];
  products: Product[];
  expenses: ExpenseEntry[];
  incomeEntries: IncomeEntry[];
  searchLogs: SearchLogEntry[];
  canViewFinance: boolean;
  onNavigateTab: (tab: string) => void;
  onOpenOrder: (order: Order) => void;
}

type DatePreset = 'today' | '7d' | '30d' | 'month' | 'all' | 'custom';

function getStartDate(preset: DatePreset, customFrom: string): Date | null {
  const now = new Date();
  if (preset === 'today') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  if (preset === '7d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (preset === '30d') {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (preset === 'month') {
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }
  if (preset === 'custom' && customFrom) {
    return new Date(`${customFrom}T00:00:00`);
  }
  return null;
}

export function AdminOverviewTab({
  lang,
  orders,
  products,
  expenses,
  incomeEntries,
  searchLogs,
  canViewFinance,
  onNavigateTab,
  onOpenOrder,
}: AdminOverviewTabProps) {
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const filteredOrders = useMemo(() => {
    const start = getStartDate(datePreset, customFrom);
    const end =
      datePreset === 'custom' && customTo ? new Date(`${customTo}T23:59:59.999`) : null;
    return orders.filter((o) => {
      const dt = new Date(o.createdAt);
      if (start && dt < start) return false;
      if (end && dt > end) return false;
      return true;
    });
  }, [orders, datePreset, customFrom, customTo]);

  const metrics = useMemo(() => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const productCostMap = new Map<string, number>();
    products.forEach((p) => {
      if (typeof p.costPrice === 'number') productCostMap.set(p.id, p.costPrice);
    });

    let todayOrders = 0;
    let todaySales = 0;
    let monthlySales = 0;

    for (const o of orders) {
      const dt = new Date(o.createdAt);
      const valid = o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned';
      if (dt >= todayStart) {
        todayOrders += 1;
        if (valid) todaySales += o.total;
      }
      if (dt >= monthStart && valid) {
        monthlySales += o.total;
      }
    }

    let totalRevenue = 0;
    let cogs = 0;
    let refunds = 0;
    const statusCounts: Record<string, number> = {
      Pending: 0,
      Confirmed: 0,
      Processing: 0,
      Shipped: 0,
      Delivered: 0,
      Cancelled: 0,
    };

    for (const o of filteredOrders) {
      if (o.orderStatus === 'Order Placed') statusCounts.Pending += 1;
      else if (o.orderStatus === 'Order Confirmed') statusCounts.Confirmed += 1;
      else if (o.orderStatus === 'Processing' || o.orderStatus === 'Packed')
        statusCounts.Processing += 1;
      else if (o.orderStatus === 'Shipped' || o.orderStatus === 'Out for Delivery')
        statusCounts.Shipped += 1;
      else if (o.orderStatus === 'Delivered') statusCounts.Delivered += 1;
      else if (o.orderStatus === 'Cancelled' || o.orderStatus === 'Returned')
        statusCounts.Cancelled += 1;

      refunds += o.refundAmount || 0;
      if (o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned') {
        totalRevenue += o.total;
        for (const item of o.items) {
          const unitCost =
            typeof item.costPrice === 'number'
              ? item.costPrice
              : productCostMap.get(item.productId) || 0;
          cogs += unitCost * item.quantity;
        }
      }
    }

    const start = getStartDate(datePreset, customFrom);
    const end =
      datePreset === 'custom' && customTo ? new Date(`${customTo}T23:59:59.999`) : null;

    const totalExpenses = expenses
      .filter((e) => {
        const d = new Date(`${e.expenseDate}T12:00:00`);
        if (start && d < start) return false;
        if (end && d > end) return false;
        return true;
      })
      .reduce((s, e) => s + e.amount, 0);

    const otherIncome = incomeEntries
      .filter((e) => {
        const d = new Date(`${e.entryDate}T12:00:00`);
        if (start && d < start) return false;
        if (end && d > end) return false;
        return true;
      })
      .reduce((s, e) => s + e.amount, 0);

    const netProfit = totalRevenue + otherIncome - cogs - totalExpenses - refunds;

    let outOfStockProducts = 0;
    for (const p of products) {
      const stocks = Object.values(p.variantStock || {});
      const totalStock = stocks.reduce((s, v) => s + (typeof v === 'number' ? v : 0), 0);
      if (totalStock <= 0) {
        outOfStockProducts += 1;
      }
    }

    return {
      todayOrders,
      todaySales,
      monthlySales,
      totalRevenue,
      totalExpenses,
      cogs,
      netProfit,
      statusCounts,
      outOfStockProducts,
    };
  }, [orders, filteredOrders, products, expenses, incomeEntries, datePreset, customFrom, customTo]);

  // Real 7-day sales chart from database orders
  const dailySeries = useMemo(() => {
    const days: { key: string; label: string; sales: number; orders: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        month: 'short',
        day: 'numeric',
      });
      days.push({ key, label, sales: 0, orders: 0 });
    }
    const map = new Map(days.map((d) => [d.key, d]));
    for (const o of orders) {
      const key = o.createdAt.slice(0, 10);
      const entry = map.get(key);
      if (entry) {
        entry.orders += 1;
        if (o.orderStatus !== 'Cancelled' && o.orderStatus !== 'Returned') {
          entry.sales += o.total;
        }
      }
    }
    return days;
  }, [orders, lang]);

  const maxDailySales = Math.max(1, ...dailySeries.map((d) => d.sales));
  const zeroResultSearches = searchLogs.filter((s) => s.resultCount === 0).slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['today', 'Today'],
              ['7d', '7 Days'],
              ['30d', '30 Days'],
              ['month', 'This Month'],
              ['all', 'All Time'],
              ['custom', 'Custom'],
            ] as [DatePreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDatePreset(id)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                datePreset === id
                  ? 'bg-[#141413] text-white'
                  : 'bg-[#F4F2EE] text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {datePreset === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="h-8 px-2 border border-[#E6E3DD] bg-[#FAFAF8]"
            />
            <span className="text-[#66635D]">to</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="h-8 px-2 border border-[#E6E3DD] bg-[#FAFAF8]"
            />
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Today&apos;s Orders</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">{metrics.todayOrders}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Today&apos;s Sales</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">{formatBDT(metrics.todaySales)}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Monthly Sales</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">{formatBDT(metrics.monthlySales)}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total Revenue</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">{formatBDT(metrics.totalRevenue)}</p>
        </div>
        {canViewFinance && (
          <>
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">Total Expenses</p>
              <p className="font-serif text-2xl text-[#7C1D28] mt-1">
                {formatBDT(metrics.totalExpenses + metrics.cogs)}
              </p>
            </div>
            <div className="bg-white border border-[#E6E3DD] p-4">
              <p className="text-xs text-[#66635D]">Net Profit</p>
              <p
                className={`font-serif text-2xl mt-1 ${
                  metrics.netProfit >= 0 ? 'text-[#2D6247]' : 'text-[#7C1D28]'
                }`}
              >
                {formatBDT(metrics.netProfit)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Order Status Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 tabular-nums">
        {[
          { label: 'Pending', value: metrics.statusCounts.Pending, tone: 'text-[#141413]' },
          { label: 'Confirmed', value: metrics.statusCounts.Confirmed, tone: 'text-[#141413]' },
          { label: 'Processing', value: metrics.statusCounts.Processing, tone: 'text-[#141413]' },
          { label: 'Shipped', value: metrics.statusCounts.Shipped, tone: 'text-[#141413]' },
          { label: 'Delivered', value: metrics.statusCounts.Delivered, tone: 'text-[#2D6247]' },
          { label: 'Cancelled', value: metrics.statusCounts.Cancelled, tone: 'text-[#7C1D28]' },
          { label: 'Out of Stock', value: metrics.outOfStockProducts, tone: 'text-[#7C1D28]' },
        ].map((card) => (
          <div key={card.label} className="bg-white border border-[#E6E3DD] px-4 py-3">
            <p className="text-[11px] text-[#66635D]">{card.label}</p>
            <p className={`text-xl font-semibold mt-0.5 ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Chart + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E6E3DD] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#141413]" />
              <h2 className="text-sm font-semibold text-[#141413]">Last 7 Days Sales</h2>
            </div>
            <span className="text-xs text-[#66635D]">Live database orders</span>
          </div>

          <div className="h-48 flex items-end justify-between gap-2 pt-4">
            {dailySeries.map((day) => {
              const heightPct = day.sales > 0 ? Math.max(8, Math.round((day.sales / maxDailySales) * 100)) : 2;
              return (
                <div key={day.key} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-mono text-[#66635D] truncate max-w-full">
                    {day.sales > 0 ? formatBDT(day.sales) : '৳0'}
                  </span>
                  <div className="w-full h-32 flex items-end bg-[#F4F2EE]">
                    <div
                      className={`w-full transition-all ${day.sales > 0 ? 'bg-[#141413]' : 'bg-[#E6E3DD]'}`}
                      style={{ height: `${heightPct}%` }}
                      title={`${day.label}: ${formatBDT(day.sales)} (${day.orders} orders)`}
                    />
                  </div>
                  <span className="text-[10px] text-[#66635D] whitespace-nowrap">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-[#E6E3DD] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#7C1D28]" />
            <h2 className="text-sm font-semibold text-[#141413]">Action Needed</h2>
          </div>

          <div className="space-y-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="w-full flex items-center justify-between p-3 bg-[#FAFAF8] border border-[#E6E3DD] hover:border-[#141413]"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="w-3.5 h-3.5 text-[#141413]" />
                {metrics.statusCounts.Pending} pending orders to confirm
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('products')}
              className="w-full flex items-center justify-between p-3 bg-[#FAFAF8] border border-[#E6E3DD] hover:border-[#141413]"
            >
              <span className="flex items-center gap-2">
                <Package className="w-3.5 h-3.5 text-[#7C1D28]" />
                {metrics.outOfStockProducts} out-of-stock products
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {zeroResultSearches.length > 0 && (
              <div className="p-3 bg-[#FAF3F4] border border-[#E5C9CD] space-y-1">
                <p className="font-medium text-[#7C1D28]">Missed Search Demand</p>
                <p className="text-[#66635D]">
                  Customers searched with 0 results:{' '}
                  {Array.from(new Set(zeroResultSearches.map((s) => s.keyword))).join(', ')}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white border border-[#E6E3DD]">
        <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#141413]">Recent Orders</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="text-xs text-[#66635D] hover:text-[#141413]"
          >
            View All Orders
          </button>
        </div>
        {filteredOrders.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">No orders match the selected date range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] text-xs text-[#66635D] bg-[#FAFAF8]">
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {filteredOrders.slice(0, 8).map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => onOpenOrder(o)}
                    className="hover:bg-[#FAFAF8] cursor-pointer"
                  >
                    <td className="px-5 py-3 font-mono text-xs font-medium">{o.id}</td>
                    <td className="px-5 py-3">{o.customerName}</td>
                    <td className="px-5 py-3 text-xs text-[#66635D]">
                      {o.paymentMethod} · {o.paymentStatus}
                    </td>
                    <td className="px-5 py-3 text-xs">{getStatusLabel(o.orderStatus, lang)}</td>
                    <td className="px-5 py-3 text-right font-medium">{formatBDT(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
