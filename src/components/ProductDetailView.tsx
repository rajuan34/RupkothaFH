import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Heart,
  MessageCircle,
  RefreshCw,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { CategoryFilter, Language, Product, WebsiteSettings } from '../types';
import { getSubcategoryLabel, TranslationSet } from '../utils/translations';
import { copyTextToClipboard, formatBDT } from '../utils/validation';
import { getWhatsAppUrl } from '../utils/customerRisk';
import { STORE_WHATSAPP_NUMBER } from '../data/catalog';
import { getFirstAvailableVariant, ProductCard } from './ProductCard';
import { ProductImageGallery } from './ProductImageGallery';
import { ProductReviewsSection } from './ProductReviewsSection';

const RECENTLY_VIEWED_KEY = 'rupkotha_recently_viewed_ids';

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#141413',
  charcoal: '#363532',
  white: '#FFFFFF',
  ivory: '#FAF7F0',
  cream: '#F5EFE0',
  beige: '#E8DCC8',
  sand: '#D9C8AE',
  taupe: '#9C8F7E',
  brown: '#6B442A',
  chocolate: '#4A2C1D',
  maroon: '#6E1423',
  crimson: '#7C1D28',
  burgundy: '#5C1628',
  wine: '#5E1929',
  red: '#B8292F',
  rust: '#A3482E',
  coral: '#D9725B',
  peach: '#F0B7A4',
  orange: '#D6702D',
  gold: '#C49A3A',
  mustard: '#C99728',
  yellow: '#E6C24A',
  olive: '#5A6138',
  sage: '#8E9E86',
  mint: '#A7CCB9',
  emerald: '#1F6347',
  green: '#2D6247',
  teal: '#1F6D72',
  navy: '#1B2A4A',
  blue: '#2C588E',
  sky: '#8AB4D8',
  indigo: '#2F366A',
  purple: '#5B3D78',
  plum: '#5D2E46',
  lavender: '#B8A6CC',
  pink: '#E09FB3',
  blush: '#ECC8C9',
  rose: '#C66A78',
  magenta: '#9E2A64',
  gray: '#8A8782',
  grey: '#8A8782',
  silver: '#C5C6C7',
};

function resolveColorSwatch(colorName: string): string | null {
  const normalized = colorName.trim().toLowerCase();
  if (COLOR_HEX_MAP[normalized]) return COLOR_HEX_MAP[normalized];
  const words = normalized.split(/[\s\-_/]+/);
  for (let i = words.length - 1; i >= 0; i--) {
    if (COLOR_HEX_MAP[words[i]]) return COLOR_HEX_MAP[words[i]];
  }
  return null;
}

function readRecentlyViewedIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface ProductDetailViewProps {
  product: Product;
  allProducts?: Product[];
  wishlist?: string[];
  settings?: WebsiteSettings;
  lang: Language;
  t: TranslationSet;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, color: string, size: string, qty: number) => void;
  onBuyNow?: (product: Product, color: string, size: string, qty: number) => void;
  onSelectProduct?: (product: Product) => void;
  onBack: () => void;
  onNavigateHome?: () => void;
  onNavigateCategory?: (category: CategoryFilter) => void;
  onNavigateSubcategory?: (category: CategoryFilter, subcategory: string) => void;
  onOpenSizeGuide: () => void;
  deliveryInfo: string;
  returnPolicy?: string;
  defaultReviewerName?: string;
}

type AccordionKey = 'details' | 'care' | 'shipping' | 'returns';

