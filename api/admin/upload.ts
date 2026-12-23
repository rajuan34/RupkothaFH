import {
  getSingleHeader,
  HeaderMap,
  verifyAdminMutationCsrf,
  verifyAdminRequest,
} from '../_lib/adminAuth.js';
import {
  getAssetStorageStatus,
  getRequiredPermissionForFolder,
  isValidAdminUploadFolder,
  uploadImageToGithub,
} from '../_lib/githubAssets.js';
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

  if (req.method === 'GET') {
    const status = getAssetStorageStatus();
    res.status(200).json({ configured: status.configured });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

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

  const folder = parsedBody.folder;
  if (!isValidAdminUploadFolder(folder)) {
    res.status(400).json({ error: 'Invalid upload folder.' });
    return;
  }

  const requiredPermission = getRequiredPermissionForFolder(folder);
  if (!hasPermission(verified, requiredPermission)) {
    res.status(403).json({ error: 'You do not have permission to upload images here.' });
    return;
  }

  const dataBase64 = typeof parsedBody.dataBase64 === 'string' ? parsedBody.dataBase64 : '';
  if (!dataBase64) {
    res.status(400).json({ error: 'Missing image data.' });
    return;
  }

  const _ip = getSingleHeader(req.headers, 'x-forwarded-for');
  void _ip;

  const result = await uploadImageToGithub({
    folder,
    dataBase64,
    actor: verified.username,
  });
  res.status(result.status).json(result.payload);
}
