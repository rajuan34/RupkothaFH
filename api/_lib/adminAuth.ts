import crypto from 'crypto';

interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
}

export const ADMIN_COOKIE_NAME = 'rfh_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

// Ephemeral session secret fallback when neither ADMIN_SESSION_SECRET nor env secrets are set
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

// One-time in-memory fallback claim when env credentials are not yet configured
let claimedAdmin: StoredAdminCredential | null = null;

// Basic per-IP failed login throttling
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

export type HeaderMap = Record<string, string | string[] | undefined>;

export function getSingleHeader(headers: HeaderMap | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return direct[0];
  return direct;
}

function getSessionSecret(): string {
  const explicit = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  // Derive a consistent key across serverless instances when env secrets exist
  const seed = [
    (process.env.ADMIN_PASSWORD || '').trim(),
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim(),
  ]
    .filter(Boolean)
    .join(':');
  if (seed) {
    return crypto.createHash('sha256').update(`rfh-admin-session-v1:${seed}`).digest('hex');
  }
  return FALLBACK_SESSION_SECRET;
}

function getEnvAdmin(): { username: string; password: string } | null {
  const password = (process.env.ADMIN_PASSWORD || '').trim();
  if (!password) return null;
  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  return { username, password };
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, useSalt, 64).toString('hex');
  return { salt: useSalt, hash: derived };
}

function safeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(username: string): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ u: username, exp: expiresAt })).toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyRawToken(token: string | undefined): {
  valid: boolean;
  username?: string;
  expiresAt?: number;
} {
  if (!token) return { valid: false };
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0) return { valid: false };

  const payload = trimmed.slice(0, dotIdx);
  const sig = trimmed.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  if (!safeStringEqual(sig, expectedSig)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: string;
      exp?: number;
    };
    if (typeof parsed.u !== 'string' || typeof parsed.exp !== 'number') {
      return { valid: false };
    }
    if (Date.now() > parsed.exp) {
      return { valid: false };
    }
    return { valid: true, username: parsed.u, expiresAt: parsed.exp };
  } catch {
    return { valid: false };
  }
}

export function extractCookieValue(headers: HeaderMap | undefined, cookieName: string): string | undefined {
  const cookieHeader = getSingleHeader(headers, 'cookie');
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return undefined;
}

export function verifyAdminToken(authHeader: string | undefined): {
  valid: boolean;
  username?: string;
  expiresAt?: number;
} {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  return verifyRawToken(authHeader.slice(7).trim());
}

export function verifyAdminRequest(headers: HeaderMap | undefined): {
  valid: boolean;
  username?: string;
  expiresAt?: number;
  authSource?: 'bearer' | 'cookie';
} {
  const authHeader = getSingleHeader(headers, 'authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const verified = verifyRawToken(authHeader.slice(7).trim());
    return verified.valid ? { ...verified, authSource: 'bearer' } : { valid: false };
  }

  const cookieToken = extractCookieValue(headers, ADMIN_COOKIE_NAME);
  if (cookieToken) {
    const verified = verifyRawToken(cookieToken);
    return verified.valid ? { ...verified, authSource: 'cookie' } : { valid: false };
  }

  return { valid: false };
}

export function verifyAdminMutationCsrf(headers: HeaderMap | undefined): boolean {
  const authHeader = getSingleHeader(headers, 'authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return true;
  }

  const origin = getSingleHeader(headers, 'origin');
  const expectedHost =
    getSingleHeader(headers, 'x-forwarded-host') || getSingleHeader(headers, 'host') || '';
  const cleanExpectedHost = expectedHost.split(',')[0].trim().toLowerCase();

  let originMatched = false;
  if (origin && cleanExpectedHost) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== cleanExpectedHost) {
        return false;
      }
      originMatched = true;
    } catch {
      return false;
    }
  }

  const requestedWith = getSingleHeader(headers, 'x-requested-with');
  return originMatched || requestedWith === 'XMLHttpRequest';
}

