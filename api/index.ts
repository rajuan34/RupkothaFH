import {
  buildAdminLogoutCookie,
  buildAdminSessionCookie,
  getAdminAuthStatus,
  getSingleHeader,
  handleAdminLogin,
  handleAdminSetup,
  HeaderMap,
  issueStaffSession,
  verifyAdminMutationCsrf,
  verifyAdminRequest,
} from './_lib/adminAuth.js';
import {
  fetchAssetFromGithub,
  getAssetStorageStatus,
  getRequiredPermissionForFolder,
  isValidAdminUploadFolder,
  uploadImageToGithub,
} from './_lib/githubAssets.js';
import {
  getAdminAllReviews,
  getPublicProductReviews,
  getPublicReviewSummaries,
  moderateAdminReview,
  submitPublicReview,
} from './_lib/githubReviews.js';
import { hasPermission } from './_lib/rbac.js';
import {
  authenticateStaffUser,
  fetchAdminSnapshot,
  fetchPublicStorefrontMeta,
  handleAdminStoreMutation,
  handlePublicEvent,
  lookupVerifiedOrderTracking,
  verifyActorStillActive,
} from './_lib/supabaseAdmin.js';
import { generateSupportReply } from './_lib/support.js';

interface VercelRequestLike {
  method?: string;
  url?: string;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers?: HeaderMap;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
  send(body: Buffer | string): void;
}

function getQueryParam(req: VercelRequestLike, name: string): string {
  const fromQuery = req.query?.[name];
  if (typeof fromQuery === 'string') return fromQuery;
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') return fromQuery[0];

  if (typeof req.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(name) || '';
    } catch {
      return '';
    }
  }
  return '';
}

function extractRoute(req: VercelRequestLike): string {
  const fromQuery = req.query?.__route;
  let route = '';
  if (typeof fromQuery === 'string') {
    route = fromQuery;
  } else if (Array.isArray(fromQuery)) {
    route = fromQuery.join('/');
  } else if (typeof req.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const qp = parsed.searchParams.get('__route');
      if (qp) {
        route = qp;
      } else if (parsed.pathname.startsWith('/api/')) {
        route = parsed.pathname.slice('/api/'.length);
      }
    } catch {
      route = '';
    }
  }
  return route.replace(/^\/+|\/+$/g, '').toLowerCase();
}

function parseJsonBody(
  req: VercelRequestLike,
  res: VercelResponseLike
): Record<string, unknown> | null {
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return null;
    }
  }
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  return {};
}

function getBaseUrl(headers: HeaderMap | undefined): string {
  const host = (
    getSingleHeader(headers, 'x-forwarded-host') ||
    getSingleHeader(headers, 'host') ||
    ''
  )
    .split(',')[0]
    .trim();
  const proto = (getSingleHeader(headers, 'x-forwarded-proto') || 'https')
    .split(',')[0]
    .trim();
  return host ? `${proto}://${host}` : '';
}

