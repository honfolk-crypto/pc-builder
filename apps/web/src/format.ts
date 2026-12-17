import { CATEGORIES, FORM_FACTOR_LABEL, formatPrice, type CaseSpecs, type Category, type CoolSpecs, type CpuSpecs, type FanSpecs, type GpuSpecs, type MoboSpecs, type PartDto, type MonSpecs, type OsSpecs, type PsuSpecs, type RamSpecs, type StorSpecs } from '@pcbuilder/shared';

const ffList = (a: string[]) => a.map((f) => FORM_FACTOR_LABEL[f as keyof typeof FORM_FACTOR_LABEL] ?? f).join(', ');

/** Categories whose name is shown with the brand in front, because one chip is sold by many brands. */
const BRAND_FIRST = new Set(['gpu']);
/** A part's name as shown: graphics cards get their brand in front ("ASUS ROG Astral GeForce RTX 5090"). */
export function partName(p: { category: string; brand: string; name: string }): string {
  if (!BRAND_FIRST.has(p.category) || p.brand === 'Generic' || p.name.toLowerCase().startsWith(p.brand.toLowerCase())) return p.name;
  return `${p.brand} ${p.name}`;
}
/** Whether the brand is already part of the shown name, so it needn't be shown again beside it. */
export const brandInName = (p: { category: string; brand: string; name: string }) => p.brand === 'Generic' || partName(p) !== p.name || p.name.toLowerCase().startsWith(p.brand.toLowerCase());

/** One-line spec summary shown under a part name. */
export function specLine(p: PartDto): string {
  const s = p.specs as any;
  switch (p.category as Category) {
    case 'case': {
      const c = s as CaseSpecs;
      return `${p.type} · ${c.D}×${c.W}×${c.H} mm · boards: ${ffList(c.ff)} · GPU ≤ ${c.gp} mm · cooler ≤ ${c.cc} mm`;
    }
    case 'mobo': {
      const m = s as MoboSpecs;
      return [FORM_FACTOR_LABEL[m.ff], m.chipset ? `${m.sk} ${m.chipset}` : m.sk, m.mem, `${m.ram} RAM slots`, m.m2 != null && `${m.m2}× M.2`, m.wifi && 'Wi-Fi']
        .filter(Boolean)
        .join(' · ');
    }
    case 'cpu': {
      const c = s as CpuSpecs;
      return [c.cores && `${c.cores} cores${c.threads && c.threads !== c.cores ? ` / ${c.threads} threads` : ''}`, c.boost && `up to ${c.boost} GHz`, c.sk, `${c.tdp} W`, c.igpu === 0 && 'no built-in graphics']
        .filter(Boolean)
        .join(' · ');
    }
    case 'cool': {
      const c = s as CoolSpecs;
      return [p.type, c.r ? `${c.r} mm radiator${c.t ? `, ${c.t} mm thick` : ''}` : `${c.h} mm tall`, c.tdp ? `rated ${c.tdp} W` : 'no maker heat rating'].join(' · ');
    }
    case 'ram': {
      const r = s as RamSpecs;
      return [`${r.gb} GB (${r.k}×${r.gb / r.k} GB)`, r.speed ? `${r.mem}-${r.speed}` : r.mem, r.cas && `CL${r.cas}`, r.rgb ? 'RGB' : null, r.ht && `${r.ht} mm tall`].filter(Boolean).join(' · ');
    }
    case 'gpu': {
      const g = s as GpuSpecs;
      return [g.chip, g.vram && `${g.vram} GB`, `${g.l} mm long`, g.th && `${g.th} mm thick`, `${g.tdp} W`].filter(Boolean).join(' · ');
    }
    case 'stor': {
      const t = s as StorSpecs;
      return [t.cap, p.type === 'HDD' ? 'Hard drive' : t.m ? 'M.2 NVMe' : '2.5" SATA SSD', t.m ? t.if : null].filter(Boolean).join(' · ');
    }
    case 'fan': {
      const f = s as FanSpecs;
      return [f.n > 1 ? `${f.n} × ${f.size} mm` : `${f.size} mm`, f.t && f.t !== 25 && `${f.t} mm thick`, f.rpm && `up to ${f.rpm} rpm`, f.cfm && `${f.cfm} CFM`, f.led ?? 'no lighting', f.rev ? 'reverse blade' : 'standard blade'].filter(Boolean).join(' · ');
    }
    case 'os': {
      const o = s as OsSpecs;
      return [o.fam, o.ed, o.media?.join(' or ')].filter(Boolean).join(' · ');
    }
    case 'mon': {
      const m = s as MonSpecs;
      return [`${m.in}"`, `${m.res[0]}×${m.res[1]}`, `${m.hz} Hz`, m.panel, m.curve ? 'curved' : null].filter(Boolean).join(' · ');
    }
    case 'psu': {
      const w = s as PsuSpecs;
      return [`${w.w} W`, w.ff, `${w.len} mm deep`, w.eff && `80 Plus ${w.eff}`, w.mod && (w.mod === 'None' ? 'fixed cables' : `${w.mod.toLowerCase()} modular`)].filter(Boolean).join(' · ');
    }
  }
}

