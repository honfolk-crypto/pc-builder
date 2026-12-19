/**
 * Screen AIO pump heads drawn in their own look: the block's shape and finish, the screen's shape (flat, round,
 * curved round a corner, on a stand, two panels, or the TRYX HOLO's floating image) and bezel, and where the lights
 * are. Built from the maker's spec pages, line drawings and product renders (docs/AIO_LOOKS.md); which catalogue
 * coolers use which look is in pumpLookList.ts.
 *
 * Local frame: x towards the front of the case, y up, z off the CPU towards the glass, origin on the CPU's top face
 * at the middle of the socket. The head fits the catalogue's pump size (w along x, d along y, h along z).
 *
 * Memory starts about 54 mm in front of the socket's middle on an ATX board, and stands up to 44 mm tall; the rear
 * I/O cover and VRM heatsinks behind it stand 14 to 24 mm. Heads wider than the pump block (a curved screen, the
 * HOLO's display box, a screen on a bracket) are laid out so nothing below 46 mm reaches past 52 mm in front, and
 * nothing behind the socket comes lower than 26 mm (16 mm close in), so they clear both. pumpStyles.test.ts holds
 * every look to that.
 */
import * as THREE from 'three';
import { screenMm, type PumpScreen } from '@pcbuilder/shared';

import { hueStrip, spun } from './fanStyles';
import type { PumpLookId } from './pumpLookList';

export interface PumpRegistry {
  geo<T extends THREE.BufferGeometry>(g: T): T;
  mat<T extends THREE.Material>(m: T): T;
  tex<T extends THREE.Texture>(t: T): T;
}

export interface PumpInput {
  look: PumpLookId;
  finish: 'black' | 'white';
  /** Trim colour for versions sold with coloured trim (red Frozen Warframe grips). */
  accent?: string;
  /** Head size from the catalogue, mm. */
  pump: { w: number; d: number; h: number };
  lcd: PumpScreen;
  /** What the screen shows (painted by pumpScreen.ts at screenCanvas's pixel size), or null for dark glass. */
  screen: THREE.Texture | null;
}

export interface StyledPump {
  group: THREE.Group;
  /** Shared rainbow textures used by the lit strips (for the viewer to drift). */
  hueMaps: THREE.Texture[];
  /** Where the tubes come in (local), and how far from there the block's side is. */
  tube: { at: THREE.Vector3; reach: number };
}

/** Furthest forward (mm from the socket's middle) a head may reach below memory height, and that height. */
export const RAM_CLEAR_X = 52;
export const RAM_CLEAR_Z = 46;

/**
 * The pixel size to paint the screen at. The MAGCurve's panel wraps from the front over the top edge, so its long side
 * runs up the case and the picture is painted upright (portrait). The Stage paints one wide picture for its two panels.
 */
export function screenCanvas(look: PumpLookId, l: PumpScreen): PumpScreen {
  if (look === 'magcurve') return { ...l, px: [l.px[1], l.px[0]] };
  // The Stage's two panels show one picture across both, as TRYX's own art does.
  if (look === 'stage') return { sh: 'rect', in: l.in, px: [l.px[0] * 2, l.px[1]] };
  return l;
}

// ---------- shapes ----------

/** A rectangle w × d centred on the origin with corners rounded r. */
function rrect(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = w / 2;
  const y = d / 2;
  const R = Math.max(0.01, Math.min(r, x - 0.01, y - 0.01));
  s.moveTo(-x + R, -y);
  s.lineTo(x - R, -y);
  s.absarc(x - R, -y + R, R, -Math.PI / 2, 0, false);
  s.lineTo(x, y - R);
  s.absarc(x - R, y - R, R, 0, Math.PI / 2, false);
  s.lineTo(-x + R, y);
  s.absarc(-x + R, y - R, R, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + R);
  s.absarc(-x + R, -y + R, R, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** A rectangle w × d with its corners cut off c mm: the Frozen Warframe's armoured block. */
function chamfered(w: number, d: number, c: number): THREE.Shape {
  const x = w / 2;
  const y = d / 2;
  const s = new THREE.Shape();
  s.moveTo(-x + c, -y);
  s.lineTo(x - c, -y);
  s.lineTo(x, -y + c);
  s.lineTo(x, y - c);
  s.lineTo(x - c, y);
  s.lineTo(-x + c, y);
  s.lineTo(-x, y - c);
  s.lineTo(-x, -y + c);
  s.closePath();
  return s;
}

/** Shape s pushed up from z0 to z1, with a soft edge of `bevel` mm. */
function extrude(s: THREE.Shape, z0: number, z1: number, bevel = 0): THREE.BufferGeometry {
  const b = Math.min(bevel, (z1 - z0) / 3);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.2, z1 - z0 - 2 * b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 3, curveSegments: 12 });
  g.translate(0, 0, z0 + b);
  return g;
}

/**
 * A flat ring from r0 to r1 facing +z, with u running round it (so a hue strip goes round as a colour wheel).
 */
function ringGeo(r0: number, r1: number, seg = 72): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pos.push(c * r0, s * r0, 0, c * r1, s * r1, 0);
    uv.push(i / seg, 0, i / seg, 1);
    if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/** Where a wrap-round panel runs, in the x-z plane: along the top from x0 to the corner, round it, and down the side. */
