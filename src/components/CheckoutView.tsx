import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Copy } from 'lucide-react';
import {
  AdvancePaymentMethod,
  AuthUser,
  BANGLADESH_DISTRICTS,
  COD_ADVANCE_AMOUNT,
  CartItem,
  Coupon,
  Language,
  Order,
  OrderTracking,
  PaymentMethod,
  WebsiteSettings,
} from '../types';
import { TranslationSet } from '../utils/translations';
import {
  calculateDiscount,
  copyTextToClipboard,
  formatBDT,
  generateOrderId,
  isValidBDPhone,
  normalizePhone,
} from '../utils/validation';
import { isSupabaseConfigured, submitOrderToSupabase } from '../lib/supabase';
import { trackBeginCheckout } from '../utils/analytics';
import { SafeImage } from './SafeImage';
import { BanglaQrCard } from './BanglaQrCard';

interface CheckoutViewProps {
  lang: Language;
  t: TranslationSet;
  settings: WebsiteSettings;
  user: AuthUser | null;
  cart: CartItem[];
  deliveryLocation: 'dhaka' | 'outside';
  setDeliveryLocation: (loc: 'dhaka' | 'outside') => void;
  appliedCoupon: Coupon | null;
  couponInput: string;
  setCouponInput: (val: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
  onBackToCatalog: () => void;
  onOrderComplete: (order: Order, syncedToCloud: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function CheckoutView({
  lang,
  t,
  settings,
  user,
  cart,
  deliveryLocation,
  setDeliveryLocation,
  appliedCoupon,
  couponInput,
  setCouponInput,
  onApplyCoupon,
  onRemoveCoupon,
  onBackToCatalog,
  onOrderComplete,
  onNotify,
}: CheckoutViewProps) {
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [district, setDistrict] = useState(deliveryLocation === 'dhaka' ? 'Dhaka' : 'Chattogram');
  const [upazila, setUpazila] = useState('');
  const [address, setAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [advanceMethod, setAdvanceMethod] = useState<AdvancePaymentMethod>('bKash');
  const [codPolicyAccepted, setCodPolicyAccepted] = useState(false);
  const [trxId, setTrxId] = useState('');
  const [numberCopied, setNumberCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.displayName && !customerName) {
      setCustomerName(user.displayName);
    }
  }, [user?.displayName, customerName]);

  const handleCopyNumber = async () => {
    const ok = await copyTextToClipboard(settings.merchantPhone);
    if (ok) {
      setNumberCopied(true);
      onNotify('success', `${t.numberCopiedToast} (${settings.merchantPhone})`);
      window.setTimeout(() => setNumberCopied(false), 2000);
    }
  };

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = calculateDiscount(appliedCoupon, subtotal);
  const threshold = settings.freeDeliveryThreshold || 0;
  const qualifiesFree = threshold > 0 && subtotal >= threshold && subtotal > 0;
  const configuredFee =
    deliveryLocation === 'dhaka' ? settings.dhakaDeliveryFee : settings.outsideDhakaDeliveryFee;
  const resolvedFee =
    typeof configuredFee === 'number' && Number.isFinite(configuredFee) ? configuredFee : 160;
  const deliveryFee = qualifiesFree ? 0 : resolvedFee;
  const finalTotal = Math.max(0, subtotal - discount + deliveryFee);

  const checkoutDraftIdRef = useRef<string>(`abd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const checkoutCompletedRef = useRef(false);
  const draftTimerRef = useRef<number | null>(null);
  const draftAbortRef = useRef<AbortController | null>(null);
  const beginTrackedRef = useRef(false);

  const cancelPendingAbandonedSync = () => {
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (draftAbortRef.current) {
      draftAbortRef.current.abort();
      draftAbortRef.current = null;
    }
  };

  useEffect(() => {
    if (cart.length > 0 && !beginTrackedRef.current) {
      beginTrackedRef.current = true;
      trackBeginCheckout(
        finalTotal,
        cart.reduce((sum, item) => sum + item.quantity, 0)
      );
    }
  }, [cart, finalTotal]);

  useEffect(() => {
    if (checkoutCompletedRef.current || cart.length === 0) {
      cancelPendingAbandonedSync();
      return;
    }
    const cleanPhone = normalizePhone(phone);
    // Only track as an abandoned checkout once the customer enters a valid mobile number
    if (!isValidBDPhone(cleanPhone)) {
      cancelPendingAbandonedSync();
      return;
    }
    cancelPendingAbandonedSync();
    draftTimerRef.current = window.setTimeout(() => {
      draftTimerRef.current = null;
      if (checkoutCompletedRef.current) return;
      const controller = new AbortController();
      draftAbortRef.current = controller;
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          type: 'abandoned_checkout',
          id: checkoutDraftIdRef.current,
          customerName: customerName.trim(),
          phone: cleanPhone,
          district,
          address: address.trim(),
          items: cart,
          subtotal,
          progressStep: trxId.trim() ? 'payment_step' : address.trim() ? 'address_step' : 'contact_step',
        }),
      })
        .catch(() => {})
        .finally(() => {
          if (draftAbortRef.current === controller) {
            draftAbortRef.current = null;
          }
        });
    }, 1500);
    return () => cancelPendingAbandonedSync();
  }, [customerName, phone, district, address, trxId, cart, subtotal]);

  const isCod = paymentMethod === 'COD';
  const payableNow = isCod ? Math.min(COD_ADVANCE_AMOUNT, finalTotal) : finalTotal;
  const dueOnDelivery = isCod ? Math.max(0, finalTotal - payableNow) : 0;
  const activeDigitalMethod: AdvancePaymentMethod = isCod ? advanceMethod : paymentMethod;

  const getDigitalMethodLabel = (method: AdvancePaymentMethod) => {
    if (method === 'bKash') return t.bkash;
    if (method === 'Nagad') return t.nagad;
    return t.banglaQr;
  };

  const handleDistrictChange = (nextDistrict: string) => {
    setDistrict(nextDistrict);
    setDeliveryLocation(nextDistrict === 'Dhaka' ? 'dhaka' : 'outside');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    const cleanName = customerName.trim().slice(0, 120);
    const cleanPhone = normalizePhone(phone);
    const cleanAltPhone = altPhone.trim() ? normalizePhone(altPhone) : '';
    const cleanAddress = address.trim().slice(0, 500);
    const cleanUpazila = upazila.trim().slice(0, 80);
    const cleanNotes = orderNotes.trim().slice(0, 500);
    const cleanTrx = trxId.trim().slice(0, 80);

    if (!cleanName || cleanAddress.length < 3) {
      onNotify(
        'error',
        lang === 'bn' ? 'নাম এবং সম্পূর্ণ ঠিকানা দিন।' : 'Please enter your name and street address.'
      );
      return;
    }

    if (!isValidBDPhone(cleanPhone)) {
      onNotify('error', t.invalidPhone);
      return;
    }

    if (cleanTrx.length < 4) {
      onNotify('error', t.requiredTrxId);
      return;
    }

    if (isCod && !codPolicyAccepted) {
      onNotify('error', t.codAckRequired);
      return;
    }

    checkoutCompletedRef.current = true;
    cancelPendingAbandonedSync();
    setSubmitting(true);

    const nowIso = new Date().toISOString();
    const orderId = generateOrderId();
    const initialHistory = [
      {
        status: 'Order Placed',
        timestamp: nowIso,
        note: isCod
          ? `COD order placed with ${formatBDT(COD_ADVANCE_AMOUNT)} non-refundable delivery advance via ${advanceMethod} (TrxID: ${cleanTrx}).`
          : `Order placed via ${paymentMethod} (TrxID: ${cleanTrx}). Awaiting verification.`,
      },
    ];

    const newOrder: Order = {
      id: orderId,
      ...(user ? { userId: user.uid } : {}),
      customerName: cleanName,
      phone: cleanPhone,
      ...(cleanAltPhone ? { altPhone: cleanAltPhone } : {}),
      district,
      ...(cleanUpazila ? { upazila: cleanUpazila } : {}),
      address: cleanAddress,
      ...(cleanNotes ? { orderNotes: cleanNotes } : {}),
      items: cart.map((item) => ({
        productId: item.productId,
        name: item.name,
        price: item.price,
        color: item.selectedColor,
        size: item.selectedSize,
        quantity: item.quantity,
        image: item.image,
      })),
      subtotal,
      deliveryFee,
      discount,
      ...(appliedCoupon && discount > 0 ? { couponCode: appliedCoupon.code } : {}),
      total: finalTotal,
      paymentMethod,
      ...(isCod
        ? {
            advanceMethod,
            advancePaid: COD_ADVANCE_AMOUNT,
            dueOnDelivery,
            nonRefundableAdvanceAccepted: true,
          }
        : {
            advanceMethod: paymentMethod,
            advancePaid: finalTotal,
            dueOnDelivery: 0,
            nonRefundableAdvanceAccepted: true,
          }),
      paymentTrxId: cleanTrx,
      paymentStatus: 'Pending',
      orderStatus: 'Order Placed',
      createdAt: nowIso,
      statusHistory: initialHistory,
    };

    const trackingDoc: OrderTracking = {
      id: orderId,
      orderStatus: 'Order Placed',
      paymentStatus: 'Pending',
      itemCount: cart.reduce((sum, item) => sum + item.quantity, 0),
      total: finalTotal,
      updatedAt: nowIso,
      statusHistory: initialHistory,
    };

    try {
      const synced = await submitOrderToSupabase(newOrder, trackingDoc);
      checkoutCompletedRef.current = true;
      cancelPendingAbandonedSync();
      // Trigger server-side atomic stock deduction and remove matching abandoned checkout draft
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          type: 'order_created',
          orderId: newOrder.id,
          abandonedId: checkoutDraftIdRef.current,
          abandonedCheckoutId: checkoutDraftIdRef.current,
          order: newOrder,
        }),
      }).catch(() => {});
      onOrderComplete(newOrder, synced);
    } catch (error) {
      if (isSupabaseConfigured) {
        checkoutCompletedRef.current = false;
        onNotify(
          'error',
          error instanceof Error
            ? error.message
            : lang === 'bn'
            ? 'অর্ডার জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Unable to submit order right now. Please try again.'
        );
      } else {
        onOrderComplete(newOrder, false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-24 text-center space-y-5">
        <h1 className="font-serif text-3xl font-normal text-[#141413]">{t.emptyBag}</h1>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="bg-[#141413] text-white px-7 py-3 text-xs font-medium hover:bg-[#2A2927]"
        >
          {t.continueShopping}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16">
      <button
        type="button"
        onClick={onBackToCatalog}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#66635D] hover:text-[#141413] mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.continueShopping}
      </button>

      <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] pb-8 border-b border-[#E6E3DD]">
        {t.checkoutTitle}
      </h1>

      <form onSubmit={handleSubmit} className="pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Form */}
        <div className="lg:col-span-7 space-y-10">
          <section className="space-y-6">
            <h2 className="font-serif text-xl font-normal text-[#141413]">
              {t.deliveryDetails}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="checkout-name" className="block text-xs font-medium text-[#141413]">
                  {t.fullName} *
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nusrat Jahan"
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="checkout-phone" className="block text-xs font-medium text-[#141413]">
                  {t.mobileNumber} *
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  maxLength={20}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="space-y-1.5">
                <label htmlFor="checkout-alt-phone" className="block text-xs font-medium text-[#141413]">
                  {t.altMobile}
                </label>
                <input
                  id="checkout-alt-phone"
                  type="tel"
                  maxLength={20}
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                  placeholder="018XXXXXXXX"
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413] tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="checkout-district" className="block text-xs font-medium text-[#141413]">
                  {t.district} *
                </label>
                <select
                  id="checkout-district"
                  value={district}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413]"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="checkout-upazila" className="block text-xs font-medium text-[#141413]">
                  {t.upazila}
                </label>
                <input
                  id="checkout-upazila"
                  type="text"
                  maxLength={80}
                  value={upazila}
                  onChange={(e) => setUpazila(e.target.value)}
                  placeholder={lang === 'bn' ? 'ত্রিশাল' : 'Trishal'}
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="checkout-address" className="block text-xs font-medium text-[#141413]">
                {t.fullAddress} *
              </label>
              <textarea
                id="checkout-address"
                required
                rows={3}
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={lang === 'bn' ? 'বাসা, রোড, ফ্ল্যাট নম্বর ও এলাকা...' : 'House, Road, Flat number, and area...'}
                className="w-full p-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="checkout-notes" className="block text-xs font-medium text-[#141413]">
                {t.orderNotes}
              </label>
              <input
                id="checkout-notes"
                type="text"
                maxLength={500}
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder={lang === 'bn' ? 'পছন্দের ডেলিভারি সময় বা নির্দেশনা...' : 'Preferred delivery time or instructions...'}
                className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm text-[#141413]"
              />
            </div>
          </section>

          <section className="space-y-5 pt-8 border-t border-[#E6E3DD]">
            <h2 className="font-serif text-xl font-normal text-[#141413]">
              {t.paymentMethod}
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  { id: 'COD', label: t.cod },
                  { id: 'bKash', label: t.bkash },
                  { id: 'Nagad', label: t.nagad },
                  { id: 'BanglaQR', label: t.banglaQr },
                ] as { id: PaymentMethod; label: string }[]
              ).map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPaymentMethod(method.id)}
                  className={`h-12 px-3 border text-xs font-medium transition-colors ${
                    paymentMethod === method.id
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#141413] border-[#E6E3DD] hover:border-[#141413]'
                  }`}
                >
                  {method.label}
                </button>
              ))}
            </div>

            {isCod && (
              <div className="p-5 bg-[#FAF5F5] border border-[#E5C9CD] space-y-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-4 h-4 text-[#7C1D28] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold text-[#7C1D28]">
                      {t.codPolicyHeading}
                    </h3>
                    <p className="text-xs text-[#141413] leading-relaxed">
                      {t.codPolicyBody}
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#E8D5D8]">
                  <p className="text-xs font-medium text-[#141413]">
                    {t.codSelectAdvanceChannel}
                  </p>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'bKash', label: t.bkash },
                        { id: 'Nagad', label: t.nagad },
                        { id: 'BanglaQR', label: t.banglaQr },
                      ] as { id: AdvancePaymentMethod; label: string }[]
                    ).map((channel) => (
                      <button
                        key={channel.id}
                        type="button"
                        onClick={() => setAdvanceMethod(channel.id)}
                        className={`h-10 px-3 border text-xs font-medium transition-colors ${
                          advanceMethod === channel.id
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-white text-[#141413] border-[#E6E3DD] hover:border-[#141413]'
                        }`}
                      >
                        {channel.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="p-5 bg-[#F4F2EE] border border-[#E6E3DD] space-y-4">
              {activeDigitalMethod === 'BanglaQR' ? (
                <BanglaQrCard
                  merchantPhone={settings.merchantPhone}
                  amount={payableNow}
                  label={t.banglaQr}
                  scanNote={t.banglaQrScanNote}
                  copyLabel={t.copyNumber}
                  copiedLabel={t.numberCopied}
                  onCopied={() =>
                    onNotify('success', `${t.numberCopiedToast} (${settings.merchantPhone})`)
                  }
                />
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#141413] leading-relaxed">
                    {isCod ? t.codSendAdvanceNote : t.sendMoneyNote}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-4 py-3">
                    <div className="space-y-0.5">
                      <p className="text-[11px] uppercase tracking-wider text-[#66635D]">
                        {getDigitalMethodLabel(activeDigitalMethod)} ({t.personalNumberLabel}) ·{' '}
                        {formatBDT(payableNow)}
                      </p>
                      <p className="font-mono text-base font-semibold text-[#141413] tabular-nums">
                        {settings.merchantPhone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyNumber}
                      className="h-9 px-3.5 border border-[#141413] bg-[#FAFAF8] text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      {numberCopied ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{numberCopied ? t.numberCopied : t.copyNumber}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="checkout-trx" className="block text-xs font-medium text-[#141413]">
                  {t.trxIdLabel} ({formatBDT(payableNow)} · {getDigitalMethodLabel(activeDigitalMethod)}) *
                </label>
                <input
                  id="checkout-trx"
                  type="text"
                  required
                  maxLength={80}
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="e.g. BL74K92X8P"
                  className="w-full h-11 px-3.5 bg-white border border-[#E6E3DD] text-sm font-mono text-[#141413]"
                />
              </div>

              {isCod && (
                <label className="flex items-start gap-2.5 text-xs text-[#141413] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={codPolicyAccepted}
                    onChange={(e) => setCodPolicyAccepted(e.target.checked)}
                    className="mt-0.5 accent-[#141413] shrink-0"
                  />
                  <span className="leading-relaxed">{t.codNonRefundableAck}</span>
                </label>
              )}
            </div>
          </section>
        </div>

        {/* Right: Sticky Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E6E3DD] p-6 sm:p-8 space-y-6">
          <h2 className="font-serif text-xl font-normal text-[#141413] pb-4 border-b border-[#E6E3DD]">
            {t.orderSummary}
          </h2>

          <div className="divide-y divide-[#F0EDE7] max-h-72 overflow-y-auto">
            {cart.map((item) => {
              const title = lang === 'bn' ? item.nameBn || item.name : item.name;
              return (
                <div key={item.cartId} className="py-3.5 flex items-center gap-3.5">
                  <SafeImage
                    src={item.image}
                    alt={title}
                    className="w-14 h-18 object-cover bg-[#F4F2EE] border border-[#E6E3DD] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#141413] truncate">{title}</p>
                    <p className="text-xs text-[#66635D]">
                      {item.selectedColor} · {item.selectedSize} · ×{item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-[#141413] tabular-nums shrink-0">
                    {formatBDT(item.price * item.quantity)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Coupon box */}
          <div className="pt-4 border-t border-[#E6E3DD]">
            {appliedCoupon ? (
              <div className="flex items-center justify-between px-3 py-2 bg-[#FAFAF8] border border-[#E6E3DD] text-xs">
                <span>
                  <strong className="font-mono">{appliedCoupon.code}</strong>{' '}
                  <span className="text-[#2D6247]">(−{formatBDT(discount)})</span>
                </span>
                <button
                  type="button"
                  onClick={onRemoveCoupon}
                  className="text-[#66635D] hover:text-[#7C1D28]"
                >
                  {t.remove}
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder={t.couponPlaceholder}
                  className="flex-1 h-9 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={onApplyCoupon}
                  className="h-9 px-4 border border-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors"
                >
                  {t.apply}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2.5 pt-4 border-t border-[#E6E3DD] text-sm tabular-nums">
            <div className="flex justify-between text-[#66635D]">
              <span>{t.subtotal}</span>
              <span className="text-[#141413]">{formatBDT(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-[#2D6247]">
                <span>{t.discount}</span>
                <span>−{formatBDT(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#66635D]">
              <span>{t.deliveryFee} ({t.allBangladesh})</span>
              <span className="text-[#141413]">
                {deliveryFee === 0 ? (lang === 'bn' ? 'ফ্রি' : 'Free') : formatBDT(deliveryFee)}
              </span>
            </div>
            <div className="flex justify-between pt-3 border-t border-[#E6E3DD] text-base font-semibold text-[#141413]">
              <span>{t.total}</span>
              <span>{formatBDT(finalTotal)}</span>
            </div>

            {isCod && (
              <>
                <div className="flex justify-between text-xs font-medium text-[#7C1D28] pt-1">
                  <span>{t.advancePayableNow}</span>
                  <span>{formatBDT(COD_ADVANCE_AMOUNT)}</span>
                </div>
                <div className="flex justify-between text-xs font-medium text-[#141413]">
                  <span>{t.remainingCodDue}</span>
                  <span>{formatBDT(dueOnDelivery)}</span>
                </div>
              </>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 bg-[#141413] text-white text-xs font-medium tracking-wide hover:bg-[#2A2927] transition-colors disabled:bg-[#66635D]"
          >
            {submitting
              ? t.placingOrder
              : isCod
              ? t.placeCodOrder
              : `${t.placeOrder} — ${formatBDT(finalTotal)}`}
          </button>
        </aside>
      </form>
    </div>
  );
}
