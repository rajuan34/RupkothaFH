import React, { useCallback, useState } from 'react';
import { Check, Phone, Search, Shield } from 'lucide-react';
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

function phoneMatches(a: string, b: string): boolean {
  const digitsA = a.replace(/\D/g, '').slice(-10);
  const digitsB = b.replace(/\D/g, '').slice(-10);
  return digitsA.length >= 10 && digitsA === digitsB;
}

export function OrderTrackingView({ orders, lang, t }: OrderTrackingViewProps) {
  const [orderIdInput, setOrderIdInput] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('order') || params.get('id') || '';
  });
  const [phoneInput, setPhoneInput] = useState('');
  const [result, setResult] = useState<OrderTracking | null>(null);
  const [searched, setSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const performLookup = useCallback(
    async (rawId: string, rawPhone: string) => {
      const cleanedId = rawId.trim().toUpperCase();
      const cleanedPhone = rawPhone.trim();
      setErrorMsg('');
      setResult(null);

      if (!cleanedId || !cleanedPhone) {
        setErrorMsg(
          lang === 'bn'
            ? 'নিরাপত্তার জন্য অর্ডার আইডি এবং নিবন্ধিত ফোন নম্বর উভয়ই দিন।'
            : 'For your privacy, please enter both your Order ID and registered phone number.'
        );
        return;
      }

      if (isValidOrderId(cleanedId)) {
        const nextUrl = `/track-order?order=${encodeURIComponent(cleanedId)}`;
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.replaceState({}, '', nextUrl);
        }
      }

      setLoading(true);
      setSearched(true);

      try {
        // 1. Verify through backend endpoint (never exposes orders by ID alone)
        const apiRes = await fetch('/api/track-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: cleanedId, phone: cleanedPhone }),
        });

        if (apiRes.ok) {
          const data = (await apiRes.json()) as { tracking?: OrderTracking };
          if (data.tracking) {
            setResult(data.tracking);
            return;
          }
        }

        // 2. If server endpoint unavailable (503), check local session orders with matching phone + RPC
        if (apiRes.status === 503 || apiRes.status >= 500) {
          const localMatch = orders.find(
            (o) => o.id.toUpperCase() === cleanedId && phoneMatches(o.phone, cleanedPhone)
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

          if (isValidOrderId(cleanedId)) {
            const tracked = await lookupTrackingInSupabase(cleanedId, cleanedPhone);
            if (tracked) {
              setResult(tracked);
              return;
            }
          }
        }
      } catch {
        const localMatch = orders.find(
          (o) => o.id.toUpperCase() === cleanedId && phoneMatches(o.phone, cleanedPhone)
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
      } finally {
        setLoading(false);
      }
    },
    [orders, lang]
  );

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLookup(orderIdInput, phoneInput);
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
        <p className="text-xs text-[#66635D] inline-flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-[#2D6247]" />
          {lang === 'bn'
            ? 'আপনার গোপনীয়তা সুরক্ষার জন্য অর্ডার আইডি ও ফোন নম্বর উভয়ই যাচাই করা হয়।'
            : 'Both Order ID and registered phone number are required to protect customer privacy.'}
        </p>
      </div>

      <form
        onSubmit={handleSearch}
        className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-12 gap-3 mb-6"
      >
        <div className="relative sm:col-span-5">
          <Search className="w-4 h-4 text-[#66635D] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            required
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder={t.orderIdPlaceholder}
            className="w-full h-12 pl-10 pr-4 bg-white border border-[#E6E3DD] text-sm font-mono text-[#141413]"
          />
        </div>
        <div className="relative sm:col-span-4">
          <Phone className="w-4 h-4 text-[#66635D] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="tel"
            required
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder={lang === 'bn' ? 'ফোন নম্বর (01XXXXXXXXX)' : 'Phone (01XXXXXXXXX)'}
            className="w-full h-12 pl-10 pr-4 bg-white border border-[#E6E3DD] text-sm font-mono text-[#141413]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="sm:col-span-3 h-12 px-5 bg-[#141413] text-white text-xs font-medium tracking-wide hover:bg-[#2A2927] disabled:bg-[#66635D] whitespace-nowrap"
        >
          {loading ? t.loading : t.lookupOrder}
        </button>
      </form>

      {errorMsg && (
        <div className="max-w-2xl mx-auto mb-8 p-3 bg-[#FAF3F4] border border-[#E5C9CD] text-xs text-[#7C1D28] text-center">
          {errorMsg}
        </div>
      )}

      {searched && !loading && !result && !errorMsg && (
        <div className="bg-white border border-[#E6E3DD] p-10 text-center text-sm text-[#66635D]">
          {lang === 'bn'
            ? 'এই অর্ডার আইডি ও ফোন নম্বরের কোনো মিল পাওয়া যায়নি। তথ্য যাচাই করে আবার চেষ্টা করুন।'
            : 'No order matched both the Order ID and phone number. Please double-check your details.'}
        </div>
      )}

      {result && (
        <div className="bg-white border border-[#E6E3DD] p-6 sm:p-10 space-y-8 mt-8">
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
                  <li
                    key={`${entry.timestamp}-${idx}`}
                    className="py-3 flex flex-col sm:flex-row sm:justify-between gap-1 text-sm"
                  >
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