interface WrapPath {
  /** Start of the flat part on the face towards the glass. */
  x0: number;
  /** Corner centre and radius. */
  xc: number;
  zc: number;
  r: number;
  /** Where the part down the side ends. */
  zEnd: number;
}

/** Points along a wrap path (x, z), the outward normal at each, and the distance along it. */
function wrapPoints(p: WrapPath): { x: number; z: number; nx: number; nz: number; s: number }[] {
  const out: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
  const push = (x: number, z: number, nx: number, nz: number) => {
    const last = out[out.length - 1];
    out.push({ x, z, nx, nz, s: last ? last.s + Math.hypot(x - last.x, z - last.z) : 0 });
  };
  push(p.x0, p.zc + p.r, 0, 1);
  for (let i = 0; i <= 16; i++) {
    const a = Math.PI / 2 - (i / 16) * (Math.PI / 2);
    push(p.xc + p.r * Math.cos(a), p.zc + p.r * Math.sin(a), Math.cos(a), Math.sin(a));
  }
  push(p.xc + p.r, p.zEnd, 1, 0);
  return out;
}

/**
 * A strip following a wrap path from y0 to y1, `off` mm out from it. uv: u along the path and v up y, or, with
 * `upright`, u across y (reversed) and v along the path, for a panel painted portrait (see screenCanvas).
 */
