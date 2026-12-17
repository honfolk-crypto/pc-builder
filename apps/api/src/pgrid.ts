import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isOddPrice, parsePgridHistory, type PgridHistoryRow, type PricePoint } from '@pcbuilder/shared';
import type { Db } from './db';
import { importPrices, readPriceCsv, type PriceRow } from './prices';

/**
 * Daily Pgrid refresh. Pgrid (https://pgrid.app/au) has no download of its day-by-day prices, only a public,
 * key-free MCP server that gives today's lowest price, a 90-day summary and the last 90 days' daily prices per product.
 * Once a day the site asks it for every product in pgrid-history.csv, updates the `Pgrid` prices, saves the summary in
 * pgrid_snapshots and the daily prices in pgrid_daily, so the price history charts move forward one day each day.
 */
export const PGRID_MCP_URL = 'https://www.pgrid.app/mcp';
export const PGRID_HISTORY_CSV = fileURLToPath(new URL('../../../packages/shared/data/pgrid-history.csv', import.meta.url));

/** The parts of Pgrid's get_product answer that we use. */
export interface PgridProduct {
  price?: { amount: number | null; retailer_count?: number; requires_coupon?: boolean } | null;
  price_history?: {
    lowest_30_days?: { amount: number; date: string } | null;
    lowest_90_days?: { amount: number; date: string } | null;
    highest_90_days?: { amount: number; date: string } | null;
    usual_90_days?: number | null;
    days_recorded_90_days?: number | null;
  } | null;
  /** Pgrid's lowest price for each of the last 90 days, from the answer's `_meta` (what Pgrid's own chart draws). */
  daily?: { date: string; price: number | null }[];
}

export interface PgridClient {
  getProduct(pgrid: string): Promise<PgridProduct>;
}

type Fetch = typeof fetch;

/** Read one JSON-RPC answer from a plain JSON or an event-stream (SSE) response. */
async function readRpc(res: Response, id: number): Promise<any> {
  const text = await res.text();
  if (!res.ok) throw new Error(`Pgrid answered ${res.status}: ${text.slice(0, 200)}`);
  const messages = (res.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)))
    : [JSON.parse(text)];
  const msg = messages.flat().find((m) => m && m.id === id);
  if (!msg) throw new Error('Pgrid sent no answer');
  if (msg.error) throw new Error(`Pgrid error: ${msg.error.message ?? JSON.stringify(msg.error)}`);
  return msg.result;
}

/** A small client for Pgrid's MCP server (Streamable HTTP, no sign-in). */
export function pgridMcpClient(url = PGRID_MCP_URL, fetchImpl: Fetch = fetch): PgridClient {
  let session: string | null = null;
  let ready: Promise<void> | null = null;
  let nextId = 1;
  const post = (body: unknown) =>
    fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(session ? { 'mcp-session-id': session } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  const start = async () => {
    const id = nextId++;
    const res = await post({
      jsonrpc: '2.0', id, method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'pick-me-mate-daily-prices', version: '1' } },
    });
    session = res.headers.get('mcp-session-id');
    await readRpc(res, id);
    await (await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).text();
  };
  return {
    async getProduct(pgrid) {
      ready ??= start();
      await ready;
      const id = nextId++;
      const result = await readRpc(await post({
        jsonrpc: '2.0', id, method: 'tools/call',
        params: { name: 'get_product', arguments: { pgrid_url: `https://pgrid.app/au/${pgrid}` } },
      }), id);
      if (result?.isError) throw new Error(`Pgrid could not find ${pgrid}`);
      const daily = result?._meta?.['pgrid.app/daily_prices']?.points;
      const withDaily = (p: PgridProduct): PgridProduct => (Array.isArray(daily) ? { ...p, daily } : p);
      if (result?.structuredContent) return withDaily(result.structuredContent as PgridProduct);
      const text = (result?.content ?? []).find((c: { type: string }) => c.type === 'text')?.text;
      if (!text) throw new Error(`Pgrid sent nothing for ${pgrid}`);
      return withDaily(JSON.parse(text) as PgridProduct);
    },
  };
}

const toCents = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 100) : null);
const point = (p: { amount: number; date: string } | null | undefined): PricePoint | null => {
  const c = toCents(p?.amount);
  return c != null && p?.date ? { cents: c, date: p.date } : null;
};

