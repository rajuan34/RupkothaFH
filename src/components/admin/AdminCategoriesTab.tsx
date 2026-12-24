import React, { useMemo, useState } from 'react';
import { Check, Edit3, FolderTree, Plus, RotateCcw, Tag, Trash2, X } from 'lucide-react';
import { ManagedCategory, Product } from '../../types';
import {
  isSubcategoryRow,
  makeSubcategoryId,
  ParentCategoryKey,
  ResolvedSubcategory,
  resolveSubcategories,
  toSubcategoryCategoryRow,
} from '../../utils/subcategories';
import { ImageUploadButton } from './ImageUploadButton';

interface AdminCategoriesTabProps {
  categories: ManagedCategory[];
  products?: Product[];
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

interface SubcategoryDraft {
  originalId?: string;
  isDefault: boolean;
  parent: ParentCategoryKey;
  name: string;
  nameBn: string;
  displayOrder: number;
}

export function AdminCategoriesTab({
  categories,
  products = [],
  authToken,
  onSessionExpired,
  onSaveCategory,
  onDeleteCategory,
  onShowToast,
}: AdminCategoriesTabProps) {
  const [editing, setEditing] = useState<ManagedCategory | null>(null);
  const [saving, setSaving] = useState(false);

  // Subcategory management state
  const [subFilter, setSubFilter] = useState<'all' | ParentCategoryKey>('all');
  const [editingSub, setEditingSub] = useState<SubcategoryDraft | null>(null);
  const [savingSub, setSavingSub] = useState(false);
  const [confirmDeleteSub, setConfirmDeleteSub] = useState<{
    sub: ResolvedSubcategory;
    productCount: number;
  } | null>(null);
  const [deletingSubId, setDeletingSubId] = useState<string | null>(null);

  const topLevelCategories = useMemo(
    () => categories.filter((c) => !isSubcategoryRow(c)),
    [categories]
  );

  const { active: activeSubcategories, hiddenDefaults } = useMemo(
    () => resolveSubcategories(categories),
    [categories]
  );

  const productCountBySub = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      const key = `${p.category}:${p.subcategory.trim().toLowerCase()}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [products]);

  const filteredSubcategories = useMemo(
    () =>
      subFilter === 'all'
        ? activeSubcategories
        : activeSubcategories.filter((s) => s.parent === subFilter),
    [activeSubcategories, subFilter]
  );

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

  const handleSaveSubcategory = async () => {
    if (!editingSub) return;
    const cleanName = editingSub.name.trim();
    if (!cleanName) {
      onShowToast('error', 'Subcategory name is required.');
      return;
    }
    const duplicate = activeSubcategories.some(
      (s) =>
        s.parent === editingSub.parent &&
        s.name.toLowerCase() === cleanName.toLowerCase() &&
        s.id !== editingSub.originalId
    );
    if (duplicate) {
      onShowToast('error', `"${cleanName}" already exists under ${editingSub.parent}.`);
      return;
    }

    const row = toSubcategoryCategoryRow({
      id: editingSub.originalId || makeSubcategoryId(editingSub.parent, cleanName),
      parent: editingSub.parent,
      name: cleanName,
      nameBn: editingSub.nameBn,
      displayOrder: Number.isFinite(editingSub.displayOrder) ? editingSub.displayOrder : 10,
      enabled: true,
    });

    setSavingSub(true);
    try {
      await onSaveCategory(row);
      setEditingSub(null);
    } finally {
      setSavingSub(false);
    }
  };

  const executeDeleteSubcategory = async (sub: ResolvedSubcategory) => {
    setDeletingSubId(sub.id);
    try {
      if (sub.isDefault) {
        await onSaveCategory(
          toSubcategoryCategoryRow({
            id: sub.id,
            parent: sub.parent,
            name: sub.name,
            nameBn: sub.nameBn,
            displayOrder: sub.displayOrder,
            enabled: false,
          })
        );
      } else {
        await onDeleteCategory(sub.id);
      }
      setConfirmDeleteSub(null);
    } finally {
      setDeletingSubId(null);
    }
  };

  const handleRestoreSubcategory = async (sub: ResolvedSubcategory) => {
    setDeletingSubId(sub.id);
    try {
      await onSaveCategory(
        toSubcategoryCategoryRow({
          id: sub.id,
          parent: sub.parent,
          name: sub.name,
          nameBn: sub.nameBn,
          displayOrder: sub.displayOrder,
          enabled: true,
        })
      );
    } finally {
      setDeletingSubId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Product Subcategories */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#141413]" />
            <div>
              <h2 className="text-sm font-semibold text-[#141413]">Product Subcategories</h2>
              <p className="text-xs text-[#66635D]">
                Add or delete subcategories for Women and Baby products. Updates appear immediately in the product editor and storefront filters.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditingSub({
                isDefault: false,
                parent: subFilter === 'baby' ? 'baby' : 'women',
                name: '',
                nameBn: '',
                displayOrder: activeSubcategories.length + 1,
              })
            }
            className="h-9 px-4 bg-[#141413] text-white text-xs font-medium hover:bg-[#2A2A28] flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Subcategory
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `All (${activeSubcategories.length})`],
              [
                'women',
                `Women (${activeSubcategories.filter((s) => s.parent === 'women').length})`,
              ],
              [
                'baby',
                `Baby (${activeSubcategories.filter((s) => s.parent === 'baby').length})`,
              ],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubFilter(key)}
              className={`h-8 px-3.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                subFilter === key
                  ? 'bg-[#141413] text-white border-[#141413]'
                  : 'bg-white text-[#66635D] border-[#E6E3DD] hover:border-[#141413] hover:text-[#141413]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
          {filteredSubcategories.length === 0 ? (
            <p className="p-8 text-sm text-[#66635D]">
              No subcategories found for this filter. Click &ldquo;Add Subcategory&rdquo; to create one.
            </p>
          ) : (
            <table className="w-full text-left text-sm border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-xs text-[#66635D]">
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Subcategory</th>
                  <th className="px-4 py-3 font-medium">Parent Category</th>
                  <th className="px-4 py-3 font-medium">Products</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {filteredSubcategories.map((sub) => {
                  const count =
                    productCountBySub.get(`${sub.parent}:${sub.name.toLowerCase()}`) || 0;
                  return (
                    <tr key={sub.id} className="hover:bg-[#FAFAF8]">
                      <td className="px-4 py-3 font-mono text-xs text-[#66635D]">
                        {sub.displayOrder}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#141413]">{sub.name}</p>
                        {sub.nameBn && (
                          <p className="text-xs text-[#66635D]">{sub.nameBn}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-[#141413]">
                        {sub.parent}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#66635D]">
                        {count} {count === 1 ? 'product' : 'products'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#66635D]">
                        {sub.isDefault ? 'Default' : 'Custom'}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingSub({
                              originalId: sub.id,
                              isDefault: sub.isDefault,
                              parent: sub.parent,
                              name: sub.name,
                              nameBn: sub.nameBn || '',
                              displayOrder: sub.displayOrder,
                            })
                          }
                          title="Edit subcategory"
                          className="p-1.5 text-[#66635D] hover:text-[#141413]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingSubId === sub.id}
                          onClick={() => setConfirmDeleteSub({ sub, productCount: count })}
                          title="Delete subcategory"
                          className="p-1.5 text-[#66635D] hover:text-[#7C1D28] disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {hiddenDefaults.length > 0 && (
          <div className="bg-[#FAFAF8] border border-[#E6E3DD] px-5 py-4 space-y-2.5">
            <p className="text-xs font-medium text-[#66635D]">
              Hidden Default Subcategories ({hiddenDefaults.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {hiddenDefaults.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  disabled={deletingSubId === sub.id}
                  onClick={() => void handleRestoreSubcategory(sub)}
                  className="h-8 px-3 bg-white border border-[#E6E3DD] text-xs text-[#141413] hover:border-[#141413] inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restore {sub.name} ({sub.parent})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Top-Level Storefront Categories */}
      <div className="space-y-4">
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
              setEditing({ ...EMPTY_CATEGORY(), displayOrder: topLevelCategories.length + 1 })
            }
            className="h-9 px-4 border border-[#141413] text-[#141413] bg-white text-xs font-medium hover:bg-[#141413] hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Category
          </button>
        </div>

        <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
          {topLevelCategories.length === 0 ? (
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
                {[...topLevelCategories]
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
      </div>

      {/* Add / Edit Subcategory Modal */}
      {editingSub && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg text-[#141413]">
                {editingSub.originalId ? 'Edit Subcategory' : 'Add Subcategory'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="text-[#66635D] hover:text-[#141413]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Parent Category</label>
                <select
                  value={editingSub.parent}
                  disabled={Boolean(editingSub.originalId)}
                  onChange={(e) =>
                    setEditingSub({
                      ...editingSub,
                      parent: e.target.value as ParentCategoryKey,
                    })
                  }
                  className="w-full h-10 px-3 border border-[#E6E3DD] bg-white disabled:bg-[#F4F2EE] disabled:text-[#66635D]"
                >
                  <option value="women">Women</option>
                  <option value="baby">Baby</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Subcategory Name (EN) *</label>
                <input
                  value={editingSub.name}
                  onChange={(e) => setEditingSub({ ...editingSub, name: e.target.value })}
                  placeholder="e.g. Bridal Sarees, Winter Wear"
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Name (BN)</label>
                  <input
                    value={editingSub.nameBn}
                    onChange={(e) => setEditingSub({ ...editingSub, nameBn: e.target.value })}
                    placeholder="বাংলা নাম (ঐচ্ছিক)"
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Display Order</label>
                  <input
                    type="number"
                    value={editingSub.displayOrder}
                    onChange={(e) =>
                      setEditingSub({
                        ...editingSub,
                        displayOrder: Number(e.target.value),
                      })
                    }
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 bg-[#FAFAF8] border-t border-[#E6E3DD] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSub(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingSub}
                onClick={() => void handleSaveSubcategory()}
                className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                {savingSub ? 'Saving...' : 'Save Subcategory'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Subcategory Confirmation Modal */}
      {confirmDeleteSub && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md p-6 space-y-4">
            <h3 className="font-serif text-lg text-[#141413]">
              Delete Subcategory &ldquo;{confirmDeleteSub.sub.name}&rdquo;?
            </h3>
            <p className="text-sm text-[#66635D] leading-relaxed">
              {confirmDeleteSub.productCount > 0 ? (
                <>
                  <strong>
                    {confirmDeleteSub.productCount}{' '}
                    {confirmDeleteSub.productCount === 1 ? 'product is' : 'products are'}
                  </strong>{' '}
                  currently assigned to this subcategory. Removing it hides it from filters and the
                  dropdown for new products, while existing products keep their current label until
                  you edit them.
                </>
              ) : (
                <>
                  This will remove <strong>{confirmDeleteSub.sub.name}</strong> from{' '}
                  <span className="capitalize">{confirmDeleteSub.sub.parent}</span> subcategories
                  across the admin panel and storefront.
                </>
              )}
              {confirmDeleteSub.sub.isDefault && (
                <> You can restore default subcategories anytime below the list.</>
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSub(null)}
                className="h-9 px-4 border border-[#E6E3DD] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingSubId === confirmDeleteSub.sub.id}
                onClick={() => void executeDeleteSubcategory(confirmDeleteSub.sub)}
                className="h-9 px-4 bg-[#7C1D28] text-white text-xs font-medium disabled:opacity-50"
              >
                {deletingSubId === confirmDeleteSub.sub.id ? 'Deleting...' : 'Delete Subcategory'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Category Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6E3DD] w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {topLevelCategories.some((c) => c.id === editing.id)
                  ? 'Edit Category'
                  : 'New Category'}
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
