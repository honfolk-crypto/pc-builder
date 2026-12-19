/**
 * Checks that the 3D view never draws one part through another (the graphics card through the CPU cooler, memory
 * under the cooler, a card in the PSU shroud...) for builds that pass every compatibility check, in every case.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildFanState, checkCompat, colourBase, type CaseSpecs, type FormFactor, type Part } from '@pcbuilder/shared';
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

/** A typical board of each size, the CPU for it, and memory with a tall light bar. */
const BOARDS: Partial<Record<FormFactor, string>> = {
  ATX: 'mobo-msi-mag-b650-tomahawk-wifi',
  mATX: 'mobo-msi-pro-b650m-a-wifi',
  ITX: 'mobo-asus-rog-strix-b850-i-gaming-wifi',
};
const CPU = 'cpu-amd-ryzen-5-7600';
const RAM = 'ram-g-skill-trident-z5-neo-rgb-32gb-2-16gb-ddr5-6000-cl30';
/**
 * Tall and short tower coolers, a plain AIO pump, and the widest screen AIO heads (the TRYX HOLO's display box, a
 * curved Wonder Vision, the Trofeo Vision's 187 mm screen on a stand).
 */
const COOLERS = [
  'cool-noctua-nh-d15-g2',
  'cool-thermalright-peerless-assassin-120-se',
  'cool-deepcool-ak400',
  'cool-noctua-nh-l9a-am5',
  'cool-arctic-liquid-freezer-iii-360',
  'cool-tryx-holo-argb-360',
  'cool-thermalright-wonder-vision-360',
  'cool-thermalright-trofeo-vision-360',
];
/** A long, thick card; a mid-size card; a short, small-form-factor card. */
const GPUS = ['gpu-asus-rog-astral-geforce-rtx-5090', 'gpu-sapphire-pulse-radeon-rx-9060-xt-16gb', 'gpu-gigabyte-geforce-rtx-5070-ti-windforce-oc-sff-16g'];
const PSUS = ['psu-corsair-rm850e', 'psu-corsair-sf850-platinum'];

/** Pairs of parts that must never share space. */
const PAIRS: [string, string][] = [
  ['cooler', 'gpu'],
  ['cooler', 'ram'],
  ['cooler', 'psu'],
  ['pump', 'gpu'],
  ['pump', 'ram'],
  ['ram', 'gpu'],
  ['gpu', 'shroud'],
  ['gpu', 'psu'],
  ['psu', 'board'],
  ['cooler', 'fans'],
  ['cooler', 'anyfan'],
  ['ram', 'anyfan'],
  ['psu', 'fans'],
  ['gpu', 'fans'],
  ['cooler', 'radiator'],
  ['gpu', 'radiator'],
  ['ram', 'radiator'],
];

function partBoxes(s: SceneInput) {
  const m = buildPcModel(s, { airflow: false });
  m.group.updateMatrixWorld(true);
  const out = new Map<string, THREE.Box3[]>();
  for (const c of m.group.children) {
    // Rear and bottom fans are kept apart from the rest: nothing checks yet that a thick card clears them (the A3-mATX
    // review notes a thick card leaves little room for bottom fans), so the test only holds the other fans to it.
    const z = c.userData.zone as string | undefined;
    const k = (c.userData.part as string) + (z === 'rear' || z === 'bottom' ? ':' + z : '');
    // A screen AIO's pump head is one group whose screen can reach out over the memory well above it (the Trofeo
    // Vision's stand), so its pieces are checked one by one rather than as one box round the lot.
    const pieces: THREE.Object3D[] = [];
    if (k === 'pump' && c.type === 'Group') c.traverse((o) => (o as THREE.Mesh).isMesh && pieces.push(o));
    else pieces.push(c);
    out.set(k, [...(out.get(k) ?? []), ...pieces.map((o) => new THREE.Box3().setFromObject(o))]);
    if (k !== c.userData.part) out.set('anyfan', [...(out.get('anyfan') ?? []), new THREE.Box3().setFromObject(c)]);
  }
  m.dispose();
  return out;
}

/** Overlap (mm) on each axis of the two parts' closest-touching pieces, or null when they are clear (1 mm grace). */
function clash(a: THREE.Box3[] = [], b: THREE.Box3[] = []): string | null {
  for (const x of a)
    for (const y of b) {
      const i = x.clone().intersect(y);
      if (i.isEmpty()) continue;
      const s = i.getSize(new THREE.Vector3());
      if (Math.min(s.x, s.y, s.z) > 1) return s.toArray().map(Math.round).join('×');
    }
  return null;
}

describe('3D view: parts never pass through each other', () => {
  it('builds that pass the compatibility checks draw without overlaps, in every case', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const c of cases) {
      for (const [ff, slug] of Object.entries(BOARDS)) {
        const mobo = by(slug!);
        for (const cool of COOLERS.map(by))
          for (const gpu of GPUS.map(by))
            for (const psu of PSUS.map(by)) {
              const b = { case: c, mobo, cpu: by(CPU), cool, ram: by(RAM), gpu, stor: null, psu };
              if (checkCompat(b).length) continue;
              const radPos = cool.type === 'AIO' ? (c.specs.zones.find((z) => z.rad.includes(cool.specs.r))?.id ?? null) : null;
              if (cool.type === 'AIO' && !radPos) continue;
              // Every fan position filled, so fans are checked against the parts too.
              const fans = buildFanState(c.specs);
              for (const z of Object.values(fans)) z.slots.forEach((f) => (f.on = true));
              const s: SceneInput = { ...b, radPos, fans, selected: null, spin: false } as SceneInput;
              const boxes = partBoxes(s);
              checked++;
              for (const [p, q] of PAIRS) {
                const hit = clash(boxes.get(p), boxes.get(q));
                if (hit) bad.push(`${c.slug} + ${ff} board + ${cool.slug} + ${gpu.slug} + ${psu.slug}: ${p} and ${q} overlap ${hit} mm`);
              }
            }
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect([...new Set(bad)]).toEqual([]);
  }, 120_000);
});
