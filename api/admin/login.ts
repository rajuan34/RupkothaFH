import {
  buildAdminSessionCookie,
  handleAdminLogin,
  HeaderMap,
} from '../_lib/adminAuth.js';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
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

  let parsedBody: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      parsedBody = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    parsedBody = req.body as Record<string, unknown>;
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const clientKey = Array.isArray(forwarded)
    ? forwarded[0] || 'unknown'
    : typeof forwarded === 'string'
    ? forwarded.split(',')[0].trim()
    : 'unknown';

  const result = handleAdminLogin(parsedBody, clientKey);
  if (result.status >= 200 && result.status < 300 && typeof result.payload.token === 'string') {
    res.setHeader('Set-Cookie', buildAdminSessionCookie(result.payload.token, req.headers));
  }
  res.status(result.status).json(result.payload);
}
