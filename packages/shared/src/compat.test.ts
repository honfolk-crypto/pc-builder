import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyRadiatorFans, buildFanState, checkCompat, effectiveRadPos, fanCount, gpuLimit, presetFanState, radiatorOptions } from './index';
import type { CaseSpecs, Part } from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const by = (slug: string) => {
  const p = parts.find((x) => x.slug === slug);
  if (!p) throw new Error('missing part ' + slug);
  return p;
};
const named = (cat: string, name: string) => {
  const p = parts.find((x) => x.category === cat && x.name === name);
  if (!p) throw new Error('missing part ' + name);
  return p;
};

const lancool = by('case-lian-li-lancool-216');
const north = by('case-fractal-design-north');
const nr200p = by('case-cooler-master-nr200p');
const o11 = by('case-lian-li-o11-dynamic-evo');
const atx = named('mobo', 'ATX board · Socket A · DDR5');
const itx = named('mobo', 'Mini-ITX board · Socket A · DDR5');
const cpu = named('cpu', '8-core · 105 W · Socket A');
const gpu320 = named('gpu', 'High-end 3-slot GPU · 320 mm');
const aio360 = named('cool', '360 mm AIO liquid cooler');
const aio240 = named('cool', '240 mm AIO liquid cooler');
const air175 = named('cool', 'XL dual-tower air cooler · 175 mm');
const psuAtx = named('psu', '850W ATX · 160 mm');
const psuSfx = named('psu', '750W SFX · 100 mm');
const ram = named('ram', '32GB (2×16) · DDR5 · white RGB');

describe('checkCompat', () => {
  it('accepts a sensible build', () => {
    expect(checkCompat({ case: lancool, mobo: atx, cpu, cool: aio360, ram, gpu: gpu320, psu: psuAtx })).toEqual([]);
  });
  it('rejects an ATX board in a Mini-ITX-only case', () => {
    const p = checkCompat({ case: nr200p, mobo: atx });
    expect(p.map((x) => x.message)).toEqual([expect.stringContaining('ATX board does not fit')]);
    expect(checkCompat({ case: nr200p, mobo: itx })).toEqual([]);
  });
  it('flags a cooler taller than the case allows', () => {
    const p = checkCompat({ case: north, cool: air175 });
    expect(p[0]?.message).toMatch(/175 mm tall.*145 mm/);
  });
  it('lowers the GPU limit with a 360 mm front radiator in the North', () => {
    const b = { case: north, mobo: atx, cpu, cool: aio360, gpu: gpu320 };
    expect(effectiveRadPos(b)).toBe('front');
    expect(gpuLimit(north as Part<CaseSpecs>, aio360 as any, 'front')).toBe(300);
    expect(checkCompat(b).some((x) => /allows 300 mm with that radiator/.test(x.message))).toBe(true);
  });
  it('reports when a case has no mount for the radiator', () => {
    expect(checkCompat({ case: nr200p, cool: aio360 })[0]?.message).toMatch(/no mount for a 360 mm radiator/);
    expect(checkCompat({ case: o11, cool: aio240 })[0]?.message).toMatch(/no mount for a 240 mm radiator/);
  });
  it('requires SFX power supplies in the NR200P and allows SFX in ATX cases', () => {
    expect(checkCompat({ case: nr200p, psu: psuAtx }).some((x) => /ATX power supplies do not fit/.test(x.message))).toBe(true);
    expect(checkCompat({ case: nr200p, psu: psuSfx }).filter((x) => x.categories.includes('case'))).toEqual([]);
    expect(checkCompat({ case: lancool, psu: psuSfx }).filter((x) => x.categories.includes('case'))).toEqual([]);
  });
  it('checks socket and memory type', () => {
    const socketB = named('cpu', '6-core · 125 W · Socket B');
    expect(checkCompat({ mobo: atx, cpu: socketB })[0]?.message).toMatch(/Socket B.*Socket A/);
    const ddr4 = named('ram', '32GB (2×16) · DDR4');
    expect(checkCompat({ mobo: atx, ram: ddr4 })[0]?.message).toMatch(/DDR4.*DDR5/);
  });
});

describe('radiators and fans', () => {
  it('lists mount positions that fit the radiator', () => {
    expect(radiatorOptions(lancool, aio360)).toEqual(['front', 'top']);
    expect(radiatorOptions(lancool, aio240)).toEqual(['front', 'top', 'bottom']);
  });
  it('turns on the fans a radiator needs', () => {
    const c = lancool.specs as CaseSpecs;
    const state = applyRadiatorFans(c, buildFanState(c), aio360 as any, 'front');
    expect(state.front!.size).toBe(120);
    expect(state.front!.slots.filter((s) => s.on)).toHaveLength(3);
  });
  it('builds presets for every case', () => {
    for (const c of parts.filter((p) => p.category === 'case')) {
      for (const preset of ['starter', 'silent', 'airflow', 'show'] as const) {
        const state = presetFanState(c.specs, preset);
        expect(Object.keys(state).sort()).toEqual(c.specs.zones.map((z: any) => z.id).sort());
      }
      expect(fanCount(presetFanState(c.specs, 'airflow'))).toBeGreaterThan(0);
    }
  });
});
