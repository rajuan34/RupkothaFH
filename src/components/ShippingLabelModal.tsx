import React from 'react';
import { Printer, X } from 'lucide-react';
import { Order, WebsiteSettings } from '../types';
import { formatBDT } from '../utils/validation';
import { STORE_CONTACT_PHONE } from '../data/catalog';

interface ShippingLabelModalProps {
  order: Order;
  settings: WebsiteSettings;
  onClose: () => void;
}

export function ShippingLabelModal({ order, settings, onClose }: ShippingLabelModalProps) {
  const codDue =
    order.paymentMethod === 'COD'
      ? order.dueOnDelivery ?? Math.max(0, order.total - (order.advancePaid || 0))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto print-only-area"
      role="dialog"
      aria-modal="true"
      aria-label={`Shipping Label ${order.id}`}
    >
      <div className="bg-white max-w-md w-full p-6 border-2 border-[#141413] shadow-2xl space-y-5 print-only-area">
        <div className="flex items-start justify-between border-b-2 border-[#141413] pb-3">
          <div>
            <p className="font-serif text-xl text-[#141413]">
              {settings.storeName || 'Rupkotha'}
            </p>
            <p className="text-[11px] text-[#66635D]">
              {settings.storeAddress || 'Ma Lokkhi Super Market, Trishal, Mymensingh'}
            </p>
            <p className="text-[11px] font-mono text-[#141413]">
              Hotline: {STORE_CONTACT_PHONE}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="no-print text-[#66635D] hover:text-[#141413]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between bg-[#F4F2EE] border border-[#E6E3DD] px-4 py-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#66635D]">Order ID</p>
            <p className="font-mono text-lg font-bold text-[#141413]">{order.id}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-[#66635D]">Courier</p>
            <p className="font-mono text-xs font-semibold text-[#141413]">
              {order.courier || 'Unassigned'}
            </p>
            {order.trackingNumber && (
              <p className="font-mono text-[11px] text-[#66635D]">{order.trackingNumber}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5 text-sm border-b border-[#E6E3DD] pb-4">
          <p className="text-[10px] uppercase tracking-wider text-[#66635D]">Deliver To</p>
          <p className="font-semibold text-base text-[#141413]">{order.customerName}</p>
          <p className="font-mono font-semibold text-[#141413]">{order.phone}</p>
          {order.altPhone && (
            <p className="font-mono text-xs text-[#66635D]">Alt: {order.altPhone}</p>
          )}
          <p className="text-[#141413] leading-snug">
            {order.address}
            {order.upazila ? `, ${order.upazila}` : ''}, <strong>{order.district}</strong>
          </p>
          {order.orderNotes && (
            <p className="text-xs text-[#7C1D28] pt-1">Note: {order.orderNotes}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs border-b border-[#E6E3DD] pb-4 tabular-nums">
          <div className="p-3 border border-[#E6E3DD]">
            <p className="text-[10px] uppercase text-[#66635D]">Payment</p>
            <p className="font-semibold text-[#141413] mt-0.5">{order.paymentMethod}</p>
          </div>
          <div className="p-3 border border-[#141413] bg-[#FAFAF8]">
            <p className="text-[10px] uppercase text-[#66635D]">Cash To Collect</p>
            <p className="font-mono text-base font-bold text-[#141413] mt-0.5">
              {codDue > 0 ? formatBDT(codDue) : 'PAID'}
            </p>
          </div>
        </div>

        <div className="text-xs space-y-1">
          <p className="text-[10px] uppercase tracking-wider text-[#66635D]">
            Contents ({order.items.reduce((s, i) => s + i.quantity, 0)} pcs)
          </p>
          {order.items.map((item, idx) => (
            <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
              <span className="truncate text-[#141413]">
                {item.name} ({item.color}/{item.size})
              </span>
              <span className="font-mono shrink-0">×{item.quantity}</span>
            </div>
          ))}
        </div>

        <div className="flex gap-3 pt-2 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 h-10 bg-[#141413] text-white text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-[#2A2927]"
          >
            <Printer className="w-4 h-4" />
            Print Label
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 border border-[#E6E3DD] text-xs font-medium text-[#141413]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
