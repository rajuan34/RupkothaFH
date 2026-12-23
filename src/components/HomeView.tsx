import React, { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppView, Banner, CategoryFilter, Language, Product, WebsiteSettings } from '../types';
import { TranslationSet } from '../utils/translations';
import { SafeImage } from './SafeImage';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  lang: Language;
  t: TranslationSet;
  settings: WebsiteSettings;
  products: Product[];
  banners?: Banner[];
  wishlist: string[];
  onToggleWishlist: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, color: string, size: string) => void;
  onNavigate: (view: AppView, category?: CategoryFilter) => void;
  onNavigateUrl?: (url: string) => void;
  onOpenSupport: () => void;
}

export function HomeView({
  lang,
  t,
  settings,
  products,
  banners = [],
  wishlist,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
  onNavigate,
  onNavigateUrl,
  onOpenSupport,
}: HomeViewProps) {
  const [featuredTab, setFeaturedTab] = useState<'all' | 'women' | 'baby'>('all');
  const [bannerIndex, setBannerIndex] = useState(0);

  const activeBanners = useMemo(
    () =>
      banners
        .filter((b) => b.active && b.imageUrl)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [banners]
  );
  const safeBannerIdx = activeBanners.length > 0 ? bannerIndex % activeBanners.length : 0;
  const currentBanner = activeBanners.length > 0 ? activeBanners[safeBannerIdx] : null;

  const heroTitle = currentBanner
    ? lang === 'bn'
      ? currentBanner.titleBn || currentBanner.title
      : currentBanner.title
    : lang === 'bn'
    ? settings.heroTitleBn || settings.heroTitle
    : settings.heroTitle;
  const heroSubtitle = currentBanner
    ? lang === 'bn'
      ? currentBanner.subtitleBn || currentBanner.subtitle || ''
      : currentBanner.subtitle || ''
    : lang === 'bn'
    ? settings.heroSubtitleBn || settings.heroSubtitle
    : settings.heroSubtitle;
  const heroImage = currentBanner ? currentBanner.imageUrl : settings.heroImage;
  const aboutText = lang === 'bn' ? settings.aboutUsBn || settings.aboutUs : settings.aboutUs;
  const returnPolicy =
    lang === 'bn' ? settings.returnPolicyBn || settings.returnPolicy : settings.returnPolicy;
  const deliverySummary = (
    lang === 'bn' ? settings.deliveryInfoBn || settings.deliveryInfo : settings.deliveryInfo
  )?.trim();
  const dhakaFee = Number.isFinite(settings.dhakaDeliveryFee) ? settings.dhakaDeliveryFee : 160;
  const outsideFee = Number.isFinite(settings.outsideDhakaDeliveryFee)
    ? settings.outsideDhakaDeliveryFee
    : dhakaFee;
  const feeSummary =
    dhakaFee === outsideFee
      ? lang === 'bn'
        ? `ঢাকাসহ সারাদেশে ৳${dhakaFee} অগ্রিম (বিকাশ, নগদ ও বাংলা কিউআর)`
        : `৳${dhakaFee} advance delivery via bKash, Nagad & Bangla QR`
      : lang === 'bn'
      ? `ঢাকায় ৳${dhakaFee} · ঢাকার বাইরে ৳${outsideFee} অগ্রিম`
      : `৳${dhakaFee} Dhaka · ৳${outsideFee} outside Dhaka advance`;
  const freeSummary =
    settings.freeDeliveryThreshold > 0
      ? lang === 'bn'
        ? `৳${settings.freeDeliveryThreshold}+ অর্ডারে ফ্রি ডেলিভারি`
        : `Free delivery on orders ৳${settings.freeDeliveryThreshold}+`
      : feeSummary;

  const published = useMemo(() => products.filter((p) => p.published), [products]);

  const featuredProducts = useMemo(() => {
    const filtered =
      featuredTab === 'all' ? published : published.filter((p) => p.category === featuredTab);
    return filtered.slice(0, 6);
  }, [published, featuredTab]);

  return (
    <div>
      {/* Section 1: Editorial Campaign Hero */}
      <section className="relative bg-[#141413] text-white overflow-hidden">
        <div className="relative min-h-[540px] lg:min-h-[680px] flex items-end">
          <SafeImage
            src={heroImage}
            alt={heroTitle}
            loading="eager"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10" />

          <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 pb-14 lg:pb-20 pt-32">
            <div className="max-w-2xl space-y-5">
              <p className="text-xs tracking-wide text-[#E6E3DD]">{t.heroKicker}</p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal leading-[1.08] tracking-tight text-balance">
                {heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-[#E6E3DD] leading-relaxed max-w-lg">
                {heroSubtitle}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                {currentBanner ? (
                  <a
                    href={currentBanner.linkUrl || '/shop'}
                    onClick={(e) => {
                      const target = (currentBanner.linkUrl || '/shop').trim();
                      if (onNavigateUrl && !/^https?:\/\//i.test(target)) {
                        e.preventDefault();
                        onNavigateUrl(target);
                      }
                    }}
                    className="h-12 px-7 bg-white text-[#141413] text-xs font-medium tracking-wide inline-flex items-center gap-2 hover:bg-[#F4F2EE] transition-colors"
                  >
                    {lang === 'bn'
                      ? currentBanner.ctaLabelBn || currentBanner.ctaLabel || 'দেখুন'
                      : currentBanner.ctaLabel || 'Explore'}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('catalog', 'women')}
                      className="h-12 px-7 bg-white text-[#141413] text-xs font-medium tracking-wide inline-flex items-center gap-2 hover:bg-[#F4F2EE] transition-colors"
                    >
                      {t.exploreWomen}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('catalog', 'baby')}
                      className="h-12 px-7 border border-white/60 text-white text-xs font-medium tracking-wide hover:bg-white/10 transition-colors"
                    >
                      {t.exploreBaby}
                    </button>
                  </>
                )}
              </div>
              {activeBanners.length > 1 && (
                <div className="flex items-center gap-2 pt-3">
                  {activeBanners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBannerIndex(idx)}
                      aria-label={`Show banner ${idx + 1}`}
                      className={`h-1.5 transition-all ${
                        idx === bannerIndex % activeBanners.length
                          ? 'w-8 bg-white'
                          : 'w-4 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Compact Store Guarantees Strip (Reflects Live CMS & Settings) */}
      <section className="bg-white border-b border-[#E6E3DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
          <div>
            <p className="font-medium text-[#141413]">{t.promiseDeliveryTitle}</p>
            <p className="text-xs text-[#66635D] mt-0.5 tabular-nums">
              {deliverySummary || t.promiseDeliveryDesc}
            </p>
          </div>
          <div>
            <p className="font-medium text-[#141413]">
              {settings.freeDeliveryThreshold > 0
                ? lang === 'bn'
                  ? 'ফ্রি ডেলিভারি'
                  : 'Free Delivery'
                : t.promiseFreeTitle}
            </p>
            <p className="text-xs text-[#66635D] mt-0.5 tabular-nums">{freeSummary}</p>
          </div>
          <div>
            <p className="font-medium text-[#141413]">{t.promisePaymentTitle}</p>
            <p className="text-xs text-[#66635D] mt-0.5 tabular-nums">
              {lang === 'bn'
                ? `ক্যাশ অন ডেলিভারি (৳${dhakaFee} অগ্রিম), বিকাশ, নগদ ও বাংলা কিউআর`
                : `Cash on Delivery (৳${dhakaFee} advance), bKash, Nagad & Bangla QR`}
            </p>
          </div>
          <div>
            <p className="font-medium text-[#141413]">{t.promiseExchangeTitle}</p>
            <p className="text-xs text-[#66635D] mt-0.5 line-clamp-2">{returnPolicy || t.promiseExchangeDesc}</p>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Pieces Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 lg:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] tracking-tight">
            {t.featuredHeading}
          </h2>

          <div className="flex items-center gap-5">
            <div className="flex items-center gap-1 p-1 bg-[#F4F2EE]">
              {(
                [
                  { id: 'all', label: t.allTab },
                  { id: 'women', label: t.women },
                  { id: 'baby', label: t.baby },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFeaturedTab(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    featuredTab === tab.id
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#66635D] hover:text-[#141413]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('catalog', featuredTab)}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] hover:text-[#7C1D28] whitespace-nowrap"
            >
              {t.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {featuredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lang={lang}
              t={t}
              isWishlisted={wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* Section 3: Two Signature Collections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 pb-16 lg:pb-24">
        <div className="mb-10">
          <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] tracking-tight">
            {t.collectionsHeading}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <button
            type="button"
            onClick={() => onNavigate('catalog', 'women')}
            className="group relative aspect-[4/5] overflow-hidden bg-[#F4F2EE] text-left border border-[#E6E3DD]"
          >
            <SafeImage
              src="/src/assets/images/prod_crimson_threepiece_1797680672315.jpg"
              alt={t.womenWorldTitle}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-8 sm:p-10 text-white space-y-2">
              <h3 className="font-serif text-2xl sm:text-3xl font-normal">{t.womenWorldTitle}</h3>
              <p className="text-sm text-[#E6E3DD] max-w-sm leading-relaxed">{t.womenWorldDesc}</p>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium pt-2 underline underline-offset-4">
                {t.discover}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('catalog', 'baby')}
            className="group relative aspect-[4/5] overflow-hidden bg-[#F4F2EE] text-left border border-[#E6E3DD]"
          >
            <SafeImage
              src="/src/assets/images/prod_baby_frock_1797680672728.jpg"
              alt={t.babyWorldTitle}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-8 sm:p-10 text-white space-y-2">
              <h3 className="font-serif text-2xl sm:text-3xl font-normal">{t.babyWorldTitle}</h3>
              <p className="text-sm text-[#E6E3DD] max-w-sm leading-relaxed">{t.babyWorldDesc}</p>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium pt-2 underline underline-offset-4">
                {t.discover}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Section 4: The House & Support */}
      <section className="bg-white border-t border-[#E6E3DD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-stretch">
          <div className="lg:col-span-6 aspect-[4/3] lg:aspect-auto bg-[#F4F2EE] border border-[#E6E3DD] overflow-hidden">
            <SafeImage
              src="/src/assets/images/prod_dhakai_jamdani_1797680672588.jpg"
              alt="Rupkotha craftsmanship"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <p className="text-xs font-medium text-[#7C1D28]">{t.houseStoryLabel}</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] leading-tight text-balance">
              {t.houseStoryTitle}
            </h2>
            <p className="text-sm text-[#66635D] leading-relaxed max-w-lg">{aboutText}</p>
            <p className="text-sm text-[#66635D] leading-relaxed max-w-lg">{returnPolicy}</p>
            <div className="flex flex-wrap items-center gap-4 pt-3">
              <button
                type="button"
                onClick={onOpenSupport}
                className="h-11 px-6 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] transition-colors"
              >
                {t.talkToSupport}
              </button>
              <a
                href="https://www.facebook.com/share/1G6nv9WQfN/"
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-6 border border-[#E6E3DD] text-[#141413] text-xs font-medium inline-flex items-center gap-2 hover:border-[#141413] transition-colors"
              >
                {t.visitFacebook}
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
