import React, { useMemo, useState } from 'react';
import { MessageCircle, Phone, Trash2 } from 'lucide-react';
import { AbandonedCheckout, AbandonedStatus } from '../../types';
import { formatBDT } from '../../utils/validation';
import { getWhatsAppUrl } from '../../utils/customerRisk';

interface AdminAbandonedTabProps {
  checkouts: AbandonedCheckout[];
  onUpdate: (id: string, status: AbandonedStatus, notes: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClearAbandoned: (scope: 'dismissed' | 'all') => void;
}

export function AdminAbandonedTab({
  checkouts,
  onUpdate,
  onDelete,
  onClearAbandoned,
}: AdminAbandonedTabProps) {
  const [filter, setFilter] = useState<'all' | AbandonedStatus>('all');

  const potentialLostSales = useMemo(
    () =>
      checkouts
        .filter((c) => c.status === 'new' || c.status === 'contacted')
        .reduce((s, c) => s + c.subtotal, 0),
    [checkouts]
  );

  const dismissedCount = useMemo(
    () => checkouts.filter((c) => c.status === 'dismissed').length,
    [checkouts]
  );

  const filtered = useMemo(
    () => (filter === 'all' ? checkouts : checkouts.filter((c) => c.status === filter)),
    [checkouts, filter]
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div className="bg-white border border-[#E6E3DD] p-5">
          <p className="text-xs text-[#66635D]">Incomplete Checkouts</p>
          <p className="font-serif text-3xl text-[#141413] mt-1">{checkouts.length}</p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-5">
          <p className="text-xs text-[#66635D]">Recovered</p>
          <p className="font-serif text-3xl text-[#2D6247] mt-1">
            {checkouts.filter((c) => c.status === 'recovered').length}
          </p>
        </div>
        <div className="bg-white border border-[#E6E3DD] p-5">
          <p className="text-xs text-[#66635D]">Potential Lost Sales</p>
          <p className="font-serif text-3xl text-[#7C1D28] mt-1">{formatBDT(potentialLostSales)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DD]">
        <div className="flex items-center gap-5 overflow-x-auto">
          {(['all', 'new', 'contacted', 'recovered', 'dismissed'] as const).map((st) => {
            const count =
              st === 'all'
                ? checkouts.length
                : checkouts.filter((c) => c.status === st).length;
            const active = filter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`pb-3 text-xs font-medium capitalize border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#141413] text-[#141413]'
                    : 'border-transparent text-[#66635D] hover:text-[#141413]'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>

        {checkouts.length > 0 && (
          <div className="flex items-center gap-2 pb-2">
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={() => onClearAbandoned('dismissed')}
                className="h-8 px-3 border border-[#E6E3DD] bg-white text-xs text-[#141413] hover:border-[#7C1D28] hover:text-[#7C1D28]"
              >
                Clear Dismissed ({dismissedCount})
              </button>
            )}
            <button
              type="button"
              onClick={() => onClearAbandoned('all')}
              className="h-8 px-3 border border-[#E5C9CD] bg-white text-xs text-[#7C1D28] hover:border-[#7C1D28] inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">
            {checkouts.length === 0
              ? 'No abandoned checkouts recorded yet. Visitors who enter a mobile number at checkout without placing an order will appear here automatically.'
              : `No ${filter} checkouts found.`}
          </p>
        ) : (
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Cart Items</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Follow Up</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#141413]">{c.customerName || 'Guest visitor'}</p>
                    <p className="font-mono text-[#66635D]">{c.phone || '—'} · {c.district || '—'}</p>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    {c.items.map((i) => `${i.name} ×${i.quantity}`).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3 font-semibold">{formatBDT(c.subtotal)}</td>
                  <td className="px-4 py-3 text-[#66635D]">
                    {new Date(c.updatedAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={c.status}
                      onChange={(e) => onUpdate(c.id, e.target.value as AbandonedStatus, c.notes || '')}
                      className="h-8 px-2 bg-[#FAFAF8] border border-[#E6E3DD] text-[11px]"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="recovered">Recovered</option>
                      <option value="dismissed">Dismissed</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                    {c.phone && (
                      <>
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center p-1.5 border border-[#E6E3DD] hover:border-[#141413]"
                          title="Call customer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={getWhatsAppUrl(
                            c.phone,
                            `Hello ${c.customerName || 'there'}, we noticed you left items in your cart at Rupkotha. Would you like help completing your order?`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center p-1.5 bg-[#2D6247] text-white"
                          title="WhatsApp customer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDelete(c.id)}
                      className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
