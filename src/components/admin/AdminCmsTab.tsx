import React, { useEffect, useState } from 'react';
import { Check, FileText, Info } from 'lucide-react';
import { WebsiteSettings } from '../../types';
import { SafeImage } from '../SafeImage';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminCmsTabProps {
  settings: WebsiteSettings;
  activeBannerCount?: number;
  authToken?: string;
  onSessionExpired?: () => void;
  onShowToast?: (type: 'success' | 'error' | 'info', text: string) => void;
  onSaveCms: (next: WebsiteSettings) => Promise<void>;
}

export function AdminCmsTab({
  settings,
  activeBannerCount = 0,
  authToken,
  onSessionExpired,
  onShowToast,
  onSaveCms,
}: AdminCmsTabProps) {
  const [draft, setDraft] = useState<WebsiteSettings>(settings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDraft(settings);
    }
  }, [settings, dirty]);

  const updateField = <K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveCms(draft);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">
              Website CMS{' '}
              {dirty && (
                <span className="ml-2 text-[11px] font-normal text-[#7C1D28]">
                  Unsaved changes
                </span>
              )}
            </h2>
            <p className="text-xs text-[#66635D]">
              Edit homepage hero, promo bar, footer tagline, and public policy pages in English and Bangla. Changes publish live to the storefront.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="h-9 px-5 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
        >
          <Check className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save CMS Content'}
        </button>
      </div>

      {/* Brand Identity */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-3 text-sm">
        <h3 className="text-sm font-semibold">Brand Identity</h3>
        <div className="max-w-md">
          <label className="block text-xs text-[#66635D] mb-1">Store Name</label>
          <input
            value={draft.storeName || 'Rupkotha'}
            onChange={(e) => updateField('storeName', e.target.value)}
            placeholder="Rupkotha"
            className="w-full h-10 px-3 border border-[#E6E3DD]"
          />
          <p className="text-[11px] text-[#66635D] mt-1">
            Shown in the header, footer, invoices, and shipping labels. Save CMS Content to publish live.
          </p>
        </div>
      </div>

      {/* Promo Bar */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Announcement / Promo Bar (Top of every page)</h3>
          <label className="inline-flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={Boolean(draft.promoBarEnabled)}
              onChange={(e) => updateField('promoBarEnabled', e.target.checked)}
              className="accent-[#141413]"
            />
            Show on storefront
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Promo Text (EN)</label>
            <input
              value={draft.promoBarText || ''}
              onChange={(e) => updateField('promoBarText', e.target.value)}
              placeholder="Free delivery on orders above ৳3,500"
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Promo Text (BN)</label>
            <input
              value={draft.promoBarTextBn || ''}
              onChange={(e) => updateField('promoBarTextBn', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
        </div>
      </div>

      {/* Hero Section */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-4 text-sm">
        <h3 className="text-sm font-semibold">Homepage Hero</h3>
        {activeBannerCount > 0 && (
          <div className="flex items-start gap-2.5 p-3 bg-[#FAFAF8] border border-[#E6E3DD] text-xs text-[#66635D]">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#7C1D28]" />
            <span>
              You currently have <strong>{activeBannerCount}</strong> active banner(s) in the{' '}
              <strong>Banners</strong> tab, which override this default hero on the homepage. Disable or delete those banners to display this CMS hero instead.
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Hero Title (EN)</label>
            <input
              value={draft.heroTitle}
              onChange={(e) => updateField('heroTitle', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Hero Title (BN)</label>
            <input
              value={draft.heroTitleBn || ''}
              onChange={(e) => updateField('heroTitleBn', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Hero Subtitle (EN)</label>
            <input
              value={draft.heroSubtitle}
              onChange={(e) => updateField('heroSubtitle', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Hero Subtitle (BN)</label>
            <input
              value={draft.heroSubtitleBn || ''}
              onChange={(e) => updateField('heroSubtitleBn', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Hero Image URL</label>
            <div className="flex gap-2">
              <input
                value={draft.heroImage}
                onChange={(e) => updateField('heroImage', e.target.value)}
                placeholder="Upload image or paste URL"
                className="flex-1 min-w-0 h-10 px-3 border border-[#E6E3DD] text-xs"
              />
              <ImageUploadButton
                folder="cms"
                authToken={authToken}
                label="Upload"
                onSessionExpired={onSessionExpired}
                onUploaded={(url) => {
                  updateField('heroImage', url);
                  onShowToast?.('success', 'Hero image uploaded. Click Save CMS Content to publish.');
                }}
                onError={(msg) => onShowToast?.('error', msg)}
              />
            </div>
          </div>
          {draft.heroImage && (
            <div className="relative h-36 bg-[#141413] border border-[#E6E3DD] overflow-hidden">
              <SafeImage
                src={draft.heroImage}
                alt={draft.heroTitle || 'Hero preview'}
                className="w-full h-full object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-4 text-white">
                <p className="font-serif text-lg leading-tight">{draft.heroTitle}</p>
                <p className="text-xs opacity-90 line-clamp-1">{draft.heroSubtitle}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CMS Pages */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-5 text-sm">
        <h3 className="text-sm font-semibold">Store Pages &amp; Policies</h3>

        {(
          [
            { label: 'About Us (Homepage Story & /about)', en: 'aboutUs', bn: 'aboutUsBn' },
            { label: 'Contact Information (/contact)', en: 'contactInfo', bn: 'contactInfoBn' },
            { label: 'Delivery Policy (Homepage Strip, Footer & /delivery-policy)', en: 'deliveryInfo', bn: 'deliveryInfoBn' },
            { label: 'Return & Exchange Policy (Homepage Story & /return-policy)', en: 'returnPolicy', bn: 'returnPolicyBn' },
            { label: 'Privacy Policy (/privacy-policy)', en: 'privacyPolicy', bn: 'privacyPolicyBn' },
            { label: 'Terms & Conditions (/terms)', en: 'termsConditions', bn: 'termsConditionsBn' },
            { label: 'Footer Tagline (Site Footer)', en: 'footerTagline', bn: 'footerTaglineBn' },
          ] as { label: string; en: keyof WebsiteSettings; bn: keyof WebsiteSettings }[]
        ).map((field) => (
          <div key={field.en} className="space-y-2 border-t border-[#F0EDE7] pt-4 first:border-0 first:pt-0">
            <p className="text-xs font-semibold text-[#141413]">{field.label}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <textarea
                rows={field.en === 'footerTagline' ? 2 : 3}
                placeholder="English content"
                value={(draft[field.en] as string) || ''}
                onChange={(e) => updateField(field.en, e.target.value)}
                className="w-full p-3 border border-[#E6E3DD] text-xs"
              />
              <textarea
                rows={field.en === 'footerTagline' ? 2 : 3}
                placeholder="বাংলা কন্টেন্ট"
                value={(draft[field.bn] as string) || ''}
                onChange={(e) => updateField(field.bn, e.target.value)}
                className="w-full p-3 border border-[#E6E3DD] text-xs"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
