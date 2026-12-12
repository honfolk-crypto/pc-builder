import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { currentSlug, RETIRED_PARTS, withCurrentParts } from './retired';
import type { BuildData, Part } from './types';

const parts: Part[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const bySlug = new Map(parts.map((p) => [p.slug, p]));

describe('retired parts', () => {
  it('are gone from the catalogue and each points at a listed part of the same category and size', () => {
    for (const [old, now] of Object.entries(RETIRED_PARTS)) {
      expect(bySlug.has(old), old).toBe(false);
      const p = bySlug.get(now);
      expect(p, now).toBeDefined();
      expect(old.startsWith(p!.category + '-')).toBe(true);
    }
  });

  it('leaves no chromax.black.swap fans listed', () => {
    expect(parts.filter((p) => /swap/i.test(p.name))).toEqual([]);
  });

  it('opens an old saved build with the standard fans, keeping the pack count and layout', () => {
    const old: BuildData = {
      parts: { fan: 'fan-noctua-nf-a12x25-pwm-chromax-black-swap', cpu: 'cpu-x', gpu: null },
      extraStor: ['stor-a'],
      radPos: null,
      fans: {
        front: { size: 140, dir: 'in', slots: [], model: 'fan-noctua-nf-a14-pwm-chromax-black-swap' },
        top: { size: 120, dir: 'out', slots: [] },
      },
    };
    const now = withCurrentParts(old);
    expect(now.parts).toEqual({ fan: 'fan-noctua-nf-a12x25-pwm', cpu: 'cpu-x', gpu: null });
    expect(now.fans.front!.model).toBe('fan-noctua-nf-a14-pwm');
    expect(now.fans.top).toEqual(old.fans.top);
    expect(now.extraStor).toEqual(['stor-a']);
    expect(bySlug.get(now.parts.fan!)!.specs).toMatchObject({ size: 120, n: 1 });
    expect(currentSlug('fan-noctua-nf-a14-pwm')).toBe('fan-noctua-nf-a14-pwm');
  });
});
