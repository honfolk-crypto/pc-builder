/**
 * Screen AIO pump heads drawn in their own look: every listed cooler is in the catalogue with a screen and a pump
 * size; every look builds in both colours, stays inside the head size the catalogue gives, keeps clear of tall memory
 * and the heatsinks behind the socket (see pumpStyles.ts), and lights its strips with a moving rainbow gradient.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { colourSlug, COLOUR_ITEMS, pumpBlock, type Part } from '@pcbuilder/shared';
import { pumpColour, pumpLookFor, PUMP_LOOKS, PUMP_LOOK_INFO, type PumpLookId } from './pumpLookList';
import type { PumpRegistry } from './pumpStyles';

// Labels are painted on canvases; tests run without a DOM, so give them a canvas that draws nothing.
const ctx2d = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

let styled: typeof import('./pumpStyles');
beforeAll(async () => {
  styled = await import('./pumpStyles');
});

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const reg: PumpRegistry = { geo: (g) => g, mat: (m) => m, tex: (t) => t };
/** Looks with no lights of their own (all their colour comes from the screen). */
const UNLIT: PumpLookId[] = ['holo', 'stage', 'magfloe', 'magcurve', 'warframe', 'warframe-pro', 'trofeo', 'wonder-vision', 'core-matrix', 'lb-ultra', 'panorama-se'];

describe('AIO pump looks', () => {
  it('gives white sleeves to every look sold in white (the makers\' photos of each white or Snow version show them)', () => {
    for (const [look, info] of Object.entries(PUMP_LOOK_INFO)) {
      if (info.cols.some((c) => c[1] === 'white')) expect(info.sleeve, look).toBe(1);
    }
  });

  it('lists only catalogue screen AIOs with a pump size', () => {
    for (const slug of Object.keys(PUMP_LOOKS)) {
      const p = parts.find((q) => q.slug === slug);
      expect(p, slug).toBeDefined();
      expect(p!.type, slug).toBe('AIO');
      expect(p!.specs.lcd, `${slug} screen`).toBeDefined();
      expect(p!.specs.pump, `${slug} pump`).toBeDefined();
    }
  });

  it('has each colour the maker sells as its own catalogue item, drawn in that colour', () => {
    for (const [slug, look] of Object.entries(PUMP_LOOKS)) {
      const cols = PUMP_LOOK_INFO[look].cols;
      expect(COLOUR_ITEMS[slug]?.c, slug).toEqual(cols.map((c) => c[0]));
      for (const c of cols) {
        const item = colourSlug(slug, c[0]);
        expect(parts.some((q) => q.slug === item), item).toBe(true);
        expect(pumpLookFor(item), item).toBe(look);
        expect(pumpColour(item), item).toEqual(c);
      }
    }
  });

  it('covers every look', () => {
    const used = new Set(Object.values(PUMP_LOOKS));
    for (const look of Object.keys(PUMP_LOOK_INFO)) expect(used.has(look as PumpLookId), look).toBe(true);
  });

  for (const [slug, look] of Object.entries(PUMP_LOOKS)) {
    it(`${slug} (${look}) fits its head size and clears memory and heatsinks`, () => {
      const p = parts.find((q) => q.slug === slug)!;
      const pb = pumpBlock(p);
      for (const finish of ['black', 'white'] as const) {
        const sp = styled.styledPump({ look, finish, pump: pb, lcd: p.specs.lcd, screen: new THREE.Texture() }, reg);
        sp.group.updateMatrixWorld(true);
        const all = new THREE.Box3().setFromObject(sp.group, true);
        expect(all.max.x - all.min.x, 'width').toBeLessThanOrEqual(pb.w + 1);
        expect(all.max.y - all.min.y, 'depth').toBeLessThanOrEqual(pb.d + 1);
        expect(all.max.z, 'height').toBeLessThanOrEqual(pb.h + 1.5);
        expect(all.min.z, 'nothing under the CPU').toBeGreaterThanOrEqual(-0.01);
        sp.group.traverse((o) => {
          if (!(o as THREE.Mesh).isMesh) return;
          const b = new THREE.Box3().setFromObject(o, true);
          // In front of the socket past where memory starts, only above memory height.
          if (b.max.x > styled.RAM_CLEAR_X + 1) expect(b.min.z, `${o.type} over the memory`).toBeGreaterThanOrEqual(styled.RAM_CLEAR_Z - 0.5);
          // Well behind the socket (past the biggest plain block, HydroShift II LCD-S at 91 mm), only above the I/O cover and VRM heatsinks.
          if (b.min.x < -47) expect(b.min.z, `${o.type} on the heatsinks`).toBeGreaterThanOrEqual(16);
        });
        const lit = sp.hueMaps.length > 0;
        expect(lit, 'rainbow strips').toBe(!UNLIT.includes(look));
      }
    });
  }

  it("paints every look's own default screen", async () => {
    const { paintStock, STOCK_WORDS } = await import('./screenArt');
    for (const look of Object.keys(PUMP_LOOK_INFO) as PumpLookId[]) {
      expect(() => paintStock(ctx2d as CanvasRenderingContext2D, 320, 240, look), look).not.toThrow();
      expect(STOCK_WORDS[look], look).toBeTruthy();
    }
  });

  it('paints the MAGCurve upright, the Stage across both panels, and the rest as the maker quotes', () => {
    const l = { sh: 'rect', in: 6.67, px: [2240, 1080], curve: 1 } as const;
    expect(styled.screenCanvas('magcurve', { ...l, px: [2240, 1080] }).px).toEqual([1080, 2240]);
    expect(styled.screenCanvas('panorama', { ...l, px: [2240, 1080] }).px).toEqual([2240, 1080]);
    expect(styled.screenCanvas('stage', { sh: 'square', in: 4, px: [720, 720], n: 2 }).px).toEqual([1440, 720]);
  });
});
