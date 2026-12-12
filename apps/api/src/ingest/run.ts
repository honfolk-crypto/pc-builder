import type { Stock } from '@pcbuilder/shared';
import type { Db } from '../db';
import { feedConfigSchema, fetchFeedText, parseFeed, type FeedRow } from './feed';
import { buildMpnIndex } from './match';

export interface IngestStats {
  total: number;
  skipped: number;
  matched: number;
  unmatched: number;
  created: number;
  updated: number;
  unchanged: number;
}

const rank = (s: Stock) => (s === 'out' ? 2 : s === 'unknown' ? 1 : 0);

/**
 * Write feed rows for one retailer: match them to parts (saved SKU mapping first, then MPN, then a part number in the title; see match.ts),
 * upsert offers, record price history on any change, and queue the rest as unmatched.
 */
export async function ingestRows(db: Db, retailerId: number, rows: FeedRow[], skipped = 0): Promise<IngestStats> {
  const stats: IngestStats = { total: rows.length + skipped, skipped, matched: 0, unmatched: 0, created: 0, updated: 0, unchanged: 0 };

  return db.transaction(async (tx) => {
    const mapping = new Map<string, number>();
    for (const r of await tx.query<{ retailer_sku: string; part_id: number }>('select retailer_sku, part_id from retailer_products where retailer_id = $1', [retailerId])) {
      mapping.set(r.retailer_sku, r.part_id);
    }
    const byMpn = buildMpnIndex(await tx.query<{ id: number; mpn: string }>("select id, mpn from parts where mpn is not null and status = 'live'"));

    // If a retailer lists several products for one part (variants), keep the best: available, then cheapest.
    const best = new Map<number, FeedRow>();
    for (const row of rows) {
      let partId = mapping.get(row.sku);
      if (partId == null) {
        partId = byMpn.find(row.mpn, row.title);
        if (partId != null) {
          await tx.query('insert into retailer_products (retailer_id, retailer_sku, part_id) values ($1, $2, $3) on conflict do nothing', [retailerId, row.sku, partId]);
        }
      }
      if (partId == null) {
        stats.unmatched++;
        await tx.query(
          `insert into unmatched_products (retailer_id, retailer_sku, title, mpn, price_cents, shipping_cents, stock, url, seen_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8, now())
           on conflict (retailer_id, retailer_sku) do update set title = excluded.title, mpn = excluded.mpn,
             price_cents = excluded.price_cents, shipping_cents = excluded.shipping_cents, stock = excluded.stock, url = excluded.url, seen_at = now()`,
          [retailerId, row.sku, row.title, row.mpn, row.priceCents, row.shippingCents, row.stock, row.url],
        );
        continue;
      }
      stats.matched++;
      const cur = best.get(partId);
      if (!cur || rank(row.stock) < rank(cur.stock) || (rank(row.stock) === rank(cur.stock) && row.priceCents < cur.priceCents)) best.set(partId, row);
    }

    await writeOffers(tx, retailerId, best, stats);
    return stats;
  });
}

/**
 * Upsert one offer per part for a retailer and record a price_history row whenever the price or
 * stock changed (or the offer is new). Updates created/updated/unchanged counts in `stats`.
 */
export async function writeOffers(tx: Db, retailerId: number, best: Map<number, FeedRow>, stats: Pick<IngestStats, 'created' | 'updated' | 'unchanged'>) {
  const existing = new Map<number, { price_cents: number; stock: string }>();
  for (const r of await tx.query<{ part_id: number; price_cents: number; stock: string }>('select part_id, price_cents, stock from offers where retailer_id = $1', [retailerId])) {
    existing.set(r.part_id, r);
  }
  for (const [partId, row] of best) {
    const prev = existing.get(partId);
    const changed = !prev || prev.price_cents !== row.priceCents || prev.stock !== row.stock;
    await tx.query(
      `insert into offers (part_id, retailer_id, price_cents, shipping_cents, stock, url, retailer_sku, checked_at)
       values ($1,$2,$3,$4,$5,$6,$7, now())
       on conflict (part_id, retailer_id) do update set price_cents = excluded.price_cents, shipping_cents = excluded.shipping_cents,
         stock = excluded.stock, url = excluded.url, retailer_sku = excluded.retailer_sku, note = null, checked_at = now()`,
      [partId, retailerId, row.priceCents, row.shippingCents, row.stock, row.url, row.sku],
    );
    if (changed) {
      await tx.query('insert into price_history (part_id, retailer_id, price_cents, stock) values ($1,$2,$3,$4)', [partId, retailerId, row.priceCents, row.stock]);
      prev ? stats.updated++ : stats.created++;
    } else {
      stats.unchanged++;
    }
  }
}

export type Fetcher = (url: string, headers?: Record<string, string>) => Promise<string>;

/** Fetch and ingest one retailer's feed, recording the run. Throws if the retailer has no feed configured. */
export async function ingestRetailer(db: Db, slug: string, fetcher: Fetcher = fetchFeedText): Promise<IngestStats> {
  const rows = await db.query<{ id: number; feed_url: string | null; feed_config: unknown }>('select id, feed_url, feed_config from retailers where slug = $1', [slug]);
  const retailer = rows[0];
  if (!retailer) throw new Error(`Unknown retailer: ${slug}`);
  if (!retailer.feed_url || !retailer.feed_config) throw new Error(`Retailer ${slug} has no feed configured`);
  const cfg = feedConfigSchema.parse(retailer.feed_config);

  const run = (await db.query<{ id: number }>('insert into ingest_runs (retailer_id) values ($1) returning id', [retailer.id]))[0]!;
  try {
    const body = await fetcher(retailer.feed_url, cfg.headers);
    const parsed = parseFeed(body, cfg);
    const stats = await ingestRows(db, retailer.id, parsed.rows, parsed.skipped);
    await db.query("update ingest_runs set status = 'ok', finished_at = now(), stats = $2 where id = $1", [run.id, JSON.stringify(stats)]);
    return stats;
  } catch (err) {
    await db.query("update ingest_runs set status = 'failed', finished_at = now(), error = $2 where id = $1", [run.id, err instanceof Error ? err.message : String(err)]);
    throw err;
  }
}

/** Ingest every enabled retailer that has a feed. One failing feed does not stop the others. */
export async function ingestAll(db: Db, log: (msg: string) => void = console.log, fetcher?: Fetcher) {
  const list = await db.query<{ slug: string }>('select slug from retailers where enabled and feed_url is not null order by slug');
  const results: Record<string, IngestStats | { error: string }> = {};
  for (const { slug } of list) {
    try {
      results[slug] = await ingestRetailer(db, slug, fetcher);
      log(`ingest ${slug}: ${JSON.stringify(results[slug])}`);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      results[slug] = { error };
      log(`ingest ${slug} FAILED: ${error}`);
    }
  }
  return results;
}
