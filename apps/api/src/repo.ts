import type { BestOffer, Category, Offer, Part, PartDto, Stock } from '@pcbuilder/shared';
import type { Db } from './db';

const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

export function rowToPart(r: any): Part {
  return {
    id: r.id,
    slug: r.slug,
    category: r.category as Category,
    name: r.name,
    brand: r.brand,
    type: r.type,
    mpn: r.mpn,
    specs: r.specs,
    samplePriceCents: r.sample_price_cents,
    image: r.image ?? null,
    makerUrl: r.maker_url ?? null,
    ...(r.status && r.status !== 'live' ? { status: r.status } : {}),
  };
}

function rowToPartDto(r: any): PartDto {
  const best: BestOffer | null =
    r.best_price == null
      ? null
      : { priceCents: r.best_price, retailer: r.best_retailer, retailerSlug: r.best_retailer_slug, url: r.best_url, checkedAt: iso(r.best_checked) };
  return { ...rowToPart(r), best, offerCount: r.offer_count };
}

export interface PartFilter {
  category?: Category;
  q?: string;
  brand?: string;
  type?: string;
  limit: number;
  offset: number;
  /** Logged-in user: their own cases that are waiting for review are listed too. */
  viewerId?: number | null;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** Parts with their cheapest available offer, filtered and paged. */
export async function listParts(db: Db, f: PartFilter): Promise<{ items: PartDto[]; total: number }> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (f.viewerId) add(`(p.status = 'live' or (p.status = 'pending' and p.submitted_by = ?))`, f.viewerId);
  else where.push(`p.status = 'live'`);
  if (f.category) add('p.category = ?', f.category);
  if (f.brand) add('p.brand = ?', f.brand);
  if (f.type) add('p.type = ?', f.type);
  if (f.q) {
    params.push(`%${escapeLike(f.q)}%`);
    const n = params.length;
    where.push(`(p.name ilike $${n} or p.brand ilike $${n} or coalesce(p.mpn, '') ilike $${n})`);
  }
  const whereSql = where.length ? 'where ' + where.join(' and ') : '';
  const total = (await db.query<{ n: number }>(`select count(*)::int as n from parts p ${whereSql}`, params))[0]!.n;
  params.push(f.limit, f.offset);
  const rows = await db.query(
    `select p.*, b.price_cents as best_price, b.retailer_name as best_retailer, b.retailer_slug as best_retailer_slug,
            b.url as best_url, b.checked_at as best_checked,
            (select count(*)::int from offers o where o.part_id = p.id) as offer_count
       from parts p
       left join lateral (
         select o.price_cents, o.url, o.checked_at, r.name as retailer_name, r.slug as retailer_slug
           from offers o join retailers r on r.id = o.retailer_id
          where o.part_id = p.id and o.stock <> 'out'
          order by o.price_cents asc, r.name asc
          limit 1) b on true
       ${whereSql}
      order by p.category, p.brand, p.name
      limit $${params.length - 1} offset $${params.length}`,
    params,
  );
  return { items: rows.map(rowToPartDto), total };
}

export async function getPartBySlug(db: Db, slug: string): Promise<Part | null> {
  const rows = await db.query('select * from parts where slug = $1', [slug]);
  return rows[0] ? rowToPart(rows[0]) : null;
}

export async function getPartsBySlugs(db: Db, slugs: string[]): Promise<Part[]> {
  if (!slugs.length) return [];
  const rows = await db.query('select * from parts where slug = any($1::text[])', [slugs]);
  return rows.map(rowToPart);
}

/** All offers for a part: available ones first, cheapest first. */
export async function getOffers(db: Db, partId: number): Promise<Offer[]> {
  const rows = await db.query(
    `select o.*, r.name as retailer_name, r.slug as retailer_slug
       from offers o join retailers r on r.id = o.retailer_id
      where o.part_id = $1
      order by (o.stock = 'out'), o.price_cents asc, r.name`,
    [partId],
  );
  return rows.map((r) => ({
    retailer: r.retailer_name,
    retailerSlug: r.retailer_slug,
    priceCents: r.price_cents,
    shippingCents: r.shipping_cents,
    stock: r.stock as Stock,
    url: r.url,
    note: r.note,
    checkedAt: iso(r.checked_at),
  }));
}

/**
 * Price changes for a part over the last `days` days, plus each store's last change before then (its price
 * when the period started), oldest first.
 */
export async function getPriceHistory(db: Db, partId: number, days = 90) {
  const rows = await db.query(
    `select * from (
       select r.slug as retailer_slug, r.name as retailer, h.price_cents, h.stock, h.recorded_at
         from price_history h join retailers r on r.id = h.retailer_id
        where h.part_id = $1 and h.recorded_at > now() - ($2::int * interval '1 day')
       union all
       select * from (
         select distinct on (h.retailer_id) r.slug, r.name, h.price_cents, h.stock, h.recorded_at
           from price_history h join retailers r on r.id = h.retailer_id
          where h.part_id = $1 and h.recorded_at <= now() - ($2::int * interval '1 day')
          order by h.retailer_id, h.recorded_at desc
       ) before_period
     ) x order by recorded_at`,
    [partId, days],
  );
  return rows.map((r) => ({ retailer: r.retailer, retailerSlug: r.retailer_slug, priceCents: r.price_cents, stock: r.stock, recordedAt: iso(r.recorded_at) }));
}

export async function listRetailers(db: Db) {
  const rows = await db.query(
    `select r.slug, r.name, r.website, r.enabled, (r.feed_url is not null) as has_feed,
            (select max(finished_at) from ingest_runs i where i.retailer_id = r.id and i.status = 'ok') as last_ok,
            (select count(*)::int from offers o where o.retailer_id = r.id) as offer_count
       from retailers r order by r.name`,
  );
  return rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    website: r.website,
    enabled: r.enabled,
    hasFeed: r.has_feed,
    lastSuccessfulIngest: r.last_ok ? iso(r.last_ok) : null,
    offerCount: r.offer_count,
  }));
}

/** Parts by slug with their cheapest available offer (any status, so a build's own added case is included). */
export async function getPricedPartsBySlugs(db: Db, slugs: string[]): Promise<PartDto[]> {
  if (!slugs.length) return [];
  const rows = await db.query(
    `select p.*, b.price_cents as best_price, b.retailer_name as best_retailer, b.retailer_slug as best_retailer_slug,
            b.url as best_url, b.checked_at as best_checked, 0 as offer_count
       from parts p
       left join lateral (
         select o.price_cents, o.url, o.checked_at, r.name as retailer_name, r.slug as retailer_slug
           from offers o join retailers r on r.id = o.retailer_id
          where o.part_id = p.id and o.stock <> 'out'
          order by o.price_cents asc, r.name asc
          limit 1) b on true
      where p.slug = any($1::text[])`,
    [slugs],
  );
  return rows.map(rowToPartDto);
}
