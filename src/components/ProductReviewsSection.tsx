import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Star,
  X,
} from 'lucide-react';
import { Language } from '../types';
import { prepareImageForUpload } from '../utils/imageCompress';
import { SafeImage } from './SafeImage';

export interface PublicReviewItem {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title?: string;
  comment: string;
  images: string[];
  verifiedPurchase: boolean;
  createdAt: string;
}

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  lang: Language;
  defaultAuthorName?: string;
}

function StarRow({
  rating,
  size = 'sm',
}: {
  rating: number;
  size?: 'sm' | 'md';
}) {
  const cls = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${cls} ${
            star <= Math.round(rating)
              ? 'fill-[#141413] text-[#141413]'
              : 'text-[#D6D2CA]'
          }`}
        />
      ))}
    </div>
  );
}

export function ProductReviewsSection({
  productId,
  productName,
  lang,
  defaultAuthorName = '',
}: ProductReviewsSectionProps) {
  const isBn = lang === 'bn';
  const [reviews, setReviews] = useState<PublicReviewItem[]>([]);
  const [average, setAverage] = useState(0);
  const [count, setCount] = useState(0);
  const [breakdown, setBreakdown] = useState<Record<number, number>>({
    5: 0,
    4: 0,
    3: 0,
    2: 0,
    1: 0,
  });
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [orderId, setOrderId] = useState('');
  const [phone, setPhone] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (defaultAuthorName && !authorName) {
      setAuthorName(defaultAuthorName);
    }
  }, [defaultAuthorName, authorName]);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        reviews?: PublicReviewItem[];
        average?: number;
        count?: number;
        breakdown?: Record<number, number>;
      };
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setAverage(typeof data.average === 'number' ? data.average : 0);
      setCount(typeof data.count === 'number' ? data.count : 0);
      setBreakdown(
        data.breakdown ?? { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
      );
    } catch {
      // Non-blocking on storefront
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadReviews();
    setFormOpen(false);
    setFeedback(null);
  }, [loadReviews]);

  const handleAddPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = 3 - photos.length;
    if (remaining <= 0) {
      setFeedback({
        type: 'error',
        text: isBn
          ? 'সর্বোচ্চ ৩টি ছবি আপলোড করা যাবে।'
          : 'You can attach up to 3 photos per review.',
      });
      return;
    }

    setPreparingPhoto(true);
    setFeedback(null);
    try {
      const selected = Array.from(fileList).slice(0, remaining);
      const encoded: string[] = [];
      for (const file of selected) {
        const dataUrl = await prepareImageForUpload(file, {
          maxDimension: 1200,
          targetMaxBytes: 900_000,
          quality: 0.82,
        });
        encoded.push(dataUrl);
      }
      setPhotos((prev) => [...prev, ...encoded].slice(0, 3));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not process photo.',
      });
    } finally {
      setPreparingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (authorName.trim().length < 2) {
      setFeedback({
        type: 'error',
        text: isBn ? 'আপনার নাম লিখুন।' : 'Please enter your name.',
      });
      return;
    }
    if (comment.trim().length < 5) {
      setFeedback({
        type: 'error',
        text: isBn
          ? 'অনুগ্রহ করে সংক্ষিপ্ত একটি মতামত লিখুন।'
          : 'Please write at least a short review.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          productName,
          authorName: authorName.trim(),
          rating,
          title: title.trim(),
          comment: comment.trim(),
          orderId: orderId.trim(),
          phone: phone.trim(),
          photos,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        review?: PublicReviewItem;
        average?: number;
        count?: number;
        breakdown?: Record<number, number>;
      };
      if (!res.ok || !body.ok || !body.review) {
        throw new Error(body.error || 'Could not submit your review.');
      }

      setReviews((prev) => [body.review!, ...prev]);
      if (typeof body.average === 'number') setAverage(body.average);
      if (typeof body.count === 'number') setCount(body.count);
      if (body.breakdown) setBreakdown(body.breakdown);

      setTitle('');
      setComment('');
      setOrderId('');
      setPhone('');
      setPhotos([]);
      setRating(5);
      setFormOpen(false);
      setFeedback({
        type: 'success',
        text: isBn
          ? 'ধন্যবাদ! আপনার রিভিউ সফলভাবে প্রকাশিত হয়েছে।'
          : 'Thank you! Your review has been published.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit review.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-16 pt-12 border-t border-[#E6E3DD]">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#66635D] mb-2">
            {isBn ? 'ক্রেতাদের অভিজ্ঞতা' : 'Customer Reviews'}
          </p>
          <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#141413]">
            {isBn ? 'রিভিউ ও রেটিং' : 'Ratings & Reviews'}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormOpen((v) => !v);
            setFeedback(null);
          }}
          className="h-10 px-5 border border-[#141413] bg-white text-[#141413] text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors inline-flex items-center gap-2"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          {formOpen
            ? isBn
              ? 'ফর্ম বন্ধ করুন'
              : 'Cancel Review'
            : isBn
            ? 'রিভিউ লিখুন'
            : 'Write a Review'}
        </button>
      </div>

      {feedback && (
        <div
          className={`mb-6 px-4 py-3 text-xs border ${
            feedback.type === 'success'
              ? 'bg-[#F2F7F4] border-[#C5DDD0] text-[#2D6247]'
              : 'bg-[#FDF4F5] border-[#EACBD0] text-[#7C1D28]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Review Summary */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 mb-10 pb-8 border-b border-[#E6E3DD]">
        <div className="md:col-span-4 flex flex-col justify-center">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-5xl font-normal text-[#141413] tabular-nums">
              {count > 0 ? average.toFixed(1) : '—'}
            </span>
            <div>
              <StarRow rating={average} size="md" />
              <p className="text-xs text-[#66635D] mt-1">
                {count > 0
                  ? isBn
                    ? `${count}টি রিভিউর ভিত্তিতে`
                    : `Based on ${count} review${count === 1 ? '' : 's'}`
                  : isBn
                  ? 'এখনও কোনো রিভিউ নেই'
                  : 'No reviews yet'}
              </p>
            </div>
          </div>
        </div>
        <div className="md:col-span-8 space-y-2 max-w-md">
          {[5, 4, 3, 2, 1].map((star) => {
            const starCount = breakdown[star] || 0;
            const pct = count > 0 ? Math.round((starCount / count) * 100) : 0;
            return (
              <div key={star} className="flex items-center gap-3 text-xs tabular-nums">
                <span className="w-8 text-[#66635D]">{star} ★</span>
                <div className="flex-1 h-2 bg-[#F0EDE7] overflow-hidden">
                  <div
                    className="h-full bg-[#141413] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right text-[#66635D]">{starCount}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Write Review Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-10 bg-white border border-[#E6E3DD] p-6 space-y-5"
        >
          <h3 className="font-serif text-xl text-[#141413]">
            {isBn ? 'আপনার মতামত শেয়ার করুন' : 'Share your experience'}
          </h3>

          {/* Star Picker */}
          <div>
            <label className="block text-xs text-[#66635D] mb-2">
              {isBn ? 'রেটিং *' : 'Your Rating *'}
            </label>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => {
                const filled = star <= (hoverRating || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1"
                    aria-label={`${star} star${star === 1 ? '' : 's'}`}
                  >
                    <Star
                      className={`w-6 h-6 transition-colors ${
                        filled
                          ? 'fill-[#141413] text-[#141413]'
                          : 'text-[#D6D2CA]'
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-xs text-[#66635D]">{rating} / 5</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#66635D] mb-1">
                {isBn ? 'আপনার নাম *' : 'Your Name *'}
              </label>
              <input
                required
                maxLength={80}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder={isBn ? 'যেমন: ফারজানা আক্তার' : 'e.g. Farzana Akter'}
                className="w-full h-10 px-3 border border-[#E6E3DD] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[#66635D] mb-1">
                {isBn ? 'শিরোনাম (ঐচ্ছিক)' : 'Review Headline (optional)'}
              </label>
              <input
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isBn ? 'যেমন: দারুণ ফ্যাব্রিক ও কালার' : 'e.g. Beautiful fabric & finish'
                }
                className="w-full h-10 px-3 border border-[#E6E3DD] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#66635D] mb-1">
              {isBn ? 'আপনার রিভিউ *' : 'Review Comment *'}
            </label>
            <textarea
              required
              rows={4}
              maxLength={1500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isBn
                  ? 'কাপড়ের মান, সাইজ ফিট ও ডেলিভারি অভিজ্ঞতা লিখুন...'
                  : 'Tell other shoppers about the fabric, sizing, color, and delivery...'
              }
              className="w-full p-3 border border-[#E6E3DD] text-sm"
            />
          </div>

          {/* Optional Photo Upload */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs text-[#66635D]">
                {isBn
                  ? 'ছবি যোগ করুন (ঐচ্ছিক, সর্বোচ্চ ৩টি)'
                  : 'Add Photos (optional, up to 3)'}
              </label>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={(e) => void handleAddPhotos(e.target.files)}
              />
              <button
                type="button"
                disabled={preparingPhoto || photos.length >= 3}
                onClick={() => photoInputRef.current?.click()}
                className="h-8 px-3 border border-[#E6E3DD] text-xs font-medium hover:border-[#141413] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {preparingPhoto ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
                {isBn ? 'ছবি বাছুন' : 'Choose Photos'}
              </button>
            </div>
            {photos.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photos.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative w-16 h-20 border border-[#E6E3DD] overflow-hidden bg-[#F4F2EE]"
                  >
                    <img
                      src={src}
                      alt={`Attachment ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-0.5 right-0.5 w-5 h-5 bg-[#141413]/80 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Order Verification */}
          <div className="pt-3 border-t border-[#F0EDE7] space-y-2">
            <p className="text-xs text-[#66635D]">
              {isBn
                ? 'ঐচ্ছিক: "Verified Purchase" ব্যাজ পেতে অর্ডার আইডি ও ফোন নম্বর দিন (পাবলিকলি দেখানো হবে না)।'
                : 'Optional: Enter your Order ID and phone to earn a Verified Purchase badge (never shown publicly).'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder={isBn ? 'অর্ডার আইডি (যেমন: RK-123456)' : 'Order ID (e.g. RK-123456)'}
                className="w-full h-9 px-3 border border-[#E6E3DD] font-mono text-xs"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={isBn ? 'ফোন নম্বর (যেমন: 017XXXXXXXX)' : 'Phone (e.g. 017XXXXXXXX)'}
                className="w-full h-9 px-3 border border-[#E6E3DD] font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="h-10 px-4 border border-[#E6E3DD] text-xs"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] disabled:opacity-50 inline-flex items-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting
                ? isBn
                  ? 'জমা হচ্ছে...'
                  : 'Submitting...'
                : isBn
                ? 'রিভিউ জমা দিন'
                : 'Submit Review'}
            </button>
          </div>
        </form>
      )}

      {/* Review List */}
      {loading ? (
        <div className="py-8 text-sm text-[#66635D]">
          {isBn ? 'রিভিউ লোড হচ্ছে...' : 'Loading reviews...'}
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-10 text-center bg-[#FAFAF8] border border-[#E6E3DD]">
          <p className="text-sm text-[#66635D]">
            {isBn
              ? 'এই পণ্যে প্রথম রিভিউ দিন এবং অন্যদের সিদ্ধান্ত নিতে সাহায্য করুন।'
              : 'Be the first to review this piece and help fellow shoppers.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E6E3DD]">
          {reviews.map((rev) => (
            <article key={rev.id} className="py-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#141413]">
                      {rev.authorName}
                    </span>
                    {rev.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2D6247]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBn ? 'যাচাইকৃত ক্রেতা' : 'Verified Purchase'}
                      </span>
                    )}
                  </div>
                  <StarRow rating={rev.rating} />
                </div>
                <time className="text-xs text-[#66635D]">
                  {new Date(rev.createdAt).toLocaleDateString(
                    isBn ? 'bn-BD' : 'en-GB',
                    { day: 'numeric', month: 'short', year: 'numeric' }
                  )}
                </time>
              </div>

              {rev.title && (
                <h4 className="text-sm font-semibold text-[#141413]">{rev.title}</h4>
              )}
              <p className="text-sm text-[#45433E] leading-relaxed whitespace-pre-line">
                {rev.comment}
              </p>

              {Array.isArray(rev.images) && rev.images.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.images.map((img, idx) => (
                    <button
                      key={`${rev.id}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(img)}
                      className="w-16 h-20 border border-[#E6E3DD] overflow-hidden bg-[#F4F2EE] hover:border-[#141413] transition-colors"
                    >
                      <SafeImage
                        src={img}
                        alt={`Review photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-w-2xl max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              aria-label="Close photo"
              className="absolute -top-10 right-0 text-white/85 hover:text-white"
            >
              <X className="w-6 h-6" />
            </button>
            <SafeImage
              src={lightboxUrl}
              alt="Customer review photo"
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
