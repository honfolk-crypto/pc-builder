import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseCsv } from 'csv-parse/sync';
import { PRESET_BUILDS, type Stock } from '@pcbuilder/shared';
import { createPgDb, type Db } from './db';
import { loadDotEnv } from './env';
import { parsePrice } from './ingest/feed';
import { runMigrations } from './migrate';

/** A price needs at least one digit: parsePrice alone would read "cheap" as 0. */
const money = (v: string | undefined) => (v && /\d/.test(v) ? parsePrice(v) : null);

/**
 * Prices typed into a spreadsheet: packages/shared/data/prices.csv.
 * One row per part and retailer. See docs/PRICES.md for the columns.
 */
export const PRICES_CSV = fileURLToPath(new URL('../../../packages/shared/data/prices.csv', import.meta.url));
const PARTS_JSON = fileURLToPath(new URL('../../../packages/shared/data/parts.json', import.meta.url));

export interface PriceRow {
  line: number;
  part: string;
  retailer: string;
  priceCents: number;
  shippingCents: number | null;
  stock: Stock;
  checked: string | null;
  url: string | null;
  note: string | null;
}

const COLUMNS = ['part', 'retailer', 'price', 'shipping', 'stock', 'checked', 'url', 'note'] as const;
const IN = ['in', 'in stock', 'yes', 'y', 'available'];
const OUT = ['out', 'out of stock', 'no', 'n', 'sold out', 'unavailable'];

export const retailerSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Suggest the closest known part ID for a typo: shared words count 1, a word that starts another counts 0.5. */
function closest(want: string, known: string[]): string | null {
  const words = want.split('-').filter(Boolean);
  let best: string | null = null;
  let score = 0;
  for (const k of known) {
    const kw = k.split('-');
    const s = words.reduce((n, w) => n + (kw.includes(w) ? 1 : kw.some((x) => x.startsWith(w)) ? 0.5 : 0), 0);
    if (s > score) [best, score] = [k, s];
  }
  return score >= 2 ? best : null;
}

/**
 * Read the spreadsheet text. Returns the good rows and a list of plain-English problems with line numbers.
 * Pass the known part IDs to catch typos.
 */
