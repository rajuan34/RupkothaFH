import React from 'react';
import { X, Trash2, ShoppingBag } from 'lucide-react';
import { CartItem, Coupon, Language, WebsiteSettings } from '../types';
import { TranslationSet } from '../utils/translations';
import { calculateDiscount, formatBDT } from '../utils/validation';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  t: TranslationSet;
  settings: WebsiteSettings;
  cart: CartItem[];
  updateQuantity: (cartId: string, qty: number) => void;
  removeFromCart: (cartId: string) => void;
  deliveryLocation: 'dhaka' | 'outside';
  setDeliveryLocation: (loc: 'dhaka' | 'outside') => void;
  appliedCoupon: Coupon | null;
  couponInput: string;
  setCouponInput: (val: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  onClose,
  lang,
  t,
  settings,
  cart,
  updateQuantity,
  removeFromCart,
  deliveryLocation,
  setDeliveryLocation,
  appliedCoupon,
  couponInput,
  setCouponInput,
  onApplyCoupon,
  onRemoveCoupon,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = calculateDiscount(appliedCoupon, subtotal);
  const threshold = settings.freeDeliveryThreshold || 0;
  const qualifiesFree = threshold > 0 && subtotal >= threshold && subtotal > 0;
  const configuredFee =
    deliveryLocation === 'dhaka' ? settings.dhakaDeliveryFee : settings.outsideDhakaDeliveryFee;
  const baseDeliveryFee =
    typeof configuredFee === 'number' && Number.isFinite(configuredFee) ? configuredFee : 160;
  const deliveryFee = cart.length === 0 ? 0 : qualifiesFree ? 0 : baseDeliveryFee;
  const total = Math.max(0, subtotal - discount + deliveryFee);

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true" aria-label={t.yourBag}>
      <div className="fixed inset-0 bg-black/40" onClick={onClose} />
      <aside className="relative w-full max-w-md bg-white h-full flex flex-col border-l border-[#E6E3DD] shadow-2xl">
        <div className="px-6 py-5 border-b border-[#E6E3DD] flex items-center justify-between">
          <h2 className="font-serif text-xl font-normal text-[#141413]">
            {t.yourBag}{' '}
            <span className="text-sm font-sans text-[#66635D] tabular-nums">
              ({cart.reduce((s, i) => s + i.quantity, 0)})
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="h-9 w-9 flex items-center justify-center text-[#66635D] hover:text-[#141413]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-[#F0EDE7]">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-16">
              <ShoppingBag className="w-9 h-9 text-[#B8B4AC]" />
              <p className="text-sm text-[#66635D]">{t.emptyBag}</p>
              <button
                type="button"
                onClick={onClose}
                className="bg-[#141413] text-white px-6 py-2.5 text-xs font-medium hover:bg-[#2A2927]"
              >
                {t.continueShopping}
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const title = lang === 'bn' ? item.nameBn || item.name : item.name;
              return (
                <div key={item.cartId} className="py-5 flex gap-4">
                  <SafeImage
                    src={item.image}
                    alt={title}
                    fallbackLabel={title}
                    className="w-20 h-24 object-cover bg-[#F4F2EE] border border-[#E6E3DD] shrink-0"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-medium text-[#141413] leading-snug line-clamp-2">
                          {title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.cartId)}
                          aria-label={t.remove}
                          className="text-[#66635D] hover:text-[#7C1D28] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[#66635D] mt-1">
                        {item.selectedColor} · {item.selectedSize}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3">
                      <div className="flex items-center border border-[#E6E3DD]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.cartId, item.quantity - 1)}
                          className="w-7 h-7 text-xs text-[#141413] hover:bg-[#F4F2EE]"
                          aria-label="Decrease quantity"
                        >
                          −
                        </button>
                        <span className="w-8 text-center text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() => updateQuantity(item.cartId, item.quantity + 1)}
                          className="w-7 h-7 text-xs text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-40"
                          aria-label="Increase quantity"
                        >
                          +
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-[#141413] tabular-nums">
                        {formatBDT(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {cart.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E6E3DD] bg-[#FAFAF8] space-y-4">
            {/* Working Coupon Input */}
            <div className="space-y-2">
              {appliedCoupon ? (
                <div className="flex items-center justify-between px-3 py-2 bg-white border border-[#E6E3DD] text-xs">
                  <span>
                    <strong className="font-mono text-[#141413]">{appliedCoupon.code}</strong>{' '}
                    <span className="text-[#2D6247]">(−{formatBDT(discount)})</span>
                  </span>
                  <button
                    type="button"
                    onClick={onRemoveCoupon}
                    className="text-[#66635D] hover:text-[#7C1D28] font-medium"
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
                    className="flex-1 h-9 px-3 bg-white border border-[#E6E3DD] text-xs text-[#141413] placeholder-[#66635D] font-mono"
                  />
                  <button
                    type="button"
                    onClick={onApplyCoupon}
                    className="h-9 px-4 border border-[#141413] text-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors"
                  >
                    {t.apply}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 text-sm tabular-nums">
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
              <div className="flex justify-between items-center text-[#66635D]">
                <span>{t.deliveryFee} ({t.allBangladesh})</span>
                <span className="text-[#141413]">
                  {deliveryFee === 0 ? (lang === 'bn' ? 'ফ্রি' : 'Free') : formatBDT(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#E6E3DD] text-base font-semibold text-[#141413]">
                <span>{t.total}</span>
                <span>{formatBDT(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full h-12 bg-[#141413] text-white text-xs font-medium tracking-wide hover:bg-[#2A2927] transition-colors"
            >
              {t.proceedCheckout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
