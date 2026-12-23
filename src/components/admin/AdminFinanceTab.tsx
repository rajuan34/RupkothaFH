import React, { useMemo, useState } from 'react';
import { BarChart3, Check, Plus, Trash2, X } from 'lucide-react';
import {
  ExpenseCategory,
  ExpenseEntry,
  IncomeCategory,
  IncomeEntry,
  Order,
  Product,
} from '../../types';
import { formatBDT } from '../../utils/validation';

interface AdminFinanceTabProps {
  orders: Order[];
  products: Product[];
  expenses: ExpenseEntry[];
  incomeEntries: IncomeEntry[];
  canManageFinance: boolean;
  onSaveExpense: (expense: ExpenseEntry) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
  onSaveIncome: (income: IncomeEntry) => Promise<void>;
  onDeleteIncome: (id: string) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

type PeriodFilter = 'daily' | 'weekly' | 'monthly' | 'all';

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  product_purchase: 'Product Purchase',
  courier: 'Courier / Delivery',
  packaging: 'Packaging',
  marketing: 'Marketing / Ads',
  other: 'Other Expense',
};

const INCOME_LABELS: Record<IncomeCategory, string> = {
  wholesale: 'Wholesale',
  adjustment: 'Adjustment',
  other: 'Other Income',
};

function getPeriodStart(period: PeriodFilter): Date | null {
  const now = new Date();
  if (period === 'daily') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'weekly') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  if (period === 'monthly') return new Date(now.getFullYear(), now.getMonth(), 1);
  return null;
}

