import {
  getSingleHeader,
  HeaderMap,
  verifyAdminMutationCsrf,
  verifyAdminRequest,
} from '../_lib/adminAuth.js';
import {
  fetchAdminSnapshot,
  handleAdminStoreMutation,
  verifyActorStillActive,
} from '../_lib/supabaseAdmin.js';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers: HeaderMap;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

function getBaseUrl(headers: HeaderMap): string {
  const host = (getSingleHeader(headers, 'x-forwarded-host') || getSingleHeader(headers, 'host') || '').split(',')[0].trim();
  const proto = (getSingleHeader(headers, 'x-forwarded-proto') || 'https').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rawVerified = verifyAdminRequest(req.headers);
  const verified = await verifyActorStillActive(rawVerified);
  if (!verified.valid) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  if (req.method === 'GET') {
    const result = await fetchAdminSnapshot(verified);
    res.status(result.status).json(result.payload);
    return;
  }

  if (req.method === 'POST') {
    if (!verifyAdminMutationCsrf(req.headers)) {
      res.status(403).json({ error: 'Forbidden' });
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
    const result = await handleAdminStoreMutation(parsedBody, verified, getBaseUrl(req.headers));
    res.status(result.status).json(result.payload);
    return;
  }

  res.setHeader('Allow', 'GET, POST');
  res.status(405).json({ error: 'Method not allowed' });
}
