import { readJsonFromGithub, writeJsonToGithub } from './githubAssets.js';

export interface TrashedOrderRecord {
  id: string;
  order: Record<string, unknown>; // raw Supabase orders row
  tracking?: Record<string, unknown> | null; // raw Supabase order_tracking row
  trashedAt: string;
  trashedBy: string;
}

interface OrdersTrashDoc {
  orders: TrashedOrderRecord[];
  updatedAt: string;
}

const ORDERS_TRASH_PATH = 'data/trash/orders.json';
const MAX_TRASH_ITEMS = 500;

export async function listTrashedOrderRecords(): Promise<TrashedOrderRecord[]> {
  const res = await readJsonFromGithub<OrdersTrashDoc>(ORDERS_TRASH_PATH);
  if (res.status !== 200 || !res.data || !Array.isArray(res.data.orders)) {
    return [];
  }
  return [...res.data.orders].sort((a, b) =>
    (b.trashedAt || '').localeCompare(a.trashedAt || '')
  );
}

export async function archiveOrdersToTrash(
  records: TrashedOrderRecord[],
  actor: string
): Promise<{ ok: boolean; error?: string }> {
  if (records.length === 0) return { ok: true };
  const safeActor = actor.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'admin';

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<OrdersTrashDoc>(ORDERS_TRASH_PATH);
    if (existing.status !== 200 && existing.status !== 404) {
      return { ok: false, error: existing.error || 'Could not access trash archive.' };
    }
    const current = Array.isArray(existing.data?.orders) ? existing.data!.orders : [];
    const newIds = new Set(records.map((r) => r.id));
    const merged = [...records, ...current.filter((r) => !newIds.has(r.id))].slice(
      0,
      MAX_TRASH_ITEMS
    );

    const writeRes = await writeJsonToGithub({
      repoPath: ORDERS_TRASH_PATH,
      data: {
        orders: merged,
        updatedAt: new Date().toISOString(),
      },
      sha: existing.sha,
      message: `Move ${records.length} order(s) to trash by ${safeActor}`,
    });

    if (writeRes.ok) return { ok: true };
    if (!writeRes.conflict) return { ok: false, error: writeRes.error || 'Trash archive write failed.' };
  }

  return { ok: false, error: 'Trash archive conflict. Please retry.' };
}

export async function removeTrashedOrderRecord(
  orderId: string,
  actor: string
): Promise<{ ok: boolean; record?: TrashedOrderRecord; error?: string }> {
  const safeActor = actor.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'admin';

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<OrdersTrashDoc>(ORDERS_TRASH_PATH);
    if (existing.status === 404 || !existing.data) {
      return { ok: false, error: 'Order not found in trash.' };
    }
    if (existing.status !== 200) {
      return { ok: false, error: existing.error || 'Could not read trash archive.' };
    }

    const current = Array.isArray(existing.data.orders) ? existing.data.orders : [];
    const match = current.find((r) => r.id === orderId);
    if (!match) {
      return { ok: false, error: 'Order not found in trash.' };
    }

    const next = current.filter((r) => r.id !== orderId);
    const writeRes = await writeJsonToGithub({
      repoPath: ORDERS_TRASH_PATH,
      data: {
        orders: next,
        updatedAt: new Date().toISOString(),
      },
      sha: existing.sha,
      message: `Remove order ${orderId} from trash by ${safeActor}`,
    });

    if (writeRes.ok) return { ok: true, record: match };
    if (!writeRes.conflict) return { ok: false, error: writeRes.error || 'Trash update failed.' };
  }

  return { ok: false, error: 'Trash update conflict. Please retry.' };
}

export async function clearAllTrashedOrders(
  actor: string
): Promise<{ ok: boolean; error?: string }> {
  const safeActor = actor.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 40) || 'admin';

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await readJsonFromGithub<OrdersTrashDoc>(ORDERS_TRASH_PATH);
    if (existing.status === 404) return { ok: true };
    if (existing.status !== 200) {
      return { ok: false, error: existing.error || 'Could not read trash archive.' };
    }

    const writeRes = await writeJsonToGithub({
      repoPath: ORDERS_TRASH_PATH,
      data: {
        orders: [],
        updatedAt: new Date().toISOString(),
      },
      sha: existing.sha,
      message: `Empty order trash by ${safeActor}`,
    });

    if (writeRes.ok) return { ok: true };
    if (!writeRes.conflict) return { ok: false, error: writeRes.error || 'Could not empty trash.' };
  }

  return { ok: false, error: 'Trash clear conflict. Please retry.' };
}
