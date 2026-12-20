import crypto from 'crypto';

interface StoredAdminCredential {
  username: string;
  salt: string;
  hash: string;
}

// Ephemeral session secret fallback when ADMIN_SESSION_SECRET is not set
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// One-time in-memory fallback claim when env credentials are not yet configured
let claimedAdmin: StoredAdminCredential | null = null;

// Basic per-IP failed login throttling
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

function getSessionSecret(): string {
  return (process.env.ADMIN_SESSION_SECRET || '').trim() || FALLBACK_SESSION_SECRET;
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

export function verifyAdminToken(authHeader: string | undefined): {
  valid: boolean;
  username?: string;
} {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false };
  }
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return { valid: false };

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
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
    return { valid: true, username: parsed.u };
  } catch {
    return { valid: false };
  }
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
