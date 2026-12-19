/**
 * Graphics cards drawn in their line's own look (gpuLookList.ts): the shroud's fan side with round openings and its
 * trim, fans with or without an outer ring and the maker's hub, the fins showing through the top edge between the
 * shroud's wraps, a backplate with its blow-through cut-out, the power plugs on the top edge and the lights where the
 * card has them. Cards whose line has no look yet are drawn the same way with plain trim.
 *
 * Local frame, in mm: x along the card from the bracket (0) to the far end (len), y across it from the slot edge (0)
 * to the top edge (h), z through it from the backplate's outer face (0) to the fan side (th). Everything stays inside
 * that box, which is the size the fit and overlap tests use, apart from lights and trim standing up to 1.5 mm proud.
 */
import * as THREE from 'three';

import { fanGeometry } from './fanModel';
import { GPU_LOOKS, type FaceTrim, type GpuLight, type GpuLook, type GpuLookId, type PowerPlugs } from './gpuLookList';

export interface GpuRegistry {
  geo<T extends THREE.BufferGeometry>(g: T): T;
  mat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial;
  tex<T extends THREE.Texture>(t: T): T;
  /** Heatsink fin material, its stripes repeating along a run this many mm long. */
  fins(mm: number): THREE.Material;
  /** The card's light: an RGB (rainbow) or white glow. */
  light(): THREE.Material;
}

export interface GpuInput {
  look: GpuLookId | null;
  len: number;
  h: number;
  th: number;
  /** Catalogue colour of the shroud; white cards keep it whatever their look. */
  colour: string;
  white: boolean;
  /** Fan count and size, as the scene works them out (Founders Edition: one at each end). */
  fans: number;
  fanSize: number;
  fe: boolean;
  /** Lighting the card has (catalogue); a look's lights show only when it has some. */
  led: 'rgb' | 'white' | undefined;
  plugs: PowerPlugs;
  /** Longer than the case allows: shown in red. */
  over: boolean;
}

export interface StyledGpu {
  group: THREE.Group;
  rotors: THREE.Object3D[];
}

/** Depth of the fan layer behind the shroud's front plate, and the plate's thickness. */
const FAN_D = 12;
const PLATE = 3;
const BACK = 2.5;

/** The look used for cards whose line has none: plain black shroud, no trim. */
const PLAIN: GpuLook = { trim: [], ring: false, hub: '#2a2d33', lights: [], bp: '#22252d', cut: 0.25, open: true, plug: { at: 0.6 } };

export function fanCentres(len: number, n: number, fs: number, fe: boolean): number[] {
  return Array.from({ length: n }, (_, i) => (fe ? (i === 0 ? fs / 2 + 14 : len - fs / 2 - 14) : 12 + (len - 24) * ((i + 0.5) / n)));
}

