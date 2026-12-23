import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { generateSupportReply } from './api/_lib/support.ts';
import {
  buildAdminLogoutCookie,
  buildAdminSessionCookie,
  getAdminAuthStatus,
  handleAdminLogin,
  handleAdminSetup,
  issueStaffSession,
  verifyAdminMutationCsrf,
  verifyAdminRequest,
} from './api/_lib/adminAuth.ts';
import {
  authenticateStaffUser,
  fetchAdminSnapshot,
  fetchPublicStorefrontMeta,
  handleAdminStoreMutation,
  handlePublicEvent,
  lookupVerifiedOrderTracking,
  verifyActorStillActive,
} from './api/_lib/supabaseAdmin.ts';
import {
  fetchAssetFromGithub,
  getAssetStorageStatus,
  getRequiredPermissionForFolder,
  isValidAdminUploadFolder,
  uploadImageToGithub,
} from './api/_lib/githubAssets.ts';
import {
  getAdminAllReviews,
  getPublicProductReviews,
  getPublicReviewSummaries,
  moderateAdminReview,
  submitPublicReview,
} from './api/_lib/githubReviews.ts';
import { hasPermission } from './api/_lib/rbac.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getRequestBaseUrl(req: Request): string {
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/support', async (req: Request, res: Response) => {
    const result = await generateSupportReply(req.body || {});
    res.status(result.status).json(result.payload);
  });

  // Public storefront metadata, verified tracking, and privacy-safe events
  app.get('/api/storefront-meta', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await fetchPublicStorefrontMeta();
    res.status(result.status).json(result.payload);
  });

  app.post('/api/track-order', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body || {}) as Record<string, unknown>;
    const result = await lookupVerifiedOrderTracking(body.orderId, body.phone);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/events', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = await handlePublicEvent((req.body || {}) as Record<string, unknown>, getRequestBaseUrl(req));
    res.status(result.status).json(result.payload);
  });

  // Admin & RBAC Staff authentication routes
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminAuthStatus());
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = handleAdminSetup(req.body || {});
    if (result.status >= 200 && result.status < 300 && typeof result.payload.token === 'string') {
      res.setHeader('Set-Cookie', buildAdminSessionCookie(result.payload.token, req.headers));
    }
    res.status(result.status).json(result.payload);
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientKey = req.ip || 'local';
    const body = (req.body || {}) as Record<string, unknown>;
    const result = handleAdminLogin(body, clientKey);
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
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    res.setHeader('Set-Cookie', buildAdminLogoutCookie(req.headers));
    res.json({ ok: true });
  });

  app.get('/api/admin/session', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({
      valid: true,
      username: verified.username,
      role: verified.role,
      staffId: verified.staffId,
      permissions: verified.permissions,
      expiresAt: verified.expiresAt,
    });
  });

  app.get('/api/admin/store', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = await fetchAdminSnapshot(verified);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/admin/store', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const result = await handleAdminStoreMutation(
      (req.body || {}) as Record<string, unknown>,
      verified,
      getRequestBaseUrl(req)
    );
    res.status(result.status).json(result.payload);
  });

  app.get('/api/asset', async (req: Request, res: Response) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const rawPath = typeof req.query.path === 'string' ? req.query.path : '';
    const result = await fetchAssetFromGithub(rawPath);
    if (result.status !== 200 || !result.body) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(result.status).json({ error: result.error || 'Asset unavailable' });
      return;
    }
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.status(200).send(result.body);
  });

  app.get('/api/admin/upload', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const status = getAssetStorageStatus();
    res.status(200).json({ configured: status.configured });
  });

  app.post('/api/admin/upload', express.json({ limit: '6mb' }), async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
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
  });

  app.get('/api/reviews', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const productId = typeof req.query.productId === 'string' ? req.query.productId : '';
    if (productId) {
      const result = await getPublicProductReviews(productId);
      res.status(result.status).json(result.payload);
      return;
    }
    const result = await getPublicReviewSummaries();
    res.status(result.status).json(result.payload);
  });

  app.post('/api/reviews', express.json({ limit: '6mb' }), async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const clientKey = req.ip || 'public';
    const result = await submitPublicReview((req.body || {}) as Record<string, unknown>, clientKey);
    res.status(result.status).json(result.payload);
  });

  app.get('/api/admin/reviews', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!hasPermission(verified, 'products.manage')) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const result = await getAdminAllReviews();
    res.status(result.status).json(result.payload);
  });

  app.post('/api/admin/reviews', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const verified = await verifyActorStillActive(verifyAdminRequest(req.headers));
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!hasPermission(verified, 'products.manage')) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const result = await moderateAdminReview({
      productId: body.productId,
      reviewId: body.reviewId,
      action: body.action,
      actor: verified.username,
    });
    res.status(result.status).json(result.payload);
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).json({ error: 'API route not found' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Rupkotha listening on http://localhost:${port}`);
  });
}

startServer();
