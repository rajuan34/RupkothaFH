import { getSingleHeader, HeaderMap } from './_lib/adminAuth.js';
import {
  getPublicProductReviews,
  getPublicReviewSummaries,
  submitPublicReview,
} from './_lib/githubReviews.js';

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

function getClientKey(headers: HeaderMap | undefined): string {
  const forwarded = getSingleHeader(headers, 'x-forwarded-for') || '';
  const first = forwarded.split(',')[0].trim();
  return first || 'public';
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'GET') {
    const productId = getQueryParam(req, 'productId');
    if (productId) {
      const result = await getPublicProductReviews(productId);
      res.status(result.status).json(result.payload);
      return;
    }
    const result = await getPublicReviewSummaries();
    res.status(result.status).json(result.payload);
    return;
  }

  if (req.method === 'POST') {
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

    const result = await submitPublicReview(parsedBody, getClientKey(req.headers));
    res.status(result.status).json(result.payload);
    return;
  }

  res.setHeader('Allow', 'GET, POST');
  res.status(405).json({ error: 'Method not allowed' });
}
