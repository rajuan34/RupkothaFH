import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  CategoryFilter,
  Language,
  ManagedCategory,
  Product,
  SortOption,
} from '../types';
import { getDisplaySubcategoryLabel, resolveSubcategories } from '../utils/subcategories';
import { TranslationSet } from '../utils/translations';
import { ProductCard } from './ProductCard';

interface CatalogViewProps {
  products: Product[];
  categories?: ManagedCategory[];
  disabledSubcategories?: ManagedCategory[];
  lang: Language;
  t: TranslationSet;
  selectedCategory: CategoryFilter;
  setSelectedCategory: (cat: CategoryFilter) => void;
  selectedSubcategory: string;
  setSelectedSubcategory: (sub: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  wishlist: string[];
  onToggleWishlist: (id: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product, color: string, size: string) => void;
}

export function CatalogView({
  products,
  categories = [],
  disabledSubcategories = [],
  lang,
  t,
  selectedCategory,
  setSelectedCategory,
  selectedSubcategory,
  setSelectedSubcategory,
  searchQuery,
  setSearchQuery,
  wishlist,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
}: CatalogViewProps) {
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [inStockOnly, setInStockOnly] = useState(false);

  const resolvedSubcategories = useMemo(
    () => resolveSubcategories(categories, disabledSubcategories).active,
    [categories, disabledSubcategories]
  );

  const subcategories = useMemo(() => {
    const list =
      selectedCategory === 'women'
        ? resolvedSubcategories.filter((s) => s.parent === 'women')
        : selectedCategory === 'baby'
        ? resolvedSubcategories.filter((s) => s.parent === 'baby')
        : resolvedSubcategories;
    return Array.from(new Set(list.map((s) => s.name)));
  }, [selectedCategory, resolvedSubcategories]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const base = products.filter((p) => {
      if (!p.published) return false;
      if (selectedCategory === 'wishlist' && !wishlist.includes(p.id)) return false;
      if (selectedCategory === 'women' && p.category !== 'women') return false;
      if (selectedCategory === 'baby' && p.category !== 'baby') return false;
      if (selectedSubcategory !== 'all' && p.subcategory !== selectedSubcategory) return false;

      if (inStockOnly) {
        const totalStock = Object.values(p.variantStock || {}).reduce(
          (sum, v) => sum + (typeof v === 'number' ? v : 0),
          0
        );
        if (totalStock <= 0) return false;
      }

      if (query) {
        return (
          p.name.toLowerCase().includes(query) ||
          (p.nameBn || '').toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query) ||
          p.sku.toLowerCase().includes(query) ||
          p.subcategory.toLowerCase().includes(query)
        );
      }

      return true;
    });

    return [...base].sort((a, b) => {
      const priceA = a.discountPrice ?? a.regularPrice;
      const priceB = b.discountPrice ?? b.regularPrice;
      if (sortBy === 'price_asc') return priceA - priceB;
      if (sortBy === 'price_desc') return priceB - priceA;
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
    });
  }, [products, selectedCategory, selectedSubcategory, searchQuery, wishlist, sortBy, inStockOnly]);

  const lastLoggedQuery = useRef('');
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;
    const timer = window.setTimeout(() => {
      if (lastLoggedQuery.current === clean.toLowerCase()) return;
      lastLoggedQuery.current = clean.toLowerCase();
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'search',
          keyword: clean,
          resultCount: filtered.length,
          matchedProductIds: filtered.slice(0, 10).map((p) => p.id),
        }),
      }).catch(() => {});
    }, 900);
    return () => window.clearTimeout(timer);
  }, [searchQuery, filtered]);

  const heading =
    selectedCategory === 'women'
      ? t.women
      : selectedCategory === 'baby'
      ? t.baby
      : selectedCategory === 'wishlist'
      ? t.savedWishlist
      : t.allCollections;

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory('all');
    setSearchQuery('');
    setInStockOnly(false);
    setSortBy('featured');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-12 lg:py-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#E6E3DD]">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[#141413] tracking-tight">
            {heading}
          </h1>
          <p className="text-sm text-[#66635D] mt-1.5 tabular-nums">
            {filtered.length} {t.piecesCount}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F2EE]">
            {(['all', 'women', 'baby', 'wishlist'] as CategoryFilter[]).map((cat) => {
              const label =
                cat === 'all'
                  ? t.allTab
                  : cat === 'women'
                  ? t.women
                  : cat === 'baby'
                  ? t.baby
                  : `${t.wishlist} (${wishlist.length})`;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setSelectedSubcategory('all');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#66635D] hover:text-[#141413]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label={t.sortBy}
            className="h-9 bg-white border border-[#E6E3DD] px-3 text-xs text-[#141413]"
          >
            <option value="featured">{t.sortFeatured}</option>
            <option value="newest">{t.sortNewest}</option>
            <option value="price_asc">{t.sortPriceAsc}</option>
            <option value="price_desc">{t.sortPriceDesc}</option>
          </select>
        </div>
      </div>

      {/* Subcategory & availability toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 border-b border-[#E6E3DD]">
        <div className="flex items-center gap-4 overflow-x-auto pb-1 sm:pb-0">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#66635D] shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {t.subcategoryLabel}
          </span>
          <button
            type="button"
            onClick={() => setSelectedSubcategory('all')}
            className={`text-xs whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors ${
              selectedSubcategory === 'all'
                ? 'border-[#7C1D28] text-[#141413] font-medium'
                : 'border-transparent text-[#66635D] hover:text-[#141413]'
            }`}
          >
            {t.allTab}
          </button>
          {subcategories.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() =>
                setSelectedSubcategory(selectedSubcategory === sub ? 'all' : sub)
              }
              className={`text-xs whitespace-nowrap shrink-0 pb-0.5 border-b transition-colors ${
                selectedSubcategory === sub
                  ? 'border-[#7C1D28] text-[#141413] font-medium'
                  : 'border-transparent text-[#66635D] hover:text-[#141413]'
              }`}
            >
              {getDisplaySubcategoryLabel(sub, lang, resolvedSubcategories)}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#66635D] cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="accent-[#141413]"
          />
          {t.inStockOnly}
        </label>
      </div>

      {/* Results grid */}
      {filtered.length === 0 ? (
        <div className="py-24 text-center space-y-4">
          <p className="text-sm text-[#66635D]">
            {selectedCategory === 'wishlist' ? t.emptyWishlist : t.noResults}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="bg-[#141413] text-white px-6 py-2.5 text-xs font-medium hover:bg-[#2A2927] transition-colors"
          >
            {t.reset}
          </button>
        </div>
      ) : (
        <div className="pt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {filtered.map((product) => (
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
      )}
    </div>
  );
}