function getClientKey(headers: HeaderMap | undefined): string {
  const forwarded = getSingleHeader(headers, 'x-forwarded-for') || '';
  return forwarded.split(',')[0].trim() || 'unknown';
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const route = extractRoute(req);
  const method = (req.method || 'GET').toUpperCase();

  // --- Health ---
  if (route === 'health') {
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true });
    return;
  }

  // --- Private GitHub Asset Proxy (public read-only, immutable cache) ---
  if (route === 'asset') {
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const rawPath = getQueryParam(req, 'path');
    const result = await fetchAssetFromGithub(rawPath);
    if (result.status !== 200 || !result.body) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(result.status).json({ error: result.error || 'Asset unavailable' });
      return;
    }
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(method === 'HEAD' ? Buffer.alloc(0) : result.body);
    return;
  }

  // All remaining routes must not be cached
  res.setHeader('Cache-Control', 'no-store');

  // --- Public Support Chat ---
  if (route === 'support') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const result = await generateSupportReply(body);
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Public Storefront Metadata ---
  if (route === 'storefront-meta') {
    if (method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const result = await fetchPublicStorefrontMeta();
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Verified Order Tracking ---
  if (route === 'track-order') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const result = await lookupVerifiedOrderTracking(body.orderId, body.phone);
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Public Storefront Events ---
  if (route === 'events') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const result = await handlePublicEvent(body, getBaseUrl(req.headers));
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Public Reviews (GitHub-backed) ---
  if (route === 'reviews') {
    if (method === 'GET') {
      const productId = getQueryParam(req, 'productId');
      const result = productId
        ? await getPublicProductReviews(productId)
        : await getPublicReviewSummaries();
      res.status(result.status).json(result.payload);
      return;
    }
    if (method === 'POST') {
      const body = parseJsonBody(req, res);
      if (!body) return;
      const result = await submitPublicReview(body, getClientKey(req.headers));
      res.status(result.status).json(result.payload);
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // --- Admin Auth Status ---
  if (route === 'admin/status') {
    if (method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    res.status(200).json(getAdminAuthStatus());
    return;
  }

  // --- Admin Setup ---
  if (route === 'admin/setup') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const result = handleAdminSetup(body);
    if (result.status >= 200 && result.status < 300 && typeof result.payload.token === 'string') {
      res.setHeader('Set-Cookie', buildAdminSessionCookie(result.payload.token, req.headers));
    }
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Admin & Staff Login ---
  if (route === 'admin/login') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const result = handleAdminLogin(body, getClientKey(req.headers));
    if (result.status >= 200 && result.status < 300 && typeof result.payload.token === 'string') {
      res.setHeader('Set-Cookie', buildAdminSessionCookie(result.payload.token, req.headers));
      res.status(result.status).json(result.payload);
      return;
    }
    if (result.status === 401 || result.status === 409) {
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (username && password) {
        const staff = await authenticateStaffUser(username, password);
        if (staff) {
          const session = issueStaffSession(staff);
          res.setHeader('Set-Cookie', buildAdminSessionCookie(session.token, req.headers));
          res.status(200).json({
            ok: true,
            username: staff.username,
            displayName: staff.display_name,
            role: staff.role,
            staffId: staff.id,
            permissions: session.permissions,
            token: session.token,
            expiresAt: session.expiresAt,
          });
          return;
        }
      }
    }
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Admin Logout ---
  if (route === 'admin/logout') {
    if (method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    res.setHeader('Set-Cookie', buildAdminLogoutCookie(req.headers));
    res.status(200).json({ ok: true });
    return;
  }

  // --- Admin Session Check ---
  if (route === 'admin/session') {
    if (method !== 'GET') {
      res.setHeader('Allow', 'GET');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ valid: false });
      return;
    }
    res.status(200).json({
      valid: true,
      username: verified.username,
      role: verified.role,
      staffId: verified.staffId,
      permissions: verified.permissions,
      expiresAt: verified.expiresAt,
    });
    return;
  }

  // --- Admin Store Snapshot & Mutations ---
  if (route === 'admin/store') {
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (method === 'GET') {
      const result = await fetchAdminSnapshot(verified);
      res.status(result.status).json(result.payload);
      return;
    }
    if (method === 'POST') {
      if (!verifyAdminMutationCsrf(req.headers)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const body = parseJsonBody(req, res);
      if (!body) return;
      const result = await handleAdminStoreMutation(body, verified, getBaseUrl(req.headers));
      res.status(result.status).json(result.payload);
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // --- Admin Asset Upload (GitHub Private Repo) ---
  if (route === 'admin/upload') {
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (method === 'GET') {
      res.status(200).json({ configured: getAssetStorageStatus().configured });
      return;
    }
    if (method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const body = parseJsonBody(req, res);
    if (!body) return;
    const folder = body.folder;
    if (!isValidAdminUploadFolder(folder)) {
      res.status(400).json({ error: 'Invalid upload folder.' });
      return;
    }
    if (!hasPermission(verified, getRequiredPermissionForFolder(folder))) {
      res.status(403).json({ error: 'You do not have permission to upload images here.' });
      return;
    }
    const dataBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
    if (!dataBase64) {
      res.status(400).json({ error: 'Missing image data.' });
      return;
    }
    const result = await uploadImageToGithub({
      folder,
      dataBase64,
      actor: verified.username,
    });
    res.status(result.status).json(result.payload);
    return;
  }

  // --- Admin Reviews Moderation ---
  if (route === 'admin/reviews') {
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!hasPermission(verified, 'products.manage')) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (method === 'GET') {
      const result = await getAdminAllReviews();
      res.status(result.status).json(result.payload);
      return;
    }
    if (method === 'POST') {
      if (!verifyAdminMutationCsrf(req.headers)) {
        res.status(403).json({ error: 'Forbidden' });
        return;
      }
      const body = parseJsonBody(req, res);
      if (!body) return;
      const result = await moderateAdminReview({
        productId: body.productId,
        reviewId: body.reviewId,
        action: body.action,
        actor: verified.username,
      });
      res.status(result.status).json(result.payload);
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  res.status(404).json({ error: 'API route not found' });
}
