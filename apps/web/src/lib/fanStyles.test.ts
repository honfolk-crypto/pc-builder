/**
 * The popular fans drawn in their own look: every look builds at each size its line is sold in, stays inside the
 * fan's real outline (so the overlap and fit tests' fan boxes still hold), and shows rainbow lighting as a gradient.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { FanSlot, Part } from '@pcbuilder/shared';
import { FAN_LOOKS, LOOK_INFO, lookDepth, type FanLookId } from './fanLookList';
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

  for (const look of Object.keys(LOOK_INFO) as FanLookId[]) {
    for (const size of LOOK_INFO[look].sizes) {
      it(`${look} ${size} mm stays inside its frame and lights in a gradient`, () => {
        const d = lookDepth(look, size);
        for (const color of ['Black', 'White'] as const) {
          for (const rgb of ['none', 'static', 'rainbow'] as const) {
            const f = styledFan(look, size, d, slot(rgb, color), 0, reg);
            const box = new THREE.Box3().setFromObject(f.group, true);
            expect(box.max.x - box.min.x, 'width').toBeLessThanOrEqual(size + 1);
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
});
