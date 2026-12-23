import { fetchAssetFromGithub } from './_lib/githubAssets.js';

interface VercelRequestLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponseLike;
  json(body: unknown): void;
  send(body: Buffer | string): void;
}

function extractPathParam(req: VercelRequestLike): string {
  const fromQuery = req.query?.path;
  if (typeof fromQuery === 'string') return fromQuery;
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') return fromQuery[0];

  if (typeof req.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get('path') || '';
    } catch {
      return '';
    }
  }
  return '';
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawPath = extractPathParam(req);
  const result = await fetchAssetFromGithub(rawPath);

  if (result.status !== 200 || !result.body) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json({ error: result.error || 'Asset unavailable' });
    return;
  }

  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.status(200).send(req.method === 'HEAD' ? Buffer.alloc(0) : result.body);
}
