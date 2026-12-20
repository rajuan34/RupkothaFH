import {
  buildAdminLogoutCookie,
  HeaderMap,
  verifyAdminMutationCsrf,
} from '../_lib/adminAuth.js';

interface VercelRequestLike {
  method?: string;
  headers?: HeaderMap;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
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
}
