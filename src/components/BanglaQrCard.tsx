import React, { useMemo, useState } from 'react';
import { Check, Copy, QrCode } from 'lucide-react';
import { copyTextToClipboard, formatBDT } from '../utils/validation';

interface BanglaQrCardProps {
  merchantPhone: string;
  amount: number;
  label: string;
  scanNote: string;
  copyLabel: string;
  copiedLabel: string;
  onCopied?: () => void;
}

/**
 * Generates a crisp deterministic 21x21 QR-style matrix with standard 7x7 finder patterns
 * for Bangla QR payment presentation.
 */
function buildQrMatrix(seedText: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (row0: number, col0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[row0 + r][col0 + c] = isBorder || isCenter;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }

      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = ((hash >>> 16) & 1) === 1;
    }
  }

  return grid;
}

export function BanglaQrCard({
  merchantPhone,
  amount,
  label,
  scanNote,
  copyLabel,
  copiedLabel,
  onCopied,
}: BanglaQrCardProps) {
  const [copied, setCopied] = useState(false);

  const matrix = useMemo(
    () => buildQrMatrix(`BANGLAQR|RUPKOTHA|${merchantPhone}|BDT${amount}`),
    [merchantPhone, amount]
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(merchantPhone);
    if (ok) {
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="bg-white border border-[#E6E3DD] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
      <div className="shrink-0 bg-white border border-[#E6E3DD] p-2.5 text-center">
        <svg
          width="116"
          height="116"
          viewBox="0 0 21 21"
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Bangla QR code for ${formatBDT(amount)}`}
          className="block"
        >
          <rect width="21" height="21" fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#141413" /> : null
            )
          )}
        </svg>
      </div>

      <div className="space-y-2 text-center sm:text-left">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#7C1D28]">
          <QrCode className="w-3.5 h-3.5" />
          <span>{label}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
          <p className="text-sm font-medium text-[#141413]">
            Rupkotha Fashion House ·{' '}
            <span className="font-mono tabular-nums">{merchantPhone}</span>
          </p>
          <button
            type="button"
            onClick={handleCopy}
            className="h-7 px-2.5 border border-[#E6E3DD] bg-[#FAFAF8] text-[11px] font-medium text-[#141413] hover:border-[#141413] inline-flex items-center gap-1 transition-colors"
          >
            {copied ? <Check className="w-3 h-3 text-[#2D6247]" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? copiedLabel : copyLabel}</span>
          </button>
        </div>
        <p className="text-xs text-[#66635D] leading-relaxed">{scanNote}</p>
        <p className="text-xs font-semibold text-[#141413] tabular-nums">
          Payable: {formatBDT(amount)}
        </p>
      </div>
    </div>
  );
}