/** Today's date in Australia (the site's stores are Australian), as year-month-day. */
export function auDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Turn Pgrid's answer into a row like the ones in pgrid-history.csv. */
export function productToRow(pgrid: string, parts: string[], p: PgridProduct, day: string): PgridHistoryRow {
  const h = p.price_history ?? {};
  return {
    pgrid,
    parts,
    priceCents: toCents(p.price?.amount),
    stores: p.price?.retailer_count ?? 0,
    coupon: !!p.price?.requires_coupon,
    low30: point(h.lowest_30_days),
    low90: point(h.lowest_90_days),
    high90: point(h.highest_90_days),
    usualCents: toCents(h.usual_90_days),
    days: h.days_recorded_90_days ?? 0,
    checked: day,
  };
}

/** The note shown next to a Pgrid price, with today's store count. GPU notes keep their "this model may cost more". */
export function pgridNote(previous: string | null, stores: number, coupon: boolean): string {
  const count = `${stores} AU store${stores === 1 ? '' : 's'}`;
  if (previous && /^From price:/.test(previous)) return previous.replace(/\d+ AU stores?/, count);
  return `Lowest price across ${count} in the last 24h${coupon ? '; needs a coupon' : ''}`;
}

export interface PgridRefreshStats {
  day: string;
  products: number;
  saved: number;
  failed: string[];
  prices: { created: number; updated: number; unchanged: number };
}

