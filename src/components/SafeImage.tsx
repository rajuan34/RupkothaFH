import React, { useEffect, useState } from 'react';
import { sanitizeUrl } from '../utils/validation';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  loading?: 'lazy' | 'eager';
  draggable?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  loading = 'lazy',
  draggable,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#F4F2EE] text-[#66635D] select-none px-4 text-center ${className}`}
      >
        <svg
          width="32"
          height="32"
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="mb-2 opacity-40"
        >
          <rect x="4" y="4" width="24" height="24" stroke="currentColor" strokeWidth="1.25" />
          <path d="M4 22L12 14L18 20L23 15L28 20" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="11" cy="10" r="2" stroke="currentColor" strokeWidth="1.25" />
        </svg>
        <span className="text-xs font-medium tracking-wide line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      draggable={draggable}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