export interface PriceInfo { cents: number; live: boolean; retailer?: string }
/** Best retailer price if there is one, else the sample price. */
export function priceOf(p: PartDto): PriceInfo | null {
  if (p.best) return { cents: p.best.priceCents, live: true, retailer: p.best.retailer };
  if (p.samplePriceCents != null) return { cents: p.samplePriceCents, live: false };
  return null;
}
export function priceText(p: PartDto): string {
  const x = priceOf(p);
  if (!x) return '';
  if (x.cents === 0) return 'Free';
  return x.live ? `${formatPrice(x.cents)}` : `~${formatPrice(x.cents)}`;
}

/**
 * Pgrid is a price-tracking site, not a store: it gives the lowest price across Australian stores without saying
 * which one. Its prices are shown as "Lowest AU price", never as a store to buy from.
 */
export const isPgrid = (o: { retailer: string; retailerSlug?: string | null }) => (o.retailerSlug || o.retailer).toLowerCase() === 'pgrid';
/** The name to show for where a price came from: the store, or "Lowest AU price" for Pgrid. */
export const priceSource = (o: { retailer: string; retailerSlug?: string | null }) => (isPgrid(o) ? 'Lowest AU price' : o.retailer);

/** Where a part's shown price comes from: a store, Pgrid's lowest AU price, the sample price list, or nowhere. */
export type Source = 'store' | 'pgrid' | 'sample' | 'none';
export type PricedSource = Exclude<Source, 'none'>;
export function sourceOf(p: PartDto): Source {
  if (p.best) return isPgrid(p.best) ? 'pgrid' : 'store';
  return p.samplePriceCents != null ? 'sample' : 'none';
}

export function daysAgo(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));
}

export interface Facet { label: string; get: (p: PartDto) => string | null | undefined }
const sp = (p: PartDto) => p.specs as any;
const typeFacet: Facet = { label: 'Type', get: (p) => p.type };
const RES_NAME: Record<string, string> = {
  '1920x1080': '1080p (1920×1080)',
  '2560x1440': '1440p (2560×1440)',
  '3440x1440': 'Ultrawide 1440p (3440×1440)',
  '3840x2160': '4K (3840×2160)',
};
/** Extra filters shown in the part picker for each category. */
export const FACETS: Record<Category, Facet[]> = {
  case: [typeFacet],
  mobo: [
    { label: 'Socket', get: (p) => sp(p).sk },
    { label: 'Size', get: (p) => FORM_FACTOR_LABEL[sp(p).ff as keyof typeof FORM_FACTOR_LABEL] },
    { label: 'Memory', get: (p) => sp(p).mem },
  ],
  cpu: [
    { label: 'Socket', get: (p) => sp(p).sk },
    { label: 'Graphics', get: (p) => (sp(p).igpu === 1 ? 'Built-in graphics' : sp(p).igpu === 0 ? 'No built-in graphics' : null) },
  ],
  cool: [typeFacet],
  ram: [
    { label: 'Memory', get: (p) => sp(p).mem },
    { label: 'Capacity', get: (p) => `${sp(p).gb} GB` },
  ],
  gpu: [{ label: 'Chip', get: (p) => sp(p).chip }],
  stor: [
    typeFacet,
    { label: 'Capacity', get: (p) => sp(p).cap },
  ],
  psu: [
    { label: 'Size', get: (p) => sp(p).ff },
    { label: 'Wattage', get: (p) => `${sp(p).w} W` },
    { label: 'Efficiency', get: (p) => (sp(p).eff ? `80 Plus ${sp(p).eff}` : null) },
  ],
  fan: [
    { label: 'Size', get: (p) => `${sp(p).size} mm` },
    { label: 'Fans in box', get: (p) => String(sp(p).n) },
    { label: 'Lighting', get: (p) => sp(p).led ?? 'None' },
    { label: 'Blades', get: (p) => (sp(p).rev ? 'Reverse' : 'Standard') },
  ],
  os: [
    { label: 'Family', get: (p) => sp(p).fam },
    { label: 'Edition', get: (p) => sp(p).ed },
  ],
  mon: [
    { label: 'Size', get: (p) => `${sp(p).in}"` },
    { label: 'Resolution', get: (p) => RES_NAME[`${sp(p).res?.[0]}x${sp(p).res?.[1]}`] ?? `${sp(p).res?.[0]}×${sp(p).res?.[1]}` },
    { label: 'Refresh', get: (p) => `${sp(p).hz} Hz` },
    { label: 'Panel', get: (p) => sp(p).panel },
  ],
};

