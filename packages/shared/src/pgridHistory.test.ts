import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePgridHistory, pgridTrend } from './pgridHistory';

const csv = readFileSync(new URL('../data/pgrid-history.csv', import.meta.url), 'utf8');
const rows = parsePgridHistory(csv);
const prices = readFileSync(new URL('../data/prices.csv', import.meta.url), 'utf8');
const parts = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8')) as { slug: string }[];
const row = (p: string) => rows.find((r) => r.pgrid === p)!;

describe('pgrid-history.csv', () => {
  it('has one row for every Pgrid product in prices.csv, pointing at real parts', () => {
    const pgridUrls = new Set(prices.split('\n').filter((l) => l.split(',')[1] === 'Pgrid').map((l) => l.split(',')[6]!.replace('https://pgrid.app/au/', '')));
    expect(new Set(rows.filter((r) => r.parts.length).map((r) => r.pgrid))).toEqual(pgridUrls);
    const slugs = new Set(parts.map((p) => p.slug));
    for (const r of rows.filter((r) => pgridUrls.has(r.pgrid))) {
      expect(r.parts.length).toBeGreaterThan(0);
      for (const s of r.parts) expect(slugs.has(s), s).toBe(true);
    }
  });

  it('keeps Pgrid-only rows (older GPUs the site does not sell) to GPUs, with no parts', () => {
    const only = rows.filter((r) => !r.parts.length);
    expect(only.map((r) => r.pgrid)).toContain('gpus/geforce-rtx-4060');
    for (const r of only) expect(r.pgrid.startsWith('gpus/'), r.pgrid).toBe(true);
    expect(new Set(rows.map((r) => r.pgrid)).size).toBe(rows.length);
  });

  it('reads prices and dates', () => {
    expect(row('cpus/ryzen-7-9800x3d')).toMatchObject({
      priceCents: 57894, stores: 10, usualCents: 59900, days: 90,
      low90: { cents: 56857, date: '2026-10-08' }, high90: { cents: 65610, date: '2026-11-20' },
    });
    expect(row('hdds/seagate-barracuda-3-5in-2tb-7200rpm-smr-sata')).toMatchObject({ low90: null, usualCents: null, days: 0 });
  });
});

describe('pgridTrend', () => {
  it('compares today with the usual price', () => {
    const t = pgridTrend(row('cpus/ryzen-7-9800x3d'));
    expect(t.vsUsualCents).toBe(-2006);
    expect(t.verdict).toBe('below');
    expect(t.rangeLow).toBe(56857);
    expect(t.rangeHigh).toBe(65610);
    expect(t.points.map((p) => p.date)).toEqual(['2026-10-08', '2026-11-20', '2026-12-14']);
  });

  it('calls a price at or under the 90-day low the lowest', () => {
    expect(pgridTrend(row('cpus/core-ultra-9-285k')).verdict).toBe('lowest');
  });

  it('leaves listing mistakes out of the range', () => {
    const t = pgridTrend(row('hdds/seagate-barracuda-3-5in-16tb-7200rpm-cmr-sata'));
    expect(t.suspect).toEqual([{ cents: 600, date: '2026-12-11' }]);
    expect(t.rangeLow).toBe(78900);
    expect(t.points.some((p) => p.cents === 600)).toBe(false);
  });

  it('says new when Pgrid has too little history', () => {
    expect(pgridTrend(row('hdds/seagate-barracuda-3-5in-2tb-7200rpm-smr-sata')).verdict).toBe('new');
  });

  it('draws the daily prices the site saved between Pgrid\'s dated prices, leaving out mistakes and today', () => {
    const r = row('cpus/ryzen-7-9800x3d');
    const t = pgridTrend(r, [{ cents: 57000, date: '2026-12-01' }, { cents: 100, date: '2026-12-02' }, { cents: 1, date: r.checked }]);
    expect(t.points).toContainEqual({ cents: 57000, date: '2026-12-01', label: 'Daily price' });
    expect(t.points.some((p) => p.cents === 100 || p.cents === 1)).toBe(false);
    expect(t.points.map((p) => p.date)).toEqual([...t.points.map((p) => p.date)].sort());
  });
});
