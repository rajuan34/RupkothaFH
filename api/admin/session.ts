import { HeaderMap, verifyAdminRequest } from '../_lib/adminAuth.js';
import { verifyActorStillActive } from '../_lib/supabaseAdmin.js';

interface VercelRequestLike {
  method?: string;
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

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawVerified = verifyAdminRequest(req.headers);
  const verified = await verifyActorStillActive(rawVerified);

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
}
