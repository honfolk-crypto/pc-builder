import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fanBill, type CaseSpecs, type PartDto } from '@pcbuilder/shared';
import { boardEffect, initialState, reducer } from './store';
import { renderScene, type SceneInput } from './lib/renderSvg';

const parts: PartDto[] = JSON.parse(readFileSync(new URL('../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const by = (slug: string) => ({ ...parts.find((p) => p.slug === slug)!, best: null, offerCount: 0 }) as PartDto;

describe('picking a fan pack', () => {
  it('turns on one fan for every fan in the box, beyond the ones that come with the case', () => {
    let s = reducer(initialState, { type: 'setPart', cat: 'case', part: by('case-lian-li-lancool-216') });
    const c = s.parts.case!.specs as unknown as CaseSpecs;
    const pack = by('fan-arctic-p12-pro-reverse-3-pack');
    s = reducer(s, { type: 'setPart', cat: 'fan', part: pack });
    const bill = fanBill(s.fans, { c, caseFan: pack as never });
    expect(bill.lines.find((l) => l.slug === pack.slug)).toMatchObject({ fans: 3, packs: 1 });
  });
});

describe('flat plan airflow', () => {
  const scene = (reverse: boolean): SceneInput => {
    let s = reducer(initialState, { type: 'setPart', cat: 'case', part: by('case-lian-li-lancool-216') });
    s = reducer(s, { type: 'preset', preset: 'airflow' });
    return { case: s.parts.case as never, mobo: null, cpu: null, cool: null, ram: null, gpu: null, stor: null, psu: null, radPos: null, fans: s.fans, reverse: reverse ? Object.fromEntries(Object.keys(s.fans).map((k) => [k, true])) : {}, selected: null, spin: false };
  };
  it('labels reverse-blade fans and moves their struts to the upstream side', () => {
    const std = renderScene(scene(false));
    const rev = renderScene(scene(true));
    expect(std).not.toContain('reverse blade');
    expect(rev).toContain('reverse blade');
    const struts = (svg: string) => [...svg.matchAll(/class="struts" x="([\d.]+)" y="([\d.]+)"/g)].map((m) => `${m[1]},${m[2]}`);
    expect(struts(std).length).toBeGreaterThan(0);
    expect(struts(rev)).not.toEqual(struts(std));
  });
});

describe('opening a saved build', () => {
  it('gives an AIO radiator its fans even where the saved layout has them off, keeping the saved direction', () => {
    const p = { case: by('case-lian-li-lancool-216'), cool: by('cool-arctic-liquid-freezer-iii-360') };
    const off = { on: false, color: 'Black', rgb: 'none', glow: '#00e5ff' } as const;
    const s = reducer(initialState, { type: 'load', parts: p, radPos: 'top', fans: { top: { size: 120, dir: 'in', slots: [off, off, off] } } });
    expect(s.fans.top!.slots.map((f) => f.on)).toEqual([true, true, true]);
    expect(s.fans.top!.dir).toBe('in');
  });
});

describe('Mini-ITX cases take Mini-ITX boards only', () => {
  const itxCases = parts.filter((p) => p.category === 'case' && (p.specs as unknown as CaseSpecs).lay === 'itx');
  const atx = by('mobo-msi-mag-b650-tomahawk-wifi');
  const matx = by('mobo-asus-tuf-gaming-b650m-plus-wifi');
  const itx = by('mobo-asus-rog-strix-b650e-i-gaming-wifi');

  it('lists Mini-ITX as the only board size for every Mini-ITX case', () => {
    expect(itxCases.map((p) => p.slug)).toContain('case-cooler-master-nr200p');
    for (const c of itxCases) expect((c.specs as unknown as CaseSpecs).ff, c.slug).toEqual(['ITX']);
  });

  it('will not put an ATX or microATX board in a Mini-ITX case', () => {
    for (const c of itxCases) {
      const s = reducer(initialState, { type: 'setPart', cat: 'case', part: by(c.slug) });
      for (const board of [atx, matx]) {
        expect(boardEffect(s.parts, 'mobo', board)?.kind).toBe('refused');
        expect(reducer(s, { type: 'setPart', cat: 'mobo', part: board }).parts.mobo ?? null).toBeNull();
      }
      expect(reducer(s, { type: 'setPart', cat: 'mobo', part: itx }).parts.mobo?.slug).toBe(itx.slug);
    }
  });

  it('takes out a bigger board when a Mini-ITX case is picked, and keeps a Mini-ITX one', () => {
    let s = reducer(initialState, { type: 'setPart', cat: 'mobo', part: atx });
    expect(boardEffect(s.parts, 'case', by('case-cooler-master-nr200p'))?.kind).toBe('dropped');
    s = reducer(s, { type: 'setPart', cat: 'case', part: by('case-cooler-master-nr200p') });
    expect(s.parts.case?.slug).toBe('case-cooler-master-nr200p');
    expect(s.parts.mobo ?? null).toBeNull();

    let t = reducer(initialState, { type: 'setPart', cat: 'mobo', part: itx });
    t = reducer(t, { type: 'setPart', cat: 'case', part: by('case-cooler-master-nr200p') });
    expect(t.parts.mobo?.slug).toBe(itx.slug);
  });
});
