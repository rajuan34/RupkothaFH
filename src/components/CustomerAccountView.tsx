import React, { useState } from 'react';
import { CheckCircle2, FileText, Mail, RefreshCw } from 'lucide-react';
import { AuthUser, Language, Order, Product } from '../types';
import { getStatusLabel, TranslationSet } from '../utils/translations';
import { formatBDT } from '../utils/validation';
import {
  isSupabaseConfigured,
  logOut,
  resendVerificationEmail,
  signInWithEmailPassword,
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);
  const [resendingLink, setResendingLink] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const savedProducts = products.filter((p) => wishlist.includes(p.id));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      onNotify(
        'error',
        lang === 'bn' ? 'সঠিক ইমেল ঠিকানা লিখুন।' : 'Please enter a valid email address.'
      );
      return;
    }

    if (authMode === 'register' && password.length < 6) {
      onNotify(
        'error',
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === 'register') {
        const result = await signUpWithEmailPassword(cleanEmail, password, fullName);
        if (result.needsConfirmation) {
          setConfirmationSentTo(cleanEmail);
          setPassword('');
          onNotify(
            'success',
            lang === 'bn'
              ? 'কনফার্মেশন লিংক আপনার ইমেলে পাঠানো হয়েছে। লিংকে ক্লিক করে অ্যাকাউন্ট সক্রিয় করুন।'
              : 'Confirmation link sent! Click the link in your email to activate your account.'
          );
        } else {
          await onRefreshAuth();
          onNotify(
            'success',
            lang === 'bn' ? 'অ্যাকাউন্ট তৈরি হয়েছে।' : 'Account created and signed in.'
          );
        }
      } else {
        await signInWithEmailPassword(cleanEmail, password);
        await onRefreshAuth();
        setPassword('');
        onNotify(
          'success',
          lang === 'bn' ? 'সফলভাবে সাইন ইন হয়েছে।' : 'Signed in successfully.'
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : authMode === 'register'
          ? 'Could not create account.'
          : 'Could not sign in.';
      onNotify('error', message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendLink = async (targetEmail: string) => {
    if (!targetEmail || resendingLink) return;
    setResendingLink(true);
    try {
      await resendVerificationEmail(targetEmail);
      onNotify('success', t.verificationSent);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not resend confirmation link.';
      onNotify('error', message);
    } finally {
      setResendingLink(false);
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

  const handleSignOut = async () => {
    await logOut();
    setConfirmationSentTo(null);
    setPassword('');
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

      {/* Traditional Email + Password + Confirmation Link Auth */}
      {!authReady ? (
        <section className="bg-white border border-[#E6E3DD] p-8 max-w-lg text-sm text-[#66635D]">
          {t.loading}
        </section>
      ) : (
        !user && (
          <section className="bg-white border border-[#E6E3DD] p-6 sm:p-8 max-w-lg space-y-5">
            <div className="flex items-center gap-6 border-b border-[#E6E3DD]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setConfirmationSentTo(null);
                }}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                  authMode === 'login'
                    ? 'border-[#141413] text-[#141413]'
                    : 'border-transparent text-[#66635D] hover:text-[#141413]'
                }`}
              >
                {lang === 'bn' ? 'সাইন ইন' : 'Sign In'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setConfirmationSentTo(null);
                }}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                  authMode === 'register'
                    ? 'border-[#141413] text-[#141413]'
                    : 'border-transparent text-[#66635D] hover:text-[#141413]'
                }`}
              >
                {lang === 'bn' ? 'অ্যাকাউন্ট তৈরি করুন' : 'Create Account'}
              </button>
            </div>

            {confirmationSentTo ? (
              <div className="space-y-4 py-2">
                <div className="flex items-start gap-3 p-4 bg-[#F3F8F5] border border-[#CFE0D6] text-sm text-[#1F4A35]">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#2D6247]" />
                  <div className="space-y-1">
                    <p className="font-medium">
                      {lang === 'bn'
                        ? 'আপনার ইমেলে কনফার্মেশন লিংক পাঠানো হয়েছে'
                        : 'Check your email to confirm your account'}
                    </p>
                    <p className="text-xs leading-relaxed">
                      {lang === 'bn'
                        ? `${confirmationSentTo} ঠিকানায় একটি কনফার্মেশন লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে রেজিস্ট্রেশন সম্পন্ন করুন।`
                        : `We sent a confirmation link to ${confirmationSentTo}. Click the link in that email to activate your account and sign in.`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={resendingLink}
                    onClick={() => void handleResendLink(confirmationSentTo)}
                    className="h-10 px-4 border border-[#E6E3DD] bg-white text-xs font-medium text-[#141413] hover:border-[#141413] disabled:opacity-50"
                  >
                    {resendingLink
                      ? t.loading
                      : lang === 'bn'
                      ? 'লিংক আবার পাঠান'
                      : 'Resend Confirmation Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmationSentTo(null);
                      setAuthMode('login');
                    }}
                    className="h-10 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927]"
                  >
                    {lang === 'bn' ? 'সাইন ইনে ফিরে যান' : 'Back to Sign In'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-[#66635D]">
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {authMode === 'register'
                      ? lang === 'bn'
                        ? 'রেজিস্ট্রেশন করলে আপনার ইমেলে একটি কনফার্মেশন লিংক পাঠানো হবে।'
                        : 'We will email you a confirmation link to activate your account.'
                      : t.emailSignInSubtitle}
                  </span>
                </div>

                {authMode === 'register' && (
                  <div className="space-y-1.5">
                    <label htmlFor="account-name" className="block text-xs font-medium text-[#141413]">
                      {t.fullNameOptional}
                    </label>
                    <input
                      id="account-name"
                      type="text"
                      maxLength={120}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nusrat Jahan"
                      className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="account-email" className="block text-xs font-medium text-[#141413]">
                    {t.emailLabel}
                  </label>
                  <input
                    id="account-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="account-password" className="block text-xs font-medium text-[#141413]">
                    {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  <input
                    id="account-password"
                    type="password"
                    required
                    minLength={authMode === 'register' ? 6 : 1}
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authMode === 'register' ? 'At least 6 characters' : '••••••••'}
                    className="w-full h-10 px-3 bg-[#FAFAF8] border border-[#E6E3DD] text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !isSupabaseConfigured}
                  className="h-10 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] disabled:bg-[#66635D]"
                >
                  {submitting
                    ? t.loading
                    : authMode === 'register'
                    ? lang === 'bn'
                      ? 'অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Account'
                    : lang === 'bn'
                    ? 'সাইন ইন করুন'
                    : 'Sign In'}
                </button>

                {!isSupabaseConfigured && (
                  <p className="text-xs text-[#66635D] leading-relaxed">
                    {lang === 'bn'
                      ? 'ডাটাবেস সংযোগ (Supabase) এখনো সেট করা হয়নি; আপনি অতিথি হিসেবেই অর্ডার ও ট্র্যাক করতে পারবেন।'
                      : 'Cloud account sync will activate once Supabase environment variables are configured. Guest checkout and order tracking are ready now.'}
                  </p>
                )}
              </form>
            )}
          </section>
        )
      )}

      {/* Email Verification Status (signed-in users) */}
      {user && (
        <section className="bg-white border border-[#E6E3DD] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#141413]">{t.emailVerification}</h2>
            <p className="text-sm text-[#66635D]">
              {user.email} ·{' '}
              <span
                className={
                  user.emailVerified ? 'text-[#2D6247] font-medium' : 'text-[#7C1D28] font-medium'
                }
              >
                {user.emailVerified ? t.verified : t.unverified}
              </span>
            </p>
          </div>
          {!user.emailVerified && user.email && (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={resendingLink}
                onClick={() => void handleResendLink(user.email!)}
                className="h-10 px-5 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] disabled:bg-[#66635D]"
              >
                {resendingLink ? t.loading : t.sendVerification}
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
                    <span aria-hidden="true" className="text-[#9E9B94]">
                      ·
                    </span>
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
