import React, { useState } from 'react';
import { ArrowRightLeft, Check, Edit3, Plus, Trash2, X } from 'lucide-react';
import { UrlRedirect } from '../../types';

interface AdminRedirectsTabProps {
  redirects: UrlRedirect[];
  onSaveRedirect: (redirect: UrlRedirect) => Promise<void>;
  onDeleteRedirect: (id: string) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EMPTY_REDIRECT = (): UrlRedirect => ({
  id: `rdr-${Date.now()}`,
  sourcePath: '/old-page',
  destinationUrl: '/shop',
  statusCode: 301,
  active: true,
  hitCount: 0,
});

export function AdminRedirectsTab({
  redirects,
  onSaveRedirect,
  onDeleteRedirect,
  onShowToast,
}: AdminRedirectsTabProps) {
  const [editing, setEditing] = useState<UrlRedirect | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!editing) return;
    const src = editing.sourcePath.trim();
    const dest = editing.destinationUrl.trim();
    if (!src || !dest) {
      onShowToast('error', 'Source path and destination URL are required.');
      return;
    }
    const normSrc = src.startsWith('/') ? src : `/${src}`;
    if (normSrc.replace(/\/+$/, '') === dest.replace(/\/+$/, '')) {
      onShowToast('error', 'Source and destination cannot match (redirect loop).');
      return;
    }
    setSaving(true);
    try {
      await onSaveRedirect({ ...editing, sourcePath: normSrc, destinationUrl: dest });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E6E3DD] px-5 py-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">URL Redirects (SEO)</h2>
            <p className="text-xs text-[#66635D]">
              Redirect moved product or campaign URLs with loop detection and live hit counters.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditing(EMPTY_REDIRECT())}
          className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Redirect
        </button>
      </div>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {redirects.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">No redirects configured yet.</p>
        ) : (
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                <th className="px-4 py-3 font-medium">Source Path</th>
                <th className="px-4 py-3 font-medium">Destination</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium text-right">Hits</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {redirects.map((r) => (
                <tr key={r.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3 font-mono font-medium">{r.sourcePath}</td>
                  <td className="px-4 py-3 font-mono text-[#66635D]">{r.destinationUrl}</td>
                  <td className="px-4 py-3 font-mono">{r.statusCode}</td>
                  <td className="px-4 py-3 text-right">{r.hitCount}</td>
                  <td className="px-4 py-3">
                    <span className={r.active ? 'text-[#2D6247] font-medium' : 'text-[#66635D]'}>
                      {r.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditing({ ...r })}
                      className="p-1.5 text-[#66635D] hover:text-[#141413]"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRedirect(r.id)}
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
          <div className="bg-white border border-[#E6E3DD] w-full max-w-md">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {redirects.some((r) => r.id === editing.id) ? 'Edit Redirect' : 'New Redirect'}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Source Path</label>
                <input
                  value={editing.sourcePath}
                  onChange={(e) => setEditing({ ...editing, sourcePath: e.target.value })}
                  placeholder="/old-dress"
                  className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Destination URL / Path</label>
                <input
                  value={editing.destinationUrl}
                  onChange={(e) => setEditing({ ...editing, destinationUrl: e.target.value })}
                  placeholder="/product/new-dress"
                  className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#66635D] mb-1">Redirect Type</label>
                <select
                  value={editing.statusCode}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      statusCode: Number(e.target.value) === 302 ? 302 : 301,
                    })
                  }
                  className="w-full h-10 px-3 border border-[#E6E3DD]"
                >
                  <option value={301}>301 — Permanent</option>
                  <option value={302}>302 — Temporary</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="accent-[#141413]"
                />
                Active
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
                Save Redirect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