export function AdminFinanceTab({
  orders,
  products,
  expenses,
  incomeEntries,
  canManageFinance,
  onSaveExpense,
  onDeleteExpense,
  onSaveIncome,
  onDeleteIncome,
  onShowToast,
}: AdminFinanceTabProps) {
  const [period, setPeriod] = useState<PeriodFilter>('monthly');
  const [newExpense, setNewExpense] = useState<ExpenseEntry | null>(null);
  const [newIncome, setNewIncome] = useState<IncomeEntry | null>(null);
  const [saving, setSaving] = useState(false);

  const summary = useMemo(() => {
    const start = getPeriodStart(period);
    const costMap = new Map<string, number>();
    products.forEach((p) => {
      if (typeof p.costPrice === 'number') costMap.set(p.id, p.costPrice);
    });

    const pOrders = orders.filter((o) => !start || new Date(o.createdAt) >= start);
    const pExpenses = expenses.filter(
      (e) => !start || new Date(`${e.expenseDate}T12:00:00`) >= start
    );
    const pIncome = incomeEntries.filter(
      (e) => !start || new Date(`${e.entryDate}T12:00:00`) >= start
    );

    let salesRevenue = 0;
    let cogs = 0;
    let deliveryCollected = 0;
    let courierCosts = 0;
    let refunds = 0;
    let collectedPayments = 0;
    let outstandingPayments = 0;

    for (const o of pOrders) {
      refunds += o.refundAmount || 0;
      courierCosts += o.courierCost || 0;
      if (o.orderStatus === 'Cancelled' || o.orderStatus === 'Returned') continue;
      salesRevenue += o.total;
      deliveryCollected += o.deliveryFee || 0;

      if (o.paymentStatus === 'Verified' || o.orderStatus === 'Delivered') {
        collectedPayments += o.total;
      } else {
        const adv = o.advancePaid || 0;
        collectedPayments += Math.min(adv, o.total);
        outstandingPayments += Math.max(0, o.total - adv);
      }

      for (const item of o.items) {
        const unitCost =
          typeof item.costPrice === 'number'
            ? item.costPrice
            : costMap.get(item.productId) || 0;
        cogs += unitCost * item.quantity;
      }
    }

    const otherIncome = pIncome.reduce((s, e) => s + e.amount, 0);
    const totalExpenses = pExpenses.reduce((s, e) => s + e.amount, 0);
    const grossProfit = salesRevenue + otherIncome - cogs;
    const netProfit = grossProfit - totalExpenses - courierCosts - refunds;
    const totalRevenue = salesRevenue + otherIncome;
    const marginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    const byCategory = new Map<ExpenseCategory, number>();
    for (const e of pExpenses) {
      byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount);
    }

    return {
      salesRevenue,
      otherIncome,
      totalRevenue,
      cogs,
      deliveryCollected,
      courierCosts,
      totalExpenses,
      refunds,
      grossProfit,
      netProfit,
      marginPct,
      collectedPayments,
      outstandingPayments,
      pExpenses,
      pIncome,
      byCategory,
    };
  }, [orders, products, expenses, incomeEntries, period]);

  const handleSaveExpense = async () => {
    if (!newExpense) return;
    if (!Number.isFinite(newExpense.amount) || newExpense.amount <= 0) {
      onShowToast('error', 'Enter a valid expense amount.');
      return;
    }
    setSaving(true);
    try {
      await onSaveExpense(newExpense);
      setNewExpense(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveIncome = async () => {
    if (!newIncome) return;
    if (!Number.isFinite(newIncome.amount) || newIncome.amount <= 0) {
      onShowToast('error', 'Enter a valid income amount.');
      return;
    }
    setSaving(true);
    try {
      await onSaveIncome(newIncome);
      setNewIncome(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Profit &amp; Loss Statement</h2>
            <p className="text-xs text-[#66635D]">
              Calculated from verified database orders, COGS, expenses, refunds, and extra income.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['daily', 'Today'],
              ['weekly', '7 Days'],
              ['monthly', 'This Month'],
              ['all', 'All Time'],
            ] as [PeriodFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`px-3 py-1.5 text-xs font-medium ${
                period === id
                  ? 'bg-[#141413] text-white'
                  : 'bg-[#F4F2EE] text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary Financial KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Total Revenue</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">
            {formatBDT(summary.totalRevenue)}
          </p>
          <p className="text-[11px] text-[#66635D] mt-1">
            Sales {formatBDT(summary.salesRevenue)} + Other {formatBDT(summary.otherIncome)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Gross Profit</p>
          <p className="font-serif text-2xl text-[#141413] mt-1">
            {formatBDT(summary.grossProfit)}
          </p>
          <p className="text-[11px] text-[#66635D] mt-1">COGS: {formatBDT(summary.cogs)}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Expenses &amp; Refunds</p>
          <p className="font-serif text-2xl text-[#7C1D28] mt-1">
            {formatBDT(summary.totalExpenses + summary.courierCosts + summary.refunds)}
          </p>
          <p className="text-[11px] text-[#66635D] mt-1">
            OpEx {formatBDT(summary.totalExpenses)} · Courier {formatBDT(summary.courierCosts)} · Refunds {formatBDT(summary.refunds)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-4">
          <p className="text-xs text-[#66635D]">Net Profit ({summary.marginPct.toFixed(1)}%)</p>
          <p
            className={`font-serif text-2xl mt-1 ${
              summary.netProfit >= 0 ? 'text-[#2D6247]' : 'text-[#7C1D28]'
            }`}
          >
            {formatBDT(summary.netProfit)}
          </p>
          <p className="text-[11px] text-[#66635D] mt-1">
            Collected {formatBDT(summary.collectedPayments)} · Due {formatBDT(summary.outstandingPayments)}
          </p>
        </div>
      </div>

      {/* Category breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
        {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((cat) => (
          <div key={cat} className="bg-white border border-[#E6E3DD] px-4 py-3">
            <p className="text-[11px] text-[#66635D]">{EXPENSE_LABELS[cat]}</p>
            <p className="text-base font-semibold text-[#141413] mt-0.5">
              {formatBDT(summary.byCategory.get(cat) || 0)}
            </p>
          </div>
        ))}
      </div>

      {/* Expenses & Income Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E6E3DD]">
          <div className="px-5 py-3.5 border-b border-[#E6E3DD] flex items-center justify-between">
            <h3 className="text-sm font-semibold">Expenses</h3>
            {canManageFinance && (
              <button
                type="button"
                onClick={() =>
                  setNewExpense({
                    id: `exp-${Date.now()}`,
                    category: 'marketing',
                    amount: 0,
                    description: '',
                    expenseDate: new Date().toISOString().slice(0, 10),
                  })
                }
                className="h-8 px-3 bg-[#141413] text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Expense
              </button>
            )}
          </div>
          {summary.pExpenses.length === 0 ? (
            <p className="p-6 text-xs text-[#66635D]">No expenses recorded in this period.</p>
          ) : (
            <div className="divide-y divide-[#F0EDE7] max-h-80 overflow-y-auto tabular-nums">
              {summary.pExpenses.map((e) => (
                <div key={e.id} className="px-5 py-3 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#141413] truncate">
                      {e.description || EXPENSE_LABELS[e.category]}
                    </p>
                    <p className="text-[#66635D]">
                      {EXPENSE_LABELS[e.category]} · {e.expenseDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-[#7C1D28]">{formatBDT(e.amount)}</span>
                    {canManageFinance && (
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(e.id)}
                        className="p-1 text-[#66635D] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E6E3DD]">
          <div className="px-5 py-3.5 border-b border-[#E6E3DD] flex items-center justify-between">
            <h3 className="text-sm font-semibold">Other Income</h3>
            {canManageFinance && (
              <button
                type="button"
                onClick={() =>
                  setNewIncome({
                    id: `inc-${Date.now()}`,
                    category: 'other',
                    amount: 0,
                    description: '',
                    entryDate: new Date().toISOString().slice(0, 10),
                  })
                }
                className="h-8 px-3 border border-[#E6E3DD] text-xs font-medium hover:border-[#141413] flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Income
              </button>
            )}
          </div>
          {summary.pIncome.length === 0 ? (
            <p className="p-6 text-xs text-[#66635D]">No extra income entries in this period.</p>
          ) : (
            <div className="divide-y divide-[#F0EDE7] max-h-80 overflow-y-auto tabular-nums">
              {summary.pIncome.map((inc) => (
                <div key={inc.id} className="px-5 py-3 flex items-center justify-between text-xs gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#141413] truncate">
                      {inc.description || INCOME_LABELS[inc.category]}
                    </p>
                    <p className="text-[#66635D]">
                      {INCOME_LABELS[inc.category]} · {inc.entryDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-[#2D6247]">{formatBDT(inc.amount)}</span>
                    {canManageFinance && (
                      <button
                        type="button"
                        onClick={() => onDeleteIncome(inc.id)}
                        className="p-1 text-[#66635D] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Expense Modal */}
      {newExpense && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">Record Expense</h3>
              <button type="button" onClick={() => setNewExpense(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Category</label>
                <select
                  value={newExpense.category}
                  onChange={(e) =>
                    setNewExpense({ ...newExpense, category: e.target.value as ExpenseCategory })
                  }
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                >
                  {(Object.keys(EXPENSE_LABELS) as ExpenseCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EXPENSE_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Amount (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={newExpense.amount}
                    onChange={(e) =>
                      setNewExpense({ ...newExpense, amount: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Date</label>
                  <input
                    type="date"
                    value={newExpense.expenseDate}
                    onChange={(e) =>
                      setNewExpense({ ...newExpense, expenseDate: e.target.value })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Description</label>
                <input
                  value={newExpense.description}
                  onChange={(e) =>
                    setNewExpense({ ...newExpense, description: e.target.value })
                  }
                  placeholder="e.g. Facebook ads campaign"
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAF8] border-t border-[#E6E3DD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewExpense(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveExpense}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Save Expense
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Income Modal */}
      {newIncome && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">Record Income</h3>
              <button type="button" onClick={() => setNewIncome(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Category</label>
                <select
                  value={newIncome.category}
                  onChange={(e) =>
                    setNewIncome({ ...newIncome, category: e.target.value as IncomeCategory })
                  }
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                >
                  {(Object.keys(INCOME_LABELS) as IncomeCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {INCOME_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Amount (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={newIncome.amount}
                    onChange={(e) =>
                      setNewIncome({ ...newIncome, amount: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Date</label>
                  <input
                    type="date"
                    value={newIncome.entryDate}
                    onChange={(e) =>
                      setNewIncome({ ...newIncome, entryDate: e.target.value })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Description</label>
                <input
                  value={newIncome.description}
                  onChange={(e) =>
                    setNewIncome({ ...newIncome, description: e.target.value })
                  }
                  placeholder="e.g. Bulk boutique order"
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                />
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAF8] border-t border-[#E6E3DD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewIncome(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveIncome}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Save Income
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