export function parsePriceCsv(text: string, knownParts?: Iterable<string>): { rows: PriceRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: PriceRow[] = [];
  let records: Record<string, string>[];
  try {
    records = parseCsv(text.replace(/^﻿/, ''), {
      columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    });
  } catch (err) {
    return { rows, errors: [`The file could not be read as CSV: ${err instanceof Error ? err.message : err}`] };
  }
  const first = records[0];
  if (first) {
    const missing = ['part', 'retailer', 'price'].filter((c) => !(c in first));
    if (missing.length) return { rows, errors: [`Missing column(s): ${missing.join(', ')}. The first line must be: ${COLUMNS.join(',')}`] };
  }
  const known = knownParts ? [...knownParts] : null;
  const knownSet = known ? new Set(known) : null;
  const seen = new Map<string, number>();

  records.forEach((r, i) => {
    const line = i + 2; // line 1 is the header
    const part = (r.part ?? '').toLowerCase();
    const retailer = r.retailer ?? '';
    if (!part && !retailer && !r.price) return;
    const problems: string[] = [];
    if (!part) problems.push('the part column is empty');
    else if (knownSet && !knownSet.has(part)) {
      const hint = closest(part, known!);
      problems.push(`there is no part called "${part}"${hint ? ` (did you mean "${hint}"?)` : ''}`);
    }
    if (!retailer) problems.push('the retailer column is empty');
    const price = money(r.price);
    if (price == null) problems.push(`"${r.price ?? ''}" is not a price (write it like 149.00)`);
    let shipping: number | null = null;
    if (r.shipping) {
      shipping = money(r.shipping);
      if (shipping == null) problems.push(`"${r.shipping}" is not a shipping price (write it like 9.95, or leave it empty)`);
    }
    const stockText = (r.stock ?? '').toLowerCase();
    let stock: Stock = 'unknown';
    if (IN.includes(stockText)) stock = 'in';
    else if (OUT.includes(stockText)) stock = 'out';
    else if (stockText) problems.push(`stock "${r.stock}" should be in, out, or empty`);
    const checked = r.checked || null;
    if (checked && (!/^\d{4}-\d{2}-\d{2}$/.test(checked) || Number.isNaN(Date.parse(checked)))) {
      problems.push(`checked date "${checked}" should look like 2026-12-31`);
    }
    const url = r.url || null;
    if (url && !/^https?:\/\//.test(url)) problems.push(`url "${url}" should start with https://`);
    const key = `${part}|${retailerSlug(retailer)}`;
    if (part && retailer && seen.has(key)) problems.push(`same part and retailer as line ${seen.get(key)}`);
    seen.set(key, line);

    if (problems.length) errors.push(`Line ${line}: ${problems.join('; ')}`);
    else rows.push({ line, part, retailer, priceCents: Math.round(price! * 100), shippingCents: shipping == null ? null : Math.round(shipping * 100), stock, checked, url, note: r.note || null });
  });
  return { rows, errors };
}

export function readPriceCsv(file = PRICES_CSV) {
  const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as { slug: string }[];
  return parsePriceCsv(readFileSync(file, 'utf8'), parts.map((p) => p.slug));
}

export interface PriceImportStats {
  created: number;
  updated: number;
  unchanged: number;
  newRetailers: string[];
}

/**
 * Save spreadsheet rows as offers. Unknown retailers are created (disabled, no feed).
 * With overwrite false, an existing offer is left alone (used when seeding, so feed prices win).
 */
export async function importPrices(db: Db, rows: PriceRow[], { overwrite = true } = {}): Promise<PriceImportStats> {
  const stats: PriceImportStats = { created: 0, updated: 0, unchanged: 0, newRetailers: [] };
  await db.transaction(async (tx) => {
    const retailers = new Map<string, number>();
    for (const r of await tx.query<{ id: number; slug: string; name: string }>('select id, slug, name from retailers')) {
      retailers.set(r.slug, r.id);
      retailers.set(retailerSlug(r.name), r.id);
    }
    for (const row of rows) {
      const part = (await tx.query<{ id: number }>('select id from parts where slug = $1', [row.part]))[0];
      if (!part) throw new Error(`Line ${row.line}: there is no part called "${row.part}" in the database`);
      const rs = retailerSlug(row.retailer);
      let retailerId = retailers.get(rs);
      if (retailerId == null) {
        retailerId = (await tx.query<{ id: number }>('insert into retailers (slug, name) values ($1,$2) returning id', [rs, row.retailer]))[0]!.id;
        retailers.set(rs, retailerId);
        stats.newRetailers.push(row.retailer);
      }
      const prev = (await tx.query<{ price_cents: number; stock: string }>('select price_cents, stock from offers where part_id = $1 and retailer_id = $2', [part.id, retailerId]))[0];
      if (prev && !overwrite) {
        stats.unchanged++;
        continue;
      }
      await tx.query(
        `insert into offers (part_id, retailer_id, price_cents, shipping_cents, stock, url, note, checked_at)
         values ($1,$2,$3,$4,$5,$6,$7, coalesce($8::timestamptz, now()))
         on conflict (part_id, retailer_id) do update set price_cents = excluded.price_cents, shipping_cents = excluded.shipping_cents,
           stock = excluded.stock, url = excluded.url, note = excluded.note, checked_at = excluded.checked_at`,
        [part.id, retailerId, row.priceCents, row.shippingCents, row.stock, row.url, row.note, row.checked],
      );
      const changed = !prev || prev.price_cents !== row.priceCents || prev.stock !== row.stock;
      if (changed) {
        await tx.query('insert into price_history (part_id, retailer_id, price_cents, stock, recorded_at) values ($1,$2,$3,$4, coalesce($5::timestamptz, now()))', [
          part.id, retailerId, row.priceCents, row.stock, row.checked,
        ]);
        prev ? stats.updated++ : stats.created++;
      } else {
        stats.unchanged++;
      }
    }
  });
  return stats;
}

export interface CoveragePart {
  slug: string;
  category: string;
  mpn?: string | null;
  samplePriceCents?: number | null;
}

export interface CategoryCoverage {
  category: string;
  parts: number;
  /** At least one store price that isn't out of stock. */
  storePriced: number;
  /** No usable store price, but a sample price. */
  sampleOnly: number;
  /** No price at all: left out of build totals. */
  unpriced: number;
  /** Has a maker part number, so a retailer feed can match it on its own. */
  withMpn: number;
}

export interface PriceCoverage {
  categories: CategoryCoverage[];
  total: CategoryCoverage;
  /** Rows whose checked date is older than staleDays (or missing). */
  stale: PriceRow[];
  /** Parts used in the ready-made builds that have no usable store price, in build order. */
  presetsMissing: string[];
}

/**
 * How much of the catalogue has real store prices, per category. Feed prices in a database aren't counted, only
 * the spreadsheet, so this is the floor of what the site shows.
 */
export function priceCoverage(parts: CoveragePart[], rows: PriceRow[], { today = new Date(), staleDays = 14 } = {}): PriceCoverage {
  const live = new Set(rows.filter((r) => r.stock !== 'out').map((r) => r.part));
  const by = new Map<string, CategoryCoverage>();
  const blank = (category: string): CategoryCoverage => ({ category, parts: 0, storePriced: 0, sampleOnly: 0, unpriced: 0, withMpn: 0 });
  const total = blank('all');
  for (const p of parts) {
    const c = by.get(p.category) ?? by.set(p.category, blank(p.category)).get(p.category)!;
    for (const x of [c, total]) {
      x.parts++;
      if (live.has(p.slug)) x.storePriced++;
      else if (p.samplePriceCents) x.sampleOnly++;
      else x.unpriced++;
      if (p.mpn) x.withMpn++;
    }
  }
  const cutoff = today.getTime() - staleDays * 86_400_000;
  const stale = rows.filter((r) => !r.checked || Date.parse(r.checked) < cutoff);
  const known = new Set(parts.map((p) => p.slug));
  const presetsMissing = [...new Set(PRESET_BUILDS.flatMap((b) => Object.values(b.parts)))].filter(
    (s): s is string => !!s && known.has(s) && !live.has(s),
  );
  return { categories: [...by.values()], total, stale, presetsMissing };
}

const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : '-');