/** Sort filter values so "500GB" comes before "1TB" and "850 W" before "1000 W". */
export function facetOrder(a: string, b: string): number {
  const n = (s: string) => {
    const m = /(\d+(?:\.\d+)?)\s*(TB|GB|W)?\b/.exec(s);
    return m ? Number(m[1]) * (m[2] === 'TB' ? 1000 : 1) : NaN;
  };
  const x = n(a), y = n(b);
  if (!Number.isNaN(x) && !Number.isNaN(y) && x !== y) return x - y;
  return a.localeCompare(b, undefined, { numeric: true });
}

/** Spec-based sort options for the picker. Parts missing the value go last. */
export interface SpecSort {
  label: string;
  get: (p: PartDto) => number | undefined;
  /** true = biggest first. */
  desc?: boolean;
}

const capGb = (p: PartDto) => {
  const m = /(\d+(?:\.\d+)?)\s*(TB|GB)/i.exec(sp(p).cap ?? '');
  return m ? Number(m[1]) * (m[2].toUpperCase() === 'TB' ? 1000 : 1) : undefined;
};

export const SORTS: Record<Category, SpecSort[]> = {
  case: [
    { label: 'Longest graphics card', get: (p) => sp(p).gp, desc: true },
    { label: 'Tallest cooler', get: (p) => sp(p).cc, desc: true },
    { label: 'Smallest (volume)', get: (p) => (sp(p).D && sp(p).W && sp(p).H ? sp(p).D * sp(p).W * sp(p).H : undefined) },
  ],
  mobo: [
    { label: 'Most M.2 slots', get: (p) => sp(p).m2, desc: true },
    { label: 'Most RAM slots', get: (p) => sp(p).ram, desc: true },
  ],
  cpu: [
    { label: 'Most cores', get: (p) => sp(p).cores, desc: true },
    { label: 'Highest boost clock', get: (p) => sp(p).boost, desc: true },
    { label: 'Lowest power', get: (p) => sp(p).tdp },
  ],
  cool: [
    { label: 'Highest heat rating', get: (p) => sp(p).tdp, desc: true },
    { label: 'Shortest (air coolers)', get: (p) => sp(p).h },
    { label: 'Thinnest radiator', get: (p) => sp(p).t },
  ],
  ram: [
    { label: 'Most capacity', get: (p) => sp(p).gb, desc: true },
    { label: 'Fastest', get: (p) => sp(p).speed, desc: true },
    { label: 'Lowest CAS latency', get: (p) => sp(p).cas },
    { label: 'Lowest profile', get: (p) => sp(p).ht },
  ],
  gpu: [
    { label: 'Most video memory', get: (p) => sp(p).vram, desc: true },
    { label: 'Shortest', get: (p) => sp(p).l },
    { label: 'Thinnest', get: (p) => sp(p).th },
    { label: 'Lowest power', get: (p) => sp(p).tdp },
  ],
  stor: [{ label: 'Most capacity', get: capGb, desc: true }],
  psu: [
    { label: 'Highest wattage', get: (p) => sp(p).w, desc: true },
    { label: 'Shortest', get: (p) => sp(p).len },
  ],
  fan: [
    { label: 'Most airflow', get: (p) => sp(p).cfm, desc: true },
    { label: 'Fastest', get: (p) => sp(p).rpm, desc: true },
    { label: 'Most fans in box', get: (p) => sp(p).n, desc: true },
  ],
  os: [],
  mon: [
    { label: 'Largest screen', get: (p) => sp(p).in, desc: true },
    { label: 'Highest refresh rate', get: (p) => sp(p).hz, desc: true },
    { label: 'Highest resolution', get: (p) => (sp(p).res ? sp(p).res[0] * sp(p).res[1] : undefined), desc: true },
  ],
};

