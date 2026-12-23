import React, { useState } from 'react';
import { Check, Edit3, Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';
import { Banner } from '../../types';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminBannersTabProps {
  banners: Banner[];
  authToken?: string;
  onSessionExpired?: () => void;
  onSaveBanner: (banner: Banner) => Promise<void>;
  onDeleteBanner: (id: string) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EMPTY_BANNER = (order: number): Banner => ({
  id: `bnr-${Date.now()}`,
  title: '',
  titleBn: '',
  subtitle: '',
  subtitleBn: '',
  imageUrl: '',
  linkUrl: '/shop',
  ctaLabel: 'Explore Collection',
  ctaLabelBn: 'কালেকশন দেখুন',
  displayOrder: order,
  active: true,
});

export function AdminBannersTab({
  banners,
  authToken,
  onSessionExpired,
  onSaveBanner,
  onDeleteBanner,
  onShowToast,
}: AdminBannersTabProps) {
  const [editing, setEditing] = useState<Banner | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editing) return;
    if (!editing.title.trim()) {
      onShowToast('error', 'Banner title is required.');
      return;
    }
    if (!editing.imageUrl.trim()) {
      onShowToast('error', 'Banner image URL is required.');
      return;
    }
    setSaving(true);
    try {
      await onSaveBanner({
        ...editing,
        title: editing.title.trim(),
        imageUrl: editing.imageUrl.trim(),
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Homepage Banners</h2>
            <p className="text-xs text-[#66635D]">
              Active banners automatically appear on the storefront homepage in display order.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditing(EMPTY_BANNER(banners.length + 1))}
          className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Banner
        </button>
      </div>

      {banners.length === 0 ? (
        <div className="bg-white border border-[#E6E3DD] p-8 text-sm text-[#66635D]">
          No custom banners configured yet. The default editorial homepage hero is shown until you add an active banner.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[...banners]
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((b) => (
              <div key={b.id} className="bg-white border border-[#E6E3DD] overflow-hidden">
                <div className="relative h-44 bg-[#F4F2EE]">
                  <img
                    src={b.imageUrl}
                    alt={b.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex flex-col justify-end p-4 text-white">
                    <p className="text-[11px] font-mono opacity-80">
                      #{b.displayOrder} · {b.active ? 'Active' : 'Inactive'}
                    </p>
                    <p className="font-serif text-lg leading-tight">{b.title}</p>
                    {b.subtitle && <p className="text-xs opacity-85 truncate">{b.subtitle}</p>}
                  </div>
                </div>
                <div className="px-4 py-3 flex items-center justify-between text-xs">
                  <span className="font-mono text-[#66635D] truncate">{b.linkUrl || '/shop'}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...b })}
                      className="p-1.5 text-[#66635D] hover:text-[#141413]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBanner(b.id)}
                      className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {banners.some((b) => b.id === editing.id) ? 'Edit Banner' : 'Add Banner'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-[#66635D] hover:text-[#141413]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              {/* Live preview */}
              <div className="relative h-40 bg-[#141413] overflow-hidden border border-[#E6E3DD]">
                {editing.imageUrl && (
                  <img
                    src={editing.imageUrl}
                    alt="Preview"
                    className="w-full h-full object-cover opacity-80"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col justify-end p-5 text-white">
                  <p className="font-serif text-xl">{editing.title || 'Banner Title Preview'}</p>
                  <p className="text-xs opacity-90">{editing.subtitle || 'Banner subtitle'}</p>
                  <span className="mt-2 inline-block self-start px-3 py-1 bg-white text-[#141413] text-[11px] font-medium">
                    {editing.ctaLabel || 'Explore'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Title (EN) *</label>
                  <input
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Title (BN)</label>
                  <input
                    value={editing.titleBn || ''}
                    onChange={(e) => setEditing({ ...editing, titleBn: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Subtitle (EN)</label>
                  <input
                    value={editing.subtitle || ''}
                    onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Subtitle (BN)</label>
                  <input
                    value={editing.subtitleBn || ''}
                    onChange={(e) => setEditing({ ...editing, subtitleBn: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#66635D] mb-1">Image URL *</label>
                <div className="flex gap-2">
                  <input
                    value={editing.imageUrl}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder="Upload image or paste URL"
                    className="flex-1 min-w-0 h-10 px-3 border border-[#E6E3DD] text-xs"
                  />
                  <ImageUploadButton
                    folder="banners"
                    authToken={authToken}
                    label="Upload"
                    onSessionExpired={onSessionExpired}
                    onUploaded={(url) => {
                      setEditing((prev) => (prev ? { ...prev, imageUrl: url } : prev));
                      onShowToast('success', 'Banner image uploaded.');
                    }}
                    onError={(msg) => onShowToast('error', msg)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Link URL</label>
                  <input
                    value={editing.linkUrl || ''}
                    onChange={(e) => setEditing({ ...editing, linkUrl: e.target.value })}
                    placeholder="/shop"
                    className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">CTA Label (EN)</label>
                  <input
                    value={editing.ctaLabel || ''}
                    onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Display Order</label>
                  <input
                    type="number"
                    value={editing.displayOrder}
                    onChange={(e) =>
                      setEditing({ ...editing, displayOrder: Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#141413]"
                />
                Active (visible on homepage)
              </label>
            </div>
            <div className="px-6 py-4 bg-[#FAFAF8] border-t border-[#E6E3DD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Banner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
