/**
 * Checks that AIO tubes find their way from the radiator to the pump around the other parts (memory, graphics card,
 * fans, PSU and shroud) rather than through them, for every radiator position and tube end in every case.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildFanState, checkCompat, colourBase, gpuMounts, tubeEnds, zoneBlockedByGpu, type CaseSpecs, type Part } from '@pcbuilder/shared';
import type { SceneInput } from './renderSvg';

// The model paints a few textures on canvases; tests run without a DOM, so give them a canvas that draws nothing.
const ctx2d = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

let buildPcModel: typeof import('./scene3d').buildPcModel;
beforeAll(async () => {
  ({ buildPcModel } = await import('./scene3d'));
});

const parts: Part<any>[] = JSON.parse(readFileSync(new URL('../../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const by = (slug: string) => {
  const p = parts.find((q) => q.slug === slug);
  if (!p) throw new Error(`missing ${slug}`);
  return p;
};
// Colours of one case are separate catalogue items with the same sizes (checked in colourItems.test.ts): check one.
const cases = parts.filter((p) => p.category === 'case' && colourBase(p.slug) === p.slug) as Part<CaseSpecs>[];
const BOARDS: [string, string, string][] = [
  ['ATX', 'mobo-msi-mag-b650-tomahawk-wifi', 'psu-corsair-rm850e'],
  ['ITX', 'mobo-asus-rog-strix-b850-i-gaming-wifi', 'psu-corsair-sf850-platinum'],
];
/** A thick-radiator 360 with a round pump, and a 240 with a screen. */
const AIOS = ['cool-arctic-liquid-freezer-iii-360', 'cool-nzxt-kraken-elite-240'];
const AVOID = ['gpu', 'ram', 'fans', 'psu', 'shroud'];
/**
 * The fittings on the end tank are left out: where every fan position is filled, the tank of a radiator in one position
 * can sit against the fans of the next (a front radiator's top tank under the front-most top fan), which is a tight
 * fit in the real case too and not something routing can change.
 */
const FITTING = 45;
/**
 * Tube ends that have no clear way in the real case either, so the builder would pick the other end: in the A3-mATX
 * the front-top corner holds the power supply, and a card over a bottom radiator covers its rear tank.
 */
const TIGHT = ['case-lian-li-a3-matx top front', 'case-lian-li-a3-matx bottom rear'];

describe('3D view: AIO tubes', () => {
  it('route around the other parts from the radiator to the pump', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const c of cases)
      for (const [ff, mobo, psu] of BOARDS)
        for (const cool of AIOS.map(by))
          for (const gpuMount of c.specs.gm?.some((m) => m.def) ? gpuMounts(c) : [null])
          for (const z of c.specs.zones) {
            // Positions that only exist with another side panel, or that the card's mount rules out (NR200P left side
            // with a vertical card), are left empty.
            if (!z.rad.includes(cool.specs.r) || z.need || zoneBlockedByGpu(c, z, gpuMount)) continue;
            const b = { case: c, mobo: by(mobo), cpu: by('cpu-amd-ryzen-5-7600'), cool, ram: by('ram-g-skill-trident-z5-neo-rgb-32gb-2-16gb-ddr5-6000-cl30'), gpu: by('gpu-sapphire-pulse-radeon-rx-9060-xt-16gb'), stor: null, psu: by(psu), radPos: z.id, gpuMount };
            if (checkCompat(b as never).length) continue;
            for (const end of tubeEnds(z)) {
              if (TIGHT.includes(`${c.slug} ${z.id} ${end}`)) continue;
              const fans = buildFanState(c.specs);
              for (const q of Object.values(fans)) q.slots.forEach((f) => (f.on = true));
              const m = buildPcModel({ ...b, radTubes: end, fans, selected: null, spin: false } as unknown as SceneInput, { airflow: false });
              m.group.updateMatrixWorld(true);
              const boxes: [string, THREE.Box3][] = [];
              const rad: THREE.Box3[] = [];
              const tubes: THREE.Mesh[] = [];
              for (const o of m.group.children) {
                const p = o.userData.part as string;
                if (p === 'tubes') tubes.push(o as THREE.Mesh);
                else if (p === 'radiator') rad.push(new THREE.Box3().setFromObject(o).expandByScalar(-1));
                else if (AVOID.includes(p)) boxes.push([p, new THREE.Box3().setFromObject(o).expandByScalar(-1)]);
              }
              expect(tubes.length).toBe(2);
              m.dispose();
              // A radiator drawn inside the PSU shroud (floor fans in a few dual-chamber cases whose rear chamber
              // depth isn't published) has nowhere clear to start from; that is a case-data gap, not routing.
              if (rad.some((r) => boxes.some(([n, bx]) => (n === 'shroud' || n === 'psu') && bx.intersectsBox(r)))) continue;
              checked++;
              const hit = new Set<string>();
              for (const t of tubes) {
                const path = (t.geometry as THREE.TubeGeometry).parameters.path;
                const start = path.getPoint(0);
                for (let i = 0; i <= 80; i++) {
                  const p = path.getPoint(i / 80);
                  if (p.distanceTo(start) < FITTING) continue;
                  for (const [n, bx] of boxes) {
                    // Tubes from a radiator behind the tray come through it low down, by the shroud's cable cut-outs.
                    if (n === 'shroud' && z.back) continue;
                    if (bx.containsPoint(p)) hit.add(n);
                  }
                }
              }
              if (hit.size) bad.push(`${c.slug} + ${ff} board + ${cool.slug} in ${z.id}, tubes at the ${end}: through ${[...hit].join(', ')}`);
            }
          }
    expect(checked).toBeGreaterThan(300);
    expect(bad).toEqual([]);
  }, 120_000);
});
