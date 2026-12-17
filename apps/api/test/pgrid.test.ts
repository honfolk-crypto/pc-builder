import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auDay, lastPgridRefresh, pgridMcpClient, pgridNote, refreshPgrid, startDailyPgrid, type PgridClient, type PgridProduct } from '../src/pgrid';
import { createTestApp } from './helpers';

const product = (amount: number | null, stores = 4, daily: PgridProduct['daily'] = []): PgridProduct => ({
  daily,
  price: { amount, retailer_count: stores, requires_coupon: false },
  price_history: {
    lowest_30_days: { amount: 540, date: '2026-12-01' },
    lowest_90_days: { amount: 520, date: '2026-10-08' },
    highest_90_days: { amount: 650, date: '2026-11-20' },
    usual_90_days: 590,
    days_recorded_90_days: 90,
  },
});

/** A pretend Pgrid: the 9800X3D at the given price, everything else fails, so tests stay quick. */
const fakeClient = (amount: number | null, asked: string[] = [], daily: PgridProduct['daily'] = []): PgridClient => ({
  async getProduct(pgrid) {
    asked.push(pgrid);
    if (pgrid !== 'cpus/ryzen-7-9800x3d') throw new Error('not in this test');
    return product(amount, 4, daily);
  },
});

describe('daily Pgrid refresh', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
    await ctx.db.close();
  });

  const pgridOffer = async () => {
    const body = (await ctx.app.inject('/api/parts/cpu-amd-ryzen-7-9800x3d')).json();
    return body.offers.find((o: { retailer: string }) => o.retailer === 'Pgrid');
  };

  it('saves a snapshot and updates the Pgrid price, store count and date', async () => {
    const day = auDay(new Date('2026-12-16T01:00:00Z'));
    const daily = [{ date: '2026-12-14', price: 560 }, { date: '2026-12-15', price: null }, { date: '2026-12-16', price: 555.5 }];
    const s = await refreshPgrid(ctx.db, { client: fakeClient(555.5, [], daily), now: new Date('2026-12-16T01:00:00Z'), pauseMs: 0 });
    expect(day).toBe('2026-12-16');
    expect(s.saved).toBe(1);
    expect(s.failed.length).toBe(s.products - 1);
    expect(s.prices.updated).toBe(1);
    const o = await pgridOffer();
    expect(o).toMatchObject({ priceCents: 55550, stock: 'in', note: 'Lowest price across 4 AU stores in the last 24h' });
    expect(await lastPgridRefresh(ctx.db)).not.toBeNull();
  });

  it('adds one point per day to the price history page and part chart', async () => {
    await refreshPgrid(ctx.db, { client: fakeClient(549, [], [{ date: '2026-12-16', price: 556 }, { date: '2026-12-17', price: 549 }]), now: new Date('2026-12-17T01:00:00Z'), pauseMs: 0 });
    // Running twice on the same day replaces that day's snapshot instead of adding another.
    await refreshPgrid(ctx.db, { client: fakeClient(548), now: new Date('2026-12-17T02:00:00Z'), pauseMs: 0 });
    const rows = await ctx.db.query<{ n: number }>("select count(*)::int as n from pgrid_snapshots where pgrid = 'cpus/ryzen-7-9800x3d'");
    expect(rows[0]!.n).toBe(2);
    // Pgrid's daily prices are kept day by day; a day Pgrid sends again is updated, a day with no price is skipped.
    const days = await ctx.db.query<{ day: string; price_cents: number }>("select to_char(day, 'YYYY-MM-DD') as day, price_cents from pgrid_daily where pgrid = 'cpus/ryzen-7-9800x3d' order by day");
    expect(days).toEqual([{ day: '2026-12-14', price_cents: 56000 }, { day: '2026-12-16', price_cents: 55600 }, { day: '2026-12-17', price_cents: 54900 }]);

    const body = (await ctx.app.inject('/api/price-history')).json();
    const item = body.items.find((i: { pgrid: string }) => i.pgrid === 'cpus/ryzen-7-9800x3d');
    expect(body.checked).toBe('2026-12-17');
    expect(item).toMatchObject({ priceCents: 54800, stores: 4, checked: '2026-12-17', usualCents: 59000 });
    expect(item.trend.points).toContainEqual({ cents: 55600, date: '2026-12-16', label: 'Daily price' });
    expect(item.trend.points).toContainEqual({ cents: 56000, date: '2026-12-14', label: 'Daily price' });
    expect(item.trend.points.at(-1)).toEqual({ cents: 54800, date: '2026-12-17', label: 'Today' });
    // Products the refresh couldn't reach keep the numbers from pgrid-history.csv.
    expect(body.items.find((i: { pgrid: string }) => i.pgrid === 'cpus/core-i3-12100').checked).toBe('2026-12-14');

    const hist = (await ctx.app.inject('/api/parts/cpu-amd-ryzen-7-9800x3d/history?days=365')).json();
    expect(hist.history.filter((h: { retailerSlug: string }) => h.retailerSlug === 'pgrid').map((h: { priceCents: number }) => h.priceCents))
      .toEqual(expect.arrayContaining([55550, 54900, 54800]));
  });

  it('marks a part out of stock, keeping its last price, when no store has it', async () => {
    await refreshPgrid(ctx.db, { client: fakeClient(null), now: new Date('2026-12-18T01:00:00Z'), pauseMs: 0 });
    // The last refreshed price ($548), not the older one in prices.csv.
    expect(await pgridOffer()).toMatchObject({ priceCents: 54800, stock: 'out', note: 'No AU store has it in stock right now' });
  });

  it('keeps a listing mistake out of the live price', async () => {
    await refreshPgrid(ctx.db, { client: fakeClient(549), now: new Date('2026-12-18T02:00:00Z'), pauseMs: 0 });
    const s = await refreshPgrid(ctx.db, { client: fakeClient(6), now: new Date('2026-12-18T03:00:00Z'), pauseMs: 0 });
    expect(s.failed.some((f) => f.startsWith('cpus/ryzen-7-9800x3d: price 6 '))).toBe(true);
    expect(await pgridOffer()).toMatchObject({ priceCents: 54900, stock: 'in' });
  });

  it('skips a product the database refuses instead of stopping the run', async () => {
    const bad: PgridClient = { async getProduct() { return { ...product(549), daily: [{ date: '2026-02-31', price: 549 }] }; } };
    const s = await refreshPgrid(ctx.db, { client: bad, now: new Date('2026-12-18T04:00:00Z'), pauseMs: 0 });
    expect(s.failed.length).toBe(s.products);
  });

  it('only refreshes when the last refresh is more than 20 hours old', async () => {
    const asked: string[] = [];
    const stop = startDailyPgrid(ctx.db, { client: fakeClient(500, asked), log: { log() {}, error() {} } });
    await new Promise((r) => setTimeout(r, 5_500));
    stop();
    expect(asked).toEqual([]); // the tests above just refreshed
  }, 10_000);
});

