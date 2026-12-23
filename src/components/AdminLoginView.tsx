import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { TranslationSet } from '../utils/translations';

import { AdminPermission, StaffRole } from '../types';

export interface AdminSession {
  username: string;
  role?: StaffRole;
  staffId?: string;
  permissions?: AdminPermission[];
  token?: string;
  expiresAt?: number;
}

interface AdminLoginViewProps {
  t: TranslationSet;
  onAuthenticated: (session: AdminSession) => void;
  onBackToStore: () => void;
}

export function AdminLoginView({ t, onAuthenticated, onBackToStore }: AdminLoginViewProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [configuredViaEnv, setConfiguredViaEnv] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkStatus() {
      setStatusLoading(true);
      setStatusError(null);
      try {
        const res = await fetch('/api/admin/status', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          needsSetup?: boolean;
          configuredViaEnv?: boolean;
        };
        if (!res.ok) {
          throw new Error(t.adminStatusError);
        }
        if (active) {
          setNeedsSetup(Boolean(data.needsSetup));
          setConfiguredViaEnv(Boolean(data.configuredViaEnv));
        }
      } catch {
        if (active) {
          setStatusError(t.adminStatusError);
        }
      } finally {
        if (active) {
          setStatusLoading(false);
        }
      }
    }

    checkStatus();
    return () => {
      active = false;
    };
  }, [t.adminStatusError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError(t.adminInvalidCredentials);
      return;
    }

    if (needsSetup) {
      if (password.length < 8) {
        setError(t.adminPasswordMin);
        return;
      }
      if (password !== confirmPassword) {
        setError(t.adminPasswordMismatch);
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        cache: 'no-store',
        body: JSON.stringify({ username: trimmedUser, password }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        username?: string;
        role?: StaffRole;
        staffId?: string;
        permissions?: AdminPermission[];
        token?: string;
        expiresAt?: number;
        error?: string;
      };

      if (!res.ok || !data.token || !data.username) {
        // If server reports setup already completed elsewhere, switch gracefully to login mode
        if (needsSetup && res.status === 409) {
          setNeedsSetup(false);
        } else if (!needsSetup && res.status === 409) {
          setNeedsSetup(true);
        }
        setError(data.error || t.adminInvalidCredentials);
        return;
      }

      onAuthenticated({
        username: data.username,
        role: data.role,
        staffId: data.staffId,
        permissions: data.permissions,
        token: data.token,
        expiresAt: data.expiresAt,
      });
    } catch {
      setError(t.adminStatusError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 sm:px-6 py-16">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-11 h-11 border border-[#E6E3DD] bg-white flex items-center justify-center text-[#141413]">
            <Lock className="w-4 h-4" />
          </div>
          <h1 className="font-serif text-3xl font-normal text-[#141413]">
            {needsSetup ? t.adminSetupTitle : t.adminTitle}
          </h1>
          <p className="text-sm text-[#66635D]">
            {needsSetup ? t.adminSetupSubtitle : t.adminLoginSubtitle}
          </p>
        </div>

        <div className="bg-white border border-[#E6E3DD] p-7 sm:p-8 space-y-5">
          {statusLoading ? (
            <p className="py-8 text-center text-sm text-[#66635D]">{t.loading}</p>
          ) : statusError ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-[#7C1D28]">{statusError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-10 px-5 border border-[#141413] text-xs font-medium text-[#141413] hover:bg-[#141413] hover:text-white transition-colors"
              >
                {t.refreshStatus}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-username"
                  className="block text-xs font-medium text-[#141413]"
                >
                  {t.adminUsername}
                </label>
                <input
                  id="admin-username"
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full h-11 px-3.5 bg-[#FAFAF8] border border-[#E6E3DD] text-sm text-[#141413] placeholder-[#9E9B94] focus:outline-none focus:border-[#141413]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-[#141413]"
                >
                  {t.adminPassword}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={needsSetup ? 8 : 1}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-3.5 pr-11 bg-[#FAFAF8] border border-[#E6E3DD] text-sm text-[#141413] placeholder-[#9E9B94] focus:outline-none focus:border-[#141413]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t.adminHidePassword : t.adminShowPassword}
                    className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-[#66635D] hover:text-[#141413]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-confirm-password"
                    className="block text-xs font-medium text-[#141413]"
                  >
                    {t.adminConfirmPassword}
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 px-3.5 bg-[#FAFAF8] border border-[#E6E3DD] text-sm text-[#141413] placeholder-[#9E9B94] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-xs text-[#7C1D28] bg-[#FDF5F6] border border-[#E8CFD3] px-3 py-2.5"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] transition-colors disabled:opacity-60"
              >
                {submitting
                  ? needsSetup
                    ? t.adminCreatingAccount
                    : t.adminSigningIn
                  : needsSetup
                  ? t.adminCreateAccount
                  : t.adminSignIn}
              </button>

              {needsSetup && !configuredViaEnv && (
                <p className="text-[11px] leading-relaxed text-[#66635D] pt-2 border-t border-[#F0EDE7]">
                  {t.adminSetupEnvHint}
                </p>
              )}
            </form>
          )}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs text-[#66635D] hover:text-[#141413] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.storefront}
          </button>
        </div>
      </div>
    </div>
  );
}