export function styledGpu(c: GpuInput, reg: GpuRegistry): StyledGpu {
  const L = c.look ? GPU_LOOKS[c.look] : PLAIN;
  const { len, h, th } = c;
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, parent: THREE.Object3D = group) => {
    const g = reg.geo(new THREE.BoxGeometry(Math.max(0.3, x1 - x0), Math.max(0.3, y1 - y0), Math.max(0.3, z1 - z0)));
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const colour = c.white ? c.colour : (L.shroud ?? c.colour);
  const red = c.over ? { emissive: '#ff0000', emissiveIntensity: 0.35 } : {};
  const shroud = reg.mat({ color: colour, metalness: L.metal ? 0.75 : 0.25, roughness: L.metal ? 0.32 : 0.55, ...red });
  const bpM = reg.mat({ color: c.white ? '#d9dbe0' : L.bp, metalness: 0.75, roughness: 0.35 });
  const dark = reg.mat({ color: '#0d0e11', roughness: 0.8 });
  const lit = !!c.led;
  const light = lit ? reg.light() : null;

  const fs = c.fanSize;
  const r = fs / 2;
  const fy = h / 2;
  const xs = fanCentres(len, c.fans, fs, c.fe);
  const faceZ = th - PLATE;
  const fanZ = faceZ - FAN_D / 2;
  const sinkTop = faceZ - FAN_D;

  // ----- backplate, with the blow-through cut-out (or, on a Founders Edition, fins showing behind each fan) -----
  const cuts: [number, number][] = c.fe ? xs.map((x) => [x - r + 4, x + r - 4]) : L.cut > 0 ? [[len * (1 - L.cut), len - 6]] : [];
  {
    let x = 0;
    const m = 8;
    for (const [a, b] of cuts) {
      box(x, a, 0, h, 0, BACK, bpM);
      box(a, b, 0, m, 0, BACK, bpM);
      box(a, b, h - m, h, 0, BACK, bpM);
      x = b;
    }
    box(x, len, 0, h, 0, BACK, bpM);
    if (L.bpLines && !c.white) {
      const lm = reg.mat({ color: L.bpLines, roughness: 0.5 });
      const end = cuts[0]?.[0] ?? len;
      for (const y of [0.3, 0.7]) box(len * 0.05, end - 10, h * y - 0.6, h * y + 0.6, -0.3, 0, lm);
    }
  }

  // ----- heatsink: fins from the backplate up to the fans, seen through the cut-out and the top and bottom edges -----
  const tail = cuts.length && !c.fe ? cuts[0]![0] : len - 4;
  box(4, tail, 3, h - 3, BACK, sinkTop, reg.fins(tail - 4));
  if (tail < len - 4) box(tail, len - 4, 3, h - 3, L.backFan ? BACK + 16 : BACK, sinkTop, reg.fins(len - 4 - tail));

  // ----- front plate with an opening for each fan -----
  const plate = new THREE.Shape();
  const ch = Math.min(6, h * 0.05);
  plate.moveTo(ch, 0);
  plate.lineTo(len - ch, 0);
  plate.lineTo(len, ch);
  plate.lineTo(len, h - ch);
  plate.lineTo(len - ch, h);
  plate.lineTo(ch, h);
  plate.lineTo(0, h - ch);
  plate.lineTo(0, ch);
  plate.closePath();
  for (const x of xs) {
    const o = new THREE.Path();
    o.absarc(x, fy, r, 0, Math.PI * 2, true);
    plate.holes.push(o);
  }
  const plateGeo = reg.geo(new THREE.ExtrudeGeometry(plate, { depth: PLATE, bevelEnabled: false, curveSegments: 40 }));
  const split = L.trim.find((t): t is Extract<FaceTrim, { k: 'split' }> => t.k === 'split');
  let plateM: THREE.Material = shroud;
  if (split && !c.white) {
    // Two colours split at a slant: painted with a small texture laid over the plate (its UVs are in mm).
    const W = 128;
    const H = 16;
    const a = new THREE.Color(colour);
    const b = new THREE.Color(split.col);
    const d = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const edge = split.x + (y / H - 0.5) * 0.08;
        const col = x / W >= edge ? b : a;
        d.set([col.r * 255, col.g * 255, col.b * 255, 255], (y * W + x) * 4);
      }
    const t = reg.tex(new THREE.DataTexture(d, W, H));
    t.colorSpace = THREE.SRGBColorSpace;
    t.repeat.set(1 / len, 1 / h);
    t.needsUpdate = true;
    plateM = reg.mat({ map: t, metalness: 0.2, roughness: 0.55, ...red });
  }
  const pm = new THREE.Mesh(plateGeo, plateM);
  pm.position.z = faceZ;
  pm.castShadow = true;
  group.add(pm);

  // ----- shroud skirts: closed beside the fans; over the fins either closed or wrapping round at a few points -----
  box(0, len, h - 2, h, sinkTop, faceZ, shroud);
  box(0, len, 0, 2, sinkTop, faceZ, shroud);
  box(len - 3, len, 0, h, BACK, faceZ, shroud);
  const plugX = L.plug.at * len;
  const plugW = c.plugs === '16pin' ? 20 : c.plugs === '1x8' ? 21 : c.plugs === '2x8' ? 45 : 69;
  if (L.open) {
    const wraps = [0, ...xs.slice(0, -1).map((x, i) => (x + xs[i + 1]!) / 2), len - 3];
    for (const w of wraps) {
      const x0 = Math.max(0, w - 8);
      const x1 = Math.min(len - 3, w + 8);
      if (x1 > plugX - plugW / 2 - 2 && x0 < plugX + plugW / 2 + 2) continue;
      box(x0, x1, h - 2, h, BACK + 2, sinkTop, shroud);
      box(x0, x1, 0, 2, BACK + 2, sinkTop, shroud);
    }
  } else {
    box(0, plugX - plugW / 2 - 2, h - 2, h, BACK + 2, sinkTop, shroud);
    box(plugX + plugW / 2 + 2, len - 3, h - 2, h, BACK + 2, sinkTop, shroud);
    box(0, len - 3, 0, 2, BACK + 2, sinkTop, shroud);
  }
  if (L.band && !c.white) box(len * 0.38, len * 0.58, h - 2.5, h + 0.8, BACK + 4, sinkTop - 2, reg.mat({ color: L.band, metalness: 0.5, roughness: 0.45 }));

  // ----- power plugs on the top edge, on the board just above the backplate -----
  if (!L.plug.hidden) {
    const n = c.plugs === '16pin' ? 1 : Number(c.plugs[0]);
    const w = c.plugs === '16pin' ? 19 : 21;
    const zd = c.plugs === '16pin' ? 8 : 9.5;
    const z0 = BACK + 3;
    for (let i = 0; i < n; i++) {
      const x = plugX - ((n - 1) * 24) / 2 + i * 24;
      box(x - w / 2, x + w / 2, h - 12, h - 0.5, z0, z0 + zd, dark);
    }
  }

  // ----- trim on the fan side -----
  const holeLo = fy - r - 0.6;
  const holeHi = fy + r + 0.6;
  /** Pieces of [x0, x1] at height band [y0, y1] that stay out of the fan openings. */
  const clear = (x0: number, x1: number, y0: number, y1: number): [number, number, number, number][] => {
    if (y1 <= holeLo || y0 >= holeHi) return [[x0, x1, y0, y1]];
    if (y1 <= fy && y0 < holeLo && holeLo - y0 >= 2) return [[x0, x1, y0, holeLo]];
    if (y0 >= fy && y1 > holeHi && y1 - holeHi >= 2) return [[x0, x1, holeHi, y1]];
    const out: [number, number, number, number][] = [];
    let a = x0;
    for (const x of xs) {
      if (x + r < a || x - r > x1) continue;
      if (x - r - 1 > a) out.push([a, x - r - 1, y0, y1]);
      a = Math.max(a, x + r + 1);
    }
    if (x1 > a) out.push([a, x1, y0, y1]);
    return out.filter(([p, q]) => q - p >= 2);
  };
  const ring = (rIn: number, rOut: number, z0: number, dz: number, m: THREE.Material) => {
    for (const x of xs) {
      const s = new THREE.Shape();
      s.absarc(0, 0, rOut, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
      s.holes.push(hole);
      const mesh = new THREE.Mesh(reg.geo(new THREE.ExtrudeGeometry(s, { depth: dz, bevelEnabled: false, curveSegments: 48 })), m);
      mesh.position.set(x, fy, z0);
      group.add(mesh);
    }
  };
  for (const t of L.trim) {
    if (t.k === 'split') continue;
    if (t.k === 'bezel') {
      const rOut = Math.min(r + t.w, h / 2 - 1);
      ring(r, rOut, th, 1, reg.mat({ color: t.col, metalness: t.metal ? 0.85 : 0.3, roughness: t.metal ? 0.25 : 0.5 }));
      continue;
    }
    const m = reg.mat({ color: c.white && t.k === 'plate' ? '#cfd2d8' : t.col, metalness: t.k === 'plate' && t.metal ? 0.85 : 0.3, roughness: t.k === 'plate' && t.metal ? 0.3 : 0.5 });
    const [x0, x1, y0, y1] = t.k === 'line' ? [t.x0 * len, t.x1 * len, t.y * h - (t.w ?? 1.5) / 2, t.y * h + (t.w ?? 1.5) / 2] : [t.x0 * len, t.x1 * len, t.y0 * h, t.y1 * h];
    for (const [a, b, p, q] of clear(x0, x1, y0, y1)) box(a, b, p, q, th, th + (t.k === 'plate' ? 0.8 : 0.5), m);
  }

  // ----- fans -----
  const fg = fanGeometry(fs, FAN_D, true);
  for (const g of [fg.frame, fg.stator, fg.blade, fg.hub, fg.ring]) reg.geo(g);
  const hubLit = lit && L.lights.some((l) => l.k === 'hubs');
  const bladeCol = c.white ? '#e3e5e9' : '#262931';
  const bladeM = hubLit
    ? reg.mat({ color: c.white ? '#f2f3f5' : '#3a3e47', roughness: 0.35, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
    : reg.mat({ color: bladeCol, roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
  const hubM = hubLit && light ? light : reg.mat({ color: c.white ? '#e3e5e9' : '#1d2027', roughness: 0.55 });
  const statorM = reg.mat({ color: c.white ? '#d5d8dd' : '#1d2027', roughness: 0.6, side: THREE.DoubleSide });
  const sticker = reg.mat({ color: c.white && !L.hubRing ? '#cfd2d8' : L.hub, metalness: 0.7, roughness: 0.3 });
  const stickerRing = L.hubRing ? reg.mat({ color: L.hubRing, roughness: 0.45 }) : null;
  const blades = L.blades ?? fg.blades;
  const tipRing = L.ring ? reg.geo(new THREE.CylinderGeometry(fg.radius - 0.4, fg.radius - 0.4, FAN_D * 0.55, 48, 1, true)) : null;
  if (tipRing) tipRing.rotateX(Math.PI / 2);
  const discR = fg.radius * 0.31;
  const disc = reg.geo(new THREE.CylinderGeometry(discR * 0.82, discR * 0.82, 0.6, 36));
  disc.rotateX(Math.PI / 2);
  const discRing = reg.geo(new THREE.TorusGeometry(discR * 0.86, 0.9, 6, 36));
  const addFan = (x: number, z: number, out: 1 | -1) => {
    // Built facing +z with its inlet (blades, domed hub) at -z, then turned so the inlet faces outwards.
    const g = new THREE.Group();
    g.add(new THREE.Mesh(fg.stator, statorM));
    const rotor = new THREE.Group();
    for (let i = 0; i < blades; i++) {
      const bm = new THREE.Mesh(fg.blade, bladeM);
      bm.rotation.z = (i * Math.PI * 2) / blades;
      rotor.add(bm);
    }
    rotor.add(new THREE.Mesh(fg.hub, hubM));
    if (tipRing) rotor.add(new THREE.Mesh(tipRing, bladeM));
    const capZ = -Math.min(FAN_D - 8, 16) / 2 - 0.6;
    const d = new THREE.Mesh(disc, sticker);
    d.position.z = capZ;
    rotor.add(d);
    if (stickerRing) {
      const sr = new THREE.Mesh(discRing, stickerRing);
      sr.position.z = capZ;
      rotor.add(sr);
    }
    rotor.userData.dir = 1;
    rotors.push(rotor);
    g.add(rotor);
    if (out === 1) g.rotation.x = Math.PI;
    g.position.set(x, fy, z);
    group.add(g);
  };
  for (const x of xs) addFan(x, fanZ, 1);
  if (L.backFan && tail < len - 4) {
    const bs = Math.min(fs, len - 10 - tail, h - 16);
    const bx = (tail + len - 4) / 2;
    const bfg = fanGeometry(bs, FAN_D, true);
    for (const g of [bfg.frame, bfg.stator, bfg.blade, bfg.hub, bfg.ring]) reg.geo(g);
    const g = new THREE.Group();
    const rotor = new THREE.Group();
    for (let i = 0; i < bfg.blades; i++) {
      const bm = new THREE.Mesh(bfg.blade, bladeM);
      bm.rotation.z = (i * Math.PI * 2) / bfg.blades;
      rotor.add(bm);
    }
    rotor.add(new THREE.Mesh(bfg.hub, hubM));
    rotor.userData.dir = 1;
    rotors.push(rotor);
    g.add(new THREE.Mesh(bfg.stator, statorM), rotor);
    g.position.set(bx, fy, BACK + FAN_D / 2 + 1);
    group.add(g);
  }

  // ----- lights -----
  if (light) {
    const zMid = (BACK + sinkTop) / 2;
    for (const l of L.lights) addLight(l);
    function addLight(l: GpuLight) {
      if (l.k === 'edge') box(l.x0 * len, l.x1 * len, h - 0.5, h + 1, zMid - 3, zMid + 3, light!);
      else if (l.k === 'logo') box(l.x0 * len, l.x1 * len, h - 0.5, h + 1.2, zMid - 4, zMid + 4, light!);
      else if (l.k === 'face') for (const [a, b, p, q] of clear(l.x0 * len, l.x1 * len, l.y0 * h, l.y1 * h)) box(a, b, p, q, th, th + 0.8, light!);
      else if (l.k === 'rings') ring(r + 0.3, Math.min(r + 2.2, h / 2 - 0.5), th + 0.05, 0.8, light!);
      else if (l.k === 'screen') box(l.x0 * len, l.x1 * len, h - 0.5, h + 1, BACK + 3, sinkTop - 3, reg.mat({ color: '#0b1020', emissive: '#3a7bd5', emissiveIntensity: 0.9 }));
    }
  }
  if (L.lights.some((l) => l.k === 'screen') && !light) {
    // A screen shows whether or not the lights are set; it isn't one of the card's LEDs.
    const s = L.lights.find((l): l is Extract<GpuLight, { k: 'screen' }> => l.k === 'screen')!;
    box(s.x0 * len, s.x1 * len, h - 0.5, h + 1, BACK + 3, sinkTop - 3, reg.mat({ color: '#0b1020', emissive: '#3a7bd5', emissiveIntensity: 0.9 }));
  }

  return { group, rotors };
}
