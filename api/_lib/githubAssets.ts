import crypto from 'crypto';
import type { AdminPermission } from './rbac.js';

export type AssetFolder = 'products' | 'banners' | 'categories' | 'cms' | 'logo' | 'reviews';

export const ALLOWED_ASSET_FOLDERS: readonly AssetFolder[] = [
  'products',
  'banners',
  'categories',
  'cms',
  'logo',
  'reviews',
] as const;

export const ADMIN_UPLOAD_FOLDERS: readonly AssetFolder[] = [
  'products',
  'banners',
  'categories',
  'cms',
  'logo',
] as const;

const FOLDER_PERMISSION_MAP: Record<AssetFolder, AdminPermission> = {
  products: 'products.manage',
  banners: 'banners.manage',
  categories: 'categories.manage',
  cms: 'cms.manage',
  logo: 'settings.manage',
  reviews: 'products.manage',
};

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB raw (stays safely under Vercel 4.5 MB JSON body limit)
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';
const USER_AGENT = 'Rupkotha-Asset-Server';

const REPO_SLUG_REGEX = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;
const BRANCH_REGEX = /^[a-zA-Z0-9._/-]{1,120}$/;
const ASSET_PATH_REGEX =
  /^assets\/(products|banners|categories|cms|logo|reviews)\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|gif)$/;
const JSON_DATA_PATH_REGEX = /^data\/[a-zA-Z0-9._/-]+\.json$/;

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

export interface GithubAssetConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export function isValidAdminUploadFolder(value: unknown): value is AssetFolder {
  return (
    typeof value === 'string' &&
    (ADMIN_UPLOAD_FOLDERS as readonly string[]).includes(value)
  );
}

export function isValidAssetFolder(value: unknown): value is AssetFolder {
  return (
    typeof value === 'string' &&
    (ALLOWED_ASSET_FOLDERS as readonly string[]).includes(value)
  );
}

export function getRequiredPermissionForFolder(folder: AssetFolder): AdminPermission {
  return FOLDER_PERMISSION_MAP[folder];
}

function normalizeRepoSlug(raw: string): string {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^https?:\/\/github\.com\//i, '');
  cleaned = cleaned.replace(/^git@github\.com:/i, '');
  cleaned = cleaned.replace(/\.git$/i, '');
  cleaned = cleaned.replace(/^\/+|\/+$/g, '');
  return cleaned;
}

export function parseGithubAssetConfig(): {
  config: GithubAssetConfig | null;
  missingVars: string[];
  error?: string;
} {
  const rawRepo = (process.env.GITHUB_REPO || '').trim();
  const rawBranch = (process.env.GITHUB_BRANCH || 'main').trim();
  const token = (process.env.GITHUB_TOKEN || '').trim();

  const missingVars: string[] = [];
  if (!rawRepo) missingVars.push('GITHUB_REPO');
  if (!token) missingVars.push('GITHUB_TOKEN');
  if (missingVars.length > 0) {
    return { config: null, missingVars };
  }

  const slug = normalizeRepoSlug(rawRepo);
  if (!REPO_SLUG_REGEX.test(slug)) {
    return {
      config: null,
      missingVars: [],
      error: 'GITHUB_REPO must be in "owner/repository" format.',
    };
  }

  const branch = rawBranch || 'main';
  if (
    !BRANCH_REGEX.test(branch) ||
    branch.includes('..') ||
    branch.startsWith('/') ||
    branch.endsWith('/')
  ) {
    return {
      config: null,
      missingVars: [],
      error: 'GITHUB_BRANCH contains invalid characters.',
    };
  }

  const [owner, repo] = slug.split('/');
  return {
    config: { owner, repo, branch, token },
    missingVars: [],
  };
}

export function getAssetStorageStatus(): {
  configured: boolean;
  missingVars: string[];
  error?: string;
} {
  const { config, missingVars, error } = parseGithubAssetConfig();
  return {
    configured: Boolean(config),
    missingVars,
    ...(error ? { error } : {}),
  };
}

export function isValidAssetPath(rawPath: unknown): rawPath is string {
  if (typeof rawPath !== 'string') return false;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 220) return false;
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) return false;
  return ASSET_PATH_REGEX.test(trimmed);
}

