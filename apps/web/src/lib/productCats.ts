import { CATEGORIES, type Category } from '@pcbuilder/shared';

/** How each category is shown on the Products pages: its address, plural name, a line about it, and its group. */
export interface ProductCat { key: Category; path: string; label: string; blurb: string; group: 'core' | 'more' }

const INFO: Record<Category, Omit<ProductCat, 'key'>> = {
  cpu: { path: 'cpus', label: 'CPUs', blurb: 'Processors from AMD and Intel', group: 'core' },
  cool: { path: 'cpu-coolers', label: 'CPU Coolers', blurb: 'Air towers and all-in-one liquid coolers', group: 'core' },
  mobo: { path: 'motherboards', label: 'Motherboards', blurb: 'Boards for every socket and size', group: 'core' },
  ram: { path: 'memory', label: 'Memory', blurb: 'DDR4 and DDR5 kits', group: 'core' },
  stor: { path: 'storage', label: 'Storage', blurb: 'NVMe and SATA SSDs, and hard drives', group: 'core' },
  gpu: { path: 'video-cards', label: 'Video Cards', blurb: 'Graphics cards from NVIDIA, AMD and Intel', group: 'core' },
  psu: { path: 'power-supplies', label: 'Power Supplies', blurb: 'ATX and SFX units, by wattage and rating', group: 'core' },
  case: { path: 'cases', label: 'Cases', blurb: 'Towers, mid-towers and small form factor', group: 'core' },
  fan: { path: 'case-fans', label: 'Case Fans', blurb: 'Single fans and multi-packs', group: 'more' },
  mon: { path: 'monitors', label: 'Monitors', blurb: 'Gaming and work displays', group: 'more' },
  os: { path: 'operating-systems', label: 'Operating Systems', blurb: 'Windows and Linux', group: 'more' },
};

/** Every category in the order the Products page shows them. */
export const PRODUCT_CATS: ProductCat[] = (['cpu', 'cool', 'mobo', 'ram', 'stor', 'gpu', 'psu', 'case', 'fan', 'mon', 'os'] as Category[])
  .filter((k) => CATEGORIES.some((c) => c.key === k))
  .map((key) => ({ key, ...INFO[key] }));

export const productCatByPath = (path: string | undefined) => PRODUCT_CATS.find((c) => c.path === path) ?? null;
export const productCatByKey = (key: Category) => PRODUCT_CATS.find((c) => c.key === key)!;
