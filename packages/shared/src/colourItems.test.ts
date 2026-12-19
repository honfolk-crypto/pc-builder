import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILD_DATA_VERSION, colourBase, colourSiblings, colourSlug, COLOUR_ITEMS, itemColour, withColourItems } from './colourItems';
import { withCurrentParts } from './retired';
import type { BuildData, Part } from './types';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
const bySlug = new Map(parts.map((p) => [p.slug, p]));

const slot = (color: 'Black' | 'White' | 'Red' | 'Grey', on = true) => ({ on, color, rgb: 'none' as const, glow: '#00e5ff' });
const TL = 'fan-lian-li-uni-fan-tl-120';
const TL140 = 'fan-lian-li-uni-fan-tl-140';
const HOLO = 'cool-tryx-holo-argb-360';
const WARFRAME = 'cool-thermalright-frozen-warframe-360-black';

describe('colour items', () => {
  it('lists every colour of a product line as its own catalogue item, in that colour', () => {
    const bad: string[] = [];
    for (const [base, { c, size, plain }] of Object.entries(COLOUR_ITEMS)) {
      for (const colour of c) {
        const slug = colourSlug(base, colour);
        const p = bySlug.get(slug);
        if (!p) {
          bad.push(`${slug}: missing from parts.json`);
          continue;
        }
        if (!(plain && colour === c[0]) && !p.name.includes(colour)) bad.push(`${slug}: name "${p.name}" doesn't say ${colour}`);
        if (p.category === 'case' && (p.specs.look.col.length !== 1 || p.specs.look.col[0][0] !== colour)) bad.push(`${slug}: look.col should be just ${colour}`);
        if (p.category === 'fan') {
          if (JSON.stringify(p.specs.col) !== JSON.stringify([colour])) bad.push(`${slug}: col should be ["${colour}"]`);
          if (p.specs.size !== size) bad.push(`${slug}: size ${p.specs.size}, COLOUR_ITEMS says ${size}`);
        }
        // Every colour of a line is the same product apart from the colour.
        // Fields that only say what colour it is: fan frame (col), case panels (look.col, pic), memory and card colour
        // (c), air cooler fins and fans (air.col, air.fc), white AIO (fin) and board colours (mobo look).
        const same = (sp: any) => {
          const { col: _a, notes: _b, look, c: _c, fin: _f, air, ...rest } = sp ?? {};
          const { col: _d, pic: _e, pcb: _g, hs: _h, ...lk } = look ?? {};
          const { col: _i, fc: _j, ...ar } = air ?? {};
          return { ...rest, lk, ar };
        };
        const specs = same(p.specs);
        const baseSpecs = same(bySlug.get(base)?.specs);
        if (JSON.stringify(specs) !== JSON.stringify(baseSpecs)) bad.push(`${slug}: specs differ from ${base}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('has one frame colour per fan item (other colours are their own items)', () => {
    const bad = parts.filter((p) => p.category === 'fan' && Array.isArray(p.specs.col) && p.specs.col.length > 1).map((p) => p.slug);
    expect(bad).toEqual([]);
  });

  it('names colour slugs from the first colour, without repeating a colour already in the slug', () => {
    expect(colourSlug(TL, 'Black')).toBe(TL);
    expect(colourSlug(TL, 'White')).toBe(`${TL}-white`);
    expect(colourSlug(WARFRAME, 'Red/Black')).toBe('cool-thermalright-frozen-warframe-360-red-black');
    expect(colourBase('cool-thermalright-frozen-warframe-360-white')).toBe(WARFRAME);
    expect(itemColour(`${TL}-white`)).toBe('White');
    expect(itemColour('cpu-anything')).toBeUndefined();
    expect(colourSiblings(`${TL}-white`)).toEqual([
      { colour: 'Black', slug: TL },
      { colour: 'White', slug: `${TL}-white` },
    ]);
  });
});

describe('moving old saved builds onto colour items', () => {
  const old = (over: Partial<BuildData>): BuildData => ({ parts: {}, radPos: null, fans: {}, ...over });

  it('turns a screen AIO colour choice into that colour item and drops the old choice', () => {
    const now = withColourItems(old({ parts: { cool: HOLO }, lcd: { show: 'stock', color: '#ffffff', finish: 1 } }));
    expect(now.parts.cool).toBe(`${HOLO}-white`);
    expect(now.lcd).toEqual({ show: 'stock', color: '#ffffff' });
    expect(now.v).toBe(BUILD_DATA_VERSION);
    const red = withColourItems(old({ parts: { cool: WARFRAME }, lcd: { show: 'temp', color: '#ffffff', finish: 2 } }));
    expect(red.parts.cool).toBe('cool-thermalright-frozen-warframe-360-red-black');
    expect(bySlug.has(red.parts.cool!)).toBe(true);
  });

  it('keeps the first colour when nothing else was picked', () => {
    const now = withColourItems(old({ parts: { cool: HOLO, fan: TL }, lcd: { show: 'stock', color: '#ffffff' }, fans: { front: { size: 120, dir: 'in', slots: [slot('Black')] } } }));
    expect(now.parts).toEqual({ cool: HOLO, fan: TL });
    expect(now.fans.front!.model).toBeUndefined();
  });

  it('moves the Case Fans pick to white when its positions were set to white', () => {
    const now = withColourItems(
      old({ parts: { fan: TL }, fans: { front: { size: 120, dir: 'in', slots: [slot('White'), slot('White')] }, top: { size: 120, dir: 'out', slots: [slot('Black', false), slot('White')] }, rear: { size: 140, dir: 'out', slots: [slot('Black')] } } }),
    );
    expect(now.parts.fan).toBe(`${TL}-white`);
    expect(now.fans.front!.model).toBeUndefined();
    expect(now.fans.rear).toEqual({ size: 140, dir: 'out', slots: [slot('Black')] });
  });

  it('gives each position its own item when positions sharing the Case Fans pick had different colours', () => {
    const now = withColourItems(old({ parts: { fan: TL }, fans: { front: { size: 120, dir: 'in', slots: [slot('White')] }, top: { size: 120, dir: 'out', slots: [slot('Black')] } } }));
    expect(now.parts.fan).toBe(TL);
    expect(now.fans.front!.model).toBe(`${TL}-white`);
    expect(now.fans.top!.model).toBeUndefined();
  });

  it('moves a position with its own fan model onto the colour it was set to', () => {
    const now = withColourItems(old({ fans: { front: { size: 140, dir: 'in', slots: [slot('White')], model: TL140 }, top: { size: 120, dir: 'out', slots: [slot('White')], model: 'none' } } }));
    expect(now.fans.front!.model).toBe(`${TL140}-white`);
    expect(now.fans.top!.model).toBe('none');
  });

  it('leaves builds already saved with colour items alone', () => {
    const b = old({ parts: { fan: TL }, fans: { front: { size: 120, dir: 'in', slots: [slot('White')] } }, v: BUILD_DATA_VERSION });
    expect(withColourItems(b)).toBe(b);
  });

  it('runs when a saved build is opened', () => {
    expect(withCurrentParts(old({ parts: { cool: HOLO }, lcd: { show: 'stock', color: '#ffffff', finish: 1 } })).parts.cool).toBe(`${HOLO}-white`);
  });
});