describe('pgridNote', () => {
  it('updates the store count and keeps GPU wording', () => {
    expect(pgridNote(null, 1, false)).toBe('Lowest price across 1 AU store in the last 24h');
    expect(pgridNote('Lowest price across 3 AU stores in the last 24h', 2, true)).toBe('Lowest price across 2 AU stores in the last 24h; needs a coupon');
    expect(pgridNote('From price: cheapest RTX 5070 card across 9 AU stores in the last 24h; this model may cost more', 12, false))
      .toBe('From price: cheapest RTX 5070 card across 12 AU stores in the last 24h; this model may cost more');
  });
});

describe('pgridMcpClient', () => {
  it('starts an MCP session and reads get_product from an event-stream answer', async () => {
    const calls: { body: any; session: string | null }[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      calls.push({ body, session: (init.headers as Record<string, string>)['mcp-session-id'] ?? null });
      if (body.method === 'initialize') {
        return new Response(JSON.stringify({ jsonrpc: '2.0', id: body.id, result: {} }), { headers: { 'content-type': 'application/json', 'mcp-session-id': 'abc' } });
      }
      if (body.method === 'notifications/initialized') return new Response(null, { status: 202 });
      const result = { _meta: { 'pgrid.app/daily_prices': { points: [{ date: '2026-12-16', price: 600 }] } }, content: [{ type: 'text', text: JSON.stringify(product(600)) }] };
      return new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', id: body.id, result })}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
    }) as typeof fetch;
    const client = pgridMcpClient('https://example.test/mcp', fetchImpl);
    const answer = await client.getProduct('cpus/ryzen-7-9800x3d');
    expect(answer.price?.amount).toBe(600);
    expect(answer.daily).toEqual([{ date: '2026-12-16', price: 600 }]);
    expect(calls.map((c) => c.body.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
    expect(calls[2]).toMatchObject({ session: 'abc', body: { params: { name: 'get_product', arguments: { pgrid_url: 'https://pgrid.app/au/cpus/ryzen-7-9800x3d' } } } });
  });
});
