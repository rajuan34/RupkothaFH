import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { FileText, RefreshCw } from 'lucide-react';
import { Language, Order, Product } from '../types';
import { getStatusLabel, TranslationSet } from '../utils/translations';
import { formatBDT } from '../utils/validation';
import { logOut, sendEmailVerification, signInWithGoogle } from '../lib/firebase';
import { SafeImage } from './SafeImage';

interface CustomerAccountViewProps {
  user: User | null;
  orders: Order[];
  products: Product[];
  wishlist: string[];
  lang: Language;
  t: TranslationSet;
  onViewInvoice: (order: Order) => void;
  onSelectProduct: (product: Product) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onRefreshAuth: () => Promise<void>;
}

export function CustomerAccountView({
  user,
  orders,
  products,
  wishlist,
  lang,
  t,
  onViewInvoice,
  onSelectProduct,
  onNotify,
  onRefreshAuth,
}: CustomerAccountViewProps) {
  const [sendingVerification, setSendingVerification] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign in.';
      onNotify('error', message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendVerification = async () => {
    if (!user) return;
    setSendingVerification(true);
    try {
      await sendEmailVerification(user);
      onNotify('success', t.verificationSent);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not send verification email.';
      onNotify('error', message);
    } finally {
      setSendingVerification(false);
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    try {
      await onRefreshAuth();
      onNotify(
        'info',
        user?.emailVerified ? `${t.emailVerification}: ${t.verified}` : `${t.emailVerification}: ${t.unverified}`
      );
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-[#E6E3DD]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413]">
            {t.accountTitle}
          </h1>
          <p className="text-sm text-[#66635D] mt-1.5">
            {user ? user.email : t.guestNote}
          </p>
        </div>

        {!user ? (
          <button
            type="button"
            disabled={signingIn}
            onClick={handleSignIn}
            className="h-11 px-6 bg-[#141413] text-white text-xs font-medium tracking-wide hover:bg-[#2A2927] disabled:bg-[#66635D] whitespace-nowrap self-start sm:self-auto"
          >
            {signingIn ? t.loading : t.signInWithGoogle}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => logOut()}
            className="h-11 px-6 border border-[#E6E3DD] bg-white text-[#141413] text-xs font-medium hover:border-[#141413] whitespace-nowrap self-start sm:self-auto"
          >
            {t.signOut}
          </button>
        )}
      </div>

      {/* Email Verification */}
      {user && (
        <section className="bg-white border border-[#E6E3DD] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#141413]">{t.emailVerification}</h2>
            <p className="text-sm text-[#66635D]">
              {user.email} ·{' '}
              <span className={user.emailVerified ? 'text-[#2D6247] font-medium' : 'text-[#7C1D28] font-medium'}>
                {user.emailVerified ? t.verified : t.unverified}
              </span>
            </p>
          </div>
          {!user.emailVerified && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={sendingVerification}
                onClick={handleSendVerification}
                className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] disabled:bg-[#66635D]"
              >
                {sendingVerification ? t.loading : t.sendVerification}
              </button>
              <button
                type="button"
                disabled={refreshing}
                onClick={handleRefreshStatus}
                className="h-10 px-4 border border-[#E6E3DD] text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {t.refreshStatus}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Order History */}
      <section className="space-y-5">
        <h2 className="font-serif text-2xl font-normal text-[#141413]">{t.myOrders}</h2>
        {orders.length === 0 ? (
          <div className="bg-white border border-[#E6E3DD] p-10 text-sm text-[#66635D]">
            {t.noOrdersYet}
          </div>
        ) : (
          <div className="bg-white border border-[#E6E3DD] divide-y divide-[#E6E3DD]">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-mono font-medium text-[#141413]">{ord.id}</span>
                    <span aria-hidden="true" className="text-[#9E9B94]">·</span>
                    <span className="text-[#66635D] tabular-nums">
                      {new Date(ord.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-xs text-[#66635D] tabular-nums">
                    {getStatusLabel(ord.orderStatus, lang)} · {ord.paymentMethod} ({ord.paymentStatus}) ·{' '}
                    <strong className="text-[#141413]">{formatBDT(ord.total)}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onViewInvoice(ord)}
                  className="h-9 px-4 border border-[#E6E3DD] text-xs font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {t.viewInvoice}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved Wishlist */}
      <section className="space-y-5">
        <h2 className="font-serif text-2xl font-normal text-[#141413]">
          {t.savedWishlist}{' '}
          <span className="text-sm font-sans text-[#66635D] tabular-nums">
            ({savedProducts.length})
          </span>
        </h2>
        {savedProducts.length === 0 ? (
          <div className="bg-white border border-[#E6E3DD] p-10 text-sm text-[#66635D]">
            {t.emptyWishlist}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            {savedProducts.map((product) => {
              const title = lang === 'bn' ? product.nameBn || product.name : product.name;
              const price = product.discountPrice ?? product.regularPrice;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="text-left group"
                >
                  <div className="aspect-[3/4] bg-[#F4F2EE] border border-[#E6E3DD] overflow-hidden">
                    <SafeImage
                      src={product.images[0]}
                      alt={title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />
                  </div>
                  <p className="mt-2.5 text-sm font-medium text-[#141413] truncate">{title}</p>
                  <p className="text-xs text-[#66635D] tabular-nums mt-0.5">{formatBDT(price)}</p>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
