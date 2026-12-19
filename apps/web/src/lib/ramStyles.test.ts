/** Memory looks: every catalogue kit has its line's look, and every stick stays inside its own size. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Part, RamSpecs } from '@pcbuilder/shared';
import { ramLookFor } from './ramLookList';
import { STICK_T, styledRam } from './ramStyles';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const kits = parts.filter((p) => p.category === 'ram') as Part<RamSpecs>[];

describe('memory looks', () => {
  it('matches every catalogue kit to its line', () => {
    expect(kits.filter((r) => !ramLookFor(r)).map((r) => `${r.brand} ${r.name}`)).toEqual([]);
  });

  it('draws every stick inside its length, height and thickness, lit only when the kit has RGB', () => {
    for (const r of kits) {
      const lm = new THREE.MeshStandardMaterial();
      const h = (r.specs.ht ?? 34) - 4;
      const g = styledRam({ look: ramLookFor(r), len: 133, h, colour: r.specs.c, rgb: !!r.specs.rgb }, { geo: (x) => x, mat: (p) => new THREE.MeshStandardMaterial(p), light: () => lm });
      const b = new THREE.Box3().setFromObject(g);
      const tag = `${r.brand} ${r.name}`;
      expect(b.min.x, tag).toBeGreaterThanOrEqual(-0.01);
      expect(b.max.x, tag).toBeLessThanOrEqual(133.01);
      expect(b.min.y, tag).toBeGreaterThanOrEqual(-0.01);
      expect(b.max.y, tag).toBeLessThanOrEqual(h + 0.01);
      expect(b.min.z, tag).toBeGreaterThanOrEqual(-0.31);
      expect(b.max.z, tag).toBeLessThanOrEqual(STICK_T + 0.31);
      let lit = 0;
      g.traverse((o) => (o as THREE.Mesh).material === lm && lit++);
      expect(lit > 0, tag).toBe(!!r.specs.rgb);
    }
  });
});
