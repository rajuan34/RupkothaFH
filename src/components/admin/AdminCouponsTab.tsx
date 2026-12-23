import React, { useState } from 'react';
import { Check, Edit3, Plus, Tag, Trash2, X } from 'lucide-react';
import { Coupon } from '../../types';
import { formatBDT } from '../../utils/validation';

interface AdminCouponsTabProps {
  coupons: Coupon[];
  onSaveCoupon: (coupon: Coupon) => Promise<void>;
  onDeleteCoupon: (coupon: Coupon) => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EMPTY_COUPON = (): Coupon => ({
  id: `cpn-${Date.now()}`,
  code: '',
  discountType: 'percentage',
  discountValue: 10,
  minOrderValue: 1000,
  expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  usageLimit: 100,
  usedCount: 0,
  active: true,
});

export function AdminCouponsTab({
  coupons,
  onSaveCoupon,
  onDeleteCoupon,
  onShowToast,
}: AdminCouponsTabProps) {
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editing) return;
    const code = editing.code.trim().toUpperCase();
    if (!code) {
      onShowToast('error', 'Coupon code is required.');
      return;
    }
    setSaving(true);
    try {
      await onSaveCoupon({
        ...editing,
        code,
        discountValue: Math.max(0, Number(editing.discountValue || 0)),
        minOrderValue: Math.max(0, Number(editing.minOrderValue || 0)),
        usageLimit: Math.max(1, Number(editing.usageLimit || 1)),
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <Tag className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Coupons &amp; Discounts</h2>
            <p className="text-xs text-[#66635D]">Manage promo codes, minimum spend, and expiry dates.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditing(EMPTY_COUPON())}
          className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Coupon
        </button>
      </div>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {coupons.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">No coupons created yet.</p>
        ) : (
          <table className="w-full text-left text-sm border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-xs text-[#66635D]">
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Discount</th>
                <th className="px-4 py-3 font-medium">Min Order</th>
                <th className="px-4 py-3 font-medium">Usage</th>
                <th className="px-4 py-3 font-medium">Expiry</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3 font-mono font-semibold text-xs">{c.code}</td>
                  <td className="px-4 py-3">
                    {c.discountType === 'percentage'
                      ? `${c.discountValue}%`
                      : formatBDT(c.discountValue)}
                  </td>
                  <td className="px-4 py-3 text-xs">{formatBDT(c.minOrderValue)}</td>
                  <td className="px-4 py-3 text-xs">
                    {c.usedCount} / {c.usageLimit}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#66635D]">{c.expiryDate}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className={c.active ? 'text-[#2D6247] font-medium' : 'text-[#66635D]'}>
                      {c.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...c })}
                      className="p-1.5 text-[#66635D] hover:text-[#141413]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCoupon(c)}
                      className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {coupons.some((c) => c.id === editing.id) ? 'Edit Coupon' : 'New Coupon'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-[#66635D] hover:text-[#141413]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Coupon Code *</label>
                <input
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  className="w-full h-10 px-3 border border-[#E6E3DD] font-mono uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Type</label>
                  <select
                    value={editing.discountType}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        discountType: e.target.value as 'percentage' | 'fixed',
                      })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (৳)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Value</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.discountValue}
                    onChange={(e) =>
                      setEditing({ ...editing, discountValue: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Min Order (৳)</label>
                  <input
                    type="number"
                    min="0"
                    value={editing.minOrderValue}
                    onChange={(e) =>
                      setEditing({ ...editing, minOrderValue: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Usage Limit</label>
                  <input
                    type="number"
                    min="1"
                    value={editing.usageLimit}
                    onChange={(e) =>
                      setEditing({ ...editing, usageLimit: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={editing.expiryDate}
                  onChange={(e) => setEditing({ ...editing, expiryDate: e.target.value })}
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#141413]"
                />
                Active
              </label>
            </div>
            <div className="px-6 py-4 bg-[#FAFAF8] border-t border-[#E6E3DD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
