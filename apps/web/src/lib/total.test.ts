import { describe, expect, it } from 'vitest';
import type { PartDto } from '@pcbuilder/shared';
import { buildTotal, totalNote, totalSourceShort, totalSourceTiny } from './total';

const part = (category: string, slug: string, price: { store?: string; cents?: number; sample?: number }): PartDto =>
  ({
    category, slug, brand: 'Test', name: slug, type: null, specs: {}, image: null,
    best: price.cents != null ? { priceCents: price.cents, retailer: price.store ?? 'Pgrid', retailerSlug: (price.store ?? 'pgrid').toLowerCase(), checkedAt: '2026-12-17' } : null,
    samplePriceCents: price.sample ?? null,
  }) as unknown as PartDto;

describe('build total price labels', () => {
  const state = {
    parts: {
      cpu: part('cpu', 'cpu-a', { store: 'Scorptec', cents: 30000 }),
      gpu: part('gpu', 'gpu-a', { cents: 60000 }),
      ram: part('ram', 'ram-a', { sample: 12000 }),
      psu: part('psu', 'psu-a', {}),
    },
    extra: [],
    fans: {},
    radPos: undefined,
  } as any;

  it('counts each kind of price that goes into the total', () => {
    const t = buildTotal(state);
    expect(t.cents).toBe(102000);
    expect(t.sources).toEqual({ store: 1, pgrid: 1, sample: 1 });
    expect(t.unpriced).toBe(1);
  });

  it('labels a mixed total and says which parts have no price', () => {
    const t = buildTotal(state);
    expect(totalSourceShort(t.sources)).toBe('1 store · 1 Pgrid · 1 sample');
    expect(totalSourceTiny(t.sources)).toBe('mixed prices');
    expect(totalNote(t)).toMatch(/1 store price, 1 Pgrid lowest price .* and 1 sample price/);
    expect(totalNote(t)).toMatch(/1 part has no price yet/);
  });

  it('names a single kind of price plainly', () => {
    expect(totalSourceShort({ store: 0, pgrid: 0, sample: 4 })).toBe('sample prices');
    expect(totalSourceShort({ store: 0, pgrid: 3, sample: 0 })).toBe('Pgrid lowest prices');
    expect(totalSourceShort({ store: 0, pgrid: 0, sample: 0 })).toBe('');
  });
});
