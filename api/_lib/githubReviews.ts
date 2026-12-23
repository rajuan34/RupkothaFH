import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import {
  readJsonFromGithub,
  uploadImageToGithub,
  writeJsonToGithub,
} from './githubAssets.js';

export type ReviewStatus = 'published' | 'hidden';

export interface StoredReview {
  id: string;
  productId: string;
  productName?: string;
  authorName: string;
  rating: number; // 1..5
  title?: string;
  comment: string;
  images: string[]; // /api/asset?path=assets%2Freviews%2F...
  verifiedPurchase: boolean;
  status: ReviewStatus;
  createdAt: string;
  updatedAt?: string;
}

interface ProductReviewsDoc {
  productId: string;
  reviews: StoredReview[];
  updatedAt: string;
}

interface ReviewSummaryEntry {
  count: number;
  average: number;
}

interface ReviewsIndexDoc {
  summaries: Record<string, ReviewSummaryEntry>;
  recent: StoredReview[];
  updatedAt: string;
}

const REVIEWS_INDEX_PATH = 'data/reviews/index.json';
const MAX_REVIEW_PHOTOS = 3;
const MAX_REVIEW_PHOTO_BYTES = 1_500_000; // 1.5 MB each after client compression
const MAX_RECENT_INDEX = 300;
const PRODUCT_ID_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;

const reviewRateLimits = new Map<string, { count: number; resetAt: number }>();
const REVIEW_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const REVIEW_LIMIT_MAX = 8;

function checkReviewRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const entry = reviewRateLimits.get(clientKey);
  if (!entry || now > entry.resetAt) return true;
  return entry.count < REVIEW_LIMIT_MAX;
}

function recordReviewAttempt(clientKey: string) {
  const now = Date.now();
  const entry = reviewRateLimits.get(clientKey);
  if (!entry || now > entry.resetAt) {
    reviewRateLimits.set(clientKey, { count: 1, resetAt: now + REVIEW_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function sanitizeProductId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!PRODUCT_ID_REGEX.test(trimmed) || trimmed.includes('..')) return null;
  return trimmed;
}

function getProductReviewsPath(productId: string): string {
  return `data/reviews/${productId}.json`;
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizePhoneDigits(raw: unknown): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('88') && digits.length >= 13) return digits.slice(2);
  return digits;
}

function computeStats(reviews: StoredReview[]): {
  count: number;
  average: number;
  breakdown: Record<number, number>;
} {
  const published = reviews.filter((r) => r.status === 'published');
  const breakdown: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of published) {
    const rating = Math.min(5, Math.max(1, Math.round(r.rating)));
    breakdown[rating] = (breakdown[rating] || 0) + 1;
    sum += rating;
  }
  const count = published.length;
  const average = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
  return { count, average, breakdown };
}

async function verifyPurchaseInSupabase(
  orderId: string,
  phone: string,
  productId: string
): Promise<boolean> {
  const cleanOrderId = orderId.trim();
  const cleanPhone = normalizePhoneDigits(phone);
  if (!cleanOrderId || cleanPhone.length < 10) return false;

  const url = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();
  if (!url || !key) return false;

  try {
    const admin = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await admin
      .from('orders')
      .select('id, phone, items, order_status')
      .eq('id', cleanOrderId)
      .maybeSingle();

    if (error || !data) return false;
    const orderPhone = normalizePhoneDigits(data.phone);
    if (!orderPhone || orderPhone.slice(-10) !== cleanPhone.slice(-10)) return false;

    const status = String(data.order_status || '');
    if (status === 'Cancelled' || status === 'Returned') return false;

    const items = Array.isArray(data.items) ? data.items : [];
    return items.some(
      (item: Record<string, unknown>) => String(item.productId || '') === productId
    );
  } catch {
    return false;
  }
}

async function updateReviewsIndex(
  productId: string,
  productReviews: StoredReview[],
  message: string
): Promise<void> {
  const stats = computeStats(productReviews);

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<ReviewsIndexDoc>(REVIEWS_INDEX_PATH);
    if (existing.status !== 200 && existing.status !== 404) {
      return;
    }

    const base: ReviewsIndexDoc = existing.data ?? {
      summaries: {},
      recent: [],
      updatedAt: new Date().toISOString(),
    };

    const nextSummaries = { ...(base.summaries || {}) };
    if (stats.count > 0) {
      nextSummaries[productId] = { count: stats.count, average: stats.average };
    } else {
      delete nextSummaries[productId];
    }

    const others = (Array.isArray(base.recent) ? base.recent : []).filter(
      (r) => r.productId !== productId
    );
    const mergedRecent = [...productReviews, ...others]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, MAX_RECENT_INDEX);

    const nextDoc: ReviewsIndexDoc = {
      summaries: nextSummaries,
      recent: mergedRecent,
      updatedAt: new Date().toISOString(),
    };

    const writeRes = await writeJsonToGithub({
      repoPath: REVIEWS_INDEX_PATH,
      data: nextDoc,
      sha: existing.sha,
      message,
    });
    if (writeRes.ok) return;
    if (!writeRes.conflict) return;
  }
}

