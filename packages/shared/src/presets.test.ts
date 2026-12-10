import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkCompat, estimatedWattage, PRESET_BUILDS, type Part, type ResolvedBuild } from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const bySlug = new Map(parts.map((p) => [p.slug, p]));

describe('preset builds', () => {
  it('have unique ids', () => {
    expect(new Set(PRESET_BUILDS.map((b) => b.id)).size).toBe(PRESET_BUILDS.length);
  });
  for (const b of PRESET_BUILDS) {
    describe(b.name, () => {
      it('uses parts that exist, in the right category', () => {
        for (const [cat, slug] of Object.entries(b.parts)) {
          expect(bySlug.get(slug!)?.category, `${cat}: ${slug}`).toBe(cat);
        }
      });
      it('passes every compatibility check', () => {
        const build = Object.fromEntries(Object.entries(b.parts).map(([cat, slug]) => [cat, bySlug.get(slug!)])) as ResolvedBuild;
        expect(checkCompat(build).map((p) => p.message)).toEqual([]);
      });
      it('has a power supply that meets the video card maker\'s recommendation', () => {
        const gpu = bySlug.get(b.parts.gpu!)!, psu = bySlug.get(b.parts.psu!)!;
        expect(psu.specs.w).toBeGreaterThanOrEqual(gpu.specs.psu ?? 0);
        expect(psu.specs.w).toBeGreaterThanOrEqual(estimatedWattage({ cpu: bySlug.get(b.parts.cpu!), gpu } as ResolvedBuild));
      });
    });
  }
});
