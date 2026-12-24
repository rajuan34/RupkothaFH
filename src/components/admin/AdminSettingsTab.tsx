import React, { useEffect, useState } from 'react';
import { Check, Settings } from 'lucide-react';
import { CourierProvider, WebsiteSettings } from '../../types';
import { SafeImage } from '../SafeImage';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminSettingsTabProps {
  settings: WebsiteSettings;
  authToken?: string;
  onSessionExpired?: () => void;
  onShowToast?: (type: 'success' | 'error' | 'info', text: string) => void;
  onSaveSettings: (next: WebsiteSettings) => Promise<void>;
}

export function AdminSettingsTab({
  settings,
  authToken,
  onSessionExpired,
  onShowToast,
  onSaveSettings,
}: AdminSettingsTabProps) {
  const [draft, setDraft] = useState<WebsiteSettings>(settings);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!dirty) {
      setDraft(settings);
    }
  }, [settings, dirty]);

  const updateDraft = <K extends keyof WebsiteSettings>(key: K, value: WebsiteSettings[K]) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(draft);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">
              Store Settings &amp; Integrations{' '}
              {dirty && (
                <span className="ml-2 text-[11px] font-normal text-[#7C1D28]">
                  Unsaved changes
                </span>
              )}
            </h2>
            <p className="text-xs text-[#66635D]">
              API tokens and secrets stay exclusively in server environment variables. Never pasted here.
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
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {/* Store & Delivery */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-4 text-sm">
        <h3 className="text-sm font-semibold">Store &amp; Delivery Configuration</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Store Name</label>
            <input
              value={draft.storeName || 'Rupkotha'}
              onChange={(e) => updateDraft('storeName', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">
              Merchant Phone (bKash / Nagad)
            </label>
            <input
              value={draft.merchantPhone}
              onChange={(e) => updateDraft('merchantPhone', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
            />
            <p className="text-[11px] text-[#66635D] mt-1 tabular-nums">
              Contact &amp; WhatsApp Business: 01961258862
            </p>
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Order ID Prefix</label>
            <input
              value={draft.orderPrefix || 'RK-'}
              onChange={(e) => updateDraft('orderPrefix', e.target.value.toUpperCase())}
              className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Dhaka Delivery Fee (৳)</label>
            <input
              type="number"
              min="0"
              value={draft.dhakaDeliveryFee}
              onChange={(e) => updateDraft('dhakaDeliveryFee', Number(e.target.value))}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Outside Dhaka Fee (৳)</label>
            <input
              type="number"
              min="0"
              value={draft.outsideDhakaDeliveryFee}
              onChange={(e) => updateDraft('outsideDhakaDeliveryFee', Number(e.target.value))}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Free Delivery Threshold (৳)</label>
            <input
              type="number"
              min="0"
              value={draft.freeDeliveryThreshold}
              onChange={(e) => updateDraft('freeDeliveryThreshold', Number(e.target.value))}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Default Courier</label>
            <select
              value={draft.defaultCourier || ''}
              onChange={(e) => updateDraft('defaultCourier', e.target.value as CourierProvider | '')}
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            >
              <option value="">None</option>
              <option value="steadfast">Steadfast</option>
              <option value="redx">RedX</option>
              <option value="pathao">Pathao</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Logo URL</label>
            <div className="flex gap-2">
              <input
                value={draft.logoUrl || ''}
                onChange={(e) => updateDraft('logoUrl', e.target.value)}
                placeholder="Optional"
                className="flex-1 min-w-0 h-10 px-3 border border-[#E6E3DD] text-xs"
              />
              <ImageUploadButton
                folder="logo"
                authToken={authToken}
                label="Upload"
                onSessionExpired={onSessionExpired}
                onUploaded={(url) => {
                  updateDraft('logoUrl', url);
                  onShowToast?.('success', 'Logo uploaded. Click Save Settings to publish.');
                }}
                onError={(msg) => onShowToast?.('error', msg)}
              />
            </div>
            {draft.logoUrl && (
              <div className="mt-2 flex items-center gap-2">
                <SafeImage
                  src={draft.logoUrl}
                  alt="Store logo preview"
                  className="h-8 w-auto max-w-[120px] object-contain border border-[#E6E3DD] bg-[#FAFAF8] p-1"
                />
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Support Email</label>
            <input
              value={draft.supportEmail || ''}
              onChange={(e) => updateDraft('supportEmail', e.target.value)}
              className="w-full h-10 px-3 border border-[#E6E3DD] text-xs"
            />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Store Address (EN)</label>
            <input
              value={draft.storeAddress || ''}
              onChange={(e) => updateDraft('storeAddress', e.target.value)}
              placeholder="Ma Lokkhi Super Market, Trishal, Mymensingh"
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Store Address (BN)</label>
            <input
              value={draft.storeAddressBn || ''}
              onChange={(e) => updateDraft('storeAddressBn', e.target.value)}
              placeholder="মা লক্ষ্মী সুপার মার্কেট, ত্রিশাল, ময়মনসিংহ"
              className="w-full h-10 px-3 border border-[#E6E3DD]"
            />
          </div>
        </div>
      </div>

      {/* Analytics IDs */}
      <div className="bg-white border border-[#E6E3DD] p-6 space-y-4 text-sm">
        <h3 className="text-sm font-semibold">Analytics &amp; Conversion Tracking</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#66635D] mb-1">
              Google Analytics 4 Measurement ID
            </label>
            <input
              value={draft.ga4MeasurementId || ''}
              onChange={(e) => updateDraft('ga4MeasurementId', e.target.value.trim())}
              placeholder="G-XXXXXXXXXX"
              className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs text-[#66635D] mb-1">Meta (Facebook) Pixel ID</label>
            <input
              value={draft.metaPixelId || ''}
              onChange={(e) => updateDraft('metaPixelId', e.target.value.trim())}
              placeholder="123456789012345"
              className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
            />
          </div>
        </div>
        <p className="text-xs text-[#66635D]">
          Tracks page views, product views, add to cart, checkout start, and duplicate-free purchases automatically once valid IDs are saved.
        </p>
      </div>
    </div>
  );
}
