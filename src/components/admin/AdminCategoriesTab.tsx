import React, { useState } from 'react';
import { Check, Edit3, FolderTree, Plus, Trash2, X } from 'lucide-react';
import { ManagedCategory } from '../../types';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminCategoriesTabProps {
  categories: ManagedCategory[];
  authToken?: string;
  onSessionExpired?: () => void;
  onSaveCategory: (category: ManagedCategory) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EMPTY_CATEGORY = (): ManagedCategory => ({
  id: `cat-${Date.now()}`,
  name: '',
  nameBn: '',
  slug: '',
  imageUrl: '',
  bannerUrl: '',
  description: '',
  descriptionBn: '',
  displayOrder: 0,
  enabled: true,
});

export function AdminCategoriesTab({
  categories,
  authToken,
  onSessionExpired,
  onSaveCategory,
  onDeleteCategory,
  onShowToast,
}: AdminCategoriesTabProps) {
  const [editing, setEditing] = useState<ManagedCategory | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editing) return;
    if (!editing.name.trim()) {
      onShowToast('error', 'Category name is required.');
      return;
    }
    const slug = (editing.slug || editing.name)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    setSaving(true);
    try {
      await onSaveCategory({ ...editing, name: editing.name.trim(), slug });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <FolderTree className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Category Management</h2>
            <p className="text-xs text-[#66635D]">
              Manage storefront categories, display order, images, and visibility.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({ ...EMPTY_CATEGORY(), displayOrder: categories.length + 1 })
          }
          className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Category
        </button>
      </div>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {categories.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">
            No custom categories yet. Default Women &amp; Baby collections remain active on the storefront until you add managed categories.
          </p>
        ) : (
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-xs text-[#66635D]">
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Slug</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {[...categories]
                .sort((a, b) => a.displayOrder - b.displayOrder)
                .map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#FAFAF8]">
                    <td className="px-4 py-3 font-mono text-xs">{cat.displayOrder}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {cat.imageUrl ? (
                          <img
                            src={cat.imageUrl}
                            alt={cat.name}
                            className="w-10 h-10 object-cover bg-[#F4F2EE]"
                          />
                        ) : (
                          <div className="w-10 h-10 bg-[#F4F2EE]" />
                        )}
                        <div>
                          <p className="font-medium text-[#141413]">{cat.name}</p>
                          {cat.nameBn && (
                            <p className="text-xs text-[#66635D]">{cat.nameBn}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#66635D]">{cat.slug}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          cat.enabled ? 'text-[#2D6247]' : 'text-[#66635D]'
                        }`}
                      >
                        {cat.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...cat })}
                        className="p-1.5 text-[#66635D] hover:text-[#141413]"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCategory(cat.id)}
                        className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {categories.some((c) => c.id === editing.id) ? 'Edit Category' : 'New Category'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Name (EN) *</label>
                  <input
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Name (BN)</label>
                  <input
                    value={editing.nameBn || ''}
                    onChange={(e) => setEditing({ ...editing, nameBn: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Slug</label>
                  <input
                    value={editing.slug}
                    onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                    placeholder="auto-generated"
                    className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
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
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Image URL</label>
                <div className="flex gap-2">
                  <input
                    value={editing.imageUrl || ''}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder="Upload image or paste URL"
                    className="flex-1 min-w-0 h-10 px-3 border border-[#E6E3DD] text-xs"
                  />
                  <ImageUploadButton
                    folder="categories"
                    authToken={authToken}
                    label="Upload"
                    onSessionExpired={onSessionExpired}
                    onUploaded={(url) => {
                      setEditing((prev) => (prev ? { ...prev, imageUrl: url } : prev));
                      onShowToast('success', 'Category image uploaded.');
                    }}
                    onError={(msg) => onShowToast('error', msg)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Banner URL</label>
                <div className="flex gap-2">
                  <input
                    value={editing.bannerUrl || ''}
                    onChange={(e) => setEditing({ ...editing, bannerUrl: e.target.value })}
                    placeholder="Upload banner or paste URL"
                    className="flex-1 min-w-0 h-10 px-3 border border-[#E6E3DD] text-xs"
                  />
                  <ImageUploadButton
                    folder="categories"
                    authToken={authToken}
                    label="Upload"
                    onSessionExpired={onSessionExpired}
                    onUploaded={(url) => {
                      setEditing((prev) => (prev ? { ...prev, bannerUrl: url } : prev));
                      onShowToast('success', 'Category banner uploaded.');
                    }}
                    onError={(msg) => onShowToast('error', msg)}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Description (EN)</label>
                <textarea
                  rows={2}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="w-full p-3 border border-[#E6E3DD]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Description (BN)</label>
                <textarea
                  rows={2}
                  value={editing.descriptionBn || ''}
                  onChange={(e) => setEditing({ ...editing, descriptionBn: e.target.value })}
                  className="w-full p-3 border border-[#E6E3DD]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.enabled}
                  onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                  className="accent-[#141413]"
                />
                Enabled on storefront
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
                {saving ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
