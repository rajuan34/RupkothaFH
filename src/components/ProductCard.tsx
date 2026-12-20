import React from 'react';
import { Heart, Plus } from 'lucide-react';
import { Language, Product } from '../types';
import { getSubcategoryLabel, TranslationSet } from '../utils/translations';
import { formatBDT } from '../utils/validation';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  lang: Language;
  t: TranslationSet;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product, color: string, size: string) => void;
}

export function getFirstAvailableVariant(product: Product): {
  color: string;
  size: string;
  stock: number;
} {
  for (const color of product.colors) {
    for (const size of product.sizes) {
      const stock = product.variantStock?.[`${color}-${size}`] ?? 0;
      if (stock > 0) {
        return { color, size, stock };
      }
    }
  }
  return {
    color: product.colors[0] || 'Standard',
    size: product.sizes[0] || 'Free Size',
    stock: 0,
  };
}

export function ProductCard({
  product,
  lang,
  t,
  isWishlisted,
  onToggleWishlist,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const title = lang === 'bn' ? product.nameBn || product.name : product.name;
  const subLabel = getSubcategoryLabel(product.subcategory, lang);
  const price = product.discountPrice ?? product.regularPrice;
  const hasDiscount =
    typeof product.discountPrice === 'number' && product.discountPrice < product.regularPrice;
  const firstVariant = getFirstAvailableVariant(product);
  const totalStock = Object.values(product.variantStock || {}).reduce(
    (acc, qty) => acc + (typeof qty === 'number' ? qty : 0),
    0
  );
  const isSoldOut = totalStock <= 0;

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[3/4] bg-[#F4F2EE] overflow-hidden border border-[#E6E3DD]">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full text-left"
          aria-label={title}
        >
          <SafeImage
            src={product.images[0]}
            alt={title}
            fallbackLabel={title}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? t.removeFromWishlist : t.saveToWishlist}
          className="absolute top-3 right-3 h-9 w-9 flex items-center justify-center bg-white/90 text-[#141413] hover:bg-white transition-colors"
        >
          <Heart
            className={`w-4 h-4 ${isWishlisted ? 'fill-[#7C1D28] text-[#7C1D28]' : ''}`}
          />
        </button>

        <button
          type="button"
          disabled={isSoldOut}
          onClick={() => onQuickAdd(product, firstVariant.color, firstVariant.size)}
          className="absolute inset-x-0 bottom-0 h-11 bg-[#141413]/92 text-white text-xs font-medium tracking-wide flex items-center justify-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-opacity disabled:bg-[#66635D] disabled:cursor-not-allowed hover:bg-[#141413]"
        >
          {isSoldOut ? (
            t.outOfStock
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              {t.quickAdd}
            </>
          )}
        </button>
      </div>

      <div className="pt-4 flex flex-col flex-1">
        <div className="flex items-center gap-1.5 text-xs text-[#66635D]">
          <span>{subLabel}</span>
          {hasDiscount && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#7C1D28] font-medium">{t.saleLabel}</span>
            </>
          )}
          {isSoldOut && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.outOfStock}</span>
            </>
          )}
        </div>

        <h3 className="mt-1.5 text-[15px] font-medium text-[#141413] leading-snug line-clamp-2">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left hover:text-[#7C1D28] transition-colors"
          >
            {title}
          </button>
        </h3>

        <div className="mt-auto pt-2 flex items-baseline gap-2.5 tabular-nums">
          <span className="text-[15px] font-semibold text-[#141413]">{formatBDT(price)}</span>
          {hasDiscount && (
            <span className="text-xs text-[#66635D] line-through">
              {formatBDT(product.regularPrice)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
