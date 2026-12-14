import { describe, expect, it } from 'vitest';
import { dailyLowest } from './priceHistory';

const now = Date.parse('2026-12-14T12:00:00Z');
const p = (retailerSlug: string, priceCents: number, recordedAt: string, stock = 'in') => ({ retailerSlug, priceCents, stock, recordedAt });

describe('dailyLowest', () => {
  it('carries each store price forward and takes the lowest in stock each day', () => {
    const t = dailyLowest(
      [
        p('pgrid', 60000, '2026-12-01T00:00:00Z'), // before the period: the starting price
        p('umart', 59000, '2026-12-11T03:00:00Z'),
        p('umart', 61000, '2026-12-12T03:00:00Z', 'out'),
        p('pgrid', 57000, '2026-12-14T01:00:00Z'),
      ],
      5,
      now,
    );
    expect(t.days).toEqual([
      { date: '2026-12-10', lowestCents: 60000 },
      { date: '2026-12-11', lowestCents: 59000 },
      { date: '2026-12-12', lowestCents: 59000 }, // Umart was still $590 earlier that day
      { date: '2026-12-13', lowestCents: 60000 },
      { date: '2026-12-14', lowestCents: 57000 },
    ]);
    expect(t.low).toEqual({ cents: 57000, date: '2026-12-14' });
    expect(t.high).toEqual({ cents: 60000, date: '2026-12-10' });
    expect(t.usualCents).toBe(59000);
    expect(t.daysWithPrice).toBe(5);
  });

  it('leaves out days before the first price and shows no price while every store is out of stock', () => {
    const t = dailyLowest([p('umart', 10000, '2026-12-12T05:00:00Z', 'out'), p('umart', 9000, '2026-12-14T05:00:00Z')], 30, now);
    expect(t.days).toEqual([
      { date: '2026-12-12', lowestCents: null },
      { date: '2026-12-13', lowestCents: null },
      { date: '2026-12-14', lowestCents: 9000 },
    ]);
    expect(t.daysWithPrice).toBe(1);
  });

  it('handles no history', () => {
    expect(dailyLowest([], 90, now)).toEqual({ days: [], low: null, high: null, usualCents: null, daysWithPrice: 0 });
  });
});
