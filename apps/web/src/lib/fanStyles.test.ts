/**
 * The popular fans drawn in their own look: every look builds at each size its line is sold in, stays inside the
 * fan's real outline (so the overlap and fit tests' fan boxes still hold), and shows rainbow lighting as a gradient.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { FanSlot, Part } from '@pcbuilder/shared';
import { AIO_FAN_LOOKS, FAN_LOOKS, LOOK_INFO, lookDepth, type FanLookId } from './fanLookList';
import { styledFan, type Registry } from './fanStyles';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const reg: Registry = { geo: (g) => g, mat: (m) => m, screen: () => null };
const slot = (rgb: FanSlot['rgb'], color: FanSlot['color'] = 'Black'): FanSlot => ({ on: true, color, rgb, glow: '#00e5ff' });

describe('fan looks', () => {
  it('lists only catalogue fans, in a size and thickness the catalogue gives', () => {
    for (const [slug, look] of Object.entries(FAN_LOOKS)) {
      const p = parts.find((q) => q.slug === slug);
      expect(p, slug).toBeDefined();
      expect(p!.category).toBe('fan');
      expect(LOOK_INFO[look].sizes, slug).toContain(p!.specs.size);
      expect(lookDepth(look, p!.specs.size), `${slug} thickness`).toBe(p!.specs.t ?? 25);
    }
  });

  it("lists only catalogue AIOs, with fans in their radiator's size and thickness", () => {
    for (const [slug, look] of Object.entries(AIO_FAN_LOOKS)) {
      const p = parts.find((q) => q.slug === slug);
      expect(p, slug).toBeDefined();
      expect(p!.type, slug).toBe('AIO');
      const size = [280, 420].includes(p!.specs.r) || p!.specs.r === 140 ? 140 : 120;
      expect(LOOK_INFO[look].sizes, slug).toContain(size);
      expect(lookDepth(look, size), `${slug} fan thickness`).toBe(p!.specs.ft ?? 25);
    }
  });

  for (const look of Object.keys(LOOK_INFO) as FanLookId[]) {
    for (const size of LOOK_INFO[look].sizes) {
      it(`${look} ${size} mm stays inside its frame and lights in a gradient`, () => {
        const d = lookDepth(look, size);
        const n = LOOK_INFO[look].uni ?? 1;
        for (let i = 0; i < n; i++)
        for (const color of ['Black', 'White'] as const) {
          for (const rgb of ['none', 'static', 'rainbow'] as const) {
            const f = styledFan(look, size, d, slot(rgb, color), 0, reg, { i, n });
            const box = new THREE.Box3().setFromObject(f.group, true);
            // A share of a one-piece frame may reach up to the cover's 2.5 mm rounded edge into the next share, where
            // it is hidden inside it; the frame's own ends stay inside the fan's outline.
            expect(box.min.x, 'left edge').toBeGreaterThanOrEqual(-size / 2 - (i > 0 ? 2.6 : 0.5));
            expect(box.max.x, 'right edge').toBeLessThanOrEqual(size / 2 + (i < n - 1 ? 2.6 : 0.5));
            expect(box.max.y - box.min.y, 'height').toBeLessThanOrEqual(size + 1);
            expect(box.max.z - box.min.z, 'thickness').toBeLessThanOrEqual(d + 2);
            expect(f.rotor.children.length, "blades and hub").toBeGreaterThanOrEqual(2);
            // Fans with lights show rainbow as a moving hue gradient; unlit fans have none.
            if (rgb === 'rainbow' && look !== 'rota-pro') expect(f.hueMaps.length, 'rainbow gradient').toBeGreaterThan(0);
            else expect(f.hueMaps.length).toBe(0);
          }
        }
      });
    }
  }

  it('draws one-piece frames as one piece: the shares of a FOBR 360 or Air Fusion 3 make one 360 mm frame', () => {
    for (const look of ['fobr', 'air-fusion-3', 'tt-uni', 'tr-uni'] as const) {
      const row = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const f = styledFan(look, 120, lookDepth(look, 120), slot('rainbow'), i / 3, reg, { i, n: 3 });
        f.group.position.x = (i - 1) * 120;
        row.add(f.group);
      }
      const size = new THREE.Box3().setFromObject(row, true).getSize(new THREE.Vector3());
      expect(size.x, look).toBeGreaterThan(358);
      expect(size.x, look).toBeLessThanOrEqual(361);
      expect(size.y, look).toBeLessThanOrEqual(121);
    }
  });
});
