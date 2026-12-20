import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { generateSupportReply } from './api/_lib/support.ts';
import {
  getAdminAuthStatus,
  handleAdminLogin,
  handleAdminSetup,
  verifyAdminToken,
} from './api/_lib/adminAuth.ts';
import {
  fetchAdminSnapshot,
  handleAdminStoreMutation,
} from './api/_lib/supabaseAdmin.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/support', async (req: Request, res: Response) => {
    const result = await generateSupportReply(req.body || {});
    res.status(result.status).json(result.payload);
  });

  // WordPress-style Admin authentication routes
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminAuthStatus());
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const result = handleAdminSetup(req.body || {});
    res.status(result.status).json(result.payload);
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientKey = req.ip || 'local';
    const result = handleAdminLogin(req.body || {}, clientKey);
    res.status(result.status).json(result.payload);
  });

  app.get('/api/admin/session', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified.valid) {
      res.status(401).json({ valid: false });
      return;
    }
    res.json({ valid: true, username: verified.username });
  });

  app.get('/api/admin/store', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = await fetchAdminSnapshot();
    res.status(result.status).json(result.payload);
  });

  app.post('/api/admin/store', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const verified = verifyAdminToken(req.headers.authorization);
    if (!verified.valid) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = await handleAdminStoreMutation((req.body || {}) as Record<string, unknown>);
    res.status(result.status).json(result.payload);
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
    console.log(`Rupkotha Fashion House listening on http://localhost:${port}`);
  });
}

startServer();
