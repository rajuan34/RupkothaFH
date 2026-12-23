export type StaffRole = 'super_admin' | 'admin' | 'moderator';

export type AdminPermission =
  | 'dashboard.view'
  | 'orders.manage'
  | 'orders.delete'
  | 'customers.view'
  | 'abandoned.manage'
  | 'products.manage'
  | 'inventory.manage'
  | 'categories.manage'
  | 'banners.manage'
  | 'coupons.manage'
  | 'couriers.manage'
  | 'finance.view'
  | 'finance.manage'
  | 'analytics.view'
  | 'cms.manage'
  | 'redirects.manage'
  | 'settings.manage'
  | 'integrations.manage'
  | 'staff.manage';

export const ALL_PERMISSIONS: AdminPermission[] = [
  'dashboard.view',
  'orders.manage',
  'orders.delete',
  'customers.view',
  'abandoned.manage',
  'products.manage',
  'inventory.manage',
  'categories.manage',
  'banners.manage',
  'coupons.manage',
  'couriers.manage',
  'finance.view',
  'finance.manage',
  'analytics.view',
  'cms.manage',
  'redirects.manage',
  'settings.manage',
  'integrations.manage',
  'staff.manage',
];

export const ROLE_DEFAULT_PERMISSIONS: Record<StaffRole, AdminPermission[]> = {
  super_admin: [...ALL_PERMISSIONS],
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
  moderator: [
    'dashboard.view',
    'orders.manage',
    'customers.view',
    'abandoned.manage',
  ],
};

export interface VerifiedActor {
  valid: boolean;
  username?: string;
  role?: StaffRole;
  staffId?: string;
  permissions?: AdminPermission[];
  tokenVersion?: number;
  expiresAt?: number;
  authSource?: 'bearer' | 'cookie';
}

export function isValidRole(value: unknown): value is StaffRole {
  return value === 'super_admin' || value === 'admin' || value === 'moderator';
}

export function sanitizePermissions(input: unknown, role: StaffRole): AdminPermission[] {
  if (role === 'super_admin') return [...ALL_PERMISSIONS];
  if (!Array.isArray(input)) return [...ROLE_DEFAULT_PERMISSIONS[role]];
  const validSet = new Set<string>(ALL_PERMISSIONS);
  const filtered = input
    .filter((p): p is AdminPermission => typeof p === 'string' && validSet.has(p));
  return Array.from(new Set(filtered));
}

export function hasPermission(actor: VerifiedActor, permission: AdminPermission): boolean {
  if (!actor.valid) return false;
  if (actor.role === 'super_admin') return true;
  if (!actor.permissions) return false;
  return actor.permissions.includes(permission);
}

const ACTION_PERMISSION_MAP: Record<string, AdminPermission> = {
  sync_catalog: 'products.manage',
  seed: 'products.manage',
  upsert_product: 'products.manage',
  delete_product: 'products.manage',
  adjust_stock: 'inventory.manage',
  update_order: 'orders.manage',
  edit_order: 'orders.manage',
  bulk_update_order_status: 'orders.manage',
  trash_order: 'orders.delete',
  bulk_trash_orders: 'orders.delete',
  restore_order: 'orders.delete',
  delete_trashed_order: 'orders.delete',
  empty_order_trash: 'orders.delete',
  delete_order: 'orders.delete',
  create_shipment: 'couriers.manage',
  track_shipment: 'couriers.manage',
  upsert_coupon: 'coupons.manage',
  delete_coupon: 'coupons.manage',
  upsert_category: 'categories.manage',
  delete_category: 'categories.manage',
  upsert_banner: 'banners.manage',
  delete_banner: 'banners.manage',
  save_settings: 'settings.manage',
  save_cms: 'cms.manage',
  save_integrations: 'integrations.manage',
  update_abandoned: 'abandoned.manage',
  delete_abandoned: 'abandoned.manage',
  clear_abandoned: 'abandoned.manage',
  clear_search_logs: 'analytics.view',
  upsert_expense: 'finance.manage',
  delete_expense: 'finance.manage',
  upsert_income: 'finance.manage',
  delete_income: 'finance.manage',
  upsert_redirect: 'redirects.manage',
  delete_redirect: 'redirects.manage',
  upsert_staff: 'staff.manage',
  delete_staff: 'staff.manage',
  revoke_staff: 'staff.manage',
  notify_order: 'orders.manage',
};

export function getRequiredPermissionForAction(action: string): AdminPermission | null {
  return ACTION_PERMISSION_MAP[action] ?? null;
}
