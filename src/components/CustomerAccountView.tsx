import React, { useState } from 'react';
import { FileText, RefreshCw } from 'lucide-react';
import { AuthUser, Language, Order, Product } from '../types';
import { getStatusLabel, TranslationSet } from '../utils/translations';
import { formatBDT } from '../utils/validation';
import {
  isSupabaseConfigured,
  logOut,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmailPassword,
  signInWithGoogle,
  signUpWithEmailPassword,
} from '../lib/supabase';
import { SafeImage } from './SafeImage';

interface CustomerAccountViewProps {
  user: AuthUser | null;
  authReady: boolean;
  orders: Order[];
  products: Product[];
  wishlist: string[];
  lang: Language;
  t: TranslationSet;
  onViewInvoice: (order: Order) => void;
  onSelectProduct: (product: Product) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  onRefreshAuth: () => Promise<AuthUser | null>;
}

export function CustomerAccountView({
  user,
  authReady,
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
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sendingVerification, setSendingVerification] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      onNotify(
        'error',
        lang === 'bn'
          ? 'সঠিক ইমেল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।'
          : 'Enter a valid email and a password of at least 6 characters.'
      );
      return;
    }

    setSigningIn(true);
    try {
      if (authMode === 'signin') {
        await signInWithEmailPassword(cleanEmail, password);
        onNotify('success', lang === 'bn' ? 'সফলভাবে সাইন ইন হয়েছে।' : 'Signed in successfully.');
      } else {
        const res = await signUpWithEmailPassword(cleanEmail, password, fullName.trim());
        onNotify(
          'success',
          res.needsEmailConfirm
            ? t.verificationSent
            : lang === 'bn'
            ? 'একাউন্ট তৈরি হয়েছে!'
            : 'Account created and signed in.'
        );
      }
      setPassword('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign in.';
      onNotify('error', message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      onNotify('error', message);
      setSigningIn(false);
    }
  };

  const handleSendVerification = async () => {
    if (!user?.email) return;
    setSendingVerification(true);
    try {
      await resendVerificationEmail(user.email);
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
      const refreshed = await onRefreshAuth();
      onNotify(
        'info',
        refreshed?.emailVerified
          ? `${t.emailVerification}: ${t.verified}`
          : `${t.emailVerification}: ${t.unverified}`
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      onNotify(
        'error',
        lang === 'bn' ? 'প্রথমে আপনার ইমেল ঠিকানা লিখুন।' : 'Enter your email address first.'
      );
      return;
    }
    try {
      await requestPasswordReset(cleanEmail);
      onNotify(
        'success',
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেলে পাঠানো হয়েছে।'
          : 'Password reset link sent to your email.'
      );
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Unable to send reset email.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    onNotify('info', lang === 'bn' ? 'সফলভাবে সাইন আউট হয়েছে।' : 'Signed out.');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16 space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-[#E6E3DD]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413]">
            {t.accountTitle}
          </h1>
          <p className="text-sm text-[#66635D] mt-1.5">
            {!authReady ? t.loading : user ? user.email : t.guestNote}
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={handleSignOut}
            className="h-11 px-6 border border-[#E6E3DD] bg-white text-[#141413] text-xs font-medium hover:border-[#141413] whitespace-nowrap self-start sm:self-auto"
          >
            {t.signOut}
          </button>
        )}
      </div>

      {/* Sign In / Create Account */}
      {!authReady ? (
        <section className="bg-white border border-[#E6E3DD] p-8 max-w-lg text-sm text-[#66635D]">
          {t.loading}
        </section>
      ) : (
        !user && (
        <section className="bg-white border border-[#E6E3DD] p-6 sm:p-8 max-w-lg space-y-5">
          <div className="flex items-center gap-4 border-b border-[#E6E3DD] pb-3">
            <button
              type="button"
              onClick={() => setAuthMode('signin')}
              className={`text-xs font-medium pb-1 border-b-2 transition-colors ${
                authMode === 'signin'
                  ? 'border-[#141413] text-[#141413]'
                  : 'border-transparent text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('signup')}
              className={`text-xs font-medium pb-1 border-b-2 transition-colors ${
                authMode === 'signup'
                  ? 'border-[#141413] text-[#141413]'
                  : 'border-transparent text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {lang === 'bn' ? 'নতুন একাউন্ট' : 'Create Account'}
            </button>
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#141413]">{t.fullName}</label>
                <input
                  type="text"
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nusrat Jahan"
                  className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">
                {lang === 'bn' ? 'ইমেল' : 'Email'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#141413]">
                {t.adminPassword}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={signingIn || !isSupabaseConfigured}
                  className="h-10 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] disabled:bg-[#66635D]"
                >
                  {signingIn
                    ? t.loading
                    : authMode === 'signin'
                    ? lang === 'bn'
                      ? 'সাইন ইন'
                      : 'Sign In'
                    : lang === 'bn'
                    ? 'একাউন্ট তৈরি করুন'
                    : 'Create Account'}
                </button>

                <button
                  type="button"
                  disabled={signingIn || !isSupabaseConfigured}
                  onClick={handleGoogleSignIn}
                  className="h-10 px-5 border border-[#E6E3DD] bg-white text-[#141413] text-xs font-medium hover:border-[#141413] disabled:opacity-50"
                >
                  {t.signInWithGoogle}
                </button>
              </div>

              {authMode === 'signin' && isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={handleResetPassword}
                  className="text-xs text-[#66635D] hover:text-[#141413] underline underline-offset-4"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                </button>
              )}
            </div>

            {!isSupabaseConfigured && (
              <p className="text-xs text-[#66635D] leading-relaxed">
                {lang === 'bn'
                  ? 'ডাটাবেস সংযোগ (Supabase) এখনো সেট করা হয়নি; আপনি অতিথি হিসেবেই অর্ডার ও ট্র্যাক করতে পারবেন।'
                  : 'Cloud account sync will activate once Supabase environment variables are configured. Guest checkout and order tracking are ready now.'}
              </p>
            )}
          </form>
        </section>
        )
      )}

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