export function isValidDataJsonPath(rawPath: string): boolean {
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 220) return false;
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) return false;
  return JSON_DATA_PATH_REGEX.test(trimmed);
}

function getContentTypeForPath(assetPath: string): string {
  const ext = assetPath.split('.').pop()?.toLowerCase() || '';
  return EXT_TO_CONTENT_TYPE[ext] || 'application/octet-stream';
}

function encodeRepoPath(repoPath: string): string {
  return repoPath.split('/').map(encodeURIComponent).join('/');
}

interface DetectedImageType {
  ext: 'jpg' | 'png' | 'webp' | 'gif';
  contentType: string;
}

export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' };
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { ext: 'gif', contentType: 'image/gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: 'webp', contentType: 'image/webp' };
  }

  return null;
}

function decodeBase64Payload(raw: string): Buffer | null {
  let clean = raw.trim();
  const dataUrlMatch = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,(.+)$/i.exec(clean);
  if (dataUrlMatch) {
    clean = dataUrlMatch[2];
  } else if (clean.startsWith('data:')) {
    return null;
  }

  clean = clean.replace(/\s+/g, '');
  if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) {
    return null;
  }

  try {
    const buf = Buffer.from(clean, 'base64');
    return buf.length > 0 ? buf : null;
  } catch {
    return null;
  }
}

export interface UploadResult {
  status: number;
  payload: Record<string, unknown>;
}

