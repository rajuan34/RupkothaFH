import React, { useState } from 'react';
import { Search, ShoppingBag, User as UserIcon, Menu, X } from 'lucide-react';
import { AppView, AuthUser, CategoryFilter, Language } from '../types';
import { TranslationSet } from '../utils/translations';

interface HeaderProps {
  lang: Language;
  setLang: (lang: Language) => void;
  t: TranslationSet;
  currentView: AppView;
  selectedCategory: CategoryFilter;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onNavigate: (view: AppView, category?: CategoryFilter) => void;
  cartCount: number;
  onOpenCart: () => void;
  user: AuthUser | null;
  isAdmin: boolean;
  promoBarText?: string;
  storeName?: string;
  logoUrl?: string;
}

export function Header({
  lang,
  setLang,
  t,
  currentView,
  selectedCategory,
  searchQuery,
  onSearchChange,
  onNavigate,
  cartCount,
  onOpenCart,
  user,
  isAdmin,
  promoBarText,
  storeName,
  logoUrl,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const handleNav = (view: AppView, category?: CategoryFilter) => {
    onNavigate(view, category);
    setMobileMenuOpen(false);
  };

  const navItemClass = (active: boolean) =>
    `text-sm whitespace-nowrap shrink-0 py-1 border-b transition-colors ${
      active
        ? 'text-[#141413] border-[#7C1D28] font-medium'
        : 'text-[#66635D] border-transparent hover:text-[#141413]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E6E3DD] no-print">
      {promoBarText && (
        <div className="bg-[#141413] text-[#F4F2EE] text-[11px] sm:text-xs text-center px-4 py-1.5 tracking-wide">
          {promoBarText}
        </div>
      )}
      {/* Strict 3-Zone Top Bar Contract */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark / Logo */}
        <button
          type="button"
          onClick={() => handleNav('home', 'all')}
          className="font-serif text-xl sm:text-2xl font-medium tracking-tight text-[#141413] whitespace-nowrap shrink-0 flex items-center gap-2.5"
        >
          {logoUrl?.trim() ? (
            <img
              src={logoUrl.trim()}
              alt={storeName || t.brandWordmark}
              className="h-8 w-auto max-w-[140px] object-contain"
            />
          ) : (
            storeName?.trim() || t.brandWordmark
          )}
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Main navigation">
          <button
            type="button"
            onClick={() => handleNav('home', 'all')}
            className={navItemClass(currentView === 'home')}
          >
            {t.home}
          </button>
          <button
            type="button"
            onClick={() => handleNav('catalog', 'women')}
            className={navItemClass(currentView === 'catalog' && selectedCategory === 'women')}
          >
            {t.women}
          </button>
          <button
            type="button"
            onClick={() => handleNav('catalog', 'baby')}
            className={navItemClass(currentView === 'catalog' && selectedCategory === 'baby')}
          >
            {t.baby}
          </button>
          <button
            type="button"
            onClick={() => handleNav('tracking')}
            className={navItemClass(currentView === 'tracking')}
          >
            {t.trackOrder}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={navItemClass(currentView === 'admin')}
            >
              {t.admin}
            </button>
          )}
        </nav>

        {/* Zone 3: Compact Utility & Bag Action */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'bn' : 'en')}
            className="h-10 px-2.5 text-xs font-medium text-[#66635D] hover:text-[#141413] transition-colors whitespace-nowrap shrink-0"
            aria-label={lang === 'en' ? 'Switch to Bangla' : 'Switch to English'}
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            className="h-10 w-10 flex items-center justify-center text-[#141413] hover:text-[#7C1D28] transition-colors"
            aria-label={t.search}
          >
            {searchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
          </button>

          <button
            type="button"
            onClick={() => handleNav('account')}
            className={`relative hidden sm:flex h-10 w-10 items-center justify-center transition-colors ${
              currentView === 'account' ? 'text-[#7C1D28]' : 'text-[#141413] hover:text-[#7C1D28]'
            }`}
            aria-label={user?.email ? `${t.account} (${user.email})` : t.account}
            title={user?.email || t.account}
          >
            <UserIcon className="w-[18px] h-[18px]" />
            {user && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#2D6247] ring-2 ring-white"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="h-10 px-3 flex items-center gap-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2927] transition-colors whitespace-nowrap shrink-0"
            aria-label={`${t.bag} (${cartCount})`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">{t.bag}</span>
            <span className="tabular-nums font-mono">{cartCount}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden h-10 w-10 flex items-center justify-center text-[#141413]"
            aria-label={t.menu}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen && (
        <div className="border-t border-[#E6E3DD] bg-[#FAFAF8]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleNav('catalog', 'all');
              setSearchOpen(false);
            }}
            className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex items-center gap-3"
          >
            <Search className="w-4 h-4 text-[#66635D] shrink-0" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                if (currentView !== 'catalog') {
                  onNavigate('catalog', 'all');
                }
              }}
              placeholder={t.searchPlaceholder}
              className="flex-1 bg-transparent text-sm text-[#141413] placeholder-[#66635D] focus:outline-none py-1.5"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-xs text-[#66635D] hover:text-[#141413] whitespace-nowrap shrink-0"
              >
                {t.close}
              </button>
            )}
          </form>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#E6E3DD] bg-white">
          <nav className="px-4 sm:px-6 py-4 flex flex-col divide-y divide-[#F0EDE7]" aria-label="Mobile navigation">
            <button
              type="button"
              onClick={() => handleNav('home', 'all')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.home}
            </button>
            <button
              type="button"
              onClick={() => handleNav('catalog', 'women')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.women}
            </button>
            <button
              type="button"
              onClick={() => handleNav('catalog', 'baby')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.baby}
            </button>
            <button
              type="button"
              onClick={() => handleNav('catalog', 'wishlist')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.wishlist}
            </button>
            <button
              type="button"
              onClick={() => handleNav('tracking')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.trackOrder}
            </button>
            <button
              type="button"
              onClick={() => handleNav('account')}
              className="py-3.5 text-left text-sm font-medium text-[#141413]"
            >
              {t.account}
            </button>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="py-3.5 text-left text-sm font-medium text-[#66635D]"
            >
              {t.admin}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