export function ProductDetailView({
  product,
  allProducts = [],
  wishlist = [],
  settings,
  lang,
  t,
  isWishlisted,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onBack,
  onNavigateHome,
  onNavigateCategory,
  onNavigateSubcategory,
  onOpenSizeGuide,
  deliveryInfo,
  returnPolicy,
  defaultReviewerName,
}: ProductDetailViewProps) {
  const initialVariant = getFirstAvailableVariant(product);
  const [selectedColor, setSelectedColor] = useState(initialVariant.color);
  const [selectedSize, setSelectedSize] = useState(initialVariant.size);
  const [quantity, setQuantity] = useState(1);
  const [linkCopied, setLinkCopied] = useState(false);
  const [openSection, setOpenSection] = useState<AccordionKey | null>('details');
  const [recentIds, setRecentIds] = useState<string[]>([]);

  useEffect(() => {
    const first = getFirstAvailableVariant(product);
    setSelectedColor(first.color);
    setSelectedSize(first.size);
    setQuantity(1);
    setLinkCopied(false);
    setOpenSection('details');

    const prev = readRecentlyViewedIds();
    setRecentIds(prev.filter((id) => id !== product.id));
    const next = [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 8);
    try {
      localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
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

  const title = lang === 'bn' ? product.nameBn || product.name : product.name;
  const description =
    lang === 'bn' ? product.descriptionBn || product.description : product.description;
  const price = product.discountPrice ?? product.regularPrice;
  const hasDiscount =
    typeof product.discountPrice === 'number' && product.discountPrice < product.regularPrice;
  const savingsAmount = hasDiscount ? product.regularPrice - price : 0;
  const savingsPct =
    hasDiscount && product.regularPrice > 0
      ? Math.round((savingsAmount / product.regularPrice) * 100)
      : 0;
  const stockKey = `${selectedColor}-${selectedSize}`;
  const availableStock = product.variantStock?.[stockKey] ?? 0;
  const isAvailable = availableStock > 0;
  const categoryLabel =
    product.category === 'women'
      ? lang === 'bn'
        ? 'নারীদের কালেকশন'
        : 'Women'
      : lang === 'bn'
      ? 'শিশুদের কালেকশন'
      : 'Baby';

  useEffect(() => {
    setQuantity((prev) => (availableStock > 0 ? Math.min(prev, availableStock) : 1));
  }, [availableStock]);

  const handleShareProduct = async () => {
    const shareUrl = window.location.href;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: `${title} — ${formatBDT(price)}`, url: shareUrl });
        return;
      } catch {
        // Fall back to copying link if dismissed or unavailable
      }
    }
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    }
  };

  const relatedProducts = useMemo(() => {
    const published = allProducts.filter((p) => p.published && p.id !== product.id);
    const sameSub = published.filter((p) => p.subcategory === product.subcategory);
    const sameCat = published.filter(
      (p) => p.category === product.category && p.subcategory !== product.subcategory
    );
    const rest = published.filter((p) => p.category !== product.category);
    return [...sameSub, ...sameCat, ...rest].slice(0, 4);
  }, [allProducts, product.id, product.category, product.subcategory]);

  const recentlyViewedProducts = useMemo(() => {
    const relatedSet = new Set(relatedProducts.map((p) => p.id));
    const map = new Map(allProducts.filter((p) => p.published).map((p) => [p.id, p]));
    return recentIds
      .filter((id) => id !== product.id && !relatedSet.has(id))
      .map((id) => map.get(id))
      .filter((p): p is Product => Boolean(p))
      .slice(0, 4);
  }, [allProducts, product.id, recentIds, relatedProducts]);

  const whatsappNumber = STORE_WHATSAPP_NUMBER;
  const whatsappUrl = whatsappNumber
    ? getWhatsAppUrl(
        whatsappNumber,
        lang === 'bn'
          ? `হ্যালো, আমি এই পণ্যটি সম্পর্কে জানতে চাই: ${product.name} (SKU: ${product.sku}), রঙ: ${selectedColor}, সাইজ: ${selectedSize}, মূল্য: ${formatBDT(price)}।`
          : `Hello Rupkotha, I have a question about ${product.name} (SKU: ${product.sku}), Color: ${selectedColor}, Size: ${selectedSize}, Price: ${formatBDT(price)}.`
      )
    : '';

  const dhakaFee = settings?.dhakaDeliveryFee ?? 80;
  const outsideFee = settings?.outsideDhakaDeliveryFee ?? 160;
  const freeThreshold = settings?.freeDeliveryThreshold ?? 0;

  const accordionItems: { key: AccordionKey; label: string; content: React.ReactNode }[] = [
    {
      key: 'details',
      label: lang === 'bn' ? 'পণ্যের বিবরণ ও স্পেসিফিকেশন' : 'Details & Specifications',
      content: (
        <div className="space-y-4">
          <p className="text-sm text-[#66635D] leading-relaxed">{description}</p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs pt-2">
            <div>
              <dt className="text-[#66635D]">{t.fabric}</dt>
              <dd className="text-[#141413] font-medium mt-0.5">{product.fabric}</dd>
            </div>
            <div>
              <dt className="text-[#66635D]">{t.material}</dt>
              <dd className="text-[#141413] font-medium mt-0.5">{product.material}</dd>
            </div>
            <div>
              <dt className="text-[#66635D]">{lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}</dt>
              <dd className="text-[#141413] font-medium mt-0.5">
                {getSubcategoryLabel(product.subcategory, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[#66635D]">SKU</dt>
              <dd className="text-[#141413] font-mono mt-0.5">{product.sku}</dd>
            </div>
          </dl>
        </div>
      ),
    },
    {
      key: 'care',
      label: t.care,
      content: (
        <p className="text-sm text-[#66635D] leading-relaxed">{product.careInstructions}</p>
      ),
    },
    {
      key: 'shipping',
      label: lang === 'bn' ? 'ডেলিভারি ও শিপিং তথ্য' : 'Shipping & Delivery',
      content: (
        <div className="space-y-2.5 text-sm text-[#66635D] leading-relaxed">
          <p>{deliveryInfo}</p>
          <div className="grid grid-cols-2 gap-3 pt-1 text-xs tabular-nums">
            <div className="bg-[#FAFAF8] border border-[#E6E3DD] p-3">
              <p className="text-[#66635D]">{lang === 'bn' ? 'ঢাকার ভিতরে' : 'Inside Dhaka'}</p>
              <p className="text-[#141413] font-semibold mt-0.5">{formatBDT(dhakaFee)}</p>
            </div>
            <div className="bg-[#FAFAF8] border border-[#E6E3DD] p-3">
              <p className="text-[#66635D]">{lang === 'bn' ? 'ঢাকার বাইরে' : 'Outside Dhaka'}</p>
              <p className="text-[#141413] font-semibold mt-0.5">{formatBDT(outsideFee)}</p>
            </div>
          </div>
          {freeThreshold > 0 && (
            <p className="text-xs text-[#2D6247] font-medium tabular-nums">
              {lang === 'bn'
                ? `${formatBDT(freeThreshold)} বা তার বেশি অর্ডারে ফ্রি ডেলিভারি।`
                : `Free delivery on orders of ${formatBDT(freeThreshold)} or more.`}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'returns',
      label: lang === 'bn' ? 'রিটার্ন ও এক্সচেঞ্জ নীতি' : 'Returns & Exchange',
      content: (
        <p className="text-sm text-[#66635D] leading-relaxed">
          {returnPolicy ||
            (lang === 'bn'
              ? 'ডেলিভারির সময় পণ্য যাচাই করে নিন। কোনো ত্রুটি বা সাইজ সংক্রান্ত সমস্যা থাকলে ডেলিভারি ম্যানের সামনেই আমাদের সাথে যোগাযোগ করুন।'
              : 'Please inspect the garment upon delivery. If you receive a defective piece or incorrect size, contact our support team immediately for an exchange.')}
        </p>
      ),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-8 lg:py-14 pb-28 lg:pb-20">
      {/* Breadcrumb + Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-1.5 text-xs text-[#66635D]"
        >
          <button
            type="button"
            onClick={onNavigateHome || onBack}
            className="hover:text-[#141413] transition-colors whitespace-nowrap"
          >
            {lang === 'bn' ? 'হোম' : 'Home'}
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() => (onNavigateCategory ? onNavigateCategory(product.category) : onBack())}
            className="hover:text-[#141413] transition-colors whitespace-nowrap"
          >
            {categoryLabel}
          </button>
          <span aria-hidden="true">/</span>
          <button
            type="button"
            onClick={() =>
              onNavigateSubcategory
                ? onNavigateSubcategory(product.category, product.subcategory)
                : onBack()
            }
            className="hover:text-[#141413] transition-colors whitespace-nowrap"
          >
            {getSubcategoryLabel(product.subcategory, lang)}
          </button>
          <span aria-hidden="true">/</span>
          <span className="text-[#141413] truncate max-w-[220px] sm:max-w-xs">{title}</span>
        </nav>

        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#66635D] hover:text-[#141413] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t.back}
        </button>
      </div>

      {/* Main Split Product Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Left: Zoomable Product Gallery */}
        <div className="lg:col-span-7 lg:sticky lg:top-24">
          <ProductImageGallery images={product.images} title={title} lang={lang} />
        </div>

        {/* Right: Contiguous Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#66635D]">
              <span>{getSubcategoryLabel(product.subcategory, lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
              <span aria-hidden="true">·</span>
              <a
                href="#customer-reviews"
                className="underline underline-offset-4 hover:text-[#141413] transition-colors"
              >
                {lang === 'bn' ? 'ক্রেতাদের রিভিউ' : 'Reviews'}
              </a>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] leading-tight text-balance">
              {title}
            </h1>

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pt-1 tabular-nums">
              <span className="text-2xl sm:text-3xl font-semibold text-[#141413]">
                {formatBDT(price)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-base text-[#66635D] line-through">
                    {formatBDT(product.regularPrice)}
                  </span>
                  <span className="text-xs font-medium text-[#7C1D28]">
                    {lang === 'bn'
                      ? `${formatBDT(savingsAmount)} সাশ্রয় (${savingsPct}%)`
                      : `Save ${formatBDT(savingsAmount)} (${savingsPct}% off)`}
                  </span>
                </>
              )}
              <span
                className={`text-xs font-medium ml-auto ${
                  isAvailable ? 'text-[#2D6247]' : 'text-[#7C1D28]'
                }`}
              >
                {isAvailable ? t.inStock : t.outOfStock}
              </span>
            </div>
          </div>

          <p className="text-sm text-[#66635D] leading-relaxed">{description}</p>

          {/* Color selection with visual swatches */}
          <div className="space-y-3 pt-4 border-t border-[#E6E3DD]">
            <div className="text-xs font-medium text-[#141413]">
              {t.color}: <span className="text-[#66635D] font-normal">{selectedColor}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((color) => {
                const swatch = resolveColorSwatch(color);
                const active = selectedColor === color;
                const hasAnyStock = product.sizes.some(
                  (s) => (product.variantStock?.[`${color}-${s}`] ?? 0) > 0
                );
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => handleSelectColor(color)}
                    className={`px-3.5 py-2 text-xs border inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#141413] text-white border-[#141413]'
                        : hasAnyStock
                        ? 'bg-white text-[#141413] border-[#E6E3DD] hover:border-[#141413]'
                        : 'bg-[#F4F2EE] text-[#9E9B94] border-[#E6E3DD]'
                    }`}
                  >
                    {swatch && (
                      <span
                        className={`w-3.5 h-3.5 shrink-0 border ${
                          active ? 'border-white/50' : 'border-black/15'
                        }`}
                        style={{ backgroundColor: swatch }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{color}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Size selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-[#141413]">
                {t.size}: <span className="text-[#66635D] font-normal">{selectedSize}</span>
              </div>
              <button
                type="button"
                onClick={onOpenSizeGuide}
                className="inline-flex items-center gap-1.5 text-xs text-[#66635D] hover:text-[#141413] underline underline-offset-4 whitespace-nowrap"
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
                    className={`min-w-[52px] px-4 py-2 text-xs border transition-colors whitespace-nowrap ${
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

          {/* Quantity & Primary Actions */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-stretch gap-2.5">
              <div className="flex items-center border border-[#E6E3DD] bg-white shrink-0">
                <button
                  type="button"
                  disabled={!isAvailable || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-10 h-12 text-sm text-[#141413] hover:bg-[#F4F2EE] disabled:opacity-40"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="w-9 text-center text-sm font-medium tabular-nums">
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
                className="flex-1 h-12 px-4 bg-[#141413] text-white text-xs font-medium tracking-wide flex items-center justify-center gap-2 hover:bg-[#2A2927] transition-colors disabled:bg-[#9E9B94] disabled:cursor-not-allowed tabular-nums whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                {isAvailable ? `${t.addToBag} — ${formatBDT(price * quantity)}` : t.outOfStock}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label={isWishlisted ? t.removeFromWishlist : t.saveToWishlist}
                className="w-12 h-12 border border-[#E6E3DD] bg-white flex items-center justify-center text-[#141413] hover:border-[#141413] transition-colors shrink-0"
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#7C1D28] text-[#7C1D28]' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => void handleShareProduct()}
                aria-label={lang === 'bn' ? 'পণ্যটি শেয়ার করুন' : 'Share product'}
                title={lang === 'bn' ? 'লিংক শেয়ার বা কপি করুন' : 'Share or copy product link'}
                className="w-12 h-12 border border-[#E6E3DD] bg-white flex items-center justify-center text-[#141413] hover:border-[#141413] transition-colors shrink-0"
              >
                {linkCopied ? (
                  <Check className="w-4 h-4 text-[#2D6247]" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>
            </div>

            {onBuyNow && isAvailable && (
              <button
                type="button"
                onClick={() => onBuyNow(product, selectedColor, selectedSize, quantity)}
                className="w-full h-11 border border-[#141413] bg-white text-[#141413] text-xs font-medium tracking-wide hover:bg-[#141413] hover:text-white transition-colors"
              >
                {lang === 'bn' ? 'এখনই অর্ডার করুন' : 'Buy Now'}
              </button>
            )}

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-10 border border-[#E6E3DD] bg-[#FAFAF8] text-[#141413] text-xs font-medium flex items-center justify-center gap-2 hover:border-[#2D6247] hover:text-[#2D6247] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {lang === 'bn'
                  ? 'হোয়াটসঅ্যাপে জিজ্ঞাসা করুন বা অর্ডার করুন'
                  : 'Ask or Order via WhatsApp'}
              </a>
            )}
          </div>

          {/* Delivery & Assurance Summary */}
          <div className="bg-white border border-[#E6E3DD] divide-y divide-[#E6E3DD] text-xs">
            <div className="px-4 py-3 flex items-center gap-3">
              <Truck className="w-4 h-4 text-[#141413] shrink-0" />
              <div className="tabular-nums">
                <p className="font-medium text-[#141413]">
                  {lang === 'bn' ? 'সারা বাংলাদেশে হোম ডেলিভারি' : 'Nationwide Home Delivery'}
                </p>
                <p className="text-[#66635D] mt-0.5">
                  {lang === 'bn'
                    ? `ঢাকা ${formatBDT(dhakaFee)} · ঢাকার বাইরে ${formatBDT(outsideFee)}`
                    : `Dhaka ${formatBDT(dhakaFee)} · Outside Dhaka ${formatBDT(outsideFee)}`}
                  {freeThreshold > 0
                    ? lang === 'bn'
                      ? ` · ${formatBDT(freeThreshold)}+ ফ্রি`
                      : ` · Free over ${formatBDT(freeThreshold)}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="px-4 py-3 flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-[#141413] shrink-0" />
              <div>
                <p className="font-medium text-[#141413]">
                  {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি সুবিধা' : 'Cash on Delivery Available'}
                </p>
                <p className="text-[#66635D] mt-0.5">
                  {lang === 'bn'
                    ? 'বিকাশ, নগদ ও বাংলা কিউআর পেমেন্ট সাপোর্ট করে'
                    : 'bKash, Nagad & BanglaQR advance payment supported'}
                </p>
              </div>
            </div>
            <div className="px-4 py-3 flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-[#141413] shrink-0" />
              <div>
                <p className="font-medium text-[#141413]">
                  {lang === 'bn' ? 'সহজ এক্সচেঞ্জ সুবিধা' : 'Inspect & Exchange Support'}
                </p>
                <p className="text-[#66635D] mt-0.5">
                  {lang === 'bn'
                    ? 'ডেলিভারির সময় পণ্য দেখে নেওয়ার সুযোগ'
                    : 'Check quality upon delivery before accepting'}
                </p>
              </div>
            </div>
          </div>

          {/* Collapsible Accordions */}
          <div className="border-y border-[#E6E3DD] divide-y divide-[#E6E3DD]">
            {accordionItems.map((item) => {
              const isOpen = openSection === item.key;
              return (
                <div key={item.key}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenSection(isOpen ? null : item.key)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left text-sm font-medium text-[#141413] hover:text-[#7C1D28] transition-colors"
                  >
                    <span>{item.label}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#66635D] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && <div className="pb-5">{item.content}</div>}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Customer Reviews (stored in private GitHub repository) */}
      <div id="customer-reviews" className="scroll-mt-24">
        <ProductReviewsSection
          productId={product.id}
          productName={product.name}
          lang={lang}
          defaultAuthorName={defaultReviewerName}
        />
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && onSelectProduct && (
        <section className="mt-20 pt-14 border-t border-[#E6E3DD]">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs text-[#66635D]">
                {lang === 'bn' ? 'একই ধরনের কালেকশন' : 'Curated pairings'}
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#141413] mt-1">
                {lang === 'bn' ? 'আপনার আরও পছন্দ হতে পারে' : 'You May Also Like'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigateCategory ? onNavigateCategory(product.category) : onBack()
              }
              className="text-xs font-medium text-[#141413] underline underline-offset-4 hover:text-[#7C1D28] whitespace-nowrap"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'View All'}
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7">
            {relatedProducts.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                lang={lang}
                t={t}
                isWishlisted={wishlist.includes(rel.id)}
                onToggleWishlist={onToggleWishlist}
                onSelect={onSelectProduct}
                onQuickAdd={(p, c, s) => onAddToCart(p, c, s, 1)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewedProducts.length > 0 && onSelectProduct && (
        <section className="mt-16 pt-12 border-t border-[#E6E3DD]">
          <div className="mb-8">
            <h2 className="font-serif text-xl sm:text-2xl font-normal text-[#141413]">
              {lang === 'bn' ? 'সম্প্রতি দেখা হয়েছে' : 'Recently Viewed'}
            </h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7">
            {recentlyViewedProducts.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                lang={lang}
                t={t}
                isWishlisted={wishlist.includes(item.id)}
                onToggleWishlist={onToggleWishlist}
                onSelect={onSelectProduct}
                onQuickAdd={(p, c, s) => onAddToCart(p, c, s, 1)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Mobile sticky buy bar (compact) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E6E3DD] px-4 py-2.5 flex items-center justify-between gap-3 no-print">
        <div className="min-w-0 tabular-nums">
          <div className="text-[11px] text-[#66635D] truncate">
            {selectedSize} · {selectedColor}
          </div>
          <div className="text-base font-semibold text-[#141413]">
            {formatBDT(price * (isAvailable ? quantity : 1))}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onBuyNow && isAvailable && (
            <button
              type="button"
              onClick={() => onBuyNow(product, selectedColor, selectedSize, quantity)}
              className="h-10 px-4 border border-[#141413] bg-white text-[#141413] text-xs font-medium whitespace-nowrap"
            >
              {lang === 'bn' ? 'কিনুন' : 'Buy Now'}
            </button>
          )}
          <button
            type="button"
            disabled={!isAvailable}
            onClick={() => onAddToCart(product, selectedColor, selectedSize, quantity)}
            className="h-10 px-5 bg-[#141413] text-white text-xs font-medium tracking-wide disabled:bg-[#9E9B94] whitespace-nowrap"
          >
            {isAvailable ? t.addToBag : t.outOfStock}
          </button>
        </div>
      </div>
    </div>
  );
}
