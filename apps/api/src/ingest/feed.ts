import { parse as parseCsv } from 'csv-parse/sync';
import { z } from 'zod';
import type { Stock } from '@pcbuilder/shared';

/**
 * How to read one retailer's product feed. Stored as JSON in retailers.feed_config.
 * `fields` names the feed's own column/key for each value (dot paths work for JSON, e.g. "price.amount").
 */
export const feedConfigSchema = z.object({
  format: z.enum(['json', 'csv']),
  /** JSON only: dot path to the array of products. Omit if the document is the array itself. */
  itemsPath: z.string().optional(),
  /** CSV only. */
  delimiter: z.string().length(1).default(','),
  fields: z.object({
    sku: z.string(),
    title: z.string(),
    mpn: z.string().optional(),
    price: z.string(),
    stock: z.string().optional(),
    url: z.string().optional(),
    shipping: z.string().optional(),
  }),
  priceUnit: z.enum(['dollars', 'cents']).default('dollars'),
  inStock: z.array(z.string()).default(['in stock', 'instock', 'in_stock', 'available', 'true', 'yes', 'y', '1']),
  outOfStock: z.array(z.string()).default(['out of stock', 'outofstock', 'out_of_stock', 'unavailable', 'sold out', 'false', 'no', 'n', '0', 'discontinued']),
  /** Extra request headers, e.g. an API key the retailer gave you. */
  headers: z.record(z.string()).optional(),
});
export type FeedConfig = z.infer<typeof feedConfigSchema>;

export interface FeedRow {
  sku: string;
  title: string;
  mpn: string | null;
  priceCents: number;
  shippingCents: number | null;
  stock: Stock;
  url: string | null;
}

const MAX_FEED_BYTES = 100 * 1024 * 1024;

/** Download a feed. Only http(s); times out after 60 s; refuses oversized bodies. */
export async function fetchFeedText(url: string, headers: Record<string, string> = {}): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`Unsupported feed protocol: ${u.protocol}`);
  const res = await fetch(u, { headers: { 'user-agent': 'pcbuilder-ingest/0.1', ...headers }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`Feed returned HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_FEED_BYTES) throw new Error(`Feed is too large (${len} bytes)`);
  const text = await res.text();
  if (text.length > MAX_FEED_BYTES) throw new Error('Feed is too large');
  return text;
}

const getPath = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

/** "$1,299.00", "1299", 1299 -> number, or null if it is not a usable price. */
export function parsePrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  const s = str(v);
  if (!s) return null;
  const n = Number(s.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseStock(v: unknown, cfg: FeedConfig): Stock {
  const s = str(v)?.toLowerCase();
  if (!s) return 'unknown';
  if (cfg.outOfStock.includes(s)) return 'out';
  if (cfg.inStock.includes(s)) return 'in';
  return 'unknown';
}

export interface ParseResult {
  rows: FeedRow[];
  /** Products skipped because they had no SKU, title or a usable price. */
  skipped: number;
}

/** Turn a feed document into normalised rows. */
export function parseFeed(body: string, cfg: FeedConfig): ParseResult {
  let items: unknown[];
  if (cfg.format === 'json') {
    const root: unknown = JSON.parse(body);
    const found = cfg.itemsPath ? getPath(root, cfg.itemsPath) : root;
    if (!Array.isArray(found)) throw new Error(cfg.itemsPath ? `No array at "${cfg.itemsPath}" in the feed` : 'Feed JSON is not an array');
    items = found;
  } else {
    items = parseCsv(body, { columns: true, skip_empty_lines: true, delimiter: cfg.delimiter, bom: true, relax_column_count: true }) as unknown[];
  }
  const get = (item: unknown, field: string | undefined) => (field ? (cfg.format === 'json' ? getPath(item, field) : (item as Record<string, unknown>)[field]) : undefined);

  const rows: FeedRow[] = [];
  let skipped = 0;
  for (const item of items) {
    const sku = str(get(item, cfg.fields.sku));
    const title = str(get(item, cfg.fields.title));
    const price = parsePrice(get(item, cfg.fields.price));
    if (!sku || !title || price == null) {
      skipped++;
      continue;
    }
    const unit = cfg.priceUnit === 'cents' ? 1 : 100;
    const ship = parsePrice(get(item, cfg.fields.shipping));
    rows.push({
      sku,
      title,
      mpn: str(get(item, cfg.fields.mpn)),
      priceCents: Math.round(price * unit),
      shippingCents: ship == null ? null : Math.round(ship * unit),
      stock: parseStock(get(item, cfg.fields.stock), cfg),
      url: str(get(item, cfg.fields.url)),
    });
  }
  return { rows, skipped };
}