/** Compare two parts by a spec sort: missing values last, ties broken by name. */
export function compareBySpec(s: SpecSort, a: PartDto, b: PartDto): number {
  const x = s.get(a), y = s.get(b);
  if (x == null && y == null) return `${a.brand}${a.name}`.localeCompare(`${b.brand}${b.name}`);
  if (x == null) return 1;
  if (y == null) return -1;
  return (s.desc ? y - x : x - y) || `${a.brand}${a.name}`.localeCompare(`${b.brand}${b.name}`);
}

/** The build as a Markdown table for forums and chats, like PCPartPicker's "Markup" export. */
export function buildMarkdown(name: string, parts: Partial<Record<Category, PartDto | null>>, opts: { extra?: PartDto[]; watts?: number | null; link?: string | null } = {}): string {
  const esc = (s: string) => s.replace(/\|/g, '\\|');
  const lines = [`**${esc(name)}**`, '', '| Type | Part | Price |', '| :-- | :-- | --: |'];
  let total = 0, priced = 0, rows = 0;
  const rowsIn: [string, PartDto][] = [];
  for (const { key, label } of CATEGORIES) {
    const p = parts[key];
    if (p) rowsIn.push([label, p]);
    if (key === 'stor') for (const d of opts.extra ?? []) rowsIn.push([label, d]);
  }
  for (const [label, p] of rowsIn) {
    const price = priceOf(p);
    rows++;
    if (price) { total += price.cents; priced++; }
    lines.push(`| ${label} | ${esc(`${p.brand === 'Generic' ? '' : `${p.brand} `}${p.name}`)} | ${price ? priceText(p) : '-'} |`);
  }
  if (priced) lines.push(`| **Total** | ${priced < rows ? '(parts with a price)' : ''} | **${formatPrice(total)}** |`);
  if (opts.watts) lines.push('', `Estimated power draw: ${opts.watts} W`);
  if (opts.link) lines.push('', opts.link);
  return lines.join('\n');
}

/** Rows for the side-by-side comparison in the picker. A missing value shows as "-". */
export interface CompareRow {
  label: string;
  get: (p: PartDto) => string | number | null | undefined;
}
const yn = (v: unknown) => (v === 1 ? 'Yes' : v === 0 ? 'No' : null);
const mm = (v: unknown) => (v != null ? `${v} mm` : null);
const w = (v: unknown) => (v != null ? `${v} W` : null);

