import React, { useMemo, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { Order } from '../../types';
import { buildCustomerProfiles, getWhatsAppUrl } from '../../utils/customerRisk';
import { formatBDT } from '../../utils/validation';

interface AdminCustomersTabProps {
  orders: Order[];
}

export function AdminCustomersTab({ orders }: AdminCustomersTabProps) {
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<'all' | 'trusted' | 'moderate' | 'review' | 'new'>('all');

  const profiles = useMemo(() => buildCustomerProfiles(orders), [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (riskFilter !== 'all' && p.riskLevel !== riskFilter) return false;
      if (q) {
        return (
          p.customerName.toLowerCase().includes(q) ||
          p.phone.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [profiles, search, riskFilter]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E6E3DD] p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          placeholder="Search customer name, phone, or district..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1 h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
        />
        <select
          value={riskFilter}
          onChange={(e) =>
            setRiskFilter(e.target.value as 'all' | 'trusted' | 'moderate' | 'review' | 'new')
          }
          className="h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs"
        >
          <option value="all">All Customers</option>
          <option value="trusted">Trusted / Verified</option>
          <option value="new">New Customers</option>
          <option value="moderate">Moderate History</option>
          <option value="review">Confirm by Phone</option>
        </select>
      </div>

      <p className="text-xs text-[#66635D]">
        Classifications are calculated transparently from verified order delivery history only. Customers with insufficient history are never labelled as fraudulent.
      </p>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">No customer history found yet.</p>
        ) : (
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Orders</th>
                <th className="px-4 py-3 font-medium">Delivered</th>
                <th className="px-4 py-3 font-medium">Cancelled / Returned</th>
                <th className="px-4 py-3 font-medium">Spent</th>
                <th className="px-4 py-3 font-medium">Classification</th>
                <th className="px-4 py-3 font-medium text-right">Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {filtered.map((p) => {
                const badgeClass =
                  p.riskLevel === 'trusted'
                    ? 'text-[#2D6247] bg-[#F1F6F3] border-[#C5DDD0]'
                    : p.riskLevel === 'review'
                    ? 'text-[#7C1D28] bg-[#FAF3F4] border-[#E5C9CD]'
                    : 'text-[#66635D] bg-[#FAFAF8] border-[#E6E3DD]';
                return (
                  <tr key={p.phone}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#141413]">{p.customerName}</p>
                      <p className="font-mono text-[#66635D]">{p.phone} · {p.district}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold">{p.totalOrders}</td>
                    <td className="px-4 py-3 text-[#2D6247]">{p.delivered}</td>
                    <td className="px-4 py-3 text-[#7C1D28]">
                      {p.cancelled} / {p.returned}
                    </td>
                    <td className="px-4 py-3 font-medium">{formatBDT(p.totalSpent)}</td>
                    <td className="px-4 py-3 max-w-xs">
                      <span className={`inline-block px-2 py-0.5 border text-[11px] font-medium ${badgeClass}`}>
                        {p.riskLabel}
                        {p.deliveryRate !== null ? ` · ${p.deliveryRate}%` : ''}
                      </span>
                      <p className="text-[11px] text-[#66635D] mt-1">{p.explanation}</p>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <a
                        href={`tel:${p.phone}`}
                        className="inline-flex items-center p-1.5 border border-[#E6E3DD] hover:border-[#141413]"
                        title="Call"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={getWhatsAppUrl(p.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center p-1.5 bg-[#2D6247] text-white"
                        title="WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
