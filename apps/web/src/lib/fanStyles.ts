/**
 * Popular RGB and premium case fans drawn in their own look: the frame outline, blade count and colour, the hub cap
 * and, most of all, where the lights are, so a Lian Li SL-INF row reads as glowing blade discs with lit "< >" edges
 * and a TL row as two long lit rails. Built from the maker's product pages and photos (docs/FAN_LOOKS.md); which
 * catalogue fans use which look is in fanLookList.ts.
 *
 * Same local frame as fanModel.ts: axis z, air towards +z, the open blade side (the face people look at) at -z,
 * struts at +z, centred on the origin. Local x runs along the fan row, so lights on the "joining" edges sit at ±y.
 *
 * Rainbow lighting is a hue gradient, as addressable LEDs show it, not one flat colour: strips carry a hue ramp
 * along their length, and lit blade discs a colour wheel round the hub. The two shared textures are returned in
 * `hueMaps` for the viewer to drift slowly.
 */
import * as THREE from 'three';
import { FAN_COLORS, type FanSlot } from '@pcbuilder/shared';

import { bladeGeometry, merge, roundedSquare } from './fanModel';
import type { FanLookId } from './fanLookList';

export interface StyledFan {
  group: THREE.Group;
  rotor: THREE.Group;
  /** Shared rainbow textures this fan uses (empty unless its lights are in rainbow). */
  hueMaps: THREE.Texture[];
}

/** Adds a geometry or material to the scene's dispose list and hands it back. */
export interface Registry {
  geo<T extends THREE.BufferGeometry>(g: T): T;
  mat<T extends THREE.Material>(m: T): T;
  /** A canvas texture showing the fan's LCD (TL LCD), made once per scene. */
  screen?: () => THREE.Texture | null;
}

// ---------- shared textures (made once, never disposed, like the cooler fin textures) ----------

