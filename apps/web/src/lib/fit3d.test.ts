/**
 * Fit checks for the 3D view that scene3d.test.ts doesn't cover:
 * - every part (fans and radiators included) is drawn inside the case, never poking out through a panel;
 * - an AIO radiator in *every* position it fits (not only the first) clears the board, memory, graphics card, power
 *   supply, shroud and the fans of the other positions.
 * Builds are made from real catalogue parts and must pass every compatibility check first.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildFanState, checkCompat, colourBase, gpuMounts, zoneBlockedByGpu, type CaseSpecs, type GpuMountKind, type Part } from '@pcbuilder/shared';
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
  ['mATX', 'mobo-msi-pro-b650m-a-wifi', 'psu-corsair-rm850e'],
  ['ITX', 'mobo-asus-rog-strix-b850-i-gaming-wifi', 'psu-corsair-sf850-platinum'],
];
const CPU = 'cpu-amd-ryzen-5-7600';
const RAM = 'ram-g-skill-trident-z5-neo-rgb-32gb-2-16gb-ddr5-6000-cl30';
/** A thick 360, a 240 with a screen, and a tall air cooler. */
const COOLERS = ['cool-arctic-liquid-freezer-iii-360', 'cool-nzxt-kraken-elite-240', 'cool-noctua-nh-d15-g2'];
/** A long, thick card and a mid-size one. */
const GPUS = ['gpu-asus-rog-astral-geforce-rtx-5090', 'gpu-sapphire-pulse-radeon-rx-9060-xt-16gb'];

/** Parts that live inside the case; each must stay within its outer box. */
const INSIDE = ['board', 'ram', 'cooler', 'pump', 'gpu', 'psu', 'drive', 'fans', 'radiator', 'tubes'];
/** What a radiator must never share space with (the cooler is the AIO's own pump block, checked as 'pump'). */
const RAD_AVOID = ['board', 'ram', 'gpu', 'psu', 'shroud', 'pump'];

type Build = { c: Part<CaseSpecs>; ff: string; cool: Part<any>; gpu: Part<any>; radPos: string | null; gpuMount: GpuMountKind | null };

/** Every compatible build, with the AIO radiator in each position it fits (positions needing another panel left out). */
function* builds(): Generator<Build & { s: SceneInput }> {
  for (const c of cases)
    for (const [ff, mobo, psu] of BOARDS)
      for (const cool of COOLERS.map(by))
        for (const gpu of GPUS.map(by))
          // Cases shown with a riser card by default (NR200P) are checked with the card both ways, since the mount
          // changes which positions can be used; the rest with their usual mount.
          for (const gpuMount of c.specs.gm?.some((m) => m.def) ? gpuMounts(c) : [null]) {
            const b = { case: c, mobo: by(mobo), cpu: by(CPU), cool, ram: by(RAM), gpu, stor: null, psu: by(psu), gpuMount };
            const positions = cool.type === 'AIO' ? c.specs.zones.filter((z) => z.rad.includes(cool.specs.r) && !z.need && !zoneBlockedByGpu(c, z, gpuMount)).map((z) => z.id) : [null];
            for (const radPos of positions) {
              if (checkCompat({ ...b, radPos } as never).length) continue;
              const fans = buildFanState(c.specs);
              for (const z of Object.values(fans)) z.slots.forEach((f) => (f.on = true));
              yield { c, ff, cool, gpu, radPos, gpuMount, s: { ...b, radPos, fans, selected: null, spin: false } as unknown as SceneInput };
            }
          }
}

function boxes(s: SceneInput) {
  const m = buildPcModel(s, { airflow: false });
  m.group.updateMatrixWorld(true);
  const out: { part: string; zone?: string; box: THREE.Box3 }[] = [];
  for (const o of m.group.children) if (!o.userData.guide) out.push({ part: o.userData.part as string, zone: o.userData.zone as string | undefined, box: new THREE.Box3().setFromObject(o) });
  m.dispose();
  return out;
}

const name = (b: Build) => `${b.c.slug} + ${b.ff} board + ${b.cool.slug}${b.radPos ? ` in ${b.radPos}` : ''} + ${b.gpu.slug}${b.gpuMount ? ` (${b.gpuMount})` : ''}`;
const overlap = (a: THREE.Box3, b: THREE.Box3) => {
  const i = a.clone().intersect(b);
  if (i.isEmpty()) return null;
  const s = i.getSize(new THREE.Vector3());
  return Math.min(s.x, s.y, s.z) > 1 ? s.toArray().map(Math.round).join('×') : null;
};