/** The coverage report as plain text. */
export function formatCoverage(c: PriceCoverage, staleDays = 14): string {
  const head = ['Category', 'Parts', 'Store price', 'Sample only', 'No price', 'Has MPN'];
  const line = (x: CategoryCoverage) => [x.category, String(x.parts), `${x.storePriced} (${pct(x.storePriced, x.parts)})`, String(x.sampleOnly), String(x.unpriced), `${x.withMpn} (${pct(x.withMpn, x.parts)})`];
  const table = [head, ...c.categories.map(line), line(c.total)];
  const w = head.map((_, i) => Math.max(...table.map((r) => r[i]!.length)));
  const out = table.map((r) => r.map((v, i) => (i ? v.padStart(w[i]!) : v.padEnd(w[i]!))).join('  '));
  out.push('', `${c.stale.length} price row(s) were checked more than ${staleDays} days ago or have no date.`);
  if (c.presetsMissing.length) {
    out.push(`${c.presetsMissing.length} part(s) in the ready-made builds have no store price yet. Price these first`, '(npm run prices -- --todo prints them as rows to paste into prices.csv):');
    out.push(...c.presetsMissing.map((s) => '  ' + s));
  }
  return out.join('\n');
}

/**
 * npm run prices              check the spreadsheet and save it to the database in DATABASE_URL
 * npm run prices -- --check   only check the spreadsheet for mistakes
 * npm run prices -- --parts   list every part ID you can use in the part column
 * npm run prices -- --coverage  how many parts in each category have store prices and part numbers
 * npm run prices -- --todo    blank rows for ready-made build parts that have no store price, to paste into prices.csv
 * npm run prices -- my.csv    use another file
 */
async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--parts')) {
    const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as { slug: string; brand: string; name: string }[];
    for (const p of parts) console.log(`${p.slug.padEnd(60)} ${p.brand} ${p.name}`);
    return;
  }
  const fileArg = args.find((a) => !a.startsWith('--'));
  const file = fileArg ? resolve(process.env.INIT_CWD ?? process.cwd(), fileArg) : PRICES_CSV;
  const { rows, errors } = readPriceCsv(file);
  if (errors.length) {
    console.error(`Found ${errors.length} problem(s) in ${file}:\n` + errors.map((e) => '  ' + e).join('\n'));
    console.error('Nothing was saved. Fix these lines and run it again.');
    process.exitCode = 1;
    return;
  }
  console.log(`${rows.length} price(s) look good.`);
  if (args.includes('--coverage') || args.includes('--todo')) {
    const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as CoveragePart[];
    const c = priceCoverage(parts, rows);
    if (args.includes('--todo')) {
      const retailers = [...new Set(rows.map((r) => r.retailer))];
      console.log(COLUMNS.join(','));
      for (const s of c.presetsMissing) for (const r of retailers.length ? retailers : ['']) console.log(`${s},${r},,,,,,`);
    } else console.log('\n' + formatCoverage(c));
    return;
  }
  if (args.includes('--check')) return;

  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('No DATABASE_URL is set, so nothing was saved. If you use "npm run dev:memory", just restart it: it reads this file when it starts.');
    return;
  }
  const db = createPgDb(url);
  try {
    await runMigrations(db);
    const s = await importPrices(db, rows);
    console.log(`Saved: ${s.created} new, ${s.updated} changed, ${s.unchanged} unchanged.`);
    if (s.newRetailers.length) console.log(`Added new retailer(s): ${s.newRetailers.join(', ')}`);
  } finally {
    await db.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
