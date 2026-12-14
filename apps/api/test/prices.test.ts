import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { PRESET_BUILDS } from '@pcbuilder/shared';
import { formatCoverage, importPrices, parsePriceCsv, priceCoverage, readPriceCsv } from '../src/prices';
import { createTestDb } from './helpers';

const known = ['case-lian-li-lancool-216', 'cpu-amd-ryzen-7-7800x3d'];
const header = 'part,retailer,price,shipping,stock,checked,url,note\n';

describe('parsePriceCsv', () => {
  it('reads prices, shipping, stock words and dates', () => {
    const { rows, errors } = parsePriceCsv(
      header +
        'cpu-amd-ryzen-7-7800x3d,Umart,"$1,099.00",9.95,In stock,2026-12-10,https://www.umart.com.au/x,\n' +
        'cpu-amd-ryzen-7-7800x3d,Mwave,599,,,,,\n' +
        ',,,,,,,\n',
      known,
    );
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ part: 'cpu-amd-ryzen-7-7800x3d', retailer: 'Umart', priceCents: 109900, shippingCents: 995, stock: 'in', checked: '2026-12-10' });
    expect(rows[1]).toMatchObject({ priceCents: 59900, shippingCents: null, stock: 'unknown', checked: null, url: null });
  });

  it('explains mistakes with line numbers and suggests the right part', () => {
    const { rows, errors } = parsePriceCsv(
      header +
        'cpu-amd-ryzen-7-7800x3,Umart,599,,,,,\n' +
        'case-lian-li-lancool-216,Umart,cheap,,maybe,10/12/2026,www.x.com,\n' +
        'case-lian-li-lancool-216,Mwave,149,,,,,\n' +
        'case-lian-li-lancool-216,mwave,150,,,,,\n',
      known,
    );
    expect(rows).toHaveLength(1);
    expect(errors[0]).toMatch(/^Line 2: .*did you mean "cpu-amd-ryzen-7-7800x3d"/);
    expect(errors[1]).toMatch(/^Line 3: .*not a price.*stock "maybe".*2026-12-31.*https/);
    expect(errors[2]).toMatch(/^Line 5: same part and retailer as line 4/);
  });

  it('rejects a file without the needed columns', () => {
    expect(parsePriceCsv('name,cost\nx,1\n').errors[0]).toMatch(/Missing column/);
  });

  it('accepts the prices.csv that ships with the site', () => {
    const { rows, errors } = readPriceCsv();
    expect(errors).toEqual([]);
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe('importPrices', () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  });
  afterAll(async () => {
    await db.close();
  });

  const offers = () =>
    db.query<{ retailer: string; price_cents: number; stock: string; note: string | null }>(
      `select r.name as retailer, o.price_cents, o.stock, o.note from offers o join retailers r on r.id = o.retailer_id
        join parts p on p.id = o.part_id
        where p.slug = 'cpu-amd-ryzen-7-7800x3d' and r.slug in ('umart', 'jb-hi-fi') order by r.name`,
    );

  it('adds, updates and records history, creating unknown retailers', async () => {
    const first = parsePriceCsv(header + 'cpu-amd-ryzen-7-7800x3d,Umart,599,,in,2026-12-01,,\ncpu-amd-ryzen-7-7800x3d,JB Hi-Fi,629,,,,,\n', known);
    expect(await importPrices(db, first.rows)).toMatchObject({ created: 2, updated: 0, newRetailers: ['JB Hi-Fi'] });

    const second = parsePriceCsv(header + 'cpu-amd-ryzen-7-7800x3d,umart,579,,in,2026-12-08,,sale\ncpu-amd-ryzen-7-7800x3d,JB Hi-Fi,629,,,,,\n', known);
    expect(await importPrices(db, second.rows)).toMatchObject({ created: 0, updated: 1, unchanged: 1, newRetailers: [] });

    expect(await offers()).toEqual([
      { retailer: 'JB Hi-Fi', price_cents: 62900, stock: 'unknown', note: null },
      { retailer: 'Umart', price_cents: 57900, stock: 'in', note: 'sale' },
    ]);
    const history = await db.query<{ price_cents: number }>(
      `select h.price_cents from price_history h join retailers r on r.id = h.retailer_id where r.slug = 'umart' order by h.recorded_at`,
    );
    expect(history.map((h) => h.price_cents)).toEqual([59900, 57900]);
  });

  it('keeps existing prices when asked not to overwrite (used when seeding)', async () => {
    const rows = parsePriceCsv(header + 'cpu-amd-ryzen-7-7800x3d,Umart,1,,,,,\n', known).rows;
    expect(await importPrices(db, rows, { overwrite: false })).toMatchObject({ unchanged: 1 });
    expect((await offers()).find((o) => o.retailer === 'Umart')?.price_cents).toBe(57900);
  });
});

describe('priceCoverage', () => {
  const preset = PRESET_BUILDS[0]!.parts.cpu!;
  const parts = [
    { slug: 'case-lian-li-lancool-216', category: 'case', mpn: 'LAN216X', samplePriceCents: null },
    { slug: 'case-other', category: 'case', mpn: null, samplePriceCents: 9900 },
    { slug: preset, category: 'cpu', mpn: 'X1', samplePriceCents: null },
  ];
  const { rows } = parsePriceCsv(
    header + 'case-lian-li-lancool-216,Umart,149,,in,2026-12-10,,\n' + `${preset},Umart,299,,out,2026-11-01,,\n`,
    parts.map((p) => p.slug),
  );

  it('counts store, sample and missing prices per category, ignoring out-of-stock rows', () => {
    const c = priceCoverage(parts, rows, { today: new Date('2026-12-14') });
    expect(c.categories.find((x) => x.category === 'case')).toEqual({ category: 'case', parts: 2, storePriced: 1, sampleOnly: 1, unpriced: 0, withMpn: 1 });
    expect(c.categories.find((x) => x.category === 'cpu')).toMatchObject({ storePriced: 0, unpriced: 1 });
    expect(c.total).toMatchObject({ parts: 3, storePriced: 1, sampleOnly: 1, unpriced: 1, withMpn: 2 });
  });

  it('flags old price rows and ready-made build parts without a store price', () => {
    const c = priceCoverage(parts, rows, { today: new Date('2026-12-14') });
    expect(c.stale.map((r) => r.part)).toEqual([preset]);
    expect(c.presetsMissing).toEqual([preset]);
    expect(formatCoverage(c)).toMatch(/1 part\(s\) in the ready-made builds/);
  });
});
