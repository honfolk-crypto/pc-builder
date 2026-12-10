import type { Category, PartDto } from '@pcbuilder/shared';
import { api } from '../api';

const cache = new Map<Category, Promise<PartDto[]>>();

/** All parts in a category, fetched once per page load. */
export function getCategory(cat: Category): Promise<PartDto[]> {
  let p = cache.get(cat);
  if (!p) {
    p = api.parts(cat).then((r) => r.items);
    p.catch(() => cache.delete(cat));
    cache.set(cat, p);
  }
  return p;
}

export function refreshCatalog() {
  cache.clear();
}
