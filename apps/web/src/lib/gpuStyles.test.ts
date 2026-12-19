/**
 * Graphics card looks: every card in the catalogue is matched to its line's look, and every card builds inside its
 * own size (length x height x thickness), with lights only on cards that have them and the power plugs its chip uses.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { GpuSpecs, Part } from '@pcbuilder/shared';
import { GPU_LOOKS, gpuLookFor, powerPlugs } from './gpuLookList';
import { styledGpu, type GpuRegistry } from './gpuStyles';

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const gpus = parts.filter((p) => p.category === 'gpu') as Part<GpuSpecs>[];

function build(g: Part<GpuSpecs>) {
  const lightM = new THREE.MeshStandardMaterial({ emissive: '#ff2d95' });
  const reg: GpuRegistry = {
    geo: (x) => x,
    mat: (p) => new THREE.MeshStandardMaterial(p),
    tex: (t) => t,
    fins: () => new THREE.MeshStandardMaterial(),
    light: () => lightM,
  };
  const look = gpuLookFor(g);
  const n = Math.max(1, (g.specs.fans ?? 3) - (look && GPU_LOOKS[look].backFan ? 1 : 0));
  const h = g.specs.h ?? 125;
  const th = g.specs.th ?? 40;
  const fs = Math.round(Math.min(100, (g.specs.l - 20) / n - 6, h - 16));
  const s = styledGpu({ look, len: g.specs.l, h, th, colour: g.specs.c, white: false, fans: n, fanSize: fs, fe: g.specs.fe === 1, led: g.specs.led, plugs: powerPlugs(g, look), over: false }, reg);
  s.group.updateMatrixWorld(true);
  let lit = 0;
  s.group.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === lightM && lit++);
  return { box: new THREE.Box3().setFromObject(s.group), rotors: s.rotors.length, lit, n, h, th };
}

describe('graphics card looks', () => {
  it('matches every catalogue card to its line', () => {
    const none = gpus.filter((g) => !gpuLookFor(g)).map((g) => `${g.brand} ${g.name}`);
    expect(none).toEqual([]);
  });

  it('draws every card inside its own size, with its fans and only the lights it has', () => {
    for (const g of gpus) {
      const r = build(g);
      const tag = `${g.brand} ${g.name}`;
      // Lights and trim may stand up to 1.5 mm proud; nothing else leaves the card's box.
      expect(r.box.min.x, tag).toBeGreaterThanOrEqual(-0.5);
      expect(r.box.max.x, tag).toBeLessThanOrEqual(g.specs.l + 0.5);
      expect(r.box.min.y, tag).toBeGreaterThanOrEqual(-0.5);
      expect(r.box.max.y, tag).toBeLessThanOrEqual(r.h + 1.5);
      expect(r.box.min.z, tag).toBeGreaterThanOrEqual(-0.5);
      expect(r.box.max.z, tag).toBeLessThanOrEqual(r.th + 1.5);
      const look = gpuLookFor(g)!;
      expect(r.rotors, tag).toBe(r.n + (GPU_LOOKS[look].backFan ? 1 : 0));
      if (!g.specs.led) expect(r.lit, tag).toBe(0);
    }
  });

  it('gives each card the power plugs its chip and maker use', () => {
    const by = (slug: string) => gpus.find((g) => g.slug === slug)!;
    // Reviews: Pulse RX 9070 XT two 8-pin; Steel Legend RX 9070 XT two 8-pin; GAMING OC RX 9070 XT three 8-pin;
    // TUF RTX 5070 Ti one 16-pin; Arc B580 Limited Edition one 8-pin.
    const plug = (slug: string) => powerPlugs(by(slug), gpuLookFor(by(slug)));
    expect(plug('gpu-sapphire-pulse-radeon-rx-9070-xt')).toBe('2x8');
    expect(plug('gpu-asrock-radeon-rx-9070-xt-steel-legend-16gb')).toBe('2x8');
    expect(plug('gpu-gigabyte-radeon-rx-9070-xt-gaming-oc-16g')).toBe('3x8');
    expect(plug('gpu-asus-tuf-gaming-geforce-rtx-5070-ti')).toBe('16pin');
    expect(plug('gpu-intel-arc-b580-limited-edition')).toBe('1x8');
  });
});