export async function getPublicProductReviews(rawProductId: unknown): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const productId = sanitizeProductId(rawProductId);
  if (!productId) {
    return { status: 400, payload: { error: 'Invalid product ID.' } };
  }

  const read = await readJsonFromGithub<ProductReviewsDoc>(getProductReviewsPath(productId));
  if (read.status === 404) {
    return {
      status: 200,
      payload: {
        productId,
        reviews: [],
        count: 0,
        average: 0,
        breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      },
    };
  }
  if (read.status !== 200 || !read.data) {
    return {
      status: 200,
      payload: {
        productId,
        reviews: [],
        count: 0,
        average: 0,
        breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        storageUnavailable: true,
      },
    };
  }

  const allReviews = Array.isArray(read.data.reviews) ? read.data.reviews : [];
  const published = allReviews
    .filter((r) => r.status === 'published')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const stats = computeStats(allReviews);

  return {
    status: 200,
    payload: {
      productId,
      reviews: published,
      ...stats,
    },
  };
}

export async function getPublicReviewSummaries(): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const read = await readJsonFromGithub<ReviewsIndexDoc>(REVIEWS_INDEX_PATH);
  if (read.status === 404 || !read.data) {
    return { status: 200, payload: { summaries: {} } };
  }
  return {
    status: 200,
    payload: { summaries: read.data.summaries || {} },
  };
}

