import React, { useState, useEffect } from 'react';
import { ArrowLeft, Check, Heart, Link2, Ruler, ShoppingBag } from 'lucide-react';
import { Language, Product } from '../types';
import { getSubcategoryLabel, TranslationSet } from '../utils/translations';
import { copyTextToClipboard, formatBDT } from '../utils/validation';
import { SafeImage } from './SafeImage';
import { getFirstAvailableVariant } from './ProductCard';
import { ProductReviewsSection } from './ProductReviewsSection';

interface ProductDetailViewProps {
  product: Product;
  lang: Language;
  t: TranslationSet;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, color: string, size: string, qty: number) => void;
  onBack: () => void;
  onOpenSizeGuide: () => void;
  deliveryInfo: string;
  defaultReviewerName?: string;
}

export function ProductDetailView({
  product,
  lang,
  t,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onBack,
  onOpenSizeGuide,
  deliveryInfo,
  defaultReviewerName,
}: ProductDetailViewProps) {
  const initialVariant = getFirstAvailableVariant(product);
  const [selectedImage, setSelectedImage] = useState(product.images[0] || '');
  const [selectedColor, setSelectedColor] = useState(initialVariant.color);
  const [selectedSize, setSelectedSize] = useState(initialVariant.size);
  const [quantity, setQuantity] = useState(1);
  const [linkCopied, setLinkCopied] = useState(false);

  useEffect(() => {
    const first = getFirstAvailableVariant(product);
    setSelectedImage(product.images[0] || '');
    setSelectedColor(first.color);
    setSelectedSize(first.size);
    setQuantity(1);
    setLinkCopied(false);
  }, [product]);

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    const currentComboStock = product.variantStock?.[`${color}-${selectedSize}`] ?? 0;
    if (currentComboStock <= 0) {
      const availableSize = product.sizes.find(
        (s) => (product.variantStock?.[`${color}-${s}`] ?? 0) > 0
      );
      if (availableSize) {
        setSelectedSize(availableSize);
      }
    }
  };

  const handleCopyProductLink = async () => {
    const ok = await copyTextToClipboard(window.location.href);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    }
  };

  const title = lang === 'bn' ? product.nameBn || product.name : product.name;
  const description =
    lang === 'bn' ? product.descriptionBn || product.description : product.description;
  const price = product.discountPrice ?? product.regularPrice;
  const hasDiscount =
    typeof product.discountPrice === 'number' && product.discountPrice < product.regularPrice;
  const stockKey = `${selectedColor}-${selectedSize}`;
  const availableStock = product.variantStock?.[stockKey] ?? 0;
  const isAvailable = availableStock > 0;

  useEffect(() => {
    setQuantity((prev) => (availableStock > 0 ? Math.min(prev, availableStock) : 1));
  }, [availableStock]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 lg:py-16 pb-28 lg:pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-[#66635D] hover:text-[#141413] mb-8 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.back}
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Left: Sticky Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[3/4] max-h-[760px] w-full bg-[#F4F2EE] border border-[#E6E3DD] overflow-hidden">
            <SafeImage
              src={selectedImage}
              alt={title}
              fallbackLabel={title}
              loading="eager"
              className="w-full h-full object-cover"
            />
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(img)}
                  className={`w-20 h-24 shrink-0 border overflow-hidden transition-colors ${
                    selectedImage === img ? 'border-[#141413]' : 'border-[#E6E3DD] opacity-75 hover:opacity-100'
                  }`}
                >
                  <SafeImage src={img} alt={`${title} view ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Contiguous Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-7">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-[#66635D]">
              <span>{getSubcategoryLabel(product.subcategory, lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] leading-tight text-balance">
              {title}
            </h1>
            <div className="flex items-baseline gap-3 pt-1 tabular-nums">
              <span className="text-2xl font-semibold text-[#141413]">{formatBDT(price)}</span>
              {hasDiscount && (
                <span className="text-base text-[#66635D] line-through">
                  {formatBDT(product.regularPrice)}
                </span>
              )}
              <span className={`text-xs font-medium ml-auto ${isAvailable ? 'text-[#2D6247]' : 'text-[#7C1D28]'}`}>
                {isAvailable ? t.inStock : t.outOfStock}
              </span>
            </div>
          </div>

          <p className="text-sm text-[#66635D] leading-relaxed">{description}</p>

          {/* Color selection */}
          <div className="space-y-3 pt-2 border-t border-[#E6E3DD]">
            <div className="text-xs font-medium text-[#141413]">
              {t.color}: <span className="text-[#66635D] font-normal">{selectedColor}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => handleSelectColor(color)}
                  className={`px-4 py-2 text-xs border transition-colors ${
                    selectedColor === color
                      ? 'bg-[#141413] text-white border-[#141413]'
                      : 'bg-white text-[#141413] border-[#E6E3DD] hover:border-[#141413]'
                  }`}
                >
                  {color}
                </button>
              ))}
            </div>
          </div>

          {/* Size selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-[#141413]">
                {t.size}: <span className="text-[#66635D] font-normal">{selectedSize}</span>
              </div>
              <button
                type="button"
                onClick={onOpenSizeGuide}
                className="inline-flex items-center gap-1.5 text-xs text-[#66635D] hover:text-[#141413] underline underline-offset-4"
              >
                <Ruler className="w-3.5 h-3.5" />
                {t.sizeGuide}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.sizes.map((size) => {
                const vStock = product.variantStock?.[`${selectedColor}-${size}`] ?? 0;
                const active = selectedSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`px-4 py-2 text-xs border transition-colors ${
                      active
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : vStock > 0
                        ? 'bg-white text-[#141413] border-[#E6E3DD] hover:border-[#141413]'
                        : 'bg-[#F4F2EE] text-[#9E9B94] border-[#E6E3DD] line-through'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="flex items-stretch gap-3 pt-2">
            <div className="flex items-center border border-[#E6E3DD] bg-white">
              <button
                type="button"
                disabled={!isAvailable || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-10 h-12 text-sm text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-40"
                aria-label="Decrease quantity"
              >
                −
              </button>
              <span className="w-10 text-center text-sm font-medium tabular-nums">
                {isAvailable ? quantity : 0}
              </span>
              <button
                type="button"
                disabled={!isAvailable || quantity >= availableStock}
                onClick={() => setQuantity((q) => Math.min(availableStock, q + 1))}
                className="w-10 h-12 text-sm text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-40"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={!isAvailable}
              onClick={() => onAddToCart(product, selectedColor, selectedSize, quantity)}
              className="flex-1 h-12 bg-[#141413] text-white text-xs font-medium tracking-wide flex items-center justify-center gap-2 hover:bg-[#2A2927] transition-colors disabled:bg-[#9E9B94] disabled:cursor-not-allowed tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" />
              {isAvailable ? `${t.addToBag} — ${formatBDT(price * quantity)}` : t.outOfStock}
            </button>

            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              aria-label={isWishlisted ? t.removeFromWishlist : t.saveToWishlist}
              className="w-12 h-12 border border-[#E6E3DD] bg-white flex items-center justify-center text-[#141413] hover:border-[#141413] transition-colors"
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#7C1D28] text-[#7C1D28]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleCopyProductLink}
              aria-label={lang === 'bn' ? 'লিংক কপি করুন' : 'Copy product link'}
              title={lang === 'bn' ? 'লিংক কপি করুন' : 'Copy product link'}
              className="w-12 h-12 border border-[#E6E3DD] bg-white flex items-center justify-center text-[#141413] hover:border-[#141413] transition-colors"
            >
              {linkCopied ? (
                <Check className="w-4 h-4 text-[#2D6247]" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Specifications */}
          <dl className="divide-y divide-[#E6E3DD] border-y border-[#E6E3DD] text-sm">
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-[#66635D]">{t.fabric}</dt>
              <dd className="text-[#141413] text-right">{product.fabric}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-[#66635D]">{t.material}</dt>
              <dd className="text-[#141413] text-right">{product.material}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-[#66635D]">{t.care}</dt>
              <dd className="text-[#141413] text-right max-w-[260px]">{product.careInstructions}</dd>
            </div>
            <div className="py-3.5 flex justify-between gap-4">
              <dt className="text-[#66635D]">{t.delivery}</dt>
              <dd className="text-[#141413] text-right max-w-[260px]">{deliveryInfo}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Customer Reviews (stored in private GitHub repository) */}
      <ProductReviewsSection
        productId={product.id}
        productName={product.name}
        lang={lang}
        defaultAuthorName={defaultReviewerName}
      />

      {/* Mobile sticky buy bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E3DD] px-4 py-3 flex items-center justify-between gap-4 no-print">
        <div className="tabular-nums">
          <div className="text-xs text-[#66635D]">{selectedSize} · {selectedColor}</div>
          <div className="text-base font-semibold text-[#141413]">{formatBDT(price * (isAvailable ? quantity : 1))}</div>
        </div>
        <button
          type="button"
          disabled={!isAvailable}
          onClick={() => onAddToCart(product, selectedColor, selectedSize, quantity)}
          className="h-11 px-6 bg-[#141413] text-white text-xs font-medium tracking-wide disabled:bg-[#9E9B94]"
        >
          {isAvailable ? t.addToBag : t.outOfStock}
        </button>
      </div>
    </div>
  );
}
