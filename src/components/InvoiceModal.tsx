import React from 'react';
import { Printer, X } from 'lucide-react';
import { Language, Order, WebsiteSettings } from '../types';
import { getStatusLabel, TranslationSet } from '../utils/translations';
import { formatBDT } from '../utils/validation';
import { STORE_CONTACT_PHONE } from '../data/catalog';

interface InvoiceModalProps {
  order: Order;
  settings: WebsiteSettings;
  lang: Language;
  t: TranslationSet;
  onClose: () => void;
}

export function InvoiceModal({ order, settings, lang, t, onClose }: InvoiceModalProps) {
  const brandName = settings.storeName?.trim() || t.brandFull;
  const address =
    lang === 'bn'
      ? settings.storeAddressBn?.trim() || settings.storeAddress?.trim() || 'মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহ'
      : settings.storeAddress?.trim() || 'Ma Lokkhi Super Market, Trishal, Mymensingh';
  const phone = STORE_CONTACT_PHONE;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto print-only-area"
      role="dialog"
      aria-modal="true"
      aria-label={`${t.invoice} ${order.id}`}
    >
      <div className="bg-white max-w-2xl w-full p-6 sm:p-10 border border-[#E6E3DD] shadow-2xl space-y-8 print-only-area">
        <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#E6E3DD]">
          <div>
            <h2 className="font-serif text-2xl font-normal text-[#141413]">{brandName}</h2>
            <p className="text-xs text-[#66635D] mt-1">
              {address} · {phone}
            </p>
          </div>
          <div className="flex items-start gap-4">
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#141413]">
                {t.invoice}
              </p>
              <p className="font-mono text-sm text-[#141413] mt-0.5">{order.id}</p>
              <p className="text-xs text-[#66635D] tabular-nums">
                {new Date(order.createdAt).toLocaleDateString()}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="no-print text-[#66635D] hover:text-[#141413]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D] mb-2">
              {t.billedTo}
            </h3>
            <p className="font-medium text-[#141413]">{order.customerName}</p>
            <p className="text-[#66635D] tabular-nums">{order.phone}</p>
            <p className="text-[#66635D]">
              {order.address}
              {order.upazila ? `, ${order.upazila}` : ''}, {order.district}
            </p>
          </div>
          <div className="space-y-1 sm:text-right">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#66635D] mb-2">
              {t.paymentInfo}
            </h3>
            <p className="text-[#141413]">
              {order.paymentMethod === 'COD' && order.advanceMethod
                ? `COD (Advance via ${order.advanceMethod})`
                : order.paymentMethod}{' '}
              · {order.paymentStatus}
            </p>
            {order.paymentTrxId && (
              <p className="text-xs text-[#66635D] font-mono">TrxID: {order.paymentTrxId}</p>
            )}
            <p className="text-xs text-[#66635D]">
              {getStatusLabel(order.orderStatus, lang)}
            </p>
            {order.courier && (
              <p className="text-xs text-[#66635D] font-mono">
                {order.courier}
                {order.trackingNumber ? ` · ${order.trackingNumber}` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-y border-[#E6E3DD] text-xs text-[#66635D]">
                <th className="py-3 font-medium">{t.item}</th>
                <th className="py-3 font-medium">{t.variant}</th>
                <th className="py-3 font-medium text-right">{t.qty}</th>
                <th className="py-3 font-medium text-right">{t.price}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7] text-[#141413]">
              {order.items.map((item, idx) => (
                <tr key={`${item.productId}-${idx}`}>
                  <td className="py-3.5 pr-4 font-medium">{item.name}</td>
                  <td className="py-3.5 pr-4 text-xs text-[#66635D]">
                    {item.color} · {item.size}
                  </td>
                  <td className="py-3.5 text-right tabular-nums">{item.quantity}</td>
                  <td className="py-3.5 text-right tabular-nums">
                    {formatBDT(item.price * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 text-sm tabular-nums text-right pt-4 border-t border-[#E6E3DD]">
          <div className="text-[#66635D]">
            {t.subtotal}: <span className="text-[#141413] ml-4">{formatBDT(order.subtotal)}</span>
          </div>
          {order.discount > 0 && (
            <div className="text-[#2D6247]">
              {t.discount}
              {order.couponCode ? ` (${order.couponCode})` : ''}:{' '}
              <span className="ml-4">−{formatBDT(order.discount)}</span>
            </div>
          )}
          <div className="text-[#66635D]">
            {t.deliveryFee}:{' '}
            <span className="text-[#141413] ml-4">
              {order.deliveryFee === 0 ? 'Free' : formatBDT(order.deliveryFee)}
            </span>
          </div>
          <div className="text-lg font-semibold text-[#141413] pt-2">
            {t.totalPayable}: <span className="ml-4">{formatBDT(order.total)}</span>
          </div>
          {order.paymentMethod === 'COD' && typeof order.advancePaid === 'number' && (
            <>
              <div className="text-xs text-[#7C1D28]">
                {t.advancePaidLabel}
                {order.advanceMethod ? ` (${order.advanceMethod})` : ''}:{' '}
                <span className="ml-4 font-medium">−{formatBDT(order.advancePaid)}</span>
              </div>
              <div className="text-sm font-semibold text-[#141413]">
                {t.remainingCodDue}:{' '}
                <span className="ml-4">
                  {formatBDT(order.dueOnDelivery ?? Math.max(0, order.total - order.advancePaid))}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex gap-3 pt-4 border-t border-[#E6E3DD] no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 h-11 bg-[#141413] text-white text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2927]"
          >
            <Printer className="w-4 h-4" />
            {t.printInvoice}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 px-6 border border-[#E6E3DD] text-xs font-medium text-[#141413] hover:border-[#141413]"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