export async function submitPublicReview(
  body: Record<string, unknown>,
  clientKey: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  if (!checkReviewRateLimit(clientKey)) {
    return {
      status: 429,
      payload: { error: 'Too many review submissions. Please wait a few minutes and try again.' },
    };
  }

  const productId = sanitizeProductId(body.productId);
  if (!productId) {
    return { status: 400, payload: { error: 'Invalid product ID.' } };
  }

  const authorName = sanitizeText(body.authorName, 80);
  if (authorName.length < 2) {
    return { status: 400, payload: { error: 'Please enter your name (at least 2 characters).' } };
  }

  const rawRating = Number(body.rating);
  if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
    return { status: 400, payload: { error: 'Please choose a star rating from 1 to 5.' } };
  }
  const rating = Math.round(rawRating);

  const title = sanitizeText(body.title, 120);
  const comment = sanitizeText(body.comment, 1500);
  if (comment.length < 5) {
    return { status: 400, payload: { error: 'Please write a short review (at least 5 characters).' } };
  }

  const productName = sanitizeText(body.productName, 160);
  const orderId = sanitizeText(body.orderId, 64);
  const phone = sanitizeText(body.phone, 24);

  const rawPhotos = Array.isArray(body.photos) ? body.photos : [];
  if (rawPhotos.length > MAX_REVIEW_PHOTOS) {
    return {
      status: 400,
      payload: { error: `You can upload up to ${MAX_REVIEW_PHOTOS} photos per review.` },
    };
  }

  recordReviewAttempt(clientKey);

  // Upload optional review photos to private GitHub repo under assets/reviews/
  const uploadedImages: string[] = [];
  for (const photo of rawPhotos) {
    if (typeof photo !== 'string' || !photo.trim()) continue;
    const uploadRes = await uploadImageToGithub({
      folder: 'reviews',
      dataBase64: photo,
      actor: 'customer-review',
      maxBytes: MAX_REVIEW_PHOTO_BYTES,
    });
    if (uploadRes.status !== 201 || typeof uploadRes.payload.url !== 'string') {
      return {
        status: uploadRes.status,
        payload: {
          error: String(uploadRes.payload.error || 'Could not upload review photo.'),
        },
      };
    }
    uploadedImages.push(uploadRes.payload.url);
  }

  // Optionally verify purchase strictly against Supabase orders (never leaks order details)
  const verifiedPurchase =
    orderId && phone ? await verifyPurchaseInSupabase(orderId, phone, productId) : false;

  const newReview: StoredReview = {
    id: `rev-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    productId,
    ...(productName ? { productName } : {}),
    authorName,
    rating,
    ...(title ? { title } : {}),
    comment,
    images: uploadedImages,
    verifiedPurchase,
    status: 'published',
    createdAt: new Date().toISOString(),
  };

  const repoPath = getProductReviewsPath(productId);
  let savedReviews: StoredReview[] | null = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<ProductReviewsDoc>(repoPath);
    if (existing.status !== 200 && existing.status !== 404) {
      return {
        status: existing.status,
        payload: { error: existing.error || 'Could not save review right now.' },
      };
    }

    const currentReviews = Array.isArray(existing.data?.reviews) ? existing.data.reviews : [];
    const nextReviews = [newReview, ...currentReviews].slice(0, 500);
    const nextDoc: ProductReviewsDoc = {
      productId,
      reviews: nextReviews,
      updatedAt: new Date().toISOString(),
    };

    const writeRes = await writeJsonToGithub({
      repoPath,
      data: nextDoc,
      sha: existing.sha,
      message: `Add review for ${productId} (${newReview.id})`,
    });

    if (writeRes.ok) {
      savedReviews = nextReviews;
      break;
    }
    if (!writeRes.conflict) {
      return {
        status: writeRes.status,
        payload: { error: writeRes.error || 'Failed to save review.' },
      };
    }
  }

  if (!savedReviews) {
    return {
      status: 409,
      payload: { error: 'Another review was just submitted. Please try again.' },
    };
  }

  await updateReviewsIndex(
    productId,
    savedReviews,
    `Update reviews index for ${productId}`
  );

  const stats = computeStats(savedReviews);
  return {
    status: 201,
    payload: {
      ok: true,
      review: newReview,
      ...stats,
    },
  };
}

export async function getAdminAllReviews(): Promise<{
  status: number;
  payload: Record<string, unknown>;
}> {
  const read = await readJsonFromGithub<ReviewsIndexDoc>(REVIEWS_INDEX_PATH);
  if (read.status === 404) {
    return { status: 200, payload: { reviews: [], summaries: {} } };
  }
  if (read.status !== 200 || !read.data) {
    return {
      status: read.status === 503 ? 503 : 502,
      payload: { error: read.error || 'Failed to load reviews from GitHub.' },
    };
  }

  const reviews = Array.isArray(read.data.recent) ? read.data.recent : [];
  return {
    status: 200,
    payload: {
      reviews: [...reviews].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      summaries: read.data.summaries || {},
    },
  };
}

export async function moderateAdminReview(params: {
  productId: unknown;
  reviewId: unknown;
  action: unknown;
  actor?: string;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const productId = sanitizeProductId(params.productId);
  if (!productId) {
    return { status: 400, payload: { error: 'Invalid product ID.' } };
  }
  const reviewId = sanitizeText(params.reviewId, 80);
  if (!reviewId) {
    return { status: 400, payload: { error: 'Invalid review ID.' } };
  }
  const action = params.action;
  if (action !== 'publish' && action !== 'hide' && action !== 'delete') {
    return { status: 400, payload: { error: 'Invalid moderation action.' } };
  }

  const repoPath = getProductReviewsPath(productId);
  const safeActor =
    (params.actor || 'admin').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'admin';

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<ProductReviewsDoc>(repoPath);
    if (existing.status === 404 || !existing.data) {
      return { status: 404, payload: { error: 'Product review log not found.' } };
    }
    if (existing.status !== 200) {
      return { status: existing.status, payload: { error: existing.error || 'Read failed.' } };
    }

    const currentReviews = Array.isArray(existing.data.reviews) ? existing.data.reviews : [];
    const found = currentReviews.some((r) => r.id === reviewId);
    if (!found) {
      return { status: 404, payload: { error: 'Review not found.' } };
    }

    const nowIso = new Date().toISOString();
    const nextReviews =
      action === 'delete'
        ? currentReviews.filter((r) => r.id !== reviewId)
        : currentReviews.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  status: (action === 'publish' ? 'published' : 'hidden') as ReviewStatus,
                  updatedAt: nowIso,
                }
              : r
          );

    const writeRes = await writeJsonToGithub({
      repoPath,
      data: {
        productId,
        reviews: nextReviews,
        updatedAt: nowIso,
      },
      sha: existing.sha,
      message: `Moderate review ${reviewId} (${action}) by ${safeActor}`,
    });

    if (writeRes.ok) {
      await updateReviewsIndex(
        productId,
        nextReviews,
        `Update reviews index after ${action} by ${safeActor}`
      );
      return {
        status: 200,
        payload: {
          ok: true,
          action,
          reviewId,
          ...computeStats(nextReviews),
        },
      };
    }

    if (!writeRes.conflict) {
      return { status: writeRes.status, payload: { error: writeRes.error || 'Moderation failed.' } };
    }
  }

  return { status: 409, payload: { error: 'Concurrent edit conflict. Please retry.' } };
}
