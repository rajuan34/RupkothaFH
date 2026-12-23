import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Language } from '../types';
import { SafeImage } from './SafeImage';

interface ProductImageGalleryProps {
  images: string[];
  title: string;
  lang: Language;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.75;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function ProductImageGallery({ images, title, lang }: ProductImageGalleryProps) {
  const safeImages = images.length > 0 ? images : [''];
  const [activeIndex, setActiveIndex] = useState(0);

  // Inline stage zoom & pan state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const dragMovedRef = useRef(false);

  // Fullscreen lightbox state
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lbZoom, setLbZoom] = useState(1);
  const [lbPan, setLbPan] = useState({ x: 0, y: 0 });
  const [lbDragging, setLbDragging] = useState(false);
  const lbStageRef = useRef<HTMLDivElement | null>(null);
  const lbDragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const lbDragMovedRef = useRef(false);
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);

  const selectedImage = safeImages[Math.min(activeIndex, safeImages.length - 1)] || '';

  // Reset gallery when product images change
  useEffect(() => {
    setActiveIndex(0);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLightboxOpen(false);
    setLbZoom(1);
    setLbPan({ x: 0, y: 0 });
  }, [images]);

  const resetInlineZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const resetLightboxZoom = useCallback(() => {
    setLbZoom(1);
    setLbPan({ x: 0, y: 0 });
  }, []);

  const clampPan = useCallback(
    (x: number, y: number, scale: number, el: HTMLDivElement | null) => {
      if (!el || scale <= 1) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const maxX = ((scale - 1) * rect.width) / 2;
      const maxY = ((scale - 1) * rect.height) / 2;
      return {
        x: clamp(x, -maxX, maxX),
        y: clamp(y, -maxY, maxY),
      };
    },
    []
  );

  const applyInlineZoom = useCallback(
    (nextScale: number, focusClientX?: number, focusClientY?: number) => {
      const clampedScale = clamp(Math.round(nextScale * 100) / 100, MIN_ZOOM, MAX_ZOOM);
      if (clampedScale <= 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }
      const el = stageRef.current;
      if (el && focusClientX !== undefined && focusClientY !== undefined) {
        const rect = el.getBoundingClientRect();
        const offsetX = focusClientX - (rect.left + rect.width / 2);
        const offsetY = focusClientY - (rect.top + rect.height / 2);
        const ratio = clampedScale / zoom;
        const targetX = (pan.x - offsetX) * ratio + offsetX;
        const targetY = (pan.y - offsetY) * ratio + offsetY;
        setZoom(clampedScale);
        setPan(clampPan(targetX, targetY, clampedScale, el));
      } else {
        setZoom(clampedScale);
        setPan((prev) => clampPan(prev.x, prev.y, clampedScale, el));
      }
    },
    [clampPan, pan.x, pan.y, zoom]
  );

  const applyLightboxZoom = useCallback(
    (nextScale: number, focusClientX?: number, focusClientY?: number) => {
      const clampedScale = clamp(Math.round(nextScale * 100) / 100, MIN_ZOOM, MAX_ZOOM);
      if (clampedScale <= 1) {
        setLbZoom(1);
        setLbPan({ x: 0, y: 0 });
        return;
      }
      const el = lbStageRef.current;
      if (el && focusClientX !== undefined && focusClientY !== undefined) {
        const rect = el.getBoundingClientRect();
        const offsetX = focusClientX - (rect.left + rect.width / 2);
        const offsetY = focusClientY - (rect.top + rect.height / 2);
        const ratio = clampedScale / lbZoom;
        const targetX = (lbPan.x - offsetX) * ratio + offsetX;
        const targetY = (lbPan.y - offsetY) * ratio + offsetY;
        setLbZoom(clampedScale);
        setLbPan(clampPan(targetX, targetY, clampedScale, el));
      } else {
        setLbZoom(clampedScale);
        setLbPan((prev) => clampPan(prev.x, prev.y, clampedScale, el));
      }
    },
    [clampPan, lbPan.x, lbPan.y, lbZoom]
  );

  const selectPhoto = (idx: number) => {
    const next = (idx + safeImages.length) % safeImages.length;
    setActiveIndex(next);
    resetInlineZoom();
    resetLightboxZoom();
  };

  // Inline drag handlers
  const handleInlinePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1 || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    dragMovedRef.current = false;
    setIsDragging(true);
  };

  const handleInlinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || zoom <= 1) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragMovedRef.current = true;
    }
    setPan(
      clampPan(
        dragStartRef.current.panX + dx,
        dragStartRef.current.panY + dy,
        zoom,
        stageRef.current
      )
    );
  };

  const handleInlinePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleInlineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragMovedRef.current) {
      dragMovedRef.current = false;
      return;
    }
    if (zoom <= 1) {
      applyInlineZoom(2, e.clientX, e.clientY);
    } else if (zoom < 3) {
      applyInlineZoom(zoom + 1, e.clientX, e.clientY);
    } else {
      resetInlineZoom();
    }
  };

  // Lightbox lock body scroll & keyboard shortcuts
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setLbZoom((z) => clamp(Math.round((z + ZOOM_STEP) * 100) / 100, MIN_ZOOM, MAX_ZOOM));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setLbZoom((z) => {
          const next = clamp(Math.round((z - ZOOM_STEP) * 100) / 100, MIN_ZOOM, MAX_ZOOM);
          if (next <= 1) setLbPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        resetLightboxZoom();
      } else if (e.key === 'ArrowRight' && safeImages.length > 1) {
        selectPhoto(activeIndex + 1);
      } else if (e.key === 'ArrowLeft' && safeImages.length > 1) {
        selectPhoto(activeIndex - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, activeIndex, safeImages.length, resetLightboxZoom]);

  // Lightbox wheel zoom
  const handleLbWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    applyLightboxZoom(lbZoom + delta, e.clientX, e.clientY);
  };

  // Lightbox pointer drag
  const handleLbPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' || lbZoom <= 1 || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lbDragRef.current = { x: e.clientX, y: e.clientY, panX: lbPan.x, panY: lbPan.y };
    lbDragMovedRef.current = false;
    setLbDragging(true);
  };

  const handleLbPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lbDragRef.current || lbZoom <= 1) return;
    const dx = e.clientX - lbDragRef.current.x;
    const dy = e.clientY - lbDragRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) lbDragMovedRef.current = true;
    setLbPan(
      clampPan(
        lbDragRef.current.panX + dx,
        lbDragRef.current.panY + dy,
        lbZoom,
        lbStageRef.current
      )
    );
  };

  const handleLbPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lbDragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
      lbDragRef.current = null;
      setLbDragging(false);
    }
  };

  // Lightbox touch pinch-to-zoom & single-finger pan
  const handleLbTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { distance: Math.hypot(dx, dy), zoom: lbZoom };
    } else if (e.touches.length === 1 && lbZoom > 1) {
      lbDragRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: lbPan.x,
        panY: lbPan.y,
      };
    }
  };

  const handleLbTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = pinchRef.current.zoom * (dist / Math.max(pinchRef.current.distance, 1));
      applyLightboxZoom(next);
    } else if (e.touches.length === 1 && lbDragRef.current && lbZoom > 1) {
      e.preventDefault();
      const dx = e.touches[0].clientX - lbDragRef.current.x;
      const dy = e.touches[0].clientY - lbDragRef.current.y;
      setLbPan(
        clampPan(
          lbDragRef.current.panX + dx,
          lbDragRef.current.panY + dy,
          lbZoom,
          lbStageRef.current
        )
      );
    }
  };

  const handleLbTouchEnd = () => {
    pinchRef.current = null;
    lbDragRef.current = null;
  };

  const zoomPercent = Math.round(zoom * 100);
  const lbZoomPercent = Math.round(lbZoom * 100);

  return (
    <div className="space-y-4">
      {/* Main Interactive Photo Stage */}
      <div className="relative aspect-[3/4] max-h-[760px] w-full bg-[#F4F2EE] border border-[#E6E3DD] overflow-hidden select-none">
        <div
          ref={stageRef}
          onClick={handleInlineClick}
          onPointerDown={handleInlinePointerDown}
          onPointerMove={handleInlinePointerMove}
          onPointerUp={handleInlinePointerUp}
          onPointerCancel={handleInlinePointerUp}
          className={`w-full h-full touch-pan-y ${
            zoom > 1
              ? isDragging
                ? 'cursor-grabbing touch-none'
                : 'cursor-grab touch-none'
              : 'cursor-zoom-in'
          }`}
        >
          <div
            className="w-full h-full origin-center"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <SafeImage
              src={selectedImage}
              alt={title}
              fallbackLabel={title}
              loading="eager"
              draggable={false}
              className="w-full h-full object-cover pointer-events-none select-none"
            />
          </div>
        </div>

        {/* Prev / Next Image Controls */}
        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectPhoto(activeIndex - 1);
              }}
              aria-label={lang === 'bn' ? 'আগের ছবি' : 'Previous photo'}
              className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 bg-white/90 border border-[#E6E3DD] text-[#141413] flex items-center justify-center hover:bg-white hover:border-[#141413] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectPhoto(activeIndex + 1);
              }}
              aria-label={lang === 'bn' ? 'পরের ছবি' : 'Next photo'}
              className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 bg-white/90 border border-[#E6E3DD] text-[#141413] flex items-center justify-center hover:bg-white hover:border-[#141413] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Quiet Photo Counter (top-left) */}
        {safeImages.length > 1 && (
          <div className="absolute top-3 left-3 px-2.5 py-1 bg-white/88 backdrop-blur-sm border border-[#E6E3DD] text-[11px] font-mono tabular-nums text-[#141413] pointer-events-none">
            {activeIndex + 1} / {safeImages.length}
          </div>
        )}

        {/* Subtle interaction hint (bottom-left) */}
        <div className="hidden sm:block absolute bottom-3 left-3 px-2.5 py-1 bg-white/88 backdrop-blur-sm border border-[#E6E3DD] text-[11px] text-[#66635D] pointer-events-none">
          {zoom > 1
            ? lang === 'bn'
              ? 'সরাতে টেনে ধরুন'
              : 'Drag to pan · Click to step zoom'
            : lang === 'bn'
            ? 'জুম করতে ক্লিক করুন'
            : 'Click photo to zoom'}
        </div>

        {/* Zoom Toolbar (bottom-right) */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 flex items-center bg-white/94 backdrop-blur-sm border border-[#E6E3DD] divide-x divide-[#E6E3DD]"
          role="toolbar"
          aria-label={lang === 'bn' ? 'ছবি জুম নিয়ন্ত্রণ' : 'Photo zoom controls'}
        >
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => applyInlineZoom(zoom - ZOOM_STEP)}
            aria-label={lang === 'bn' ? 'জুম আউট' : 'Zoom out'}
            title={lang === 'bn' ? 'জুম আউট' : 'Zoom out'}
            className="w-9 h-9 flex items-center justify-center text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-35 transition-colors"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetInlineZoom}
            title={lang === 'bn' ? '১০০% রিসেট করুন' : 'Reset zoom to 100%'}
            className="px-2.5 h-9 text-[11px] font-mono tabular-nums text-[#141413] hover:bg-[#F4F2EE] transition-colors whitespace-nowrap"
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => applyInlineZoom(zoom + ZOOM_STEP)}
            aria-label={lang === 'bn' ? 'জুম ইন' : 'Zoom in'}
            title={lang === 'bn' ? 'জুম ইন' : 'Zoom in'}
            className="w-9 h-9 flex items-center justify-center text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-35 transition-colors"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetInlineZoom}
              aria-label={lang === 'bn' ? 'জুম রিসেট' : 'Reset zoom'}
              title={lang === 'bn' ? 'জুম রিসেট' : 'Reset zoom'}
              className="w-9 h-9 flex items-center justify-center text-[#141413] hover:bg-[#F4F2EE] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setLbZoom(zoom);
              setLbPan({ x: 0, y: 0 });
              setLightboxOpen(true);
            }}
            aria-label={lang === 'bn' ? 'পূর্ণ স্ক্রিনে দেখুন' : 'View fullscreen'}
            title={lang === 'bn' ? 'পূর্ণ স্ক্রিনে দেখুন' : 'View fullscreen'}
            className="w-9 h-9 flex items-center justify-center text-[#141413] hover:bg-[#F4F2EE] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Thumbnail Selector Strip */}
      {safeImages.length > 1 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {safeImages.map((img, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={`${img}-${idx}`}
                type="button"
                onClick={() => selectPhoto(idx)}
                aria-label={`${title} ${idx + 1}`}
                aria-pressed={active}
                className={`w-20 h-24 shrink-0 border overflow-hidden transition-all ${
                  active
                    ? 'border-[#141413] opacity-100'
                    : 'border-[#E6E3DD] opacity-65 hover:opacity-100'
                }`}
              >
                <SafeImage
                  src={img}
                  alt={`${title} view ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Zoom & Pan Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/96 text-white flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Top Bar */}
          <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-white/10 shrink-0">
            <div className="min-w-0 flex items-center gap-3 text-xs">
              <span className="truncate font-medium text-white/90">{title}</span>
              {safeImages.length > 1 && (
                <span className="font-mono tabular-nums text-white/55 shrink-0">
                  {activeIndex + 1} / {safeImages.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={lbZoom <= MIN_ZOOM}
                onClick={() => applyLightboxZoom(lbZoom - ZOOM_STEP)}
                aria-label={lang === 'bn' ? 'জুম আউট' : 'Zoom out'}
                className="w-9 h-9 flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetLightboxZoom}
                className="px-2 h-9 text-xs font-mono tabular-nums text-white/90 hover:bg-white/10 transition-colors"
              >
                {lbZoomPercent}%
              </button>
              <button
                type="button"
                disabled={lbZoom >= MAX_ZOOM}
                onClick={() => applyLightboxZoom(lbZoom + ZOOM_STEP)}
                aria-label={lang === 'bn' ? 'জুম ইন' : 'Zoom in'}
                className="w-9 h-9 flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {lbZoom > 1 && (
                <button
                  type="button"
                  onClick={resetLightboxZoom}
                  aria-label={lang === 'bn' ? 'জুম রিসেট' : 'Reset zoom'}
                  className="w-9 h-9 flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                className="w-9 h-9 ml-2 flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Interactive Zoom Canvas */}
          <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden p-4 sm:p-8 select-none">
            <div
              ref={lbStageRef}
              onWheel={handleLbWheel}
              onDoubleClick={(e) => {
                if (lbZoom > 1) {
                  resetLightboxZoom();
                } else {
                  applyLightboxZoom(2.25, e.clientX, e.clientY);
                }
              }}
              onPointerDown={handleLbPointerDown}
              onPointerMove={handleLbPointerMove}
              onPointerUp={handleLbPointerUp}
              onPointerCancel={handleLbPointerUp}
              onTouchStart={handleLbTouchStart}
              onTouchMove={handleLbTouchMove}
              onTouchEnd={handleLbTouchEnd}
              className={`w-full h-full flex items-center justify-center touch-none ${
                lbZoom > 1 ? (lbDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
              }`}
            >
              <div
                className="max-w-full max-h-full flex items-center justify-center origin-center"
                style={{
                  transform: `translate3d(${lbPan.x}px, ${lbPan.y}px, 0) scale(${lbZoom})`,
                  transition: lbDragging
                    ? 'none'
                    : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <SafeImage
                  src={selectedImage}
                  alt={title}
                  fallbackLabel={title}
                  draggable={false}
                  className="max-h-[76vh] max-w-[90vw] w-auto h-auto object-contain pointer-events-none select-none"
                />
              </div>
            </div>

            {safeImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => selectPhoto(activeIndex - 1)}
                  aria-label={lang === 'bn' ? 'আগের ছবি' : 'Previous photo'}
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 h-11 w-11 bg-black/50 border border-white/20 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => selectPhoto(activeIndex + 1)}
                  aria-label={lang === 'bn' ? 'পরের ছবি' : 'Next photo'}
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 h-11 w-11 bg-black/50 border border-white/20 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Thumbnail Bar */}
          {safeImages.length > 1 && (
            <div className="px-4 py-3 border-t border-white/10 flex items-center justify-center gap-2.5 overflow-x-auto shrink-0">
              {safeImages.map((img, idx) => (
                <button
                  key={`lb-${img}-${idx}`}
                  type="button"
                  onClick={() => selectPhoto(idx)}
                  aria-label={`${title} ${idx + 1}`}
                  className={`w-14 h-16 shrink-0 border overflow-hidden transition-opacity ${
                    idx === activeIndex
                      ? 'border-white opacity-100'
                      : 'border-white/20 opacity-50 hover:opacity-85'
                  }`}
                >
                  <SafeImage src={img} alt={`${title} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
