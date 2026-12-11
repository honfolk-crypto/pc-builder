import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Part } from '@pcbuilder/shared';
import { CAD_MODELS } from './cadModels';
import { cadFanForSize, hasCadModel } from './cadList';

const parts: Part[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const pub = fileURLToPath(new URL('../../public/models/', import.meta.url));

describe('maker CAD models', () => {
  it('point at catalogue fans of the right size, with a small file', () => {
    for (const [slug, e] of Object.entries(CAD_MODELS)) {
      const p = parts.find((x) => x.slug === slug);
      expect(p, slug).toBeDefined();
      expect(p!.category).toBe('fan');
      expect((p!.specs as { size: number }).size, slug).toBe(e.size);
      const f = pub + e.file;
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size, f).toBeLessThan(200_000);
    }
  });

  it('pair each 120 mm line with a 140 mm fan, both ways', () => {
    for (const [slug, e] of Object.entries(CAD_MODELS)) {
      if (!e.pair) continue;
      expect(CAD_MODELS[e.pair]!.pair).toBe(slug);
      expect(CAD_MODELS[e.pair]!.size).not.toBe(e.size);
    }
    expect(cadFanForSize('fan-noctua-nf-a12x25-g2-pwm', 140)).toBe('fan-noctua-nf-a14x25-g2-pwm');
    expect(cadFanForSize('fan-noctua-nf-a12x25-g2-pwm', 120)).toBe('fan-noctua-nf-a12x25-g2-pwm');
    expect(cadFanForSize('fan-noctua-nf-a12x15-pwm', 140)).toBeNull();
    expect(hasCadModel('fan-arctic-p12-pro')).toBe(false);
  });

  it('cover every Noctua fan in the catalogue, colour and pack versions included', () => {
    const noctua = parts.filter((p) => p.category === 'fan' && p.brand === 'Noctua').map((p) => p.slug);
    expect(noctua.length).toBeGreaterThan(0);
    expect(noctua.filter((s) => !hasCadModel(s))).toEqual([]);
  });

  it('show the 140 mm partner when 120 mm fans are picked for a 140 mm position, and back', () => {
    expect(cadFanForSize('fan-noctua-nf-a12x25-pwm-chromax-black-swap', 140)).toBe('fan-noctua-nf-a14-pwm-chromax-black-swap');
    expect(cadFanForSize('fan-noctua-nf-a14x25-g2-pwm-chromax-black', 120)).toBe('fan-noctua-nf-a12x25-g2-pwm-chromax-black');
    expect(cadFanForSize(null, 120)).toBeNull();
  });
});
