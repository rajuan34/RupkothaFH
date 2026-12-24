import {
  BABY_SUBCATEGORIES,
  Language,
  ManagedCategory,
  WOMEN_SUBCATEGORIES,
} from '../types';
import { getSubcategoryLabel } from './translations';

export type ParentCategoryKey = 'women' | 'baby';

export interface ResolvedSubcategory {
  id: string;
  parent: ParentCategoryKey;
  name: string;
  nameBn?: string;
  displayOrder: number;
  isDefault: boolean;
  enabled: boolean;
}

const SUB_PREFIX_WOMEN = 'sub-women-';
const SUB_PREFIX_BABY = 'sub-baby-';

function slugifySubcategoryName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44);
  return base;
}

export function makeSubcategoryId(parent: ParentCategoryKey, name: string): string {
  const slug = slugifySubcategoryName(name);
  const suffix = slug || Date.now().toString(36);
  return `sub-${parent}-${suffix}`.slice(0, 60);
}

export function isSubcategoryRow(cat: Pick<ManagedCategory, 'id' | 'description'>): boolean {
  return (
    cat.id.startsWith(SUB_PREFIX_WOMEN) ||
    cat.id.startsWith(SUB_PREFIX_BABY) ||
    cat.description === 'parent:women' ||
    cat.description === 'parent:baby'
  );
}

export function getSubcategoryParent(cat: Pick<ManagedCategory, 'id' | 'description'>): ParentCategoryKey {
  if (cat.id.startsWith(SUB_PREFIX_BABY) || cat.description === 'parent:baby') {
    return 'baby';
  }
  return 'women';
}

export function toSubcategoryCategoryRow(sub: {
  id?: string;
  parent: ParentCategoryKey;
  name: string;
  nameBn?: string;
  displayOrder?: number;
  enabled?: boolean;
}): ManagedCategory {
  const cleanName = sub.name.trim();
  const id = sub.id || makeSubcategoryId(sub.parent, cleanName);
  return {
    id,
    name: cleanName,
    nameBn: sub.nameBn?.trim() || '',
    slug: id,
    description: `parent:${sub.parent}`,
    displayOrder: sub.displayOrder ?? 10,
    enabled: sub.enabled !== false,
  };
}

export function resolveSubcategories(
  allRows: ManagedCategory[],
  disabledRows: ManagedCategory[] = []
): {
  active: ResolvedSubcategory[];
  hiddenDefaults: ResolvedSubcategory[];
} {
  const combined = new Map<string, ManagedCategory>();
  for (const r of disabledRows) {
    if (isSubcategoryRow(r)) combined.set(r.id, r);
  }
  for (const r of allRows) {
    if (isSubcategoryRow(r)) combined.set(r.id, r);
  }

  const active: ResolvedSubcategory[] = [];
  const hiddenDefaults: ResolvedSubcategory[] = [];
  const consumedIds = new Set<string>();
  const seenKeys = new Set<string>();

  const defaults: { parent: ParentCategoryKey; list: readonly string[] }[] = [
    { parent: 'women', list: WOMEN_SUBCATEGORIES },
    { parent: 'baby', list: BABY_SUBCATEGORIES },
  ];

  let orderCounter = 1;
  for (const group of defaults) {
    for (const defaultName of group.list) {
      const id = makeSubcategoryId(group.parent, defaultName);
      consumedIds.add(id);
      const override = combined.get(id);
      const isHidden = override ? override.enabled === false : false;
      const entry: ResolvedSubcategory = {
        id,
        parent: group.parent,
        name: override?.name?.trim() || defaultName,
        nameBn: override?.nameBn?.trim() || undefined,
        displayOrder:
          typeof override?.displayOrder === 'number' && override.displayOrder > 0
            ? override.displayOrder
            : orderCounter,
        isDefault: true,
        enabled: !isHidden,
      };
      if (isHidden) {
        hiddenDefaults.push(entry);
      } else {
        active.push(entry);
        seenKeys.add(`${group.parent}:${entry.name.toLowerCase()}`);
      }
      orderCounter += 1;
    }
  }

  for (const row of combined.values()) {
    if (consumedIds.has(row.id) || row.enabled === false) continue;
    const parent = getSubcategoryParent(row);
    const name = row.name.trim();
    if (!name) continue;
    const key = `${parent}:${name.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    active.push({
      id: row.id,
      parent,
      name,
      nameBn: row.nameBn?.trim() || undefined,
      displayOrder: row.displayOrder ?? 100,
      isDefault: false,
      enabled: true,
    });
  }

  active.sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));
  hiddenDefaults.sort((a, b) => a.parent.localeCompare(b.parent) || a.name.localeCompare(b.name));

  return { active, hiddenDefaults };
}

export function getDisplaySubcategoryLabel(
  subName: string,
  lang: Language,
  resolved: ResolvedSubcategory[]
): string {
  if (lang === 'bn') {
    const match = resolved.find((s) => s.name.toLowerCase() === subName.toLowerCase());
    if (match?.nameBn) return match.nameBn;
  }
  return getSubcategoryLabel(subName, lang);
}
