import {
  HeaderMap,
  verifyAdminMutationCsrf,
  verifyAdminRequest,
} from '../_lib/adminAuth.js';
import { getAdminAllReviews, moderateAdminReview } from '../_lib/githubReviews.js';
import { hasPermission } from '../_lib/rbac.js';
import { verifyActorStillActive } from '../_lib/supabaseAdmin.js';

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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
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

  if (req.method === 'GET') {
    const result = await getAdminAllReviews();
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

    const result = await moderateAdminReview({
      productId: parsedBody.productId,
      reviewId: parsedBody.reviewId,
      action: parsedBody.action,
      actor: verified.username,
    });
    res.status(result.status).json(result.payload);
    return;
  }

  res.setHeader('Allow', 'GET, POST');
  res.status(405).json({ error: 'Method not allowed' });
}
