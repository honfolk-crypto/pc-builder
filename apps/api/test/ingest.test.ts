import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { feedConfigSchema, parseFeed } from '../src/ingest/feed';
import { ingestRetailer } from '../src/ingest/run';
import { ADMIN_KEY, createTestApp } from './helpers';

const jsonCfg = feedConfigSchema.parse({
  format: 'json',
  itemsPath: 'products',
  fields: { sku: 'id', title: 'name', mpn: 'mpn', price: 'price.amount', stock: 'availability', url: 'link', shipping: 'shipping' },
});
const csvCfg = feedConfigSchema.parse({
  format: 'csv',
  delimiter: ';',
  fields: { sku: 'SKU', title: 'Title', mpn: 'MPN', price: 'Price', stock: 'Stock', url: 'URL' },
});

describe('parseFeed', () => {
  it('reads a JSON feed with nested fields and skips unusable rows', () => {
    const body = JSON.stringify({
      products: [
        { id: 'A1', name: 'Case A', mpn: 'MPN-A', price: { amount: '$1,299.50' }, availability: 'In Stock', link: 'https://x/a', shipping: 12 },
        { id: 'A2', name: 'Case B', price: { amount: 80 }, availability: 'Sold out' },
        { id: 'A3', name: 'No price' },
        { name: 'No sku', price: { amount: 5 } },
      ],
    });
    const { rows, skipped } = parseFeed(body, jsonCfg);
    expect(skipped).toBe(2);
    expect(rows).toEqual([
      { sku: 'A1', title: 'Case A', mpn: 'MPN-A', priceCents: 129950, shippingCents: 1200, stock: 'in', url: 'https://x/a' },
      { sku: 'A2', title: 'Case B', mpn: null, priceCents: 8000, shippingCents: null, stock: 'out', url: null },
    ]);
  });

  it('reads a CSV feed with a custom delimiter', () => {
    const body = 'SKU;Title;MPN;Price;Stock;URL\nC1;Fan;FAN-1;19.95;yes;https://x/c1\nC2;Cable;;5;maybe;\n';
    const { rows } = parseFeed(body, csvCfg);
    expect(rows.map((r) => [r.sku, r.priceCents, r.stock])).toEqual([
      ['C1', 1995, 'in'],
      ['C2', 500, 'unknown'],
    ]);
  });

  it('can read prices already in cents', () => {
    const cfg = feedConfigSchema.parse({ ...jsonCfg, priceUnit: 'cents' });
    const { rows } = parseFeed(JSON.stringify({ products: [{ id: 'X', name: 'N', price: { amount: 14900 } }] }), cfg);
    expect(rows[0]!.priceCents).toBe(14900);
  });

  it('explains a feed that does not match the config', () => {
    expect(() => parseFeed('{"items":[]}', jsonCfg)).toThrow(/No array at "products"/);
  });
});

describe('ingestRetailer', () => {
  let app: FastifyInstance;
  let db: Db;
  beforeAll(async () => {
    ({ app, db } = await createTestApp());
    // Give one part an MPN so feeds can match it, and configure a retailer through the admin API.
    await db.query("update parts set mpn = 'LAN216-BLK' where slug = 'case-lian-li-lancool-216'");
    const res = await app.inject({
      method: 'PUT',
      url: '/api/admin/retailers/umart',
      headers: { 'x-admin-key': ADMIN_KEY },
      payload: { feedUrl: 'https://feeds.example.com/umart.json', feedConfig: jsonCfg, enabled: true },
    });
    expect(res.statusCode).toBe(200);
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await db.close();
  });

  const feed = (price: number) =>
    JSON.stringify({
      products: [
        { id: 'UM-100', name: 'Lian Li Lancool 216', mpn: 'lan216-blk', price: { amount: price }, availability: 'in stock', link: 'https://umart/um-100' },
        { id: 'UM-200', name: 'Some other case', mpn: 'OTHER-1', price: { amount: 120 }, availability: 'in stock' },
      ],
    });

  it('matches by MPN, queues unknown products, and records changes only', async () => {
    const first = await ingestRetailer(db, 'umart', async () => feed(139));
    expect(first).toMatchObject({ total: 2, matched: 1, unmatched: 1, created: 1, updated: 0 });

    const same = await ingestRetailer(db, 'umart', async () => feed(139));
    expect(same).toMatchObject({ created: 0, updated: 0, unchanged: 1 });

    const cheaper = await ingestRetailer(db, 'umart', async () => feed(129));
    expect(cheaper).toMatchObject({ updated: 1 });

    const history = await db.query("select price_cents from price_history h join retailers r on r.id = h.retailer_id where r.slug = 'umart' order by h.id");
    expect(history.map((h) => h.price_cents)).toEqual([13900, 12900]);

    const runs = await db.query("select status from ingest_runs order by id");
    expect(runs.map((r) => r.status)).toEqual(['ok', 'ok', 'ok']);
  });

  it('lets an admin match a queued product to a part', async () => {
    const queued = JSON.parse((await app.inject({ url: '/api/admin/unmatched?retailer=umart', headers: { 'x-admin-key': ADMIN_KEY } })).body).unmatched;
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ retailer_sku: 'UM-200', price_cents: 12000 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/match',
      headers: { 'x-admin-key': ADMIN_KEY },
      payload: { retailer: 'umart', retailerSku: 'UM-200', partSlug: 'case-nzxt-h5-flow-2024' },
    });
    expect(res.statusCode).toBe(200);
    const best = JSON.parse((await app.inject('/api/parts?category=case&q=h5%20flow')).body).items[0].best;
    expect(best).toMatchObject({ priceCents: 12000, retailer: 'Umart' });
    const left = JSON.parse((await app.inject({ url: '/api/admin/unmatched', headers: { 'x-admin-key': ADMIN_KEY } })).body).unmatched;
    expect(left).toHaveLength(0);

    // The saved mapping means the next feed run matches that SKU without an MPN.
    const again = await ingestRetailer(db, 'umart', async () => feed(129));
    expect(again).toMatchObject({ matched: 2, unmatched: 0 });
  });

  it('records a failed run when the feed cannot be fetched', async () => {
    await expect(ingestRetailer(db, 'umart', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    const last = (await db.query('select status, error from ingest_runs order by id desc limit 1'))[0]!;
    expect(last).toMatchObject({ status: 'failed', error: 'boom' });
  });

  it('refuses retailers without a feed', async () => {
    await expect(ingestRetailer(db, 'scorptec')).rejects.toThrow(/no feed configured/);
    await expect(ingestRetailer(db, 'nobody')).rejects.toThrow(/Unknown retailer/);
  });
});
