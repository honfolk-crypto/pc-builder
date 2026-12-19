/**
 * Power supplies drawn as the real thing rather than a plain box: the casing, the fan grille underneath, the vent,
 * AC socket and switch on the outer end, the cable sockets (on the inner end, on the glass-facing side for Corsair
 * SHIFT units, or on the step of Lian Li's L-shaped EDGE), a fixed cable grommet on non-modular units, the side label,
 * and per line a see-through casing or a light strip (psuLookList.ts).
 *
 * Local frame, in mm: x from the outer end at the case wall (0) to the inner end (len), y up from the bottom (0 to h),
 * z across (0 to w), with the glass-facing side at z = w, or at z = 0 when `glassAtZ0` (a unit facing the other way).
 */
import * as THREE from 'three';

import { PSU_LOOKS, type PsuLook, type PsuLookId } from './psuLookList';

export interface PsuRegistry {
  geo<T extends THREE.BufferGeometry>(g: T): T;
  mat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
  light(): THREE.Material;
}

export interface PsuInput {
  look: PsuLookId | null;
  len: number;
  h: number;
  w: number;
  modular: boolean;
  glassAtZ0?: boolean;
}

const STD: PsuLook = { sockets: 'end' };

export function styledPsu(c: PsuInput, reg: PsuRegistry): THREE.Group {
  const L = (c.look && PSU_LOOKS[c.look]) || STD;
  const { len, h, w } = c;
  const g = new THREE.Group();
  /** z measured from the glass side inwards, so features can be placed on "the glass side" either way round. */
  const gz = (d0: number, d1: number): [number, number] => (c.glassAtZ0 ? [d0, d1] : [w - d1, w - d0]);
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(Math.max(0.2, x1 - x0), Math.max(0.2, y1 - y0), Math.max(0.2, z1 - z0))), m);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.castShadow = true;
    g.add(mesh);
  };
  const casing = reg.mat({ color: L.colour ?? '#1c1e23', metalness: L.alu ? 0.7 : 0.45, roughness: L.alu ? 0.3 : 0.55 });
  const dark = reg.mat({ color: '#0c0d10', roughness: 0.8 });
  const white = !!L.colour && new THREE.Color(L.colour).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6;
  const trim = reg.mat({ color: white ? '#b9bcc2' : '#2b2e35', metalness: 0.3, roughness: 0.6 });

  // ----- casing (L-shaped for EDGE: the inner end steps in on the glass side, where the sockets face along it) -----
  const step = L.sockets === 'step' ? Math.min(32, len * 0.18) : 0;
  if (L.window) {
    // Clear panels on the glass side and top, framed in the casing; the insides show through.
    const t = 1.5;
    const [gz0, gz1] = gz(0, t);
    const [tz0, tz1] = gz(w - t, w);
    box(0, len, 0, t, 0, w, casing);
    box(0, t, 0, h, 0, w, casing);
    box(len - t, len, 0, h, 0, w, casing);
    box(0, len, 0, h, tz0, tz1, casing);
    const glass = reg.mat({ color: '#9fb3c8', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1 });
    box(t, len - t, t, h, gz0, gz1, glass);
    box(t, len - t, h - t, h, 0, w, glass);
    for (const [x0, x1, y0, y1, z0, z1] of [[t, len - t, 0, 3, 0, w], [t, len - t, h - 3, h - t, 0, 3]] as const) box(x0, x1, y0, y1, ...gz(z0, z1), casing);
    // Inside: two finned heatsinks, a transformer and a row of capacitors on a dark board.
    const alu = reg.mat({ color: '#b5bac2', metalness: 0.8, roughness: 0.3 });
    box(t, len - t, t, t + 2, t, w - t, reg.mat({ color: '#11261b', roughness: 0.7 }));
    box(len * 0.18, len * 0.26, t + 2, h * 0.75, ...gz(w * 0.15, w * 0.85), alu);
    box(len * 0.62, len * 0.7, t + 2, h * 0.72, ...gz(w * 0.15, w * 0.85), alu);
    box(len * 0.38, len * 0.52, t + 2, h * 0.55, ...gz(w * 0.3, w * 0.6), reg.mat({ color: '#c9a640', roughness: 0.6 }));
    const cap = reg.geo(new THREE.CylinderGeometry(6, 6, h * 0.45, 16));
    const capM = reg.mat({ color: '#1d2a4a', roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(cap, capM);
      const [z0] = gz(w * 0.2 + i * 15, w * 0.2 + i * 15 + 1);
      m.position.set(len * 0.82, t + 2 + h * 0.225, z0);
      g.add(m);
    }
  } else if (step) {
    box(0, len - step, 0, h, 0, w, casing);
    box(len - step, len, 0, h, ...gz(w * 0.45, w), casing);
  } else {
    box(0, len, 0, h, 0, w, casing);
  }

  // ----- fan grille underneath -----
  const fr = Math.min(w, len - step) / 2 - 8;
  if (fr > 20) {
    const ring = (r: number) => {
      const m = new THREE.Mesh(reg.geo(new THREE.TorusGeometry(r, 0.9, 6, 48)), trim);
      m.rotation.x = Math.PI / 2;
      m.position.set((len - step) / 2, -0.4, w / 2);
      g.add(m);
    };
    for (let r = fr; r > 12; r -= fr / 4) ring(r);
    box((len - step) / 2 - fr, (len - step) / 2 + fr, -0.8, 0, w / 2 - 0.8, w / 2 + 0.8, trim);
  }

  // ----- outer end: vent, AC socket and switch -----
  box(-0.6, 0, h * 0.15, h * 0.85, w * 0.08, w * 0.6, reg.mat({ color: '#0f1013', roughness: 0.9 }));
  box(-1.2, 0, h * 0.35, h * 0.35 + 20, w * 0.68, w * 0.68 + 28, dark);
  box(-1.2, 0, h * 0.35 + 2, h * 0.35 + 16, w * 0.68 + 31, w * 0.68 + 39, reg.mat({ color: '#2a2c30', roughness: 0.6 }));

  // ----- cable sockets, or a grommet for fixed cables -----
  if (!c.modular) {
    box(len, len + 1, h * 0.3, h * 0.7, ...gz(w * 0.3, w * 0.7), dark);
  } else if (L.sockets === 'side') {
    // SHIFT: the sockets face the glass, along the inner half of the side.
    const [z0, z1] = gz(-1.2, 0);
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < Math.floor((len * 0.55) / 24); i++) box(len * 0.42 + i * 24, len * 0.42 + i * 24 + 18, h * 0.2 + r * h * 0.38, h * 0.2 + r * h * 0.38 + h * 0.26, z0, z1, dark);
  } else if (L.sockets === 'step') {
    // EDGE: the sockets sit on the step, facing along the unit towards the inside of the case.
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < Math.floor((w * 0.4) / 22); i++) {
        const [z0, z1] = gz(4 + i * 22, 4 + i * 22 + 18);
        box(len - step, len - step + 1.2, h * 0.18 + r * h * 0.4, h * 0.18 + r * h * 0.4 + h * 0.28, z0, z1, dark);
      }
  } else {
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < Math.floor((w - 18) / 26); i++) box(len, len + 1.2, h * 0.16 + r * h * 0.36, h * 0.16 + r * h * 0.36 + h * 0.26, 12 + i * 26, 32 + i * 26, dark);
  }

  // ----- glass side: the maker's label, or a light strip -----
  if (L.light) {
    box(len * 0.1, len * 0.9, h * 0.44, h * 0.56, ...gz(-1, 0), reg.light());
  } else if (!L.window && L.sockets !== 'side') {
    box(len * 0.12, len * 0.88 - step, h * 0.25, h * 0.75, ...gz(-0.6, 0), reg.mat({ color: white ? '#d5d7db' : '#2b2e35', metalness: 0.3, roughness: 0.6 }));
    box(len * 0.12, len * 0.88 - step, h * 0.25 - 2, h * 0.25, ...gz(-0.8, 0), reg.mat({ color: '#8a8f99', metalness: 0.8, roughness: 0.3 }));
  }
  return g;
}