function wrapGeo(p: WrapPath, y0: number, y1: number, off: number, upright = false): THREE.BufferGeometry {
  const pts = wrapPoints(p);
  const L = pts[pts.length - 1]!.s || 1;
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  pts.forEach((q, i) => {
    for (const [y, v] of [
      [y0, 0],
      [y1, 1],
    ] as const) {
      pos.push(q.x + q.nx * off, y, q.z + q.nz * off);
      nrm.push(q.nx, 0, q.nz);
      if (upright) uv.push(1 - v, q.s / L);
      else uv.push(q.s / L, v);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A block whose x-z outline has one rounded corner (top front, radius r) and soft other corners, y0..y1 deep. */
function cornerBlock(x0: number, x1: number, z0: number, z1: number, r: number, y0: number, y1: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const k = 2;
  s.moveTo(x0 + k, z0);
  s.lineTo(x1 - k, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + k);
  s.lineTo(x1, z1 - r);
  s.absarc(x1 - r, z1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + k, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - k);
  s.lineTo(x0, z0 + k);
  s.quadraticCurveTo(x0, z0, x0 + k, z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 16 });
  // Shape x stays x, shape y becomes z, the extrusion runs down y.
  g.rotateX(Math.PI / 2);
  g.translate(0, y1, 0);
  return g;
}

/** A printed word as a texture (white on clear), for wordmarks such as THERMALRIGHT or TRYX. */
function labelTexture(text: string, spaced = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 64;
  const g = cv.getContext('2d');
  if (g) {
    g.clearRect?.(0, 0, 512, 64);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 40px system-ui, sans-serif';
    g.fillText?.(spaced ? text.split('').join('  ') : text, 256, 34);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- the builder ----------

export function styledPump(inp: PumpInput, reg: PumpRegistry): StyledPump {
  const { look, finish } = inp;
  const { w: W, d: D, h: H } = inp.pump;
  const group = new THREE.Group();
  const hueMaps: THREE.Texture[] = [];
  const white = finish === 'white';
  const [lw, lh] = screenMm(inp.lcd);

  const std = (p: THREE.MeshStandardMaterialParameters) => reg.mat(new THREE.MeshStandardMaterial(p));
  const body = std(white ? { color: '#e6e8ec', metalness: 0.12, roughness: 0.42 } : { color: '#1b1e25', metalness: 0.45, roughness: 0.42 });
  const dark = std({ color: white ? '#c9cdd4' : '#0e1015', metalness: 0.35, roughness: 0.5 });
  const black = std({ color: '#0c0d11', metalness: 0.3, roughness: 0.45 });
  const glass = std({ color: '#04050a', metalness: 0.4, roughness: 0.06 });
  const metal = (color: string, roughness = 0.28) => std({ color, metalness: 0.92, roughness });
  const gold = metal('#c9a24a', 0.32);
  const lit = (): THREE.Material => {
    const t = hueStrip();
    if (!hueMaps.includes(t)) hueMaps.push(t);
    return reg.mat(new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  };
  const screenM = inp.screen ? reg.mat(new THREE.MeshBasicMaterial({ map: inp.screen, toneMapped: false })) : glass;
  const label = (text: string, colour: string, spaced = false) =>
    reg.mat(new THREE.MeshBasicMaterial({ map: reg.tex(labelTexture(text, spaced)), color: colour, transparent: true, depthWrite: false, toneMapped: false }));

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = group) => {
    const o = new THREE.Mesh(reg.geo(g), m);
    o.position.set(x, y, z);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, parent: THREE.Object3D = group) =>
    mesh(new THREE.BoxGeometry(Math.max(0.2, x1 - x0), Math.max(0.2, y1 - y0), Math.max(0.2, z1 - z0)), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, parent);
  /** Rounded block w × d from z0 to z1, centred on (x, y). */
  const rbox = (w: number, d: number, z0: number, z1: number, r: number, m: THREE.Material, x = 0, y = 0, bevel = 0.8, parent: THREE.Object3D = group) =>
    mesh(extrude(rrect(w, d, r), z0, z1, bevel), m, x, y, 0, parent);
  /** A flat face at height z, facing the glass. */
  const face = (w: number, d: number, z: number, m: THREE.Material, x = 0, y = 0, parent: THREE.Object3D = group) => mesh(new THREE.PlaneGeometry(w, d), m, x, y, z, parent);
  const disc = (r: number, z: number, m: THREE.Material, x = 0, y = 0) => mesh(new THREE.CircleGeometry(r, 64), m, x, y, z);
  const cyl = (r: number, z0: number, z1: number, m: THREE.Material, x = 0, y = 0) => {
    const g = new THREE.CylinderGeometry(r, r, z1 - z0, 64);
    g.rotateX(Math.PI / 2);
    return mesh(g, m, x, y, (z0 + z1) / 2);
  };
  /** A frame of four bars t wide round a w × d rectangle (outside it), from z0 to z1. */
  const frame = (w: number, d: number, t: number, z0: number, z1: number, m: THREE.Material, x = 0, y = 0) => {
    box(x - w / 2 - t, x + w / 2 + t, y + d / 2, y + d / 2 + t, z0, z1, m);
    box(x - w / 2 - t, x + w / 2 + t, y - d / 2 - t, y - d / 2, z0, z1, m);
    box(x - w / 2 - t, x - w / 2, y - d / 2, y + d / 2, z0, z1, m);
    box(x + w / 2, x + w / 2 + t, y - d / 2, y + d / 2, z0, z1, m);
  };
  /** A rod between two points. */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 12);
    const o = mesh(g, m);
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return o;
  };
  /** The flat screen: dark glass a little bigger than the picture, then the picture. */
  const flatScreen = (z: number, x = 0, y = 0, border = 1.5) => {
    face(lw + border * 2, lh + border * 2, z + 0.15, glass, x, y);
    face(lw, lh, z + 0.3, screenM, x, y);
  };
  const thermalright = (y: number, z: number, x = 0, size = 30) => face(size, size / 8, z + 0.35, label('THERMALRIGHT', white ? '#3a3f48' : '#d9dde3'), x, y);

  let tube = { at: new THREE.Vector3(0, 0, H * 0.55), reach: Math.min(W, D) / 2 + 2 };

  /**
   * A curved panel wrapping from the face towards the glass round a rounded corner onto the front-facing side, on a
   * block from x0 to x1 and z0 to H. Half the panel faces the glass and half the side where the block is tall enough.
   */
  const wrapHead = (o: { x0: number; x1: number; z0: number; d: number; r: number; edge: 'tb' | 'all' | 'glow'; upright?: boolean; parent?: THREE.Object3D }) => {
    const parent = o.parent ?? group;
    const [L, wd] = [lw, lh];
    mesh(cornerBlock(o.x0, o.x1, o.z0, H, o.r, -o.d / 2, o.d / 2), body, 0, 0, 0, parent);
    const arc = (Math.PI / 2) * o.r;
    const side = Math.min((L - arc) / 2, H - o.r - o.z0 - 3);
    const top = Math.min(L - arc - side, o.x1 - o.r - o.x0 - 2);
    const p: WrapPath = { x0: o.x1 - o.r - top, xc: o.x1 - o.r, zc: H - o.r, r: o.r, zEnd: H - o.r - side };
    const black2 = reg.mat(new THREE.MeshStandardMaterial({ color: '#05060a', metalness: 0.4, roughness: 0.08, side: THREE.DoubleSide }));
    // Dark glass a little wider than the picture, the picture, and the frame or light along its long edges.
    mesh(wrapGeo(p, -wd / 2 - 1.5, wd / 2 + 1.5, 0.25), black2, 0, 0, 0, parent);
    mesh(wrapGeo(p, -wd / 2, wd / 2, 0.5, o.upright), screenM, 0, 0, 0, parent);
    if (o.edge === 'glow') {
      const m = lit();
      mesh(wrapGeo(p, wd / 2 + 1.5, wd / 2 + 3, 0.45), m, 0, 0, 0, parent);
      mesh(wrapGeo(p, -wd / 2 - 3, -wd / 2 - 1.5, 0.45), m, 0, 0, 0, parent);
    } else {
      const fm = reg.mat(new THREE.MeshStandardMaterial({ color: '#111318', metalness: 0.5, roughness: 0.35, side: THREE.DoubleSide }));
      mesh(wrapGeo(p, wd / 2 + 1.5, wd / 2 + 4, 0.6), fm, 0, 0, 0, parent);
      mesh(wrapGeo(p, -wd / 2 - 4, -wd / 2 - 1.5, 0.6), fm, 0, 0, 0, parent);
      if (o.edge === 'all') {
        // Ends of the frame: across the face at the start, and across the side at the bottom.
        box(p.x0 - 3, p.x0, -wd / 2 - 4, wd / 2 + 4, H - 0.2, H + 0.6, fm, parent);
        box(p.xc + o.r - 0.2, p.xc + o.r + 0.6, -wd / 2 - 4, wd / 2 + 4, p.zEnd - 3, p.zEnd, fm, parent);
      }
    }
    return p;
  };
  /** The cold plate and pump under a head that is wider than it. */
  const base = (z1: number, x = 0, s = 60) => rbox(s, s, 0, z1, 6, dark, x, 0);

  switch (look) {
    // ----- Lian Li -----
    case 'galahad-lcd': {
      // Near-cube with soft edges; brushed silver face on white, black on black; screen inset in a 5 mm flat frame;
      // ARGB strips down the left and right front corners.
      rbox(W, D, 0, H - 1.6, 8, body, 0, 0, 2);
      rbox(W - 1.5, D - 1.5, H - 2, H, 7.5, white ? metal('#c8ccd3', 0.35) : std({ color: '#22252c', metalness: 0.6, roughness: 0.35 }));
      flatScreen(H, 0, 0, 1.2);
      const m = lit();
      for (const sg of [-1, 1]) box(sg * (W / 2 - 3.6) - 1.6, sg * (W / 2 - 3.6) + 1.6, -D / 2 + 7, D / 2 - 7, H - 7, H + 0.25, m);
      break;
    }
    case 'hs2-lcd-c': {
      // Round cap: screen, thin black mask, a rainbow ring about 3 mm wide, then the polished turning dial.
      const R = W / 2;
      const r = lw / 2;
      cyl(R - 1.5, 0, H - 5, body);
      cyl(R, H - 5, H, white ? metal('#d5d9df', 0.18) : metal('#4a4f58', 0.22));
      disc(r + 6.8, H + 0.1, black);
      mesh(ringGeo(r + 3.4, r + 6.4), lit(), 0, 0, H + 0.2);
      disc(r, H + 0.35, screenM);
      break;
    }
    case 'hs2-lcd-s': {
      // A low skirted block under a square slab screen with a thin rainbow-lit frame all round.
      rbox(W, D, 0, 9, 9, body, 0, 0, 1.5);
      rbox(W - 14, D - 14, 9, H - 11, 6, body);
      const s = lw + 6;
      rbox(s, s, H - 10, H, 3, white ? body : black, 0, 0, 1);
      frame(s - 1, s - 1, 2.4, H - 9.5, H - 0.6, lit());
      flatScreen(H, 0, 0, 1.5);
      break;
    }
    case 'hs2-oled': {
      // Curved OLED wrapping round to the front-facing side, a lit line round the panel, on a separate low base.
      const x1 = Math.min(W / 2, RAM_CLEAR_X);
      base(30);
      wrapHead({ x0: x1 - W, x1, z0: 30, d: D, r: 15, edge: 'glow' });
      tube = { at: new THREE.Vector3(0, 0, 18), reach: 32 };
      break;
    }

    // ----- Thermalright -----
    case 'warframe':
    case 'warframe-pro': {
      // Armoured block with chamfered corners and grip panels on the sides. The Warframe's screen sits in a gold
      // rounded frame with a gold tab above (black on the white version, with dark slate grips); the Pro's is bigger
      // and squarer, in a cyan (white) or dark inner frame.
      const pro = look === 'warframe-pro';
      // The body is drawn 1 mm inside the maker's outline so the raised grip panels on its sides stay within it.
      mesh(extrude(chamfered(W - 2, D, 9), 0, H - 2, 1.2), body);
      mesh(extrude(chamfered(W - 3, D - 3, 8), H - 2.5, H, 0.5), white ? body : black);
      const grip = inp.accent ? std({ color: inp.accent, metalness: 0.3, roughness: 0.4 }) : pro && white ? std({ color: '#86dde8', metalness: 0.2, roughness: 0.4 }) : white ? std({ color: pro ? '#c3c8cf' : '#4a525d', roughness: 0.5 }) : black;
      for (const sg of [-1, 1]) box(Math.min(sg * (W / 2 - 1.8), sg * (W / 2 - 0.2)), Math.max(sg * (W / 2 - 1.8), sg * (W / 2 - 0.2)), -D / 2 + 13, D / 2 - 13, 10, H - 12, grip);
      const sy = pro ? 3 : 5;
      if (pro) {
        rbox(lw + 5, lh + 5, H, H + 0.5, 3, white ? std({ color: '#9fe6ef', roughness: 0.35 }) : std({ color: '#2a2e36', metalness: 0.6, roughness: 0.3 }), 0, sy);
      } else {
        const trim = white ? black : gold;
        rbox(lw + 8, lh + 8, H, H + 0.6, 4, trim, 0, sy);
        box(-7, 7, sy + lh / 2 + 4, sy + lh / 2 + 8.5, H - 0.5, H + 0.8, trim);
      }
      flatScreen(H + 0.5, 0, sy, 0.6);
      // The band under the screen: black with light letters, white with dark letters on the plain white version.
      const band = white && !pro && !inp.accent;
      box(-W / 2 + 10, W / 2 - 10, -D / 2 + 3, -D / 2 + 11, H - 0.5, H + 1, band ? body : black);
      face(W - 26, (W - 26) / 9, H + 1.1, label('THERMALRIGHT', band ? '#3a3f48' : '#d9dde3'), 0, -D / 2 + 7);
      break;
    }
    case 'grand-vision': {
      // Tall square block; black glass (white on the white version) over the whole front with the screen behind it
      // and THERMALRIGHT at the bottom; a thin rainbow strip round the edge between the glass and the body.
      rbox(W, D, 0, H - 5, 5, body, 0, 0, 1.5);
      frame(W - 1.2, D - 1.2, 0.8, H - 5, H - 3, lit());
      rbox(W, D, H - 3, H, 5, white ? std({ color: '#eef0f3', metalness: 0.1, roughness: 0.08 }) : glass, 0, 0, 0.6);
      flatScreen(H, 0, 1.6, 0.5);
      thermalright(-D / 2 + 2.8, H, 0, 24);
      break;
    }
    case 'hyper-vision': {
      // The screen is a slab on top of an open U-shaped frame with perforated sides, a lit strip between the two.
      const dots = reg.tex(dotTexture(white));
      dots.repeat.set(8, 6);
      const grille = std({ map: dots, color: white ? '#ffffff' : '#9aa0aa', metalness: 0.4, roughness: 0.5 });
      for (const sg of [-1, 1]) box(sg * (W / 2) - (sg > 0 ? 3 : 0), sg * (W / 2) + (sg < 0 ? 3 : 0), -D / 2, D / 2, 0, H - 12, grille);
      box(-W / 2 + 3, W / 2 - 3, -D / 2, -D / 2 + 3, 0, H - 12, body);
      cyl(26, 0, H - 13, dark);
      frame(W - 2, D - 2, 1, H - 12, H - 10, lit());
      rbox(W, D, H - 10, H, 3, white ? body : black, 0, 0, 1);
      flatScreen(H, 0, 0, 1.5);
      break;
    }
    case 'trofeo': {
      // A wide flat screen panel with a thin bezel and a chin carrying THERMALRIGHT, on a small pump under its middle.
      rbox(60, 60, 0, H - 12, 7, body, 0, 0, 1.5);
      rbox(W, D, H - 12, H, 4, white ? body : black, 0, 0, 1.2);
      const sy = D / 2 - 3.5 - lh / 2;
      flatScreen(H, 0, sy, 1.5);
      thermalright(-D / 2 + (D - lh - 7) / 2, H, 0, 40);
      tube = { at: new THREE.Vector3(0, 0, 28), reach: 32 };
      break;
    }
    case 'wonder-vision': {
      // Curved screen wrapping from the front round one side, rounded corners and a black frame.
      const x1 = Math.min(W / 2, RAM_CLEAR_X);
      base(26);
      wrapHead({ x0: x1 - W, x1, z0: 26, d: D, r: 16, edge: 'all' });
      tube = { at: new THREE.Vector3(0, 0, 16), reach: 32 };
      break;
    }
    case 'core-matrix': {
      // Small black block with the screen in the top half and a gold plate at one corner (silver on the white version).
      rbox(W, D, 0, H, 5, body, 0, 0, 1.5);
      const sy = D / 2 - 6 - lh / 2;
      flatScreen(H, 0, sy, 2);
      rbox(16, 16, H, H + 0.8, 2, white ? metal('#c9ccd2', 0.3) : gold, -W / 2 + 11, -D / 2 + 11, 0.3);
      thermalright(-D / 2 + 20, H, 6, 30);
      break;
    }

    // ----- Thermaltake (pump sizes are estimates: Thermaltake doesn't publish them) -----
    case 'magfloe': {
      // Square box; the screen covers the front to the edge on three sides, with a deeper strip along the bottom;
      // a thin copper line along the side edges.
      rbox(W, D, 0, H - 3, 4, body, 0, 0, 1);
      rbox(W, D, H - 3, H, 4, glass, 0, 0, 0.5);
      face(lw, lh, H + 0.3, screenM, 0, D / 2 - 1.2 - lh / 2);
      const cu = metal('#c98a5e', 0.3);
      for (const sg of [-1, 1]) box(sg * (W / 2) - 0.5, sg * (W / 2) + 0.5, -D / 2 + 4, D / 2 - 4, H - 4, H - 3, cu);
      break;
    }
    case 'th-v3': {
      // Square block with the screen behind a thin black bezel and a rainbow strip along the top front edge.
      rbox(W, D, 0, H - 2.5, 4, body, 0, 0, 1);
      rbox(W - 1, D - 1, H - 2.5, H, 3.5, glass, 0, 0, 0.5);
      face(lw, lh, H + 0.3, screenM);
      box(-W / 2 + 4, W / 2 - 4, D / 2 - 3, D / 2 + 0.3, H - 7, H + 0.2, lit());
      break;
    }
    case 'lb-ultra': {
      // A low pump with a fluted body under a thin square screen slab bigger than the block.
      rbox(W - 14, D - 14, 0, H - 8, 6, body, 0, 0, 1.2);
      for (let i = 0; i < 9; i++) {
        const y = -D / 2 + 10 + i * ((D - 20) / 8);
        for (const sg of [-1, 1]) box(sg * (W / 2 - 7) - 1, sg * (W / 2 - 7) + 1, y - 0.8, y + 0.8, 4, H - 10, dark);
      }
      rbox(W, D, H - 8, H, 3, white ? body : black, 0, 0, 1);
      flatScreen(H, 0, 0, 1.5);
      break;
    }
    case 'magcurve': {
      // A box whose screen sits on the front and curves back over the top edge, above a dark plinth. Built as a
      // side wrap and turned a quarter so it wraps upwards; the picture is painted upright to suit.
      base(26);
      const turn = new THREE.Group();
      turn.rotation.z = Math.PI / 2;
      group.add(turn);
      wrapHead({ x0: -D / 2, x1: D / 2, z0: 26, d: W, r: 14, edge: 'tb', upright: true, parent: turn });
      tube = { at: new THREE.Vector3(0, 0, 16), reach: 32 };
      break;
    }

    // ----- TRYX -----
    case 'panorama': {
      // Near-cube; the 6.67" AMOLED wraps round the front and one side at a smooth corner, framed only on its long
      // edges. A thin ARGB line and the TRYX name run down the back edge by the mounting ears.
      const x1 = Math.min(W / 2, RAM_CLEAR_X);
      base(26);
      wrapHead({ x0: x1 - W, x1, z0: 26, d: D, r: W * 0.15, edge: 'tb' });
      const x0 = x1 - W;
      box(x0 + 0.1, x0 + 3, -D / 2 + 6, D / 2 - 6, H - 5, H - 3.5, lit());
      // The light line shows on the back face too, as a thin edge.
      box(x0 - 0.3, x0 + 0.1, -D / 2 + 6, D / 2 - 6, H - 8, H - 3.5, lit());
      const tx = mesh(new THREE.PlaneGeometry(36, 4.5), label('TRYX', white ? '#59606b' : '#c9ced6', true), x0 - 0.3, 0, H - 14);
      tx.rotation.set(0, -Math.PI / 2, -Math.PI / 2);
      tube = { at: new THREE.Vector3(0, 0, 16), reach: 32 };
      break;
    }
    case 'panorama-se': {
      // A faceted pump box with the TRYX label, and beside it a detachable screen module: a panel folded round a
      // rounded corner into an open L, framed in the cooler's colour with a brace behind it.
      const x1 = RAM_CLEAR_X;
      const mw = 80;
      const px1 = x1 - mw;
      base(20, 0, 56);
      mesh(extrude(chamfered(W - mw, D, 6), 20, H, 1.2), body, px1 - (W - mw) / 2, 0, 0);
      face(W - mw - 10, (W - mw - 10) / 7, H + 0.05, label('TRYX', white ? '#3c424c' : '#dfe3e8', true), px1 - (W - mw) / 2, 8);
      face(W - mw - 14, (W - mw - 14) / 8, H + 0.05, label('PANORAMA SE', white ? '#6a717c' : '#9aa1ab'), px1 - (W - mw) / 2, 1);
      const r = 12;
      const [L, wd] = [lw, lh];
      const arc = (Math.PI / 2) * r;
      const side = Math.min((L - arc) / 2, H - r - 14);
      const top = L - arc - side;
      const p: WrapPath = { x0: x1 - r - top, xc: x1 - r, zc: H - r, r, zEnd: H - r - side };
      const frameM = reg.mat(new THREE.MeshStandardMaterial({ color: white ? '#e6e8ec' : '#1b1e25', metalness: 0.4, roughness: 0.4, side: THREE.DoubleSide }));
      mesh(wrapGeo(p, -wd / 2 - 3, wd / 2 + 3, -1.5), frameM);
      mesh(wrapGeo(p, -wd / 2 - 3, wd / 2 + 3, 0), frameM);
      mesh(wrapGeo(p, -wd / 2 - 0.5, wd / 2 + 0.5, 0.2), glass);
      mesh(wrapGeo(p, -wd / 2, wd / 2, 0.4), screenM);
      // Brace from the panel's top back edge down to the foot of its side, both sides.
      for (const y of [-wd / 2, wd / 2]) rod(new THREE.Vector3(p.x0 + 2, y, H - 2), new THREE.Vector3(p.xc + r - 2, y, p.zEnd + 2), 1.5, frameM);
      tube = { at: new THREE.Vector3(px1 - (W - mw) / 2, 0, 50), reach: (W - mw) / 2 + 2 };
      break;
    }
    case 'stage': {
      // Two square screens standing on a mirror base and meeting at a corner towards the glass, like an open book.
      const th = (41 * Math.PI) / 180;
      const pw = lw + 4;
      const ph = lw + 4;
      const xc = -7;
      const zc = H - 2;
      const yb = -D / 2 + 8;
      const reach = pw * Math.cos(th);
      const backZ = zc - pw * Math.sin(th);
      rbox(60, 60, 0, backZ - 1, 6, dark, xc, 0);
      // Base: the outline under the two panels, cut to follow them.
      const bs = new THREE.Shape();
      bs.moveTo(xc, zc + 2);
      bs.lineTo(xc + reach + 1.5, backZ + 0.5);
      bs.lineTo(xc + reach + 1.5, 18);
      bs.lineTo(xc - reach - 1.5, 18);
      bs.lineTo(xc - reach - 1.5, backZ + 0.5);
      bs.closePath();
      const bg = new THREE.ExtrudeGeometry(bs, { depth: 8, bevelEnabled: false });
      bg.rotateX(Math.PI / 2);
      bg.translate(0, yb, 0);
      mesh(bg, white ? std({ color: '#eef0f3', roughness: 0.6 }) : std({ color: '#cfd5de', metalness: 1, roughness: 0.04 }));
      const alu = white ? std({ color: '#e9ebef', metalness: 0.3, roughness: 0.35 }) : std({ color: '#2a2d33', metalness: 0.8, roughness: 0.3 });
      for (const sg of [-1, 1]) {
        const panel = new THREE.Group();
        panel.rotation.y = sg * th;
        const dir = new THREE.Vector3(sg * Math.cos(th), 0, -Math.sin(th));
        const nrm = new THREE.Vector3(Math.sin(th) * sg, 0, Math.cos(th));
        panel.position.set(xc, yb + ph / 2, zc).addScaledVector(dir, pw / 2).addScaledVector(nrm, -2);
        group.add(panel);
        const pb = new THREE.Mesh(reg.geo(new THREE.BoxGeometry(pw, ph, 4)), alu);
        pb.castShadow = true;
        panel.add(pb);
        const gl = new THREE.Mesh(reg.geo(new THREE.PlaneGeometry(lw + 1, lw + 1)), glass);
        gl.position.z = 2.05;
        panel.add(gl);
        // Left panel shows the left half of the picture, right panel the right half.
        const sg2 = new THREE.PlaneGeometry(lw, lw);
        const uv = sg2.getAttribute('uv') as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (sg > 0 ? 0.5 : 0));
        const sc = new THREE.Mesh(reg.geo(sg2), screenM);
        sc.position.z = 2.2;
        panel.add(sc);
      }
      tube = { at: new THREE.Vector3(xc, 0, 22), reach: 32 };
      break;
    }
    case 'holo': {
      // Built from TRYX's product photo and manual drawing: an open display box with no pump showing. A closed bar
      // across the top (brushed panel, spaced TRYX wordmark) hides the 3.5" screen; a framed glass sheet at 45
      // degrees reflects it so the picture floats in the box behind the opening. Thick side plates with rounded
      // corners and screws, the front edge sloping back about 30 degrees going down; a rounded lip along the bottom
      // front; a dark back wall with faint vertical grooves. The Asetek pump sits hidden under the box, its tube
      // fittings coming out underneath. Lifted clear of the memory, on the hinge it turns on.
      const x0 = RAM_CLEAR_X - W;
      const x1 = RAM_CLEAR_X;
      const t = 6;
      const z0 = 26;
      const yTop = D / 2;
      const yBar = yTop - 22;
      const yBot = -D / 2 + 6;
      const zFront = H - Math.tan((30 * Math.PI) / 180) * (yBar - yBot);
      base(z0, -10, 56);
      // Side plates: the outline in (z, y) with rounded corners, pushed out t mm along x.
      const plate = roundedPoly(
        [
          [z0, yTop],
          [H, yTop],
          [H, yBar],
          [zFront, yBot],
          [z0, yBot],
        ],
        [8, 10, 3, 9, 6],
      );
      for (const x of [x0 + t, x1]) {
        const g = new THREE.ExtrudeGeometry(plate, { depth: t - 2, bevelEnabled: true, bevelThickness: 1, bevelSize: 1, bevelOffset: -1, bevelSegments: 3, curveSegments: 10 });
        g.translate(0, 0, 1);
        g.rotateY(-Math.PI / 2);
        mesh(g, body, x, 0, 0);
      }
      // Screws at the plates' corners, on their outer faces.
      const screw = metal(white ? '#b9bec6' : '#3a3e46', 0.3);
      for (const [x, sgn] of [
        [x0, -1],
        [x1, 1],
      ] as const) {
        for (const [z, y] of [
          [z0 + 7, yTop - 7],
          [z0 + 7, yBot + 7],
          [zFront - 5, yBot + 7],
          [H - 9, yTop - 7],
        ]) {
          const g = new THREE.CylinderGeometry(2.3, 2.3, 1, 16);
          g.rotateZ(Math.PI / 2);
          mesh(g, screw, x - sgn * 0.1, y, z);
        }
      }
      // Top bar: brushed panel set in a thin dark frame, TRYX at the right.
      const ix0 = x0 + t;
      const ix1 = x1 - t;
      box(ix0, ix1, yBar, yTop, z0, H, body);
      face(ix1 - ix0 - 6, yTop - yBar - 6, H + 0.1, black, (ix0 + ix1) / 2, (yTop + yBar) / 2);
      const br = reg.tex(brushedTexture(white));
      br.repeat.set(3, 1);
      face(ix1 - ix0 - 8, yTop - yBar - 8, H + 0.2, std({ map: br, metalness: 0.75, roughness: 0.4 }), (ix0 + ix1) / 2, (yTop + yBar) / 2);
      face(56, 7, H + 0.35, label('TRYX', white ? '#f4f5f7' : '#c8ccd3', true), ix1 - 32, (yTop + yBar) / 2);
      // Back wall with faint grooves, floor, and the rounded lip along the bottom front.
      box(ix0, ix1, yBot + 3, yBar, z0, z0 + 3, black);
      const groove = std({ color: '#121419', metalness: 0, roughness: 0.95 });
      for (let x = ix0 + 7; x < ix1 - 4; x += 6) box(x - 0.35, x + 0.35, yBot + 4, yBar - 1, z0 + 3, z0 + 3.4, groove);
      box(ix0, ix1, yBot, yBot + 3, z0, zFront - 3, body);
      const lip = new THREE.CylinderGeometry(4, 4, ix1 - ix0, 24);
      lip.rotateZ(Math.PI / 2);
      mesh(lip, body, (ix0 + ix1) / 2, yBot + 4, zFront - 4.5);
      // The 45 degree glass in a thin dark frame, from under the bar at the front down to the back.
      const run = H - 3 - (z0 + 6);
      const gw = ix1 - ix0 - 1;
      const gl = new THREE.Group();
      gl.position.set((ix0 + ix1) / 2, yBar - run / 2, H - 3 - run / 2);
      gl.rotation.x = Math.PI / 4;
      group.add(gl);
      const gs = Math.SQRT2 * run;
      mesh(
        new THREE.PlaneGeometry(gw, gs),
        reg.mat(new THREE.MeshStandardMaterial({ color: '#b8c8d6', metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })),
        0,
        0,
        0,
        gl,
      ).castShadow = false;
      const gf = std({ color: '#121418', metalness: 0.4, roughness: 0.35 });
      box(-gw / 2, gw / 2, gs / 2 - 1.5, gs / 2, -0.8, 0.8, gf, gl);
      box(-gw / 2, gw / 2, -gs / 2, -gs / 2 + 1.5, -0.8, 0.8, gf, gl);
      box(-gw / 2, -gw / 2 + 1.5, -gs / 2, gs / 2, -0.8, 0.8, gf, gl);
      box(gw / 2 - 1.5, gw / 2, -gs / 2, gs / 2, -0.8, 0.8, gf, gl);
      // The floating picture: light only (black shows nothing), a little see-through, filling most of the box.
      const fl = inp.screen
        ? reg.mat(new THREE.MeshBasicMaterial({ map: inp.screen, toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }))
        : glass;
      const ih = Math.min(lh * 1.3, yBar - yBot - 10);
      const iw = Math.min((ih * lw) / lh, ix1 - ix0 - 10);
      face(iw, ih, 50, fl, (ix0 + ix1) / 2, (yBar + yBot) / 2).castShadow = false;
      // The hinge the box turns on (up to 60 degrees, from TRYX's manual drawing): three knuckles along the pump's side
      // edge where it meets the box, the axis running across the case. Drawn with the box straight; its exact spot on
      // the pump is read off the drawing, not measured.
      const hm = metal(white ? '#c3c8cf' : '#41454d', 0.3);
      for (const [y0, y1] of [
        [-24, -9],
        [-7, 7],
        [9, 24],
      ]) {
        const k = new THREE.CylinderGeometry(3.5, 3.5, y1 - y0, 20);
        mesh(k, hm, 18 - 3.5, (y0 + y1) / 2, z0 - 3.5);
      }
      // Tube fittings under the box, over the CPU.
      const fit = std({ color: white ? '#d9dce1' : '#2b2f37', metalness: 0.6, roughness: 0.35 });
      for (const x of [-30, -18]) mesh(new THREE.CylinderGeometry(4, 4, 6, 20), fit, x, -D / 2 + 3, 36);
      tube = { at: new THREE.Vector3(-24, -D / 2 + 2, 36), reach: 8 };
      break;
    }
  }
  return { group, hueMaps, tube };
}

/** A closed outline through the points with each corner rounded by its radius. */
function roundedPoly(pts: [number, number][], radii: number[]): THREE.Shape {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const a = pts[(i + n - 1) % n]!;
    const b = pts[(i + 1) % n]!;
    const r = radii[i] ?? 0;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const k = Math.min(r, la / 2, lb / 2);
    const s0: [number, number] = [p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k];
    const s1: [number, number] = [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k];
    if (i === 0) s.moveTo(...s0);
    else s.lineTo(...s0);
    s.quadraticCurveTo(p[0], p[1], ...s1);
  }
  s.closePath();
  return s;
}

/** Fine horizontal brush lines, for the HOLO's top-bar panel. */
function brushedTexture(white: boolean): THREE.DataTexture {
  const N = 64;
  const d = new Uint8Array(N * N * 4);
  let r = 12345;
  const rows: number[] = [];
  for (let y = 0; y < N; y++) {
    r = (r * 1103515245 + 12345) >>> 0;
    rows.push(((r >>> 16) % 40) - 20);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = Math.max(0, Math.min(255, (white ? 200 : 70) + rows[y]! + ((x * 7 + y * 13) % 9) - 4));
      d.set([v, v, v + 4, 255], (y * N + x) * 4);
    }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Fine dots on a plate, for perforated grilles. */
function dotTexture(white: boolean): THREE.DataTexture {
  const N = 16;
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const hole = Math.hypot(x - 7.5, y - 7.5) < 4.2;
      const v = hole ? (white ? 90 : 8) : white ? 230 : 60;
      d.set([v, v, v + 3, 255], (y * N + x) * 4);
    }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