export const COMPARE: Record<Category, CompareRow[]> = {
  case: [
    { label: 'Type', get: (p) => p.type },
    { label: 'Size (D×W×H)', get: (p) => `${sp(p).D}×${sp(p).W}×${sp(p).H} mm` },
    { label: 'Boards', get: (p) => ffList(sp(p).ff ?? []) },
    { label: 'Graphics card up to', get: (p) => mm(sp(p).gp) },
    { label: 'Graphics card mounting', get: (p) => [sp(p).noFlat ? null : 'standard', ...(sp(p).gm ?? []).map((m: { kind: string; riser: number }) => `${m.kind}${m.riser ? ' (riser included)' : ' (riser extra)'}`)].filter(Boolean).join(', ') },
    { label: 'Cooler up to', get: (p) => mm(sp(p).cc) },
    { label: 'Power supply up to', get: (p) => mm(sp(p).psu?.len) },
    { label: 'Power supply fits', get: (p) => (sp(p).psu ? `${sp(p).psu.t.join(' / ')} · ${sp(p).psu.pos}${sp(p).psu.sfx ? ' · SFX with an adapter bracket' : ''}` : null) },
    { label: 'Fans included', get: (p) => sp(p).inc },
  ],
  mobo: [
    { label: 'Size', get: (p) => FORM_FACTOR_LABEL[sp(p).ff as keyof typeof FORM_FACTOR_LABEL] },
    { label: 'Socket', get: (p) => sp(p).sk },
    { label: 'Chipset', get: (p) => sp(p).chipset },
    { label: 'Memory', get: (p) => sp(p).mem },
    { label: 'RAM slots', get: (p) => sp(p).ram },
    { label: 'M.2 slots', get: (p) => sp(p).m2 },
    { label: 'Wi-Fi', get: (p) => yn(sp(p).wifi) },
  ],
  cpu: [
    { label: 'Socket', get: (p) => sp(p).sk },
    { label: 'Cores / threads', get: (p) => (sp(p).cores ? `${sp(p).cores} / ${sp(p).threads ?? '-'}` : null) },
    { label: 'Base clock', get: (p) => (sp(p).base ? `${sp(p).base} GHz` : null) },
    { label: 'Boost clock', get: (p) => (sp(p).boost ? `${sp(p).boost} GHz` : null) },
    { label: 'L3 cache', get: (p) => (sp(p).l3 ? `${sp(p).l3} MB` : null) },
    { label: 'Power', get: (p) => w(sp(p).tdp) },
    { label: 'Built-in graphics', get: (p) => yn(sp(p).igpu) },
  ],
  cool: [
    { label: 'Type', get: (p) => p.type },
    { label: 'Height', get: (p) => mm(sp(p).h) },
    { label: 'Radiator', get: (p) => mm(sp(p).r) },
    { label: 'Radiator thickness', get: (p) => mm(sp(p).t) },
    { label: 'Heat rating', get: (p) => w(sp(p).tdp) },
    { label: 'Sockets', get: (p) => sp(p).sk?.join(', ') },
  ],
  ram: [
    { label: 'Type', get: (p) => sp(p).mem },
    { label: 'Capacity', get: (p) => `${sp(p).gb} GB (${sp(p).k}×${sp(p).gb / sp(p).k} GB)` },
    { label: 'Speed', get: (p) => (sp(p).speed ? `${sp(p).speed} MT/s` : null) },
    { label: 'CAS latency', get: (p) => (sp(p).cas ? `CL${sp(p).cas}` : null) },
    { label: 'RGB', get: (p) => yn(sp(p).rgb) },
    { label: 'Height', get: (p) => mm(sp(p).ht) },
  ],
  gpu: [
    { label: 'Chip', get: (p) => sp(p).chip },
    { label: 'Video memory', get: (p) => (sp(p).vram ? `${sp(p).vram} GB` : null) },
    { label: 'Length', get: (p) => mm(sp(p).l) },
    { label: 'Thickness', get: (p) => mm(sp(p).th) },
    { label: 'Board power', get: (p) => w(sp(p).tdp) },
    { label: 'Recommended PSU', get: (p) => w(sp(p).psu) },
  ],
  stor: [
    { label: 'Capacity', get: (p) => sp(p).cap },
    { label: 'Type', get: (p) => p.type },
    { label: 'Interface', get: (p) => sp(p).if },
  ],
  psu: [
    { label: 'Wattage', get: (p) => w(sp(p).w) },
    { label: 'Size', get: (p) => sp(p).ff },
    { label: 'Depth', get: (p) => mm(sp(p).len) },
    { label: '80 Plus', get: (p) => sp(p).eff },
    { label: 'Modular', get: (p) => sp(p).mod },
  ],
  fan: [
    { label: 'Size', get: (p) => mm(sp(p).size) },
    { label: 'Fans in box', get: (p) => sp(p).n },
    { label: 'Thickness', get: (p) => mm(sp(p).t ?? 25) },
    { label: 'Top speed', get: (p) => (sp(p).rpm ? `${sp(p).rpm} rpm` : null) },
    { label: 'Airflow', get: (p) => (sp(p).cfm ? `${sp(p).cfm} CFM` : null) },
    { label: 'Lighting', get: (p) => sp(p).led ?? 'None' },
    { label: 'Blades', get: (p) => (sp(p).rev ? 'Reverse' : 'Standard') },
    { label: 'Connector', get: (p) => sp(p).conn },
  ],
  os: [
    { label: 'Family', get: (p) => sp(p).fam },
    { label: 'Edition', get: (p) => sp(p).ed },
    { label: 'Sold as', get: (p) => sp(p).media?.join(', ') },
  ],
  mon: [
    { label: 'Size', get: (p) => `${sp(p).in}"` },
    { label: 'Resolution', get: (p) => (sp(p).res ? `${sp(p).res[0]}×${sp(p).res[1]}` : null) },
    { label: 'Refresh rate', get: (p) => (sp(p).hz ? `${sp(p).hz} Hz` : null) },
    { label: 'Panel', get: (p) => sp(p).panel },
    { label: 'Curved', get: (p) => yn(sp(p).curve) },
  ],
};
