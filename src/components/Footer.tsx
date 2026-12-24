import React from 'react';
import { AppView, CategoryFilter, CmsPageSlug, Language, WebsiteSettings } from '../types';
import { TranslationSet } from '../utils/translations';
import { STORE_CONTACT_PHONE, STORE_WHATSAPP_NUMBER } from '../data/catalog';
import { getWhatsAppUrl } from '../utils/customerRisk';

interface FooterProps {
  lang: Language;
  t: TranslationSet;
  settings: WebsiteSettings;
  onNavigate: (view: AppView, category?: CategoryFilter) => void;
  onOpenPage?: (slug: CmsPageSlug) => void;
}

export function Footer({ lang, t, settings, onNavigate, onOpenPage }: FooterProps) {
  const aboutText =
    lang === 'bn'
      ? settings.footerTaglineBn || settings.aboutUsBn || settings.footerTagline || settings.aboutUs
      : settings.footerTagline || settings.aboutUs;
  const deliveryText =
    lang === 'bn' ? settings.deliveryInfoBn || settings.deliveryInfo : settings.deliveryInfo;

  const brandName = settings.storeName?.trim() || t.brandFull;
  const storeAddress =
    lang === 'bn'
      ? settings.storeAddressBn?.trim() ||
        settings.storeAddress?.trim() ||
        'মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহ, বাংলাদেশ'
      : settings.storeAddress?.trim() ||
        'Ma Lokkhi Super Market, Trishal, Mymensingh, Bangladesh';
  const contactPhone = STORE_CONTACT_PHONE;
  const whatsappUrl = getWhatsAppUrl(STORE_WHATSAPP_NUMBER);

  return (
    <footer className="bg-[#141413] text-[#F4F2EE] border-t border-[#2A2927] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-16 lg:py-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          <div className="space-y-4">
            <h2 className="font-serif text-2xl font-normal text-white tracking-tight">
              {brandName}
            </h2>
            <p className="text-sm text-[#B8B4AC] leading-relaxed max-w-xs">{aboutText}</p>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#B8B4AC]">
              {lang === 'bn' ? 'দোকান' : 'Shop'}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E6E3DD]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'women')}
                  className="hover:text-white transition-colors"
                >
                  {t.women}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'baby')}
                  className="hover:text-white transition-colors"
                >
                  {t.baby}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog', 'wishlist')}
                  className="hover:text-white transition-colors"
                >
                  {t.wishlist}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('tracking')}
                  className="hover:text-white transition-colors"
                >
                  {t.trackOrder}
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#B8B4AC]">
              {lang === 'bn' ? 'যোগাযোগ' : 'Contact'}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#E6E3DD]">
              <li>{storeAddress}</li>
              <li className="tabular-nums">
                <a href={`tel:+88${contactPhone}`} className="hover:text-white transition-colors">
                  {contactPhone}
                </a>
              </li>
              <li className="tabular-nums">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white transition-colors"
                >
                  WhatsApp: {STORE_WHATSAPP_NUMBER}
                </a>
              </li>
              <li className="text-[#B8B4AC] space-y-1">
                <div>
                  {lang === 'bn'
                    ? 'শনি–বৃহস্পতি: সকাল ১০:০০ – রাত ৯:৩০'
                    : 'Sat–Thu, 10 AM – 9:30 PM'}
                </div>
                <div>
                  {lang === 'bn'
                    ? 'শুক্রবার: দুপুর ৩:৩০ – রাত ৯:৩০'
                    : 'Friday: 3:30 PM – 9:30 PM'}
                </div>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#B8B4AC]">
              {lang === 'bn' ? 'ডেলিভারি ও পেমেন্ট' : 'Delivery & Payment'}
            </h3>
            <p className="text-sm text-[#B8B4AC] leading-relaxed">{deliveryText}</p>
            <p className="text-xs text-[#E6E3DD] tracking-wide">
              Cash on Delivery · bKash · Nagad · Bangla QR
            </p>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-[#2A2927] flex flex-col gap-4 text-xs text-[#A39F97]">
          {onOpenPage && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <button type="button" onClick={() => onOpenPage('about')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'আমাদের সম্পর্কে' : 'About Us'}
              </button>
              <button type="button" onClick={() => onOpenPage('contact')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'যোগাযোগ' : 'Contact'}
              </button>
              <button type="button" onClick={() => onOpenPage('delivery-policy')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'ডেলিভারি নীতিমালা' : 'Delivery Policy'}
              </button>
              <button type="button" onClick={() => onOpenPage('return-policy')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'রিটার্ন নীতিমালা' : 'Return Policy'}
              </button>
              <button type="button" onClick={() => onOpenPage('privacy-policy')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'গোপনীয়তা নীতিমালা' : 'Privacy Policy'}
              </button>
              <button type="button" onClick={() => onOpenPage('terms')} className="hover:text-white transition-colors">
                {lang === 'bn' ? 'শর্তাবলী' : 'Terms'}
              </button>
            </div>
          )}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <p>© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="hover:text-white transition-colors"
              >
                {t.account}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="hover:text-white transition-colors"
              >
                {t.admin}
              </button>
              <a
                href="https://www.facebook.com/share/1G6nv9WQfN/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Facebook
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