/**
 * Problems these tests found in the 3D view when they were added, one entry per case, position and part. Fix the
 * model (or the compatibility check) and take the entry off; never add one to make a new problem pass.
 */
const KNOWN: string[] = [
  /*
   * A front or top radiator's 18 mm end tank still meets the first fan of the next position (the front-top corner)
   * after both have slid as far along their rails as the model lets them. Needs the real rail positions and lengths
   * from the maker (or a measured photo) to tell whether these pairs fit together at all.
   */
  'case-deepcool-ch510 front radiator: fans (top)',
  'case-deepcool-ch510 top radiator: fans (front)',
  'case-lian-li-lancool-207 top radiator: fans (front)',
  'case-phanteks-eclipse-g360a front radiator: fans (top)',
  'case-phanteks-eclipse-g360a top radiator: fans (front)',
  /*
   * A bottom radiator in the CH780 and NV7 is drawn 26 to 31 mm into a power supply shroud these cases don't have: the
   * power supply is in the rear chamber and the bottom fans sit on the floor, but the rear chamber is drawn too
   * shallow to hold it, so the model puts it under a shroud. Needs each case's measured rear-chamber depth.
   */
  'case-deepcool-ch780 bottom radiator: psu',
  'case-deepcool-ch780 bottom radiator: shroud',
  'case-phanteks-nv7 bottom radiator: psu',
  'case-phanteks-nv7 bottom radiator: shroud',
  /*
   * Odd ones: a thick card over a bottom 240 (A3-mATX), a rear 240 beside the card (O11 Vision), a side 240 against
   * the power supply (NR200P). Each needs a look at whether the checks or the model are wrong.
   */
  'case-cooler-master-nr200p left radiator: psu',
  'case-lian-li-a3-matx bottom radiator: gpu',
  'case-lian-li-o11-vision rear radiator: gpu',
];

/**
 * Fails on any problem not in KNOWN, and on any KNOWN entry that no longer happens, so a fix must also take its
 * entry off the list and the list can only shrink.
 */
function expectOnlyKnown(bad: Map<string, string>, kind: 'inside' | 'radiator') {
  const fresh = [...bad].filter(([k]) => !KNOWN.includes(k)).map(([, v]) => v);
  expect(fresh, 'new fit problems in the 3D view').toEqual([]);
  // Each test only reports its own kind of problem, so only check that its own KNOWN entries still happen.
  const mine = KNOWN.filter((k) => k.endsWith('pokes out') === (kind === 'inside'));
  const fixed = mine.filter((k) => !bad.has(k));
  expect(fixed, 'fixed: take these off KNOWN').toEqual([]);
}

/**
 * Builds with fans thicker than 25 mm: 28 mm Lian Li TL and 30 mm Phanteks D30 case fans everywhere, with a plain
 * 360 AIO and one whose own fans are 28 mm (Thermalright Grand Vision), in every position the radiator fits. `thin`
 * draws the same builds with plain 25 mm case fans, to compare against.
 */
function* thickBuilds(thin: boolean): Generator<Build & { s: SceneInput }> {
  const [, mobo, psu] = BOARDS[0]!;
  for (const c of cases)
    for (const cool of ['cool-arctic-liquid-freezer-iii-360', 'cool-thermalright-grand-vision-360'].map(by))
      for (const fan of ['fan-lian-li-uni-fan-tl-120', 'fan-phanteks-d30-120'].map(by)) {
        const gpu = by(GPUS[1]!);
        const b = { case: c, mobo: by(mobo), cpu: by(CPU), cool, ram: by(RAM), gpu, stor: null, psu: by(psu), gpuMount: null };
        for (const radPos of c.specs.zones.filter((z) => z.rad.includes(cool.specs.r) && !z.need && !zoneBlockedByGpu(c, z, null)).map((z) => z.id)) {
          if (checkCompat({ ...b, radPos } as never).length) continue;
          const fans = buildFanState(c.specs);
          const thick: Record<string, number> = {};
          for (const [id, z] of Object.entries(fans)) {
            z.slots.forEach((f) => (f.on = true));
            if (!thin && z.size === 120) thick[id] = fan.specs.t;
          }
          const s = { ...b, fan: thin ? null : fan, radPos, fans, thick, selected: null, spin: false } as unknown as SceneInput;
          yield { c, ff: 'ATX', cool, gpu, radPos, gpuMount: null, s };
        }
      }
}

