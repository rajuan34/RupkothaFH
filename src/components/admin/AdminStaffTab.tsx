import React, { useState } from 'react';
import { Check, Edit3, LogOut, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { AdminPermission, StaffRole, StaffUserPublic } from '../../types';

interface AdminStaffTabProps {
  staffUsers: StaffUserPublic[];
  onSaveStaff: (
    staff: Partial<StaffUserPublic> & { id: string; username: string; role: StaffRole; password?: string }
  ) => Promise<void>;
  onRevokeStaff: (id: string) => Promise<void>;
  onDeleteStaff: (id: string) => Promise<void>;
  onShowToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

const PERMISSION_LABELS: { key: AdminPermission; label: string }[] = [
  { key: 'dashboard.view', label: 'Dashboard Overview' },
  { key: 'orders.manage', label: 'Manage Orders' },
  { key: 'orders.delete', label: 'Delete Orders' },
  { key: 'customers.view', label: 'Customer History' },
  { key: 'abandoned.manage', label: 'Abandoned Checkouts' },
  { key: 'products.manage', label: 'Products CRUD' },
  { key: 'inventory.manage', label: 'Adjust Inventory' },
  { key: 'categories.manage', label: 'Categories' },
  { key: 'banners.manage', label: 'Homepage Banners' },
  { key: 'coupons.manage', label: 'Coupons' },
  { key: 'couriers.manage', label: 'Courier Dispatch' },
  { key: 'finance.view', label: 'View Profit & Loss' },
  { key: 'finance.manage', label: 'Edit Expenses / Income' },
  { key: 'analytics.view', label: 'Search Analytics' },
  { key: 'cms.manage', label: 'Website CMS' },
  { key: 'redirects.manage', label: 'URL Redirects' },
  { key: 'settings.manage', label: 'Store Settings' },
  { key: 'integrations.manage', label: 'Analytics & Integrations' },
  { key: 'staff.manage', label: 'Manage Staff & Roles' },
];

const ROLE_PRESETS: Record<StaffRole, AdminPermission[]> = {
  super_admin: PERMISSION_LABELS.map((p) => p.key),
  admin: [
    'dashboard.view',
    'orders.manage',
    'customers.view',
    'abandoned.manage',
    'products.manage',
    'inventory.manage',
    'categories.manage',
    'banners.manage',
    'coupons.manage',
    'couriers.manage',
    'analytics.view',
    'cms.manage',
    'redirects.manage',
  ],
  moderator: ['dashboard.view', 'orders.manage', 'customers.view', 'abandoned.manage'],
};

interface EditingStaff {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: StaffRole;
  permissions: AdminPermission[];
  active: boolean;
  password: string;
  isNew: boolean;
}

export function AdminStaffTab({
  staffUsers,
  onSaveStaff,
  onRevokeStaff,
  onDeleteStaff,
  onShowToast,
}: AdminStaffTabProps) {
  const [editing, setEditing] = useState<EditingStaff | null>(null);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing({
      id: `stf-${Date.now()}`,
      username: '',
      displayName: '',
      email: '',
      role: 'moderator',
      permissions: [...ROLE_PRESETS.moderator],
      active: true,
      password: '',
      isNew: true,
    });
  };

  const openEdit = (s: StaffUserPublic) => {
    setEditing({
      id: s.id,
      username: s.username,
      displayName: s.displayName,
      email: s.email || '',
      role: s.role,
      permissions: [...s.permissions],
      active: s.active,
      password: '',
      isNew: false,
    });
  };

  const togglePermission = (perm: AdminPermission) => {
    if (!editing || editing.role === 'super_admin') return;
    const has = editing.permissions.includes(perm);
    setEditing({
      ...editing,
      permissions: has
        ? editing.permissions.filter((p) => p !== perm)
        : [...editing.permissions, perm],
    });
  };

  const handleSave = async () => {
    if (!editing) return;
    const username = editing.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      onShowToast('error', 'Username must be 3–40 chars (letters, numbers, ., _, -).');
      return;
    }
    if (editing.isNew && editing.password.length < 8) {
      onShowToast('error', 'New staff password must be at least 8 characters.');
      return;
    }
    if (!editing.isNew && editing.password.length > 0 && editing.password.length < 8) {
      onShowToast('error', 'Updated password must be at least 8 characters.');
      return;
    }
    setSaving(true);
    try {
      await onSaveStaff({
        id: editing.id,
        username,
        displayName: editing.displayName.trim() || username,
        email: editing.email.trim() || undefined,
        role: editing.role,
        permissions: editing.role === 'super_admin' ? ROLE_PRESETS.super_admin : editing.permissions,
        active: editing.active,
        password: editing.password || undefined,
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
          <ShieldCheck className="w-4 h-4 text-[#141413]" />
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Staff &amp; Role Access (RBAC)</h2>
            <p className="text-xs text-[#66635D]">
              Permissions are enforced on the server. Revoking sessions logs a staff member out immediately.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="h-9 px-4 bg-[#141413] text-white text-xs font-medium flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Staff Account
        </button>
      </div>

      <div className="bg-white border border-[#E6E3DD] overflow-x-auto">
        {staffUsers.length === 0 ? (
          <p className="p-8 text-sm text-[#66635D]">
            No additional staff accounts yet. Your primary Super Admin account from environment variables always retains full access.
          </p>
        ) : (
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6E3DD] bg-[#FAFAF8] text-[#66635D]">
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Permissions</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last Login</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {staffUsers.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAFAF8]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#141413]">{s.displayName}</p>
                    <p className="font-mono text-[#66635D]">{s.username}</p>
                  </td>
                  <td className="px-4 py-3 uppercase font-mono">{s.role.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-[#66635D]">
                    {s.role === 'super_admin' ? 'All permissions' : `${s.permissions.length} assigned`}
                  </td>
                  <td className="px-4 py-3">
                    <span className={s.active ? 'text-[#2D6247] font-medium' : 'text-[#7C1D28] font-medium'}>
                      {s.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#66635D]">
                    {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="p-1.5 text-[#66635D] hover:text-[#141413]"
                      title="Edit staff"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRevokeStaff(s.id)}
                      className="p-1.5 text-[#66635D] hover:text-[#9A5B13]"
                      title="Revoke active sessions"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteStaff(s.id)}
                      className="p-1.5 text-[#66635D] hover:text-[#7C1D28]"
                      title="Delete staff"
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
          <div className="bg-white border border-[#E6E3DD] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-[#E6E3DD] flex items-center justify-between">
              <h3 className="font-serif text-lg">
                {editing.isNew ? 'Create Staff Account' : `Edit Staff: ${editing.username}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Username *</label>
                  <input
                    value={editing.username}
                    onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD] font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Display Name</label>
                  <input
                    value={editing.displayName}
                    onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Email (optional)</label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">
                    {editing.isNew ? 'Password (min 8 chars) *' : 'New Password (leave blank to keep)'}
                  </label>
                  <input
                    type="password"
                    value={editing.password}
                    onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#66635D] mb-1">Role Preset</label>
                  <select
                    value={editing.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as StaffRole;
                      setEditing({
                        ...editing,
                        role: nextRole,
                        permissions: [...ROLE_PRESETS[nextRole]],
                      });
                    }}
                    className="w-full h-10 px-3 border border-[#E6E3DD]"
                  >
                    <option value="moderator">Moderator (Orders &amp; Follow-up)</option>
                    <option value="admin">Admin (Catalog, CMS, Couriers)</option>
                    <option value="super_admin">Super Admin (Full Access)</option>
                  </select>
                </div>
                <label className="inline-flex items-center gap-2 text-xs self-end pb-2.5">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                    className="accent-[#141413]"
                  />
                  Account active (can sign in)
                </label>
              </div>

              <div>
                <p className="text-xs font-medium text-[#141413] mb-2">Granular Permissions</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-[#FAFAF8] border border-[#E6E3DD]">
                  {PERMISSION_LABELS.map((p) => {
                    const checked =
                      editing.role === 'super_admin' || editing.permissions.includes(p.key);
                    return (
                      <label key={p.key} className="inline-flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={editing.role === 'super_admin'}
                          onChange={() => togglePermission(p.key)}
                          className="accent-[#141413]"
                        />
                        {p.label}
                      </label>
                    );
                  })}
                </div>
              </div>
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
                {saving ? 'Saving...' : 'Save Staff Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