function isLocalPlainHttp(headers: HeaderMap | undefined): boolean {
  const proto = (getSingleHeader(headers, 'x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return false;
  if (proto === 'http') return true;
  const host = (
    getSingleHeader(headers, 'x-forwarded-host') ||
    getSingleHeader(headers, 'host') ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (process.env.VERCEL === '1') return false;
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
}

export function buildAdminSessionCookie(token: string, headers: HeaderMap | undefined): string {
  const encoded = encodeURIComponent(token);
  if (isLocalPlainHttp(headers)) {
    return `${ADMIN_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax`;
  }
  return `${ADMIN_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildAdminLogoutCookie(headers: HeaderMap | undefined): string {
  if (isLocalPlainHttp(headers)) {
    return `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax`;
  }
  return `${ADMIN_COOKIE_NAME}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}

function recordFailedAttempt(clientKey: string) {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(clientKey: string) {
  loginAttempts.delete(clientKey);
}

export function getAdminAuthStatus(): {
  needsSetup: boolean;
  configuredViaEnv: boolean;
} {
  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    return { needsSetup: false, configuredViaEnv: true };
  }
  return { needsSetup: claimedAdmin === null, configuredViaEnv: false };
}

export function handleAdminSetup(body: {
  username?: unknown;
  password?: unknown;
}): { status: number; payload: Record<string, unknown> } {
  const envAdmin = getEnvAdmin();
  if (envAdmin || claimedAdmin !== null) {
    return {
      status: 409,
      payload: { error: 'Admin account is already configured. Please sign in.' },
    };
  }

  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (username.length < 3 || username.length > 50 || !/^[a-zA-Z0-9._-]+$/.test(username)) {
    return {
      status: 400,
      payload: {
        error: 'Username must be 3–50 characters using letters, numbers, dots, underscores, or hyphens.',
      },
    };
  }

  if (password.length < 8 || password.length > 128) {
    return {
      status: 400,
      payload: { error: 'Password must be at least 8 characters long.' },
    };
  }

  const { salt, hash } = hashPassword(password);
  claimedAdmin = { username, salt, hash };

  const { token, expiresAt } = signToken(username);
  return {
    status: 201,
    payload: { ok: true, username, token, expiresAt },
  };
}

export function handleAdminLogin(
  body: { username?: unknown; password?: unknown },
  clientKey: string
): { status: number; payload: Record<string, unknown> } {
  if (!checkRateLimit(clientKey)) {
    return {
      status: 429,
      payload: { error: 'Too many failed attempts. Please wait a few minutes and try again.' },
    };
  }

  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!username || !password) {
    return { status: 400, payload: { error: 'Enter both username and password.' } };
  }

  // Env vars always take precedence over any claimed fallback
  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    const userOk = safeStringEqual(username.toLowerCase(), envAdmin.username.toLowerCase());
    const passOk = safeStringEqual(password, envAdmin.password);
    if (userOk && passOk) {
      clearAttempts(clientKey);
      const { token, expiresAt } = signToken(envAdmin.username);
      return { status: 200, payload: { ok: true, username: envAdmin.username, token, expiresAt } };
    }
    recordFailedAttempt(clientKey);
    return { status: 401, payload: { error: 'Invalid username or password.' } };
  }

  if (!claimedAdmin) {
    return {
      status: 409,
      payload: { error: 'No admin account configured yet. Complete first-time setup.' },
    };
  }

  const userOk = safeStringEqual(username.toLowerCase(), claimedAdmin.username.toLowerCase());
  const { hash } = hashPassword(password, claimedAdmin.salt);
  const passOk = safeStringEqual(hash, claimedAdmin.hash);

  if (userOk && passOk) {
    clearAttempts(clientKey);
    const { token, expiresAt } = signToken(claimedAdmin.username);
    return { status: 200, payload: { ok: true, username: claimedAdmin.username, token, expiresAt } };
  }

  recordFailedAttempt(clientKey);
  return { status: 401, payload: { error: 'Invalid username or password.' } };
}
