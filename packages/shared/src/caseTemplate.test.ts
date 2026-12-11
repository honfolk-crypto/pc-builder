import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildCaseTemplate, checkCompat, type CaseFacts, type CaseSpecs, type MountKey, type Part } from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const caseBySlug = (slug: string) => parts.find((p) => p.slug === slug) as Part<CaseSpecs>;

/** Read the facts back out of a hand-made catalogue case, as the AI would report them. */
function factsOf(p: Part<CaseSpecs>): CaseFacts {
  const s = p.specs;
  const mounts: CaseFacts['mounts'] = {};
  for (const z of s.zones) {
    const key = (z.id === 'side' && s.lay === 'dual' ? 'front' : z.id) as MountKey;
    mounts[key] = { fans: z.opts, rad: z.rad };
  }
  return {
    name: p.name, brand: p.brand, D: s.D, W: s.W, H: s.H, ff: s.ff, gp: s.gp, cc: s.cc,
    psu: { t: s.psu.t as CaseFacts['psu']['t'], len: s.psu.len }, layout: s.lay as 'std' | 'dual', mounts,
    included: [], notes: [], source: null,
  };
}
const byId = (s: CaseSpecs) => [...s.zones].sort((a, b) => a.id.localeCompare(b.id)).map(({ rn: _rn, th: _th, rh: _rh, ...z }) => z);

describe('case template from facts', () => {
  it('places the positions exactly where the hand-made single-chamber cases have them', () => {
    const p = caseBySlug('case-lian-li-lancool-216');
    const t = buildCaseTemplate(factsOf(p));
    expect(byId(t)).toEqual(byId(p.specs));
    expect(t.bd).toEqual({ x: 46, y: 56 }); // most single-chamber cases; the 216 itself is drawn at y 58
    expect(t.lay).toBe('std');
  });

  it('places the positions exactly where the hand-made dual-chamber cases have them', () => {
    const p = parts.find((x) => x.category === 'case' && x.name === 'O11 Dynamic EVO') as Part<CaseSpecs>;
    const t = buildCaseTemplate(factsOf(p));
    expect(byId(t)).toEqual(byId(p.specs));
    expect(t.bd).toEqual(p.specs.bd);
  });

  it('drops fans and radiators that cannot physically fit, and marks the template unchecked', () => {
    const t = buildCaseTemplate({
      name: 'Tiny', brand: 'Test', D: 300, W: 180, H: 300, ff: ['ITX'], gp: 250, cc: 70, psu: { t: ['SFX'], len: 100 }, layout: 'std',
      mounts: { top: { fans: { '120': 5, '140': 1, '77': 2 }, rad: [240, 360] }, rear: { fans: { '92': 1 }, rad: [] } },
      included: [{ pos: 'rear', count: 3, size: 92 }, { pos: 'front', count: 2, size: 120 }],
      notes: [], source: null,
    });
    const top = t.zones.find((z) => z.id === 'top')!;
    expect(top.opts).toEqual({ '120': 2, '140': 1 }); // the rail runs the length of the case: 284 mm of room
    expect(top.rad).toEqual([240]);
    expect(t.stock).toEqual([['rear', 1, 92]]); // no front mount, and only one fan fits the rear
    expect(t.sv).toBe(0);
    expect(t.src[0]).toMatch(/not checked/);
  });

  it('works with the compatibility checker', () => {
    const t = buildCaseTemplate(factsOf(caseBySlug('case-lian-li-lancool-216')));
    const kase = { slug: 'x', category: 'case', name: 'X', brand: 'Y', type: null, specs: t, samplePriceCents: null } as unknown as Part;
    const gpu = { slug: 'g', category: 'gpu', name: 'G', brand: 'B', type: null, specs: { l: 500, tdp: 300, c: 'Black' }, samplePriceCents: null } as Part;
    const problems = checkCompat({ case: kase, gpu, radPos: null } as any);
    expect(problems.some((p) => p.categories.includes('gpu'))).toBe(true);
  });
});

describe('fan rows stay inside the case', () => {
  const rowsFit = (s: CaseSpecs) =>
    s.zones
      .filter((z) => z.ax === 'h')
      .flatMap((z) => Object.entries(z.opts).map(([k, n]) => ({ z, len: Number(k) * n })))
      .filter(({ z, len }) => len > z.w! || z.x < 2 || z.x + z.w! > s.D - 2)
      .map(({ z, len }) => `${z.id}: ${len} mm row on a ${z.w} mm rail at ${z.x} in a ${s.D} mm case`);

  it('every catalogue case has room on its top and bottom rails for the most fans it lists', () => {
    const bad = parts.filter((p) => p.category === 'case').flatMap((p) => rowsFit(p.specs).map((m) => `${p.slug} ${m}`));
    expect(bad).toEqual([]);
  });

  it('runs the top rail forward on a short case that takes a 360 mm top radiator', () => {
    const t = buildCaseTemplate({
      name: 'Short', brand: 'Test', D: 400, W: 210, H: 450, ff: ['mATX'], gp: 330, cc: 160,
      psu: { t: ['ATX'], len: 160 }, layout: 'std',
      mounts: { top: { fans: { '120': 3 }, rad: [240, 360] }, rear: { fans: { '120': 1 }, rad: [] } },
      included: [], notes: [], source: null,
    });
    const top = t.zones.find((z) => z.id === 'top')!;
    expect(top.opts['120']).toBe(3);
    expect(top.rad).toContain(360);
    expect(rowsFit(t)).toEqual([]);
  });
});