/** Fans poking out of the case, and fans running into the radiator (more than 0.5 mm every way), by case and position. */
function thickProblems(thin: boolean) {
  const out = new Set<string>();
  let checked = 0;
  let thickest = 0;
  for (const b of thickBuilds(thin)) {
    checked++;
    const { D, H, W } = b.c.specs;
    const shell = new THREE.Box3(new THREE.Vector3(-D / 2 - 1, -H / 2 - 1, -W / 2 - 1), new THREE.Vector3(D / 2 + 1, H / 2 + 1, W / 2 + 1));
    const all = boxes(b.s);
    const rad = all.filter((x) => x.part === 'radiator');
    for (const f of all.filter((x) => x.part === 'fans')) {
      thickest = Math.max(thickest, Math.min(...f.box.getSize(new THREE.Vector3()).toArray()));
      if (!shell.containsBox(f.box)) out.add(`${name(b)}: fan (${f.zone}) pokes out`);
      for (const r of rad) {
        const i = r.box.clone().intersect(f.box);
        if (!i.isEmpty() && Math.min(...i.getSize(new THREE.Vector3()).toArray()) > 0.5) out.add(`${name(b)}: radiator and fans (${f.zone}) overlap`);
      }
    }
  }
  return { out, checked, thickest };
}

describe('3D view: fans thicker than 25 mm', () => {
  it('draws 28 and 30 mm fans at their real thickness with no fit problem that 25 mm fans in the same build lack', () => {
    const thin = thickProblems(true);
    const thick = thickProblems(false);
    expect(thick.checked).toBeGreaterThan(80);
    // Drawn at their real thickness: the D30s 30 mm deep, the plain fans 25.
    expect(thick.thickest).toBeCloseTo(30, 0);
    expect(thin.thickest).toBeLessThan(28.5);
    expect([...thick.out].filter((k) => !thin.out.has(k))).toEqual([]);
  }, 300_000);
});

describe('3D view: parts fit in the case', () => {
  it('draws every part, fans and radiators included, inside the case', () => {
    const bad = new Map<string, string>();
    let checked = 0;
    for (const b of builds()) {
      const { D, H, W } = b.c.specs;
      // The case's outer box in model space (the model is centred on the case), with 1 mm grace.
      const shell = new THREE.Box3(new THREE.Vector3(-D / 2 - 1, -H / 2 - 1, -W / 2 - 1), new THREE.Vector3(D / 2 + 1, H / 2 + 1, W / 2 + 1));
      checked++;
      for (const { part, zone, box } of boxes(b.s)) {
        if (!INSIDE.includes(part) || shell.containsBox(box)) continue;
        const out = ['x', 'y', 'z']
          .map((k) => {
            const a = k as 'x' | 'y' | 'z';
            const by = Math.max(shell.min[a] - box.min[a], box.max[a] - shell.max[a]);
            return by > 0 ? `${Math.round(by)} mm on ${a}` : '';
          })
          .filter(Boolean)
          .join(', ');
        bad.set(`${b.c.slug}: ${part}${zone ? ` (${zone})` : ''} pokes out`, `${name(b)}: ${part} sticks out ${out}`);
      }
    }
    expect(checked).toBeGreaterThan(300);
    expectOnlyKnown(bad, 'inside');
  }, 180_000);

  it('places an AIO radiator in every position it fits without passing through other parts', () => {
    const bad = new Map<string, string>();
    let checked = 0;
    for (const b of builds()) {
      if (!b.radPos) continue;
      const all = boxes(b.s);
      const rad = all.filter((x) => x.part === 'radiator');
      expect(rad.length, `${name(b)}: radiator not drawn`).toBeGreaterThan(0);
      checked++;
      // Fans in other positions; the radiator's own fans are drawn with it on purpose.
      const others = all.filter((x) => RAD_AVOID.includes(x.part) || (x.part === 'fans' && x.zone && x.zone !== b.radPos));
      for (const r of rad)
        for (const o of others) {
          const hit = overlap(r.box, o.box);
          if (hit) bad.set(`${b.c.slug} ${b.radPos} radiator: ${o.part}${o.zone ? ` (${o.zone})` : ''}`, `${name(b)}: radiator and ${o.part} overlap ${hit} mm`);
        }
    }
    expect(checked).toBeGreaterThan(200);
    expectOnlyKnown(bad, 'radiator');
  }, 180_000);
});
