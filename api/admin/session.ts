import { verifyAdminToken } from '../_lib/adminAuth.js';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
}

export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const header = req.headers?.authorization;
  const authHeader = Array.isArray(header) ? header[0] : header;
  const verified = verifyAdminToken(authHeader);

  if (!verified.valid) {
    res.status(401).json({ valid: false });
    return;
  }

  res.status(200).json({ valid: true, username: verified.username });
}
