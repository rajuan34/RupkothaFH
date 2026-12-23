import { getSingleHeader, HeaderMap } from './_lib/adminAuth.js';
import { handlePublicEvent } from './_lib/supabaseAdmin.js';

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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const host = (getSingleHeader(req.headers, 'x-forwarded-host') || getSingleHeader(req.headers, 'host') || '').split(',')[0].trim();
  const proto = (getSingleHeader(req.headers, 'x-forwarded-proto') || 'https').split(',')[0].trim();
  const baseUrl = host ? `${proto}://${host}` : '';

  const result = await handlePublicEvent(body, baseUrl);
  res.status(result.status).json(result.payload);
}
