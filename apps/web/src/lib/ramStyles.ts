/**
 * Memory sticks drawn in their line's own look (ramLookList.ts): two heatspreader plates with the line's top outline,
 * finish and insert, the board between them, and the light bar (a diffuser, a row of separate LEDs on a metal top, or
 * a wide diffuser that comes down the sides). Kits without a look keep a plain spreader.
 *
 * Local frame, in mm: x along the stick (0 to len), y up from the top of the slot (0 to h), z through it (0 to 7).
 */
import * as THREE from 'three';

import { RAM_LOOKS, type RamLook, type RamLookId } from './ramLookList';

export interface RamRegistry {
  geo<T extends THREE.BufferGeometry>(g: T): T;
  mat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
  light(): THREE.Material;
}

export interface RamInput {
  look: RamLookId | null;
  len: number;
  h: number;
  colour: string;
  rgb: boolean;
}

/** Thickness of a stick with its spreaders, and of one spreader plate. */
export const STICK_T = 7;
const PLATE = 1.2;

const PLAIN: RamLook = { top: 'flat', metal: false };

/** The spreader's outline: points along the top from x = 0 to len, down to the bottom corners. */
function outline(look: RamLook, len: number, top: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(len, 0);
  switch (look.top) {
    case 'ends':
      s.lineTo(len, top - 3);
      s.lineTo(len - 12, top - 3);
      s.lineTo(len - 14, top);
      s.lineTo(14, top);
      s.lineTo(12, top - 3);
      s.lineTo(0, top - 3);
      break;
    case 'peak':
      s.lineTo(len, top - 4);
      s.lineTo(len - 6, top);
      s.lineTo(6, top);
      s.lineTo(0, top - 4);
      break;
    case 'slant':
      s.lineTo(len, top);
      s.lineTo(0, top - 4);
      break;
    case 'teeth': {
      const base = top - 7;
      s.lineTo(len, base);
      const n = 6;
      for (let i = n - 1; i >= 0; i--) {
        const x0 = 8 + (i * (len - 16)) / n;
        const x1 = x0 + (len - 16) / n;
        s.lineTo(x1, base);
        s.lineTo(x1 - 3, top);
        s.lineTo(x0 + 6, top);
        s.lineTo(x0 + 3, base);
      }
      s.lineTo(0, base);
      break;
    }
    default:
      s.lineTo(len, top);
      s.lineTo(0, top);
  }
  s.closePath();
  return s;
}

export function styledRam(c: RamInput, reg: RamRegistry): THREE.Group {
  const L = (c.look && RAM_LOOKS[c.look]) || PLAIN;
  const { len, h } = c;
  const g = new THREE.Group();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(Math.max(0.2, x1 - x0), Math.max(0.2, y1 - y0), Math.max(0.2, z1 - z0))), m);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.castShadow = true;
    g.add(mesh);
  };
  const light = c.rgb ? reg.light() : null;
  const lightH = light && L.light ? L.light.h : 0;

  if (L.top === 'none') {
    // A bare board: green PCB with the memory chips on both faces.
    box(0, len, 0, h, 2.6, 4.4, reg.mat({ color: '#1f4a2c', roughness: 0.6 }));
    const chip = reg.mat({ color: '#15161a', roughness: 0.5 });
    for (let i = 0; i < 8; i++) {
      const x = 8 + i * ((len - 16) / 8);
      for (const [z0, z1] of [[1.6, 2.6], [4.4, 5.4]] as const) box(x + 1, x + (len - 16) / 8 - 2, h * 0.25, h * 0.7, z0, z1, chip);
    }
    return g;
  }

  const spread = reg.mat({ color: c.colour, metalness: L.metal ? 0.8 : 0.35, roughness: L.metal ? 0.28 : 0.5 });
  // The plates reach into the light bar's diffuser a little, so it sits between them.
  const plateTop = lightH ? h - lightH + 2 : h;
  const geo = reg.geo(new THREE.ExtrudeGeometry(outline(L, len, plateTop), { depth: PLATE, bevelEnabled: false }));
  for (const z of [0, STICK_T - PLATE]) {
    const m = new THREE.Mesh(geo, spread);
    m.position.z = z;
    m.castShadow = true;
    g.add(m);
  }
  // The board between the plates, seen from above.
  box(0.5, len - 0.5, 0, plateTop - 1.5, PLATE, STICK_T - PLATE, reg.mat({ color: '#14161b', roughness: 0.7 }));
  if (L.insert) {
    const i = L.insert;
    const im = reg.mat({ color: i.col, metalness: i.metal ? 0.85 : 0.3, roughness: i.metal ? 0.3 : 0.55 });
    const y1 = Math.min(i.y1 * plateTop, plateTop - (L.top === 'flat' ? 0 : 4));
    box(i.x0 * len, i.x1 * len, i.y0 * plateTop, y1, -0.3, 0, im);
    box(i.x0 * len, i.x1 * len, i.y0 * plateTop, y1, STICK_T, STICK_T + 0.3, im);
  }
  if (!L.light || !light) {
    // No lights (or a kit without RGB): a plain cap the spreader's colour closes the top on light-bar lines.
    if (L.light && !light) box(1, len - 1, plateTop - 2, plateTop, 0.4, STICK_T - 0.4, spread);
    return g;
  }
  const y0 = h - lightH;
  if (L.light.k === 'leds') {
    // A metal top bar with a row of separate LEDs along it (Dominator).
    box(0.5, len - 0.5, y0, h - 1.2, 0.2, STICK_T - 0.2, reg.mat({ color: L.cap ?? c.colour, metalness: 0.85, roughness: 0.25 }));
    const n = L.light.n ?? 10;
    for (let i = 0; i < n; i++) {
      const x = 8 + ((len - 16) * (i + 0.5)) / n;
      box(x - 2.5, x + 2.5, h - 1.2, h, 1.5, STICK_T - 1.5, light);
    }
    return g;
  }
  box(0.5, len - 0.5, y0, h, 0.6, STICK_T - 0.6, light);
  if (L.light.k === 'wide') {
    // The Delta's wide-angle diffuser comes down each side in a shallow V.
    for (const z of [-0.2, STICK_T]) {
      const s = new THREE.Shape();
      s.moveTo(2, y0);
      s.lineTo(len - 2, y0);
      s.lineTo(len / 2 + 8, y0 - 12);
      s.lineTo(len / 2 - 8, y0 - 12);
      s.closePath();
      const m = new THREE.Mesh(reg.geo(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false })), light);
      m.position.z = z;
      g.add(m);
    }
  }
  return g;
}
