import React, { useCallback, useEffect, useState } from 'react';
import { Check, Search } from 'lucide-react';
import {
  Language,
  ORDER_FLOW_STATUSES,
  Order,
  OrderTracking,
} from '../types';
import { getStatusLabel, TranslationSet } from '../utils/translations';
import { formatBDT, isValidOrderId } from '../utils/validation';
import { lookupTrackingInSupabase } from '../lib/supabase';

interface OrderTrackingViewProps {
  orders: Order[];
  lang: Language;
  t: TranslationSet;
}

export function OrderTrackingView({ orders, lang, t }: OrderTrackingViewProps) {
  const [query, setQuery] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('order') || params.get('id') || '';
  });
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const performLookup = useCallback(
    async (rawQuery: string, syncUrl = true) => {
      const trimmed = rawQuery.trim();
      const cleaned = trimmed.toUpperCase();
      if (!cleaned) return;

      if (syncUrl && isValidOrderId(cleaned)) {
        const nextUrl = `/track-order?order=${encodeURIComponent(cleaned)}`;
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.replaceState({}, '', nextUrl);
        }
      }

      setLoading(true);
      setSearched(true);
      setResult(null);

      try {
        const localMatch = orders.find(
          (o) => o.id.toUpperCase() === cleaned || o.phone === trimmed
        );
        if (localMatch) {
          setResult({
            id: localMatch.id,
            orderStatus: localMatch.orderStatus,
            paymentStatus: localMatch.paymentStatus,
            courier: localMatch.courier,
            trackingNumber: localMatch.trackingNumber,
            itemCount: localMatch.items.reduce((sum, i) => sum + i.quantity, 0),
            total: localMatch.total,
            updatedAt:
              localMatch.statusHistory[localMatch.statusHistory.length - 1]?.timestamp ||
              localMatch.createdAt,
            statusHistory: localMatch.statusHistory,
          });
          return;
        }

        if (isValidOrderId(cleaned)) {
          const tracked = await lookupTrackingInSupabase(cleaned);
          if (tracked) {
            setResult(tracked);
            return;
          }
        }
      } catch (error) {
        console.warn('Tracking lookup failed:', error);
      } finally {
        setLoading(false);
      }
    },
    [orders]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialOrder = params.get('order') || params.get('id') || '';
    if (initialOrder) {
      performLookup(initialOrder, false);
    }
    // Run only once on mount for deep-linked tracking URLs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLookup(query, true);
  };

  const currentIdx = result ? ORDER_FLOW_STATUSES.indexOf(result.orderStatus) : -1;
  const isTerminalNegative =
    result?.orderStatus === 'Cancelled' || result?.orderStatus === 'Returned';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 py-14 lg:py-20">
      <div className="text-center max-w-xl mx-auto space-y-3 mb-10">
        <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413]">
          {t.trackingTitle}
        </h1>
        <p className="text-sm text-[#66635D] leading-relaxed">{t.trackingSubtitle}</p>
      </div>

      <form onSubmit={handleSearch} className="max-w-lg mx-auto flex gap-2 mb-14">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#66635D] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.orderIdPlaceholder}
            className="w-full h-12 pl-10 pr-4 bg-white border border-[#E6E3DD] text-sm font-mono text-[#141413]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-12 px-7 bg-[#141413] text-white text-xs font-medium tracking-wide hover:bg-[#2A2927] disabled:bg-[#66635D] whitespace-nowrap"
        >
          {loading ? t.loading : t.lookupOrder}
        </button>
      </form>

      {searched && !loading && !result && (
        <div className="bg-white border border-[#E6E3DD] p-10 text-center text-sm text-[#66635D]">
          {t.orderNotFound}
        </div>
      )}

      {result && (
        <div className="bg-white border border-[#E6E3DD] p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#E6E3DD]">
            <div>
              <p className="text-xs text-[#66635D]">{t.orderId}</p>
              <h2 className="font-mono text-xl font-medium text-[#141413] mt-0.5">
                {result.id}
              </h2>
              <p className="text-xs text-[#66635D] mt-1 tabular-nums">
                {result.itemCount} {t.item} · {formatBDT(result.total)} · {t.paymentStatus}:{' '}
                {result.paymentStatus}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-sm font-semibold text-[#141413]">
                {getStatusLabel(result.orderStatus, lang)}
              </p>
              {result.courier && (
                <p className="text-xs text-[#66635D] mt-1 font-mono">
                  {t.courier}: {result.courier}
                  {result.trackingNumber ? ` · ${result.trackingNumber}` : ''}
                </p>
              )}
            </div>
          </div>

          {isTerminalNegative ? (
            <div className="p-5 bg-[#FAF3F4] border border-[#E5C9CD] text-sm text-[#7C1D28]">
              {result.orderStatus === 'Cancelled'
                ? t.orderCancelledNotice
                : t.orderReturnedNotice}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-3">
              {ORDER_FLOW_STATUSES.map((status, idx) => {
                const completed = currentIdx >= idx;
                const active = currentIdx === idx;
                return (
                  <div
                    key={status}
                    className={`p-3 border text-left sm:text-center transition-colors ${
                      active
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : completed
                        ? 'bg-[#F4F2EE] text-[#141413] border-[#D8D3CA]'
                        : 'bg-white text-[#9E9B94] border-[#E6E3DD]'
                    }`}
                  >
                    <div className="flex sm:justify-center items-center gap-1.5 text-[11px] font-mono tabular-nums mb-1">
                      {completed && !active ? (
                        <Check className="w-3.5 h-3.5 text-[#2D6247]" />
                      ) : (
                        <span>0{idx + 1}</span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium leading-tight">
                      {getStatusLabel(status, lang)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {result.statusHistory?.length > 0 && (
            <div className="pt-4 border-t border-[#E6E3DD] space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D]">
                {t.statusUpdates}
              </h3>
              <ol className="divide-y divide-[#F0EDE7]">
                {[...result.statusHistory].reverse().map((entry, idx) => (
                  <li key={`${entry.timestamp}-${idx}`} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1 text-sm">
                    <div>
                      <span className="font-medium text-[#141413]">
                        {getStatusLabel(entry.status, lang)}
                      </span>
                      {entry.note && (
                        <p className="text-xs text-[#66635D] mt-0.5">{entry.note}</p>
                      )}
                    </div>
                    <span className="text-xs text-[#66635D] font-mono tabular-nums shrink-0">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