function dataTex(w: number, h: number, px: (x: number, y: number) => [number, number, number, number]): THREE.DataTexture {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = px(x, y);
      const i = (y * w + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const hue = (h: number): [number, number, number] => {
  const c = new THREE.Color().setHSL(((h % 1) + 1) % 1, 1, 0.55);
  return [c.r * 255, c.g * 255, c.b * 255];
};

let stripTex: THREE.DataTexture | null = null;
/** A hue ramp along u, repeating: strips map their length onto it (scrolled by the viewer). */
export function hueStrip(): THREE.DataTexture {
  if (stripTex) return stripTex;
  stripTex = dataTex(256, 1, (x) => [...hue(x / 256), 255]);
  stripTex.wrapS = THREE.RepeatWrapping;
  stripTex.colorSpace = THREE.SRGBColorSpace;
  stripTex.userData.hue = 'scroll';
  return stripTex;
}

/** Glow across a disc of blades: none over the hub, brightest just outside it, fading to the tips. */
const discAlpha = (r: number) => {
  if (r > 1) return 0;
  const inner = Math.min(1, Math.max(0, (r - 0.26) / 0.08));
  return inner * (1 - 0.6 * Math.max(0, (r - 0.3) / 0.7)) * (r > 0.96 ? (1 - r) / 0.04 : 1);
};
let wheelTex: THREE.DataTexture | null = null;
/** A colour wheel (hue by angle round the hub) with the blade-disc glow; turned by the viewer. */
export function hueWheel(): THREE.DataTexture {
  if (wheelTex) return wheelTex;
  const N = 128;
  wheelTex = dataTex(N, N, (x, y) => {
    const dx = (x + 0.5) / N - 0.5;
    const dy = (y + 0.5) / N - 0.5;
    const r = Math.hypot(dx, dy) * 2;
    return [...hue(Math.atan2(dy, dx) / (Math.PI * 2)), Math.round(255 * discAlpha(r))];
  });
  wheelTex.center.set(0.5, 0.5);
  wheelTex.colorSpace = THREE.SRGBColorSpace;
  wheelTex.userData.hue = 'turn';
  return wheelTex;
}
let whiteDiscTex: THREE.DataTexture | null = null;
/** The same blade-disc glow in white, tinted by the material colour for one-colour lighting. */
function whiteDisc(): THREE.DataTexture {
  if (whiteDiscTex) return whiteDiscTex;
  const N = 128;
  whiteDiscTex = dataTex(N, N, (x, y) => {
    const r = Math.hypot((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) * 2;
    return [255, 255, 255, Math.round(255 * discAlpha(r))];
  });
  return whiteDiscTex;
}
const spunTex: Partial<Record<'light' | 'dark', THREE.DataTexture>> = {};
/** Spun or brushed metal: fine concentric rings, for aluminium hub caps. */
export function spun(kind: 'light' | 'dark'): THREE.DataTexture {
  const have = spunTex[kind];
  if (have) return have;
  const N = 128;
  const base = kind === 'light' ? 186 : 58;
  const t = dataTex(N, N, (x, y) => {
    const r = Math.hypot((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) * 2;
    // Rings of slightly different brightness, a few px apart, plus a faint sheen across the disc.
    const v = base + 16 * Math.sin(r * 140) * Math.sin(r * 23 + 1) + 14 * Math.cos(Math.atan2(y - N / 2, x - N / 2) * 2);
    return [v, v, v + 4, 255];
  });
  t.colorSpace = THREE.SRGBColorSpace;
  spunTex[kind] = t;
  return t;
}

// ---------- geometry helpers ----------

/**
 * A flat strip `w` mm wide following a polyline in the plane z (facing -z), with u running along it from `u0`, in
 * hue turns per mm `k`. `closed` joins the last point back to the first.
 */
function ribbon(pts: [number, number][], w: number, z: number, u0 = 0, k = 1 / 360, closed = false): THREE.BufferGeometry {
  const P = closed ? [...pts, pts[0]!] : pts;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  for (let i = 0; i < P.length; i++) {
    const [x, y] = P[i]!;
    // Mitred normal: average of the two segment normals (each turned 90° from its direction).
    const prev = P[i - 1] ?? (closed ? P[P.length - 2]! : undefined);
    const next = P[i + 1] ?? (closed ? P[1]! : undefined);
    const nrm = (a: [number, number], b: [number, number]) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l] as const;
    };
    const n1 = prev ? nrm(prev, P[i]!) : null;
    const n2 = next ? nrm(P[i]!, next) : null;
    let nx = (n1?.[0] ?? 0) + (n2?.[0] ?? 0);
    let ny = (n1?.[1] ?? 0) + (n2?.[1] ?? 0);
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    // Keep the strip the same width through a corner.
    const ref = n2 ?? n1!;
    const miter = (w / 2) / Math.max(0.5, nx * ref[0] + ny * ref[1]);
    if (i > 0) len += Math.hypot(x - P[i - 1]![0], y - P[i - 1]![1]);
    pos.push(x + nx * miter, y + ny * miter, z, x - nx * miter, y - ny * miter, z);
    uv.push(u0 + len * k, 1, u0 + len * k, 0);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * A light line on the outer side face at y = sign * h (turn it about z for the ±x faces): from x = a to b, centred
 * at depth z, `w` mm across, with u running along it from u0 at k hue turns per mm.
 */
function sideLine(sign: 1 | -1, h: number, a: number, b: number, z: number, w: number, u0: number, k: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(b - a, w);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (b - a) * k);
  g.rotateX(Math.PI / 2); // along x, across z
  g.translate((a + b) / 2, sign * h, z);
  return g;
}

/** An octagon: a square of half-width h with corners cut off c mm along each edge. */
function octagon(h: number, c: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-h + c, -h);
  s.lineTo(h - c, -h);
  s.lineTo(h, -h + c);
  s.lineTo(h, h - c);
  s.lineTo(h - c, h);
  s.lineTo(-h + c, h);
  s.lineTo(-h, h - c);
  s.lineTo(-h, -h + c);
  s.closePath();
  return s;
}

const withHole = (s: THREE.Shape, r: number) => {
  const p = new THREE.Path();
  p.absarc(0, 0, r, 0, Math.PI * 2, true);
  s.holes.push(p);
  return s;
};

/** A slab of shape s from z0 to z1. */
function slab(s: THREE.Shape, z0: number, z1: number, curve = 32, bevel = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(s, {
    depth: z1 - z0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: curve,
  });
  g.translate(0, 0, z0 + bevel);
  return g;
}

/** Points along the lit edge at +y of an octagon frame: down the left chamfer, along the edge, down the right one. */
function edgePath(h: number, c: number, inset: number): [number, number][] {
  const H = h - inset;
  const C = Math.max(2, c - inset * 0.586);
  return [
    [-H, H - C],
    [-H + C, H],
    [H - C, H],
    [H, H - C],
  ];
}

/** An octagon's outline as points (a square of half-width h, corners cut c mm along each edge). */
function octPath(h: number, c: number): [number, number][] {
  return [
    [-h + c, -h],
    [h - c, -h],
    [h, -h + c],
    [h, h - c],
    [h - c, h],
    [-h + c, h],
    [-h, h - c],
    [-h, -h + c],
  ];
}

/** Rounded-square outline as points, for the Air Fusion front light. */
function squirclePath(h: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [
    [h - r, h - r, 0],
    [-h + r, h - r, Math.PI / 2],
    [-h + r, -h + r, Math.PI],
    [h - r, -h + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= 8; i++) out.push([cx + r * Math.cos(a0 + (i / 8) * (Math.PI / 2)), cy + r * Math.sin(a0 + (i / 8) * (Math.PI / 2))]);
  return out;
}

// ---------- the looks ----------

interface Spec {
  frame: 'octagon' | 'pads' | 'squircle' | 'open' | 'uni-square' | 'uni-squircle';
  /** Corner chamfer as a share of the size (octagon frames). */
  chamfer?: number;
  blades: number;
  /** Milky see-through blades lit from the hub. */
  milky?: boolean;
  /** Blade colour on black and white frames when not milky (defaults to the frame's). */
  bladeCol?: [string, string];
  hub: 'brushed' | 'infinity' | 'tl' | 'lcd' | 'spun' | 'spun-dark' | 'sticker' | 'plain' | 'white' | 'black' | 'gold';
  /** Hub cap radius as a share of the size. */
  cap: number;
  /** Lit edges: the two row (joining) edges at ±y, or the two at ±x. */
  edges?: 'y' | 'x';
  /** Layered infinity-mirror lines on the lit edges' side faces (count), else one wrap line. */
  mirror?: number;
  /** Lit blade disc. */
  disc?: boolean;
  /** Thin lit ring round the hub cap. */
  hubRing?: boolean;
  outline?: boolean;
  /** Front and back lit rings round the duct (be quiet! Light Wings). */
  rings?: boolean;
  struts: number;
  /** Silver trim on the lit edges' side faces (SL V2). */
  trim?: boolean;
  /** TRYX FOBR's lights: a ring round each opening and a long bar down each long side. */
  fobr?: boolean;
  /** One lit ring round the duct on the front (Thermaltake SWAFAN EX's outer ring). */
  ductRing?: boolean;
  /** A lit outline round the whole front face, its corners cut at 45° (Thermaltake TOUGHFAN EX). */
  faceOutline?: boolean;
  /** Short lit arcs in each corner of the front, round the duct (Thermalright Hyper Vision, Trofeo, Wonder Vision fans). */
  cornerArcs?: boolean;
  /** Dashed light lines along the two joining edges of the front (Thermalright TL-M12Q). */
  dashed?: boolean;
  /** A lit band round all four side faces (Phanteks D30's lighting ring, seen from every side). */
  sideBand?: boolean;
}

const SPECS: Record<FanLookId, Spec> = {
  // Lian Li UNI FAN SL V2: lit top and bottom edges with 45° ends, brushed aluminium hub, dark blades.
  'sl-v2': { frame: 'octagon', chamfer: 0.15, blades: 9, hub: 'brushed', cap: 0.135, edges: 'y', struts: 4, trim: true },
  // SL-INF: glowing milky 7-blade disc, infinity tunnel hub, lit "< >" side edges with mirror on the side faces.
  'sl-inf': { frame: 'octagon', chamfer: 0.15, blades: 7, milky: true, hub: 'infinity', cap: 0.15, edges: 'x', mirror: 4, disc: true, struts: 4 },
  // TL: big chamfered corners, lit joining edges, layered infinity mirror on the 28 mm side faces.
  tl: { frame: 'octagon', chamfer: 0.2, blades: 9, hub: 'tl', cap: 0.15, edges: 'y', mirror: 5, struts: 4 },
  'tl-lcd': { frame: 'octagon', chamfer: 0.2, blades: 9, hub: 'lcd', cap: 0.19, edges: 'y', mirror: 5, struts: 4 },
  // TRYX ROTA SL ARGB: milky blades (on both colours) lit from 8 hub LEDs, spun aluminium cap, grey corner pads.
  'rota-sl': { frame: 'pads', blades: 9, milky: true, hub: 'spun', cap: 0.11, disc: true, struts: 4 },
  'rota-pro': { frame: 'pads', blades: 9, bladeCol: ['#2a2d33', '#8b9098'], hub: 'sticker', cap: 0.12, struts: 4 },
  // Formula V Line Air Fusion 1: rounded block, no screws, front outline light, stacked side lines, lit hub ring.
  'air-fusion': { frame: 'squircle', blades: 9, hub: 'spun-dark', cap: 0.135, hubRing: true, outline: true, mirror: 3, struts: 3 },
  // TRYX FOBR ARGB 360: one plain frame for three fans, a thin light ring round each opening, a long light bar on each
  // long side, scimitar blades in the frame colour, small hub cap with a lit ring.
  fobr: { frame: 'uni-square', blades: 9, hub: 'plain', cap: 0.11, hubRing: true, struts: 4, fobr: true },
  // Formula V Line Air Fusion 3: the Air Fusion block for three fans, rounded-square openings, one lit outline round
  // all three, stacked side lines on the long sides and the ends.
  'air-fusion-3': { frame: 'uni-squircle', blades: 9, hub: 'spun-dark', cap: 0.135, hubRing: true, struts: 3 },
  // be quiet! Light Wings: a bright front ring and a softer back ring round the duct.
  'light-wings': { frame: 'open', blades: 9, hub: 'plain', cap: 0.15, rings: true, struts: 4 },
  // Corsair iCUE LINK RX120 RGB: 7 frosted blades lit by 8 hub LEDs, black textured logo cap, no frame lights, 9 curved
  // stator vanes at the back (drawn straight).
  rx120: { frame: 'open', blades: 7, milky: true, hub: 'black', cap: 0.13, disc: true, struts: 9 },
  // Phanteks D30-120: 30 mm thick, 7 blades, a lighting ring in the frame seen from every side ("HALOS" ring at the
  // front and back, a band round the sides). Phanteks' text gives no strip layout, so the band is a best guess.
  d30: { frame: 'open', blades: 7, hub: 'plain', cap: 0.14, rings: true, sideBand: true, struts: 4 },
  // ARCTIC P12 / P14 PWM PST A-RGB: standard frame, 12 LEDs in the hub lighting milky blades; frame not lit. Blade
  // count isn't published: 5, as on the plain P12 / P14, is a best guess.
  'p12-argb': { frame: 'open', blades: 5, milky: true, hub: 'white', cap: 0.15, disc: true, struts: 4 },
  // Thermaltake SWAFAN EX (MAGFloe): corner pads, translucent blades, two lit rings (round the duct and round the hub),
  // TT logo cap.
  'swafan-ex': { frame: 'pads', blades: 9, milky: true, hub: 'white', cap: 0.13, ductRing: true, hubRing: true, struts: 4 },
  // Thermaltake TOUGHFAN EX ARGB (MAGCurve): solid black blades, a lit outline round the frame face with cut corners.
  'toughfan-ex': { frame: 'octagon', chamfer: 0.1, blades: 9, hub: 'black', cap: 0.14, faceOutline: true, struts: 4 },
  // Thermaltake TH360 V3 / LB360 Ultra: one frame for three fans, milky blades lit in rainbow, white TT caps.
  'tt-uni': { frame: 'uni-square', blades: 9, milky: true, hub: 'white', cap: 0.12, disc: true, struts: 4 },
  // Thermalright TL-P12 ARGB (Frozen Warframe): dark blades, a glowing ring round the hub.
  'tl-p12': { frame: 'open', blades: 9, hub: 'plain', cap: 0.14, hubRing: true, struts: 4 },
  // Thermalright TL-H12-X28 (Grand Vision): 28 mm, lit translucent blades, small gold centre.
  'tl-h12': { frame: 'open', blades: 9, milky: true, hub: 'gold', cap: 0.13, disc: true, struts: 4 },
  // Thermalright Hyper Vision fans: solid black blades, short curved light arcs in the frame's corners.
  'tr-arc': { frame: 'open', blades: 9, hub: 'plain', cap: 0.14, cornerArcs: true, struts: 4 },
  // Thermalright TL-UB36 and the Wonder Vision unibody: one frame for three fans, black blades, short lit corner strips.
  'tr-uni': { frame: 'uni-square', blades: 9, hub: 'plain', cap: 0.13, cornerArcs: true, struts: 4 },
  // Thermalright TL-M12Q (Core Matrix Vision): dashed light lines along the frame edges. The extra 4 mm light bar is left
  // out so it sits in a 120 mm slot.
  'tl-m12q': { frame: 'open', blades: 9, hub: 'plain', cap: 0.14, dashed: true, struts: 4 },
  // Lian Li Galahad II LCD's RGB fans: lit translucent blades in a colour wheel, metal hub cap.
  'galahad-rgb': { frame: 'open', blades: 9, milky: true, hub: 'brushed', cap: 0.13, disc: true, struts: 4 },
};

/**
 * Build one fan in a look. `slot` gives the frame colour and the lighting; `phase` (in hue turns) offsets a strip's
 * rainbow so a row of fans reads as one long gradient.
 */
/**
 * A frame outline for one fan's share of a one-piece frame: x from x0 to x1, y from -hy to hy, corners rounded (radius
 * r) only at the ends of the whole frame.
 */
function segShape(x0: number, x1: number, hy: number, r: number, left: boolean, right: boolean): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(left ? x0 + r : x0, -hy);
  if (right) {
    s.lineTo(x1 - r, -hy);
    s.absarc(x1 - r, -hy + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x1, hy - r);
    s.absarc(x1 - r, hy - r, r, 0, Math.PI / 2, false);
  } else {
    s.lineTo(x1, -hy);
    s.lineTo(x1, hy);
  }
  if (left) {
    s.lineTo(x0 + r, hy);
    s.absarc(x0 + r, hy - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x0, -hy + r);
    s.absarc(x0 + r, -hy + r, r, Math.PI, Math.PI * 1.5, false);
  } else {
    s.lineTo(x0, hy);
  }
  s.closePath();
  return s;
}

/** Points along a quarter circle, for open light paths round a frame's rounded ends. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 8): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a0 + ((a1 - a0) * i) / n), cy + r * Math.sin(a0 + ((a1 - a0) * i) / n)] as [number, number]);
}

/**
 * Build one fan in a look. `slot` gives the frame colour and the lighting; `phase` (in hue turns) offsets a strip's
 * rainbow so a row of fans reads as one long gradient. `seg` is this fan's place in a one-piece frame (i of n, along
 * local +x), for the looks that are one.
 */
export function styledFan(look: FanLookId, size: number, depth: number, slot: FanSlot, phase: number, reg: Registry, seg: { i: number; n: number } = { i: 0, n: 1 }): StyledFan {
  const sp = SPECS[look];
  const h = size / 2;
  const d = depth;
  const z0 = -d / 2;
  const z1 = d / 2;
  // Blade opening radius; the Air Fusion's rounded block leaves a thicker rim round it.
  const R = sp.frame === 'squircle' || sp.frame === 'uni-squircle' ? h - 5 : h - 2.5;
  // These fans are sold in black or white only.
  const white = slot.color === 'White';
  const frameCol = FAN_COLORS[white ? 'White' : 'Black'];
  const lit = slot.rgb !== 'none';
  const rainbow = slot.rgb === 'rainbow';
  const hueMaps: THREE.Texture[] = [];
  const group = new THREE.Group();
  const rotor = new THREE.Group();

  const std = (p: THREE.MeshStandardMaterialParameters) => reg.mat(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...p }));
  const frameM = std({ color: frameCol, roughness: sp.frame === 'squircle' ? 0.85 : 0.55, metalness: 0.08 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(reg.geo(g), m);
    to.add(mesh);
    return mesh;
  };

  // Lights: rainbow strips carry the hue ramp, one-colour lights their colour, and switched-off lights look like the
  // frosted diffuser they are.
  const offM = std({ color: white ? '#f4f5f7' : '#3b3f47', roughness: 0.3, transparent: true, opacity: 0.9 });
  const glowCol = new THREE.Color(slot.glow);
  const stripM = (dim = 1): THREE.Material => {
    if (!lit) return offM;
    if (rainbow) {
      const t = hueStrip();
      if (!hueMaps.includes(t)) hueMaps.push(t);
      return reg.mat(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(dim, dim, dim), toneMapped: false, side: THREE.DoubleSide }));
    }
    return reg.mat(new THREE.MeshBasicMaterial({ color: glowCol.clone().multiplyScalar(dim), toneMapped: false, side: THREE.DoubleSide }));
  };

  // ----- frame -----
  const hole = R + 1.2;
  /** This fan's share of a one-piece frame starts or ends the whole frame. */
  const leftEnd = seg.i === 0;
  const rightEnd = seg.i === seg.n - 1;
  const k = 1 / (size * 3); // rainbow: a hue turn every three fans along a row
  if (sp.frame === 'octagon') {
    const c = size * sp.chamfer!;
    // Body: a square block, closed sides; the chamfered front lip stands 1.5 mm proud so the corner triangles sit lower.
    add(merge([slab(withHole(roundedSquare(h, 1.5), hole), z0 + 1.5, z1, 48), slab(withHole(octagon(h - 0.4, c), hole), z0 + 0.2, z0 + 1.5, 48)]), frameM);
    // Corner triangles in a matt rubber shade, each with its screw hole (TL hides the screws under these covers).
    const padM = std({ color: white ? '#d5d8dd' : '#14161a', roughness: 0.9 });
    const holeM = std({ color: '#050506', roughness: 1 });
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const t = new THREE.Shape();
      t.moveTo(sx * (h - 0.4), sy * (h - 0.4));
      t.lineTo(sx * (h - 0.4 - c + 0.6), sy * (h - 0.4));
      t.lineTo(sx * (h - 0.4), sy * (h - 0.4 - c + 0.6));
      t.closePath();
      const tg = new THREE.ShapeGeometry(t);
      tg.translate(0, 0, z0 + 1.45);
      add(tg, padM);
      if (look !== 'tl' && look !== 'tl-lcd') {
        const sh = new THREE.CircleGeometry(2.2, 20);
        sh.translate(sx * (h - c * 0.34), sy * (h - c * 0.34), z0 + 1.4);
        add(sh, holeM);
      }
    }
  } else if (sp.frame === 'squircle') {
    // One rounded block with a smooth closed cover: no screws show.
    add(slab(withHole(roundedSquare(h - 2.5, size * 0.15), hole), z0 + 0.2, z1 - 0.2, 48, 2.5), frameM);
  } else {
    // Square flanges joined by corner posts, as on most fans.
    const flange = Math.max(2.5, d * 0.14);
    const parts: THREE.BufferGeometry[] = [];
    for (const zc of [z0 + 0.4, z1 - flange - 0.4]) parts.push(slab(withHole(roundedSquare(h, size * 0.085), R), zc, zc + flange, 32));
    const postR = size * 0.06;
    for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
      const p = new THREE.CylinderGeometry(postR, postR, d - 2 * flange - 0.8, 12);
      p.rotateX(Math.PI / 2);
      p.translate(x * (h - postR - 1), y * (h - postR - 1), 0);
      parts.push(p);
    }
    add(merge(parts), frameM);
    if (sp.frame === 'pads') {
      // Big light-grey triangular anti-vibration pads in each corner, front and back.
      const padM = std({ color: '#a3a8b0', roughness: 0.95 });
      const L = size * 0.2;
      for (const zz of [z0 + 0.4, z1 - 0.4])
        for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
          const t = new THREE.Shape();
          t.moveTo(sx * (h - 1), sy * (h - 1));
          t.lineTo(sx * (h - 1 - L), sy * (h - 1));
          t.lineTo(sx * (h - 1), sy * (h - 1 - L));
          t.closePath();
          add(slab(t, zz - 0.4, zz + 0.4, 4), padM);
        }
    }
  }
  if (sp.frame === 'uni-square') {
    // One plain frame, its outer corners a little rounded, a round opening for each fan.
    add(slab(withHole(segShape(-h, h, h, size * 0.05, leftEnd, rightEnd), hole), z0 + 0.2, z1 - 0.2, 48), frameM);
  } else if (sp.frame === 'uni-squircle') {
    // The rounded Air Fusion block: a smooth front cover with rounded-square openings over a block with round ones.
    // Where two fans' shares meet, the bevels run inside each other and the faces meet flush, so it reads as one piece.
    const bv = 2.5;
    const openPath = () => {
      const o = roundedSquare(h - 6, size * 0.14);
      return new THREE.Path(o.getPoints(12));
    };
    const cover = segShape(leftEnd ? -h + bv : -h, rightEnd ? h - bv : h, h - bv, size * 0.15, leftEnd, rightEnd);
    cover.holes.push(openPath());
    add(slab(cover, z0 + 0.2, z0 + 6.2, 32, bv), frameM);
    const body = segShape(leftEnd ? -h + 0.6 : -h, rightEnd ? h - 0.6 : h, h - 0.6, size * 0.15, leftEnd, rightEnd);
    add(slab(withHole(body, hole), z0 + 5, z1 - 0.2, 32), frameM);
  }
  // Round duct round the blades.
  const duct = new THREE.CylinderGeometry(hole, hole, d - 0.4, 64, 1, true);
  duct.rotateX(Math.PI / 2);
  add(duct, std({ color: frameCol, roughness: 0.6, side: THREE.BackSide }));

  // ----- stator: motor cup and struts on the outlet side -----
  const hubR = Math.max(size * sp.cap, R * 0.3);
  {
    const parts: THREE.BufferGeometry[] = [];
    const cup = new THREE.CylinderGeometry(hubR * 0.98, hubR * 0.98, 4, 40);
    cup.rotateX(Math.PI / 2);
    cup.translate(0, 0, z1 - 3);
    parts.push(cup);
    for (let i = 0; i < sp.struts; i++) {
      const len = hole - hubR;
      const s = new THREE.BoxGeometry(len, size * 0.035, 3);
      s.translate(hubR + len / 2, 0, z1 - 2.5);
      s.rotateZ((i / sp.struts) * Math.PI * 2 + Math.PI / 4);
      parts.push(s);
    }
    add(merge(parts), frameM);
  }

  // ----- rotor: blades and hub -----
  const bladeDepth = Math.min(d * 0.7, 18);
  // All blades in one mesh: one draw call, and a bounding box as big as the impeller really is.
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < sp.blades; i++) {
    const b = bladeGeometry(hubR - 0.5, R - 1, bladeDepth, sp.blades);
    b.translate(0, 0, -1);
    b.rotateZ((i * Math.PI * 2) / sp.blades);
    blades.push(b);
  }
  const blade = reg.geo(merge(blades));
  const bladeM = sp.milky
    ? std({ color: '#e9ecf1', roughness: 0.3, transparent: true, opacity: 0.8, emissive: lit && !rainbow ? glowCol : new THREE.Color('#ffffff'), emissiveIntensity: lit ? (rainbow ? 0.12 : 0.35) : 0 })
    : std({ color: sp.bladeCol ? sp.bladeCol[white ? 1 : 0] : white ? frameCol : '#262931', roughness: 0.5, metalness: 0.05 });
  if (sp.milky && lit) bladeM.userData.glow = rainbow ? '#ff2d95' : slot.glow;
  rotor.add(new THREE.Mesh(blade, bladeM));
  const hubLen = Math.min(d - 8, 16);
  const hubFront = -hubLen / 2 - 1.5;
  const body = new THREE.CylinderGeometry(hubR, hubR, hubLen + 1.5, 48);
  body.rotateX(Math.PI / 2);
  body.translate(0, 0, -0.75);
  add(body, sp.milky ? std({ color: white ? '#e8eaee' : '#202329', roughness: 0.5 }) : frameM, rotor);
  const capAt = (r: number, m: THREE.Material, dz = 0) => {
    const g = new THREE.CircleGeometry(r, 64);
    g.rotateY(Math.PI); // face -z
    g.translate(0, 0, hubFront - 0.05 - dz);
    return add(g, m, rotor);
  };
  const ringAt = (r: number, tube: number, m: THREE.Material, z: number, to: THREE.Object3D = rotor) => {
    const g = new THREE.TorusGeometry(r, tube, 8, 72);
    g.translate(0, 0, z);
    return add(g, m, to);
  };
  switch (sp.hub) {
    case 'brushed':
      // Brushed aluminium disc with a slightly raised rim.
      capAt(hubR - 0.6, std({ map: spun('light'), metalness: 0.85, roughness: 0.32 }));
      ringAt(hubR - 0.5, 0.6, std({ color: '#c9ccd2', metalness: 0.9, roughness: 0.25 }), hubFront - 0.3);
      break;
    case 'infinity': {
      // A black tunnel ringed by a bright rim, with shrinking rings receding into the hub.
      const tunnel = size * 0.1;
      capAt(hubR, std({ color: white ? '#e8eaee' : '#15171b', roughness: 0.4 }));
      const holeG = new THREE.CircleGeometry(tunnel, 48);
      holeG.rotateY(Math.PI);
      holeG.translate(0, 0, hubFront + 5);
      add(holeG, std({ color: '#000000', roughness: 1 }), rotor);
      const tube = new THREE.CylinderGeometry(tunnel, tunnel, 5, 48, 1, true);
      tube.rotateX(Math.PI / 2);
      tube.translate(0, 0, hubFront + 2.5);
      add(tube, std({ color: '#050507', roughness: 0.2, metalness: 0.6, side: THREE.BackSide }), rotor);
      ringAt(tunnel + 0.9, 0.9, stripM(), hubFront - 0.2);
      for (let k = 1; k <= 7; k++) ringAt(tunnel * (1 - k * 0.07), 0.35, stripM(Math.max(0.15, 0.85 - k * 0.11)), hubFront + k * 0.6);
      ringAt(hubR - 0.4, 0.5, stripM(0.8), hubFront - 0.1);
      break;
    }
    case 'tl': {
      // Light grey ring round a frosted centre, gold bearing pin in the middle.
      capAt(hubR, std({ color: white ? '#d9dce1' : '#8d9198', roughness: 0.45 }));
      capAt(size * 0.09, std({ color: '#e6e9ee', roughness: 0.2, transparent: true, opacity: 0.75 }), 0.05);
      capAt(size * 0.015, std({ color: '#d4a640', metalness: 0.9, roughness: 0.3 }), 0.1);
      break;
    }
    case 'lcd': {
      // A big hub with a raised bezel and a round 1.6" screen that stays still while the blades turn.
      capAt(hubR, std({ color: white ? '#e8eaee' : '#1a1c21', roughness: 0.4 }));
      ringAt(hubR - 0.8, 1, std({ color: white ? '#c8ccd2' : '#3a3d44', metalness: 0.5, roughness: 0.35 }), hubFront - 0.5);
      const tex = reg.screen?.() ?? null;
      const sg = new THREE.CircleGeometry(size * 0.167, 64);
      sg.rotateY(Math.PI);
      sg.translate(0, 0, hubFront - 0.9);
      add(sg, reg.mat(tex ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ color: '#05070a', side: THREE.DoubleSide })));
      break;
    }
    case 'spun': {
      // Spun aluminium cap, then the wide frosted LED diffuser ring round it.
      capAt(hubR, std({ map: spun('light'), metalness: 0.85, roughness: 0.3 }), 0.1);
      const ring = new THREE.RingGeometry(hubR, size * 0.15, 64);
      ring.rotateY(Math.PI);
      ring.translate(0, 0, hubFront - 0.02);
      add(ring, lit ? stripM(0.9) : std({ color: '#e6e8ec', roughness: 0.25 }), rotor);
      break;
    }
    case 'spun-dark':
      capAt(hubR - 1.4, std({ map: spun('dark'), metalness: 0.8, roughness: 0.35 }));
      break;
    case 'white':
      // Thermaltake's white "TT" caps and ARCTIC's hub, white on both frame colours.
      capAt(hubR - 0.5, std({ color: '#e9ebef', roughness: 0.4 }));
      break;
    case 'black':
      capAt(hubR - 0.5, std({ color: '#17191d', roughness: 0.7 }));
      break;
    case 'gold':
      capAt(hubR - 0.5, std({ color: white ? '#dfe2e6' : '#22252b', roughness: 0.45 }));
      capAt(hubR * 0.35, std({ color: '#c9a24a', metalness: 0.85, roughness: 0.3 }), 0.05);
      break;
    case 'sticker':
      // Round reflective sticker.
      capAt(hubR - 0.5, std({ color: '#c3c7ce', metalness: 0.75, roughness: 0.28 }));
      break;
    default:
      capAt(hubR - 0.5, std({ color: white ? '#dfe2e6' : '#2b2e35', roughness: 0.45 }));
  }
  if (sp.hubRing) ringAt(hubR - 0.6, 0.7, stripM(), hubFront - 0.2, group);
  group.add(rotor);

  // ----- lit blade disc: a still glow just in front of the blades, so spinning blades read as one lit disc -----
  if (sp.disc && lit) {
    const tex = rainbow ? hueWheel() : whiteDisc();
    if (rainbow && !hueMaps.includes(tex)) hueMaps.push(tex);
    const m = reg.mat(
      new THREE.MeshBasicMaterial({
        map: tex,
        color: rainbow ? '#ffffff' : glowCol,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
    for (const [z, o] of [[-1 - bladeDepth / 2 - 0.6, 1], [-1 + bladeDepth / 2 + 0.6, 0.6]] as const) {
      const g = new THREE.CircleGeometry(R - 1, 64);
      g.translate(0, 0, z);
      const mesh = add(g, o === 1 ? m : (() => { const m2 = m.clone(); m2.opacity = 0.35; return reg.mat(m2); })());
      mesh.renderOrder = 2;
    }
  }

  // ----- frame lights -----
  if (sp.edges) {
    const c = size * sp.chamfer!;
    const turn = sp.edges === 'x' ? Math.PI / 2 : 0;
    for (const sgn of [1, -1] as const) {
      // Front: the edge with its two 45° turns, a little in from the outer edge.
      const pts = edgePath(h - 0.4, c, 2.2).map(([x, y]) => [x, y * sgn] as [number, number]);
      const g = ribbon(sgn > 0 ? pts : [...pts].reverse(), look === 'sl-v2' ? 2 : 2.4, z0 + 0.1, phase, k);
      g.rotateZ(turn);
      add(g, stripM());
      // Side face: one wrap line at the front edge, or layered infinity-mirror lines fading in.
      const n = sp.mirror ?? 1;
      const span = (n > 1 ? d - 5 : 3) / n;
      for (let i = 0; i < n; i++) {
        const z = z0 + 2 + span * (i + 0.5);
        const sl = sideLine(sgn, h + 0.15, -h + c * 0.5, h - c * 0.5, z, n > 1 ? Math.min(1.4, span * 0.55) : 2.5, phase, k);
        sl.rotateZ(turn);
        add(sl, stripM(n > 1 ? 1 - i * (0.7 / n) : 1));
      }
      if (sp.trim) {
        const tg = sideLine(sgn, h + 0.1, -h + c * 0.6, h - c * 0.6, z1 - d * 0.3, d * 0.35, 0, 0);
        add(tg, std({ color: '#c9ccd2', metalness: 0.9, roughness: 0.25 }));
      }
    }
  }
  if (sp.outline) {
    // Air Fusion: a thin line following the rounded outline just in from the front edge, and three stacked lines in a
    // dark slot along each side face.
    add(ribbon(squirclePath(h - 5, size * 0.15 - 3), 1.3, z0 + 0.1, phase, k, true), stripM());
    const slotM = std({ color: white ? '#c9cdd3' : '#08090b', roughness: 0.6 });
    const L = size * 0.62;
    for (const axis of ['x', 'y'] as const)
      for (const sgn of [1, -1] as const) {
        const turn = axis === 'x' ? -Math.PI / 2 : 0;
        const slot2 = sideLine(sgn, h + 0.1, -L / 2, L / 2, 0, d * 0.5, 0, 0);
        slot2.rotateZ(turn);
        add(slot2, slotM);
        for (let i = 0; i < 3; i++) {
          const sl = sideLine(sgn, h + 0.2, -L / 2 + 2, L / 2 - 2, (i - 1) * d * 0.15, 1, phase, k);
          sl.rotateZ(turn);
          add(sl, stripM());
        }
      }
  }
  if (sp.rings) {
    // Bright ring round the duct at the front, a subtler one at the back.
    for (const [z, dim] of [[z0 + 1.6, 1], [z1 - 1.6, 0.45]] as const) ringAt(hole + 0.3, 1.4, stripM(dim), z, group);
  }

  if (sp.ductRing) ringAt(hole + 0.4, 1.1, stripM(), z0 + 1.4, group);
  if (sp.faceOutline) {
    const c = size * sp.chamfer!;
    add(ribbon(octPath(h - 2.6, Math.max(2, c - 1.5)), 1.6, z0 + 0.1, phase, k, true), stripM());
  }
  if (sp.cornerArcs) {
    // A short arc in each corner, between the duct and the frame's corner, centred on the diagonal.
    const r = hole + (h * Math.SQRT2 - hole) * 0.35;
    for (let q = 0; q < 4; q++) {
      const a = Math.PI / 4 + (q * Math.PI) / 2;
      add(ribbon(arc(0, 0, Math.min(r, h - 3), a - 0.22, a + 0.22, 6), 1.6, z0 + 0.1, phase + q * 0.07, k), stripM());
    }
  }
  if (sp.dashed) {
    for (const sgn of [1, -1] as const)
      for (let x = -h + 10; x + 8 <= h - 8; x += 13) add(ribbon([[x, sgn * (h - 2.4)], [x + 8, sgn * (h - 2.4)]], 1.6, z0 + 0.1, phase + (x + h) * k, k), stripM());
  }
  if (sp.sideBand) {
    for (const turn of [0, Math.PI / 2])
      for (const sgn of [1, -1] as const) {
        const g = sideLine(sgn, h + 0.15, -h + size * 0.1, h - size * 0.1, 0, d * 0.3, phase, k);
        g.rotateZ(turn);
        add(g, stripM(0.85));
      }
  }

  if (sp.fobr) {
    // FOBR: one thin light loop round all the fans on the front, like a running track: straight along the top and
    // bottom of the frame and turning round the outer side of the end fans (as on TRYX's FOBR photos). And a long
    // light bar along each long side of the frame (its ends rounded off at the frame's ends, a small gap in the middle
    // for the TRYX logo).
    const rl = hole + 0.5;
    const zl = z0 + 0.1;
    const xa = leftEnd ? 0 : -h;
    const xb = rightEnd ? 0 : h;
    if (leftEnd && rightEnd) add(ribbon(arc(0, 0, rl, 0, (Math.PI * 2 * 47) / 48, 47), 0.8, zl, phase, k, true), stripM());
    else {
      for (const sgn of [1, -1] as const) add(ribbon([[xa, sgn * rl], [xb, sgn * rl]], 0.8, zl, phase + (xa + h) * k, k), stripM());
      if (leftEnd) add(ribbon(arc(0, 0, rl, Math.PI / 2, Math.PI * 1.5, 24), 0.8, zl, phase, k), stripM());
      if (rightEnd) add(ribbon(arc(0, 0, rl, Math.PI / 2, -Math.PI / 2, 24), 0.8, zl, phase + h * k, k), stripM());
    }
    const x0 = leftEnd ? -h + 14 : -h;
    const x1 = rightEnd ? h - 14 : h;
    const mid = seg.n % 2 === 1 && seg.i === (seg.n - 1) / 2;
    for (const sgn of [1, -1] as const) {
      const runs: [number, number][] = mid ? [[x0, -5], [5, x1]] : [[x0, x1]];
      for (const [a, b] of runs) add(sideLine(sgn, h + 0.15, a, b, 0, d * 0.22, phase + (a + h) * k, k), stripM());
    }
  }
  if (sp.frame === 'uni-squircle') {
    // Air Fusion 3: one outline round all the fans on the front, and three stacked lines in a dark slot along the long
    // sides and across both ends.
    const H = h - 5;
    const r = size * 0.15 - 3;
    const X0 = leftEnd ? -h + 5 : -h;
    const X1 = rightEnd ? h - 5 : h;
    const zf = z0 + 0.1;
    for (const sgn of [1, -1] as const) {
      const a = leftEnd ? X0 + r : -h;
      const b = rightEnd ? X1 - r : h;
      add(ribbon([[a, sgn * H], [b, sgn * H]], 1.3, zf, phase + (a + h) * k, k), stripM());
    }
    if (leftEnd) add(ribbon([...arc(X0 + r, H - r, r, Math.PI / 2, Math.PI), ...arc(X0 + r, -H + r, r, Math.PI, Math.PI * 1.5)], 1.3, zf, phase, k), stripM());
    if (rightEnd) add(ribbon([...arc(X1 - r, H - r, r, Math.PI / 2, 0), ...arc(X1 - r, -H + r, r, 0, -Math.PI / 2)], 1.3, zf, phase, k), stripM());
    const slotM = std({ color: white ? '#c9cdd3' : '#08090b', roughness: 0.6 });
    const lines = (sgn: 1 | -1, a: number, b: number, turn: number) => {
      const sl = sideLine(sgn, h + 0.1, a, b, 0, d * 0.5, 0, 0);
      sl.rotateZ(turn);
      add(sl, slotM);
      for (let i = 0; i < 3; i++) {
        const ln = sideLine(sgn, h + 0.2, a + (turn ? 2 : 0), b - (turn ? 2 : 0), (i - 1) * d * 0.15, 1, phase + (a + h) * k, k);
        ln.rotateZ(turn);
        add(ln, stripM());
      }
    };
    for (const sgn of [1, -1] as const) lines(sgn, leftEnd ? -h + 20 : -h, rightEnd ? h - 20 : h, 0);
    // The ends: -x face on the first fan, +x on the last (sideLine draws on ±y; a quarter turn puts it on ∓x).
    const L = size * 0.62;
    if (leftEnd) lines(1, -L / 2, L / 2, Math.PI / 2);
    if (rightEnd) lines(-1, -L / 2, L / 2, Math.PI / 2);
  }

  return { group, rotor, hueMaps };
}
