import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { feedColumns, feedConfigSchema, fetchFeedText, guessFields, parseFeed, type FeedConfig } from './feed';
import { buildMpnIndex } from './match';

const PARTS_JSON = fileURLToPath(new URL('../../../../packages/shared/data/parts.json', import.meta.url));

export interface FeedCheck {
  columns: string[];
  config: FeedConfig;
  rows: number;
  skipped: number;
  matched: { part: string; title: string; price: string }[];
  unmatched: number;
  /** Parts that matched more than one feed row (colours, bundles): only the best row is kept when ingesting. */
  sharedParts: number;
  /** How many parts the catalogue has. */
  partCount: number;
}

/**
 * Dry run of a retailer feed against the catalogue in parts.json: no database, nothing written.
 * Pass a full config, or just the format and let it guess which column is which.
 */
export function checkFeed(body: string, partial: Partial<FeedConfig> & { format: 'csv' | 'json' }, parts: { slug: string; mpn?: string | null }[]): FeedCheck {
  const columns = feedColumns(body, partial.format, { delimiter: partial.delimiter, itemsPath: partial.itemsPath });
  const fields = { ...guessFields(columns), ...partial.fields };
  const missing = (['sku', 'title', 'price'] as const).filter((f) => !fields[f]);
  if (missing.length) {
    throw new Error(`Could not tell which column is the ${missing.join(', ')}. Columns in this feed: ${columns.join(', ')}. Pass them with --sku, --title, --price.`);
  }
  const config = feedConfigSchema.parse({ ...partial, fields });
  const { rows, skipped } = parseFeed(body, config);

  const ids = parts.map((p, i) => ({ id: i, mpn: p.mpn ?? null }));
  const index = buildMpnIndex(ids);
  const matched: FeedCheck['matched'] = [];
  const seen = new Map<number, number>();
  for (const r of rows) {
    const id = index.find(r.mpn, r.title);
    if (id == null) continue;
    seen.set(id, (seen.get(id) ?? 0) + 1);
    matched.push({ part: parts[id]!.slug, title: r.title, price: `$${(r.priceCents / 100).toFixed(2)}` });
  }
  return { columns, config, rows: rows.length, skipped, matched, unmatched: rows.length - matched.length, sharedParts: [...seen.values()].filter((n) => n > 1).length, partCount: parts.length };
}

/** Read a feed from a URL or a local file, then check it. */
export async function checkFeedSource(source: string, partial: Partial<FeedConfig> & { format?: 'csv' | 'json' }): Promise<FeedCheck> {
  const body = /^https?:\/\//.test(source) ? await fetchFeedText(source, partial.headers) : readFileSync(source, 'utf8');
  const format = partial.format ?? (body.trimStart().startsWith('[') || body.trimStart().startsWith('{') ? 'json' : 'csv');
  const parts = JSON.parse(readFileSync(PARTS_JSON, 'utf8')) as { slug: string; mpn?: string | null }[];
  return checkFeed(body, { ...partial, format }, parts);
}

/** Plain-English report for the command line. */
export function formatCheck(c: FeedCheck): string {
  const covered = new Set(c.matched.map((m) => m.part)).size;
  const lines = [
    `Columns: ${c.columns.join(', ')}`,
    `Reading them as: ${Object.entries(c.config.fields).map(([k, v]) => `${k} = "${v}"`).join(', ')}`,
    c.config.fields.mpn ? '' : 'No part number column found, so matching looks for part numbers written in product titles only.',
    `${c.rows} products read, ${c.skipped} skipped (no SKU, name or price).`,
    `${c.matched.length} products match ${covered} of our ${c.partCount} parts; ${c.unmatched} don't match anything yet and would go to the unmatched queue.`,
    c.sharedParts ? `${c.sharedParts} parts match more than one product (colours or bundles); the cheapest in-stock one is kept.` : '',
    '',
    'First matches:',
    ...c.matched.slice(0, 15).map((m) => `  ${m.part}  <-  ${m.title} (${m.price})`),
    '',
    'feedConfig to save for this retailer (PUT /api/admin/retailers/<slug>):',
    JSON.stringify({ format: c.config.format, ...(c.config.itemsPath ? { itemsPath: c.config.itemsPath } : {}), ...(c.config.format === 'csv' && c.config.delimiter !== ',' ? { delimiter: c.config.delimiter } : {}), fields: c.config.fields, priceUnit: c.config.priceUnit }, null, 2),
  ];
  return lines.filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');
}
