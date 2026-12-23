import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquare,
  RefreshCw,
  Star,
  Trash2,
} from 'lucide-react';
import { SafeImage } from '../SafeImage';

interface AdminReviewEntry {
  id: string;
  productId: string;
  productName?: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  images: string[];
  verifiedPurchase: boolean;
  status: 'published' | 'hidden';
  createdAt: string;
}

interface AdminReviewsTabProps {
  authToken?: string;
  onSessionExpired?: () => void;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function AdminReviewsTab({
  authToken,
  onSessionExpired,
  onShowToast,
}: AdminReviewsTabProps) {
  const [reviews, setReviews] = useState<AdminReviewEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const buildHeaders = useCallback(
    (withJson = false): HeadersInit => {
      const headers: Record<string, string> = {};
      if (withJson) {
        headers['Content-Type'] = 'application/json';
        headers['X-Requested-With'] = 'XMLHttpRequest';
      }
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      return headers;
    },
    [authToken]
  );

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'GET',
        credentials: 'same-origin',
        headers: buildHeaders(false),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        reviews?: AdminReviewEntry[];
        error?: string;
      };
      if (!res.ok) {
        onShowToast('error', data.error || 'Could not load reviews.');
        return;
      }
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
    } catch {
      onShowToast('error', 'Network error while loading reviews.');
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, onSessionExpired, onShowToast]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const handleModerate = async (
    review: AdminReviewEntry,
    action: 'publish' | 'hide' | 'delete'
  ) => {
    setBusyId(review.id);
    try {
      const res = await fetch('/api/admin/reviews', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildHeaders(true),
        body: JSON.stringify({
          productId: review.productId,
          reviewId: review.id,
          action,
        }),
      });
      if (res.status === 401) {
        onSessionExpired?.();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'Moderation failed.');
      }
      if (action === 'delete') {
        setReviews((prev) => prev.filter((r) => r.id !== review.id));
        onShowToast('success', 'Review deleted.');
      } else {
        const nextStatus = action === 'publish' ? 'published' : 'hidden';
        setReviews((prev) =>
          prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r))
        );
        onShowToast(
          'success',
          nextStatus === 'published' ? 'Review published.' : 'Review hidden from storefront.'
        );
      }
    } catch (err) {
      onShowToast('error', err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.authorName.toLowerCase().includes(q) ||
        (r.productName || '').toLowerCase().includes(q) ||
        r.productId.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q)
      );
    });
  }, [reviews, filter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Customer Reviews</h2>
            <p className="text-xs text-[#66635D]">
              Reviews and review photos are stored in your private GitHub repository and moderated here.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadReviews()}
          className="h-9 px-3 border border-[#E6E3DD] text-xs font-medium hover:border-[#141413] inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reviewer, product, or comment..."
          className="h-9 px-3 border border-[#E6E3DD] bg-white text-xs w-full sm:w-72"
        />
        <div className="flex border border-[#E6E3DD] bg-white text-xs">
          {(['all', 'published', 'hidden'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`h-9 px-3 capitalize transition-colors ${
                filter === status
                  ? 'bg-[#141413] text-white'
                  : 'text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E6E3DD] p-8 text-sm text-[#66635D]">
          Loading reviews...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#E6E3DD] p-8 text-sm text-[#66635D]">
          No customer reviews match this filter yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="bg-white border border-[#E6E3DD] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
            >
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#141413]">{r.authorName}</span>
                  <span className="inline-flex items-center gap-0.5 text-[#141413]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3 h-3 ${
                          i < r.rating
                            ? 'fill-[#141413] text-[#141413]'
                            : 'text-[#D6D2CA]'
                        }`}
                      />
                    ))}
                  </span>
                  {r.verifiedPurchase && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#2D6247] font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      Verified
                    </span>
                  )}
                  <span
                    className={`text-[11px] font-medium ${
                      r.status === 'published' ? 'text-[#2D6247]' : 'text-[#7C1D28]'
                    }`}
                  >
                    · {r.status === 'published' ? 'Published' : 'Hidden'}
                  </span>
                  <span className="text-[#66635D]">
                    · {new Date(r.createdAt).toLocaleDateString('en-GB')}
                  </span>
                </div>
                <p className="text-xs text-[#66635D] font-mono">
                  Product: {r.productName || r.productId}
                </p>
                {r.title && (
                  <p className="text-sm font-medium text-[#141413]">{r.title}</p>
                )}
                <p className="text-sm text-[#45433E] whitespace-pre-line">{r.comment}</p>
                {Array.isArray(r.images) && r.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.images.map((img, idx) => (
                      <div
                        key={idx}
                        className="w-12 h-16 border border-[#E6E3DD] overflow-hidden bg-[#F4F2EE]"
                      >
                        <SafeImage
                          src={img}
                          alt={`Review ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex sm:flex-col items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() =>
                    void handleModerate(
                      r,
                      r.status === 'published' ? 'hide' : 'publish'
                    )
                  }
                  className="h-8 px-3 border border-[#E6E3DD] text-xs hover:border-[#141413] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {r.status === 'published' ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Hide
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Publish
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void handleModerate(r, 'delete')}
                  className="h-8 px-3 border border-[#E6E3DD] text-xs text-[#7C1D28] hover:border-[#7C1D28] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
