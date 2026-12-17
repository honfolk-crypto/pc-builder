import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  applyRadiatorFans,
  buildFanState,
  effectiveRadPos,
  radFanOffset,
  radiatorFanDir,
  radiatorRect,
  radTank,
  recommendedRadPos,
  TYPICAL_TANK,
  slotRect,
  type CaseSpecs,
  type CoolSpecs,
  type Part,
  type Zone,
} from './index';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const by = (slug: string) => parts.find((p) => p.slug === slug)!;
const cases = parts.filter((p) => p.category === 'case') as Part<CaseSpecs>[];
const zone = (c: Part<CaseSpecs>, id: string) => c.specs.zones.find((z) => z.id === id)!;
const k360 = by('cool-nzxt-kraken-360') as Part<CoolSpecs>;

describe('recommended radiator position', () => {
  it('puts the radiator at the top, as exhaust, where the top takes it', () => {
    const c = by('case-lian-li-lancool-216') as Part<CaseSpecs>;
    expect(recommendedRadPos({ case: c, cool: k360 })).toBe('top');
    expect(effectiveRadPos({ case: c, cool: k360 })).toBe('top');
    const s = applyRadiatorFans(c.specs, buildFanState(c.specs), k360, 'top', true);
    expect(s.top!.dir).toBe('out');
  });
  it('falls back to the front, as intake, when the top is too short', () => {
    const c = by('case-fractal-design-north') as Part<CaseSpecs>;
    expect(recommendedRadPos({ case: c, cool: k360 })).toBe('front');
    expect(radiatorFanDir(zone(c, 'front'))).toBe('in');
  });
  it('uses the side bracket of the O11 Vision, which has a glass top', () => {
    const c = by('case-lian-li-o11-vision') as Part<CaseSpecs>;
    expect(recommendedRadPos({ case: c, cool: k360 })).toBe('side');
    expect(radiatorFanDir(zone(c, 'side'))).toBe('out');
  });
  it('recommends the top in most cases that take a 360 mm radiator there', () => {
    const fit = cases.filter((c) => zone(c, 'top')?.rad.includes(360));
    const top = fit.filter((c) => recommendedRadPos({ case: c, cool: k360 }) === 'top');
    expect(top.length / fit.length).toBeGreaterThan(0.9);
  });
  it('keeps a fan direction the user picked when the radiator has not moved', () => {
    const c = by('case-lian-li-lancool-216') as Part<CaseSpecs>;
    let s = applyRadiatorFans(c.specs, buildFanState(c.specs), k360, 'top', true);
    s = { ...s, top: { ...s.top!, dir: 'in' } };
    expect(applyRadiatorFans(c.specs, s, k360, 'top').top!.dir).toBe('in');
  });
});

describe('radiator against the wall, fans on its inner side', () => {
  const top: Zone = { id: 'top', label: 'Top', ax: 'h', x: 60, y: 2, w: 411, h: 25, from: 'f', inw: [0, 1], dir: 'out', opts: { '120': 3 }, rad: [360] };
  const front: Zone = { id: 'front', label: 'Front', ax: 'v', x: 454, y: 26, w: 25, from: 't', inw: [-1, 0], dir: 'in', opts: { '120': 3 }, rad: [360] };
  it('top: radiator against the top panel, fans below it', () => {
    const r = radiatorRect(top, 360, 120, 3, undefined, 27);
    expect(r.y).toBe(2);
    const f = slotRect(top, 120, 0, 3);
    expect(f.y + radFanOffset(top, 27).dy).toBe(r.y + r.h + 1);
  });
  it('front: radiator against the front panel, fans behind it', () => {
    const r = radiatorRect(front, 360, 120, 3, undefined, 27);
    expect(r.x + r.w).toBe(front.x + front.w!);
    const f = slotRect(front, 120, 0, 3);
    expect(f.x + f.w + radFanOffset(front, 27).dx).toBe(r.x - 1);
  });
});

describe('fan positions match the real cases', () => {
  it('has no edge-on front fan position behind a glass front', () => {
    const bad = cases.filter((c) => c.specs.look?.fr === 'glass').flatMap((c) => c.specs.zones.filter((z) => z.ax === 'v' && z.inw[0] < 0).map((z) => `${c.slug}:${z.id}`));
    expect(bad).toEqual([]);
  });
  it('puts side-panel positions behind the tray, beside the board, or on a mesh panel only', () => {
    const bad = cases
      .filter((c) => c.specs.lay !== 'itx')
      .flatMap((c) => c.specs.zones.filter((z) => (z.ax === 'fv' || z.ax === 'fh') && !z.back && !z.tray && z.need !== 'mesh').map((z) => `${c.slug}:${z.id}`));
    expect(bad).toEqual([]);
  });
  it('only asks for a mesh side panel on cases sold with one', () => {
    const bad = cases.filter((c) => c.specs.zones.some((z) => z.need === 'mesh') && !c.specs.look?.sd.includes('mesh')).map((c) => c.slug);
    expect(bad).toEqual([]);
  });
  it('leaves room behind the tray for fans mounted there', () => {
    const bad = cases.filter((c) => c.specs.zones.some((z) => z.back) && !((c.specs.tz ?? 0) >= 27)).map((c) => c.slug);
    expect(bad).toEqual([]);
  });
});

describe('AIO radiator real length', () => {
  const aios = parts.filter((p) => p.category === 'cool' && p.type === 'AIO') as Part<CoolSpecs>[];

  it('records maker lengths that are a real radiator, a little longer than the fan row', () => {
    // Maker figures run 276 to 282 mm for a 240, 317 to 320 for a 280, 394 to 402 for a 360 and 458 for a 420.
    const bad = aios.filter((p) => p.specs.rl != null && !(p.specs.rl - p.specs.r! >= 30 && p.specs.rl - p.specs.r! <= 45)).map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('draws end tanks from the maker length, or typical ones when it is not known', () => {
    expect(radTank(by('cool-nzxt-kraken-360'))).toBe(17); // 394 mm
    expect(radTank(by('cool-deepcool-lt720'))).toBe(21); // 402 mm
    expect(radTank({ specs: { r: 360 } })).toBe(TYPICAL_TANK);
  });
});

describe('case fan and radiator data from the maker', () => {
  it('starts the Lancool 216 with its included 2× 160 mm front and 1× 140 mm rear fans', () => {
    const c = by('case-lian-li-lancool-216').specs as CaseSpecs;
    expect(c.stock).toEqual([['front', 2, 160], ['rear', 1, 140]]);
    expect(c.sv).toBe(1);
  });

  it('adds no fans to the O11 Dynamic EVO, which ships without any', () => {
    expect((by('case-lian-li-o11-dynamic-evo').specs as CaseSpecs).stock).toEqual([]);
  });

  it('lists the NR200P rear 92 mm radiator mount', () => {
    const rear = (by('case-cooler-master-nr200p').specs as CaseSpecs).zones.find((z) => z.id === 'rear')!;
    expect(rear.rad).toContain(92);
  });
});