export async function uploadImageToGithub(params: {
  folder: AssetFolder;
  dataBase64: string;
  actor?: string;
  maxBytes?: number;
}): Promise<UploadResult> {
  const { config, missingVars, error } = parseGithubAssetConfig();
  if (!config) {
    return {
      status: 503,
      payload: {
        error: error || 'Image storage is not configured on the server.',
        ...(missingVars.length > 0 ? { missingVars } : {}),
      },
    };
  }

  const buffer = decodeBase64Payload(params.dataBase64);
  if (!buffer) {
    return {
      status: 400,
      payload: { error: 'Invalid image data. Upload a valid JPG, PNG, WebP, or GIF image.' },
    };
  }

  const limit = params.maxBytes ?? MAX_UPLOAD_BYTES;
  if (buffer.length > limit) {
    return {
      status: 413,
      payload: {
        error: `Image is too large after optimization. Maximum allowed size is ${Math.round(
          (limit / (1024 * 1024)) * 10
        ) / 10} MB.`,
      },
    };
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    return {
      status: 400,
      payload: {
        error: 'Unsupported image format. Only real JPG, PNG, WebP, and GIF images are allowed (SVG is blocked).',
      },
    };
  }

  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
  const repoPath = `assets/${params.folder}/${fileName}`;
  const encodedPath = encodeRepoPath(repoPath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodedPath}`;

  const safeActor =
    (params.actor || 'admin').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'admin';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        message: `Upload ${params.folder} image (${fileName}) by ${safeActor}`,
        content: buffer.toString('base64'),
        branch: config.branch,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          status: 502,
          payload: {
            error: 'GitHub storage rejected the upload. Check that GITHUB_TOKEN has Contents write permission for this repository.',
          },
        };
      }
      if (res.status === 404) {
        return {
          status: 502,
          payload: {
            error: 'GitHub repository or branch was not found. Verify GITHUB_REPO and GITHUB_BRANCH.',
          },
        };
      }
      return {
        status: 502,
        payload: { error: `GitHub storage upload failed (status ${res.status}).` },
      };
    }

    const publicUrl = `/api/asset?path=${encodeURIComponent(repoPath)}`;
    return {
      status: 201,
      payload: {
        ok: true,
        path: repoPath,
        url: publicUrl,
        contentType: detected.contentType,
        size: buffer.length,
      },
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      payload: {
        error: isTimeout
          ? 'Upload to GitHub storage timed out. Please try again.'
          : 'Could not reach GitHub asset storage. Please try again.',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface FetchAssetResult {
  status: number;
  contentType: string;
  body?: Buffer;
  error?: string;
}

export async function fetchAssetFromGithub(rawPath: unknown): Promise<FetchAssetResult> {
  if (!isValidAssetPath(rawPath)) {
    return { status: 400, contentType: 'application/json', error: 'Invalid asset path.' };
  }

  const { config } = parseGithubAssetConfig();
  if (!config) {
    return { status: 503, contentType: 'application/json', error: 'Asset storage is not configured.' };
  }

  const normalizedPath = rawPath.trim();
  const encodedPath = encodeRepoPath(normalizedPath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodedPath}?ref=${encodeURIComponent(config.branch)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github.raw+json',
        Authorization: `Bearer ${config.token}`,
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return { status: 404, contentType: 'application/json', error: 'Asset not found.' };
    }
    if (!res.ok) {
      return { status: 502, contentType: 'application/json', error: 'Failed to load asset.' };
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const detected = detectImageType(buffer);
    if (!detected) {
      return {
        status: 415,
        contentType: 'application/json',
        error: 'Stored file is not a supported image.',
      };
    }

    return {
      status: 200,
      contentType: detected.contentType || getContentTypeForPath(normalizedPath),
      body: buffer,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      status: isTimeout ? 504 : 502,
      contentType: 'application/json',
      error: 'Asset storage request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface GithubJsonReadResult<T> {
  exists: boolean;
  data: T | null;
  sha: string | null;
  error?: string;
  status: number;
}

export async function readJsonFromGithub<T>(repoPath: string): Promise<GithubJsonReadResult<T>> {
  if (!isValidDataJsonPath(repoPath)) {
    return { exists: false, data: null, sha: null, error: 'Invalid data path.', status: 400 };
  }
  const { config } = parseGithubAssetConfig();
  if (!config) {
    return {
      exists: false,
      data: null,
      sha: null,
      error: 'GitHub storage is not configured.',
      status: 503,
    };
  }

  const encodedPath = encodeRepoPath(repoPath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodedPath}?ref=${encodeURIComponent(config.branch)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': USER_AGENT,
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      return { exists: false, data: null, sha: null, status: 404 };
    }
    if (!res.ok) {
      return {
        exists: false,
        data: null,
        sha: null,
        error: `Failed to read data from GitHub (${res.status}).`,
        status: 502,
      };
    }

    const body = (await res.json()) as { content?: string; encoding?: string; sha?: string };
    const rawContent = typeof body.content === 'string' ? body.content.replace(/\s+/g, '') : '';
    const decoded = Buffer.from(rawContent, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded) as T;
    return {
      exists: true,
      data: parsed,
      sha: typeof body.sha === 'string' ? body.sha : null,
      status: 200,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      exists: false,
      data: null,
      sha: null,
      error: isTimeout ? 'GitHub read timed out.' : 'Failed to parse stored JSON data.',
      status: isTimeout ? 504 : 502,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function writeJsonToGithub(params: {
  repoPath: string;
  data: unknown;
  sha?: string | null;
  message: string;
}): Promise<{ ok: boolean; status: number; sha?: string; error?: string; conflict?: boolean }> {
  if (!isValidDataJsonPath(params.repoPath)) {
    return { ok: false, status: 400, error: 'Invalid data path.' };
  }
  const { config } = parseGithubAssetConfig();
  if (!config) {
    return { ok: false, status: 503, error: 'GitHub storage is not configured.' };
  }

  const encodedPath = encodeRepoPath(params.repoPath);
  const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(
    config.repo
  )}/contents/${encodedPath}`;
  const serialized = JSON.stringify(params.data, null, 2);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);

  try {
    const payload: Record<string, unknown> = {
      message: params.message.slice(0, 120),
      content: Buffer.from(serialized, 'utf8').toString('base64'),
      branch: config.branch,
    };
    if (params.sha) {
      payload.sha = params.sha;
    }

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (res.status === 409) {
      return { ok: false, status: 409, conflict: true, error: 'Concurrent write conflict.' };
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 401 || res.status === 403 ? 502 : 502,
        error: `GitHub data write failed (status ${res.status}).`,
      };
    }

    const body = (await res.json()) as { content?: { sha?: string } };
    return {
      ok: true,
      status: 200,
      sha: body.content?.sha,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout ? 'GitHub data write timed out.' : 'Could not reach GitHub storage.',
    };
  } finally {
    clearTimeout(timer);
  }
}