/** Ask Pgrid for every product, save today's snapshot and update the Pgrid prices. Safe to run more than once a day. */
export async function refreshPgrid(
  db: Db,
  { client = pgridMcpClient(), now = new Date(), pauseMs = 250, csv = readFileSync(PGRID_HISTORY_CSV, 'utf8') }: { client?: PgridClient; now?: Date; pauseMs?: number; csv?: string } = {},
): Promise<PgridRefreshStats> {
  const day = auDay(now);
  const products = parsePgridHistory(csv);
  const csvPrices = new Map(readPriceCsv().rows.filter((r) => r.retailer === 'Pgrid').map((r) => [r.part, r]));
  // The live Pgrid offers, so an out-of-stock part keeps its last real price, not the older one in prices.csv.
  const liveOffers = new Map(
    (await db.query<{ part: string; price_cents: number; note: string | null }>(
      `select p.slug as part, o.price_cents, o.note from offers o
         join parts p on p.id = o.part_id join retailers r on r.id = o.retailer_id where r.slug = 'pgrid'`,
    )).map((r) => [r.part, { priceCents: r.price_cents, note: r.note }]),
  );
  const priceRows: PriceRow[] = [];
  const failed: string[] = [];
  let saved = 0;
  for (const [i, product] of products.entries()) {
    if (i && pauseMs) await new Promise((r) => setTimeout(r, pauseMs)); // go gently on Pgrid's server
    let row: PgridHistoryRow;
    try {
      const answer = await client.getProduct(product.pgrid);
      row = productToRow(product.pgrid, product.parts, answer, day);
      await db.query(
        `insert into pgrid_snapshots (pgrid, day, price_cents, stores, coupon, low30_cents, low30_date, low90_cents, low90_date,
           high90_cents, high90_date, usual_cents, days, checked_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now())
         on conflict (pgrid, day) do update set price_cents = excluded.price_cents, stores = excluded.stores, coupon = excluded.coupon,
           low30_cents = excluded.low30_cents, low30_date = excluded.low30_date, low90_cents = excluded.low90_cents,
           low90_date = excluded.low90_date, high90_cents = excluded.high90_cents, high90_date = excluded.high90_date,
           usual_cents = excluded.usual_cents, days = excluded.days, checked_at = now()`,
        [row.pgrid, day, row.priceCents, row.stores, row.coupon, row.low30?.cents ?? null, row.low30?.date ?? null,
          row.low90?.cents ?? null, row.low90?.date ?? null, row.high90?.cents ?? null, row.high90?.date ?? null,
          row.usualCents, row.days],
      );
      for (const d of answer.daily ?? []) {
        const c = toCents(d.price);
        if (c == null || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
        await db.query(
          'insert into pgrid_daily (pgrid, day, price_cents) values ($1,$2,$3) on conflict (pgrid, day) do update set price_cents = excluded.price_cents',
          [row.pgrid, d.date, c],
        );
      }
    } catch (err) {
      // One bad answer (or a value the database refuses) skips this product, not the whole run.
      failed.push(`${product.pgrid}: ${err instanceof Error ? err.message : err}`);
      continue;
    }
    saved++;
    // A listing mistake stays out of the live price; the snapshot keeps it and the chart already hides it.
    if (row.priceCents != null && isOddPrice(row.priceCents, row.usualCents)) {
      failed.push(`${product.pgrid}: price ${row.priceCents / 100} is far from the usual ${row.usualCents! / 100}, not used`);
      continue;
    }
    for (const part of row.parts) {
      const sheet = csvPrices.get(part);
      // No store has it today: keep the last price but mark it out of stock, so it isn't shown as a current price.
      const out = row.priceCents == null;
      const priceCents = row.priceCents ?? liveOffers.get(part)?.priceCents ?? sheet?.priceCents;
      if (priceCents == null) continue;
      priceRows.push({
        line: 0, part, retailer: 'Pgrid', priceCents, shippingCents: null, stock: out ? 'out' : 'in', checked: day,
        url: `https://pgrid.app/au/${row.pgrid}`,
        note: out ? 'No AU store has it in stock right now' : pgridNote(sheet?.note ?? liveOffers.get(part)?.note ?? null, row.stores, row.coupon),
      });
    }
  }
  const stats = priceRows.length ? await importPrices(db, priceRows) : { created: 0, updated: 0, unchanged: 0 };
  return { day, products: products.length, saved, failed, prices: { created: stats.created, updated: stats.updated, unchanged: stats.unchanged } };
}

/** When the last daily refresh finished, or null if it never ran on this database. */
export async function lastPgridRefresh(db: Db): Promise<Date | null> {
  const r = (await db.query<{ at: Date | string | null }>('select max(checked_at) as at from pgrid_snapshots'))[0];
  return r?.at ? new Date(r.at) : null;
}

/**
 * Keep Pgrid prices fresh while the server runs: check on start and every hour, and refresh when the last refresh is
 * more than 20 hours old. The free Render plan sleeps the server when nobody visits, so a scheduled GitHub Action
 * wakes it once a day (.github/workflows/daily-prices.yml); waking it starts this check.
 */
export function startDailyPgrid(db: Db, { client, log = console }: { client?: PgridClient; log?: Pick<Console, 'log' | 'error'> } = {}) {
  let running = false;
  const check = async () => {
    if (running) return;
    running = true;
    try {
      const last = await lastPgridRefresh(db);
      if (last && Date.now() - last.getTime() < 20 * 3600e3) return;
      const s = await refreshPgrid(db, { client });
      log.log(`Pgrid refresh ${s.day}: ${s.saved}/${s.products} products saved, prices ${s.prices.updated} changed, ${s.prices.unchanged} same` +
        (s.failed.length ? `; ${s.failed.length} failed (first: ${s.failed[0]})` : ''));
    } catch (err) {
      log.error('Pgrid refresh failed', err);
    } finally {
      running = false;
    }
  };
  const first = setTimeout(check, 5_000);
  const hourly = setInterval(check, 3600e3);
  hourly.unref();
  first.unref();
  return () => {
    clearTimeout(first);
    clearInterval(hourly);
  };
}

/** For the price history page: the newest snapshot per product, and each product's daily prices (last `days` days). */
export async function readPgridSnapshots(db: Db, days = 90) {
  const rows = await db.query<Record<string, any>>(
    `select distinct on (pgrid) pgrid, to_char(day, 'YYYY-MM-DD') as day, price_cents, stores, coupon,
       low30_cents, to_char(low30_date, 'YYYY-MM-DD') as low30_date, low90_cents, to_char(low90_date, 'YYYY-MM-DD') as low90_date,
       high90_cents, to_char(high90_date, 'YYYY-MM-DD') as high90_date, usual_cents, days
     from pgrid_snapshots order by pgrid, day desc`,
  );
  const latest = new Map<string, Omit<PgridHistoryRow, 'parts'>>();
  const pt = (c: number | null, d: string | null) => (c != null && d ? { cents: c, date: d } : null);
  for (const r of rows) {
    latest.set(r.pgrid, {
      pgrid: r.pgrid, priceCents: r.price_cents, stores: r.stores, coupon: r.coupon,
      low30: pt(r.low30_cents, r.low30_date), low90: pt(r.low90_cents, r.low90_date), high90: pt(r.high90_cents, r.high90_date),
      usualCents: r.usual_cents, days: r.days, checked: r.day,
    });
  }
  const daily = new Map<string, PricePoint[]>();
  const dayRows = await db.query<{ pgrid: string; day: string; price_cents: number }>(
    `select d.pgrid, to_char(d.day, 'YYYY-MM-DD') as day, d.price_cents
       from pgrid_daily d join (select pgrid, max(day) as last from pgrid_daily group by pgrid) m on m.pgrid = d.pgrid
      where d.day > m.last - $1::int order by d.day`,
    [days],
  );
  for (const r of dayRows) (daily.get(r.pgrid) ?? daily.set(r.pgrid, []).get(r.pgrid)!).push({ cents: r.price_cents, date: r.day });
  return { latest, daily };
}
