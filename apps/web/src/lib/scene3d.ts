/**
 * A 3D model of the build, made from the same catalogue measurements as the flat preview (renderSvg.ts).
 *
 * Case frame, in mm: x runs from the rear (0) to the front (D), y from the top (0) down to the bottom (H), and z from
 * the far side panel behind the motherboard tray (0) to the glass side panel (W). The model is centred on the origin
 * with three.js axes: +X towards the front, +Y up, +Z towards the glass.
 *
 * Sizes that makers don't publish (graphics card height, cooler fin depth, chamber widths) use typical values.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BOARD_SIZE,
  FAN_COLORS,
  SLOT1_MM,
  ITX_SLOT_MM,
  slotFromTop,
  SLOT_PITCH_MM,
  SOCKET_TO_SLOT_MM,
  PCIE_X16_MM,
  describeLcdContent,
  describeScreen,
  effectiveGpuMount,
  zoneBlockedByGpu,
  effectiveTubeEnd,
  hasShroud,
  GPU_REAR_X,
  trayDepth,
  PSU_UP_Y,
  radiatorRect,
  radTank,
  radFanOffset,
  radFans,
  pumpBlock,
  colourWord,
  screenMm,
  slotRect,
  railSlack,
  type FanSlot,
  type PumpScreen,
  type FanZoneState,
  type SlotRect,
  type AirLook,
  type CaseLook,
  type FrontPart,
  type CaseSpecs,
  type CoolSpecs,
  type Part,
  type Zone,
} from '@pcbuilder/shared';
import type { SceneInput } from './renderSvg';
import { placeGpu, shroudEnd } from './gpuPlace';
import { paintScreen } from './pumpScreen';
import { fanGeometry, type FanGeometry } from './fanModel';
import { routeTubes, smoothPath, tubePair } from './tubeRoute';
import { cadFanForSize } from './cadList';
import { cadModel, cadSize } from './cadModels';
import { LOOK_INFO, aioFanLookFor, fanLookFor, lookDepth, type FanLookId } from './fanLookList';
import { styledFan } from './fanStyles';
import { PUMP_LOOK_INFO, pumpColour, pumpFinish, pumpLookFor } from './pumpLookList';
import { screenCanvas, styledPump } from './pumpStyles';
import { STOCK_WORDS } from './screenArt';

/** Lian Li UNI FAN TL LCD: a round 1.6" 400 x 400 screen in the hub (maker spec). */
const FAN_LCD = { sh: 'round', in: 1.6, px: [400, 400] } as const satisfies { sh: 'round'; in: number; px: [number, number] };

export interface Scene3dOptions {
  /** Which of the case's colours to show (index into its look's col). */
  colour?: number;
  /** Which side panel to show, when the case is sold with more than one. */
  side?: CaseLook['sd'][number];
  /** Draw arrows showing which way each fan blows. */
  airflow: boolean;
}

/** Things the viewer animates every frame. */
export interface PcModel {
  group: THREE.Group;
  /** Fan rotors, spun about their local z axis. */
  rotors: THREE.Object3D[];
  /** Materials that cycle through the rainbow. */
  rainbow: THREE.MeshStandardMaterial[];
  /**
   * Rainbow gradient textures on styled fans (fanStyles.ts): userData.hue 'scroll' drifts along u, 'turn' rotates.
   */
  hueMaps?: THREE.Texture[];
  /**
   * Airflow arrows, which the viewer drifts gently along the way the air goes (userData.base: start point, userData.dir:
   * unit direction), fading in and out with arrowMat.
   */
  arrows?: THREE.Object3D[];
  arrowMat?: THREE.MeshStandardMaterial;
  /** The top panel (and its vents), which the viewer hides when looking straight down so the parts under it show. */
  lid?: THREE.Object3D[];
  /** Overall size in mm: [depth, height, width]. */
  size: [number, number, number];
  dispose: () => void;
}

// ---------- shared textures ----------

let meshTex: THREE.Texture | null = null;
/** Perforated mesh for airflow panels: an alpha map of round holes. */
function perforation(): THREE.Texture {
  if (meshTex) return meshTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#000';
  for (const [x, y] of [[16, 16], [48, 16], [0, 48], [32, 48], [64, 48]]) {
    g.beginPath();
    g.arc(x!, y!, 13.5, 0, Math.PI * 2);
    g.fill();
  }
  meshTex = new THREE.CanvasTexture(c);
  meshTex.wrapS = meshTex.wrapT = THREE.RepeatWrapping;
  return meshTex;
}

/**
 * Whether an AIO is a white version: drawn with a white radiator (and, without a pump look of its own, a white pump and
 * sleeves). Screen AIOs drawn in their own look are white when their catalogue item is; others say so with fin.
 */
function aioWhite(c: Part<CoolSpecs> | null | undefined): boolean {
  if (!c || c.type !== 'AIO') return false;
  return c.specs.fin === 'white' || (!!pumpLookFor(c.slug) && pumpFinish(c.slug) === 'white');
}

const finTex: Record<'alu' | 'black' | 'white', THREE.Texture | null> = { alu: null, black: null, white: null };
/** Fine stripes for fins: bare aluminium for heatsinks, black-painted for radiators (as nearly all AIO radiators are). */
function fins(kind: 'alu' | 'black' | 'white' = 'alu'): THREE.Texture {
  const cached = finTex[kind];
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d')!;
  const [a, b] = kind === 'alu' ? ['#9aa1ad', '#596070'] : kind === 'white' ? ['#f2f3f5', '#c4c8cf'] : ['#2c3038', '#16181d'];
  for (let x = 0; x < 64; x += 4) {
    g.fillStyle = x % 8 ? a : b;
    g.fillRect(x, 0, 4, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  finTex[kind] = t;
  return t;
}

let grainTex: THREE.Texture | null = null;
/** Wood grain: light streaks running along the slats, tinted by the material colour. */
function grain(): THREE.Texture {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 16, 128);
  for (let x = 0; x < 16; x++) {
    const v = 200 + Math.round(40 * Math.sin(x * 1.7) * Math.cos(x * 0.6));
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, 1, 128);
  }
  grainTex = new THREE.CanvasTexture(c);
  grainTex.colorSpace = THREE.SRGBColorSpace;
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  return grainTex;
}

/** The look used for cases the catalogue has no look for (cases added from photos, older entries). */
export function caseLook(c: Part<CaseSpecs>): CaseLook {
  return (
    c.specs.look ?? {
      col: [
        ['Black', '#1a1d24'],
        ['White', '#e7e9ee'],
      ],
      fr: c.specs.lay === 'dual' ? 'glass' : 'mesh',
      sd: ['glass'],
      tp: 'mesh',
      ref: '',
    }
  );
}

// ---------- builder ----------

export function buildPcModel(s: SceneInput, opt: Scene3dOptions): PcModel {
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const rainbow: THREE.MeshStandardMaterial[] = [];
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const hueMaps = new Set<THREE.Texture>();

  const mat = (p: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(p);
    mats.add(m);
    return m;
  };
  const glow = (color: string, rgb: FanSlot['rgb']) => {
    const m = mat({ color: '#111', emissive: rgb === 'rainbow' ? '#ff2d95' : color, emissiveIntensity: 2.2, roughness: 0.4 });
    if (rgb === 'rainbow') rainbow.push(m);
    return m;
  };

  const cp = s.case;
  if (!cp) {
    return { group, rotors, rainbow, size: [400, 400, 200], dispose: () => {} };
  }
  const C = cp.specs;
  const { D, H, W } = C;
  const itx = C.lay === 'itx';
  const dual = C.lay === 'dual';
  /** The motherboard tray. Dual-chamber cases keep the power supply and cables in a chamber behind it. */
  const trayZ = trayDepth(C);
  /** Power supply under a shroud in the main chamber (rather than behind the tray). */
  const shrouded = hasShroud(C);
  const boardZ = trayZ + 8;
  const midZ = (trayZ + W) / 2;

  /** A box given by its case-frame extents (mm). */
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material, parent: THREE.Object3D = group) => {
    const g = new THREE.BoxGeometry(Math.max(0.5, x1 - x0), Math.max(0.5, y1 - y0), Math.max(0.5, z1 - z0));
    geos.add(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set((x0 + x1) / 2 - D / 2, H / 2 - (y0 + y1) / 2, (z0 + z1) / 2 - W / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  /** Case-frame point to model space. */
  const P = (x: number, y: number, z: number) => new THREE.Vector3(x - D / 2, H / 2 - y, z - W / 2);
  /** Labels everything added since the last call with the part it belongs to (userData.part), for the overlap tests. */
  let marked = 0;
  const mark = (part: string) => {
    for (let i = marked; i < group.children.length; i++) group.children[i]!.userData.part ??= part;
    marked = group.children.length;
  };

  // ----- case shell -----
  // Panels, colour and corners follow the case's own look (from the catalogue); cases without one get a generic look.
  const LK = caseLook(cp);
  const colour = LK.col[Math.min(LK.col.length - 1, Math.max(0, opt.colour ?? 0))]!;
  const sidePanel = opt.side && LK.sd.includes(opt.side) ? opt.side : LK.sd[0]!;
  const shellCol = colour[1];
  const white = new THREE.Color(shellCol).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
  // Powder-coated steel: mostly matte, so the inside of a black case reads as black through the glass rather than
  // mirroring the room.
  const shell = mat({ color: shellCol, metalness: white ? 0.2 : 0.25, roughness: 0.62 });
  const inner = mat({ color: white ? '#d6d9df' : '#101217', metalness: 0.08, roughness: 0.85 });
  const perfTex = perforation().clone();
  textures.add(perfTex);
  perfTex.repeat.set(D / 9, W / 9);
  const perf = mat({ color: shellCol, metalness: 0.5, roughness: 0.5, alphaMap: perfTex, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide });
  /** A perforated material whose holes repeat every 9 mm over a panel of the given size. */
  const perfFor = (a: number, b: number) => {
    const m = perf.clone();
    mats.add(m);
    const tx = perfTex.clone();
    textures.add(tx);
    tx.repeat.set(a / 9, b / 9);
    m.alphaMap = tx;
    return m;
  };
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dfe8f5', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.07, envMapIntensity: 0.5, side: THREE.DoubleSide, depthWrite: false });
  mats.add(glass);
  const wood = colour[2] ? mat({ color: colour[2], roughness: 0.75, metalness: 0, map: grain() }) : shell;
  const t = 3; // panel thickness
  const R = 6; // frame bar size
  /** A thin panel centred on a case-frame point, turned about the vertical axis by `ry` (radians). */
  const panel = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, ry: number, m: THREE.Material) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    geos.add(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(P(cx, cy, cz));
    mesh.rotation.y = ry;
    mesh.castShadow = m !== glass;
    group.add(mesh);
    return mesh;
  };

  // Where the front meets the glass side. 'pano' drops the corner pillar; 'angle' and 'curve' cut the corner back.
  const glassFront = LK.fr === 'glass';
  const cut = glassFront && LK.cn === 'angle' ? 45 : glassFront && LK.cn === 'curve' ? 38 : 0;
  const pillar = !(glassFront && LK.cn);
  const frameTrim = LK.trim ? wood : shell;
  const band = LK.base ?? 0;

  type Rect = [number, number, number, number, number, number];
  /** Many small boxes (slats, ribs) as one mesh, so a vent of forty slats costs one draw. */
  const bars = (rects: Rect[], m: THREE.Material) => {
    if (!rects.length) return null;
    const parts = rects.map(([x0, x1, y0, y1, z0, z1]) => {
      const g = new THREE.BoxGeometry(Math.max(0.5, x1 - x0), Math.max(0.5, y1 - y0), Math.max(0.5, z1 - z0));
      g.translate((x0 + x1) / 2 - D / 2, H / 2 - (y0 + y1) / 2, (z0 + z1) / 2 - W / 2);
      return g;
    });
    const g = mergeGeometries(parts)!;
    for (const q of parts) q.dispose();
    geos.add(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const darkVent = mat({ color: '#121316', roughness: 0.85, metalness: 0.1 });

  /**
   * A retro front drawn from the details measured off the maker's front photo: a closed panel, then raised drive-bay
   * covers, a floppy drive, slatted vents, the I/O strip and a control panel on it. u runs from the glass-side edge.
   */
  const drawFace = (face: FrontPart[], fy1: number) => {
    const f0 = D + 2; // the face of the closed panel
    box(D - t, f0, R, fy1, R, W - R, shell);
    const zr = (u: number, w: number): [number, number] => [W - u - w, W - u];
    const tone = (dl: number) => {
      const c = new THREE.Color(shellCol);
      c.offsetHSL(0, 0, dl);
      return mat({ color: c, metalness: 0.15, roughness: 0.6 });
    };
    const face2 = tone(white ? -0.035 : 0.04);
    const grey = mat({ color: '#8e9297', metalness: 0.3, roughness: 0.5 });
    const red = mat({ color: '#c8231e', roughness: 0.5 });
    const ledRed = mat({ color: '#160303', emissive: '#ff2a1a', emissiveIntensity: 0.35 });
    const slats: Rect[] = [];
    const dark: Rect[] = [];
    for (const p of face) {
      const [z0, z1] = zr(p.u, p.w);
      const y0 = p.y;
      const y1 = p.y + p.h;
      if (p.k === 'plate') box(f0, f0 + 3, y0, y1, z0, z1, shell);
      else if (p.k === 'odd') {
        // An optical-drive face: a tray line across it and an eject button at the right.
        box(f0, f0 + 6, y0, y1, z0, z1, face2);
        dark.push([f0 + 6, f0 + 6.4, y0 + p.h * 0.45, y0 + p.h * 0.45 + 1.2, z0 + 6, z1 - 6]);
        box(f0 + 6, f0 + 7.5, y1 - 10, y1 - 5, z0 + 8, z0 + 26, face2);
      } else if (p.k === 'fdd' || p.k === 'bay') {
        // A floppy drive: a slot, with a push button (3.5") or a turn lever (5.25" bay cover).
        box(f0, f0 + 5, y0, y1, z0, z1, p.k === 'bay' ? face2 : shell);
        const sy = y0 + p.h * (p.k === 'bay' ? 0.42 : 0.5);
        dark.push([f0 + 5, f0 + 5.4, sy - 1.5, sy + 1.5, z1 - p.w * 0.1 - p.w * 0.62, z1 - p.w * 0.1]);
        if (p.k === 'bay') box(f0 + 5, f0 + 9, y0 + 3, y1 - 3, z0 + p.w * 0.17, z0 + p.w * 0.17 + 7, face2);
        else box(f0 + 5, f0 + 7, y1 - p.h * 0.38, y1 - p.h * 0.15, z0 + 8, z0 + 24, face2);
      } else if (p.k === 'slats') {
        dark.push([f0 - 0.6, f0 + 0.2, y0, y1, z0, z1]);
        if (p.d === 'v') {
          for (let z = z0 + 1.5; z + 3 <= z1 - 1; z += 7) slats.push([f0, f0 + 4, y0, y1, z, z + 3.6]);
          // Side rails and two cross bars, as on the FLP02's grille.
          slats.push([f0, f0 + 4, y0, y1, z0 - 1.5, z0], [f0, f0 + 4, y0, y1, z1, z1 + 1.5]);
          for (const at of [1 / 3, 2 / 3]) slats.push([f0, f0 + 4.5, y0 + p.h * at - 1.5, y0 + p.h * at + 1.5, z0, z1]);
        } else for (let y = y0 + 1.5; y + 3 <= y1 - 1; y += 7) slats.push([f0, f0 + 4, y, y + 3.6, z0, z1]);
        // A frame round the vent.
        slats.push([f0, f0 + 4, y0 - 1.5, y0, z0, z1], [f0, f0 + 4, y1, y1 + 1.5, z0, z1]);
      } else if (p.k === 'io') {
        // Power and reset buttons, the audio jack and the USB ports, top to bottom.
        box(f0, f0 + 6, y0, y1, z0, z1, shell);
        const zc = (z0 + z1) / 2;
        box(f0 + 6, f0 + 8, y0 + 6, y0 + 16, zc - 5, zc + 5, face2);
        box(f0 + 6, f0 + 7.5, y0 + 21, y0 + 27, zc - 3, zc + 3, face2);
        dark.push([f0 + 6, f0 + 6.5, y0 + 36, y0 + 41, zc - 2.5, zc + 2.5]);
        dark.push([f0 + 6, f0 + 6.5, y0 + p.h * 0.62, y0 + p.h * 0.62 + 9, zc - 2, zc + 2]);
        box(f0 + 6, f0 + 6.5, y0 + p.h * 0.78, y0 + p.h * 0.78 + 12, zc - 3, zc + 3, mat({ color: '#1f5fd6', roughness: 0.5 }));
      } else {
        // A grey control panel: red power switch, key lock, two round buttons and a red two-digit display.
        box(f0, f0 + 4, y0, y1, z0, z1, grey);
        const cy0 = y0 + p.h * 0.35;
        const cy1 = y0 + p.h * 0.75;
        box(f0 + 4, f0 + 7, cy0, cy1, z1 - 22, z1 - 10, red);
        for (const at of [0.33, 0.48, 0.61]) box(f0 + 4, f0 + 7, cy0 + 1, cy1 - 1, z1 - p.w * at - 6, z1 - p.w * at + 6, at === 0.33 ? darkVent : shell);
        box(f0 + 4, f0 + 5, cy0 - 3, cy1 + 3, z0 + 10, z0 + 36, ledRed);
      }
    }
    bars(dark, darkVent);
    bars(slats, shell);
  };

  // Frame edges. The bars along the glass side stop where a cut corner begins.
  for (const [y0, y1] of [[0, R], [H - R, H]] as const) {
    const top = y0 === 0;
    box(0, D, y0, y1, 0, R, top ? frameTrim : shell);
    box(0, D - cut, y0, y1, W - R, W, top ? frameTrim : shell);
  }
  for (const x of [0, D - R]) {
    const atFront = x > 0;
    box(x, x + R, R, H - R, 0, R, atFront ? frameTrim : shell);
    if (!atFront || pillar) box(x, x + R, R, H - R, W - R, W, atFront ? frameTrim : shell);
    for (const [y0, y1] of [[0, R], [H - R, H]] as const) box(x, x + R, y0, y1, R, W - R - cut, atFront ? frameTrim : shell);
  }
  // Far side panel, bottom, motherboard tray
  box(R, D - R, R, H - R, 0, t, LK.bk === 'mesh' ? perfFor(D, H) : shell);
  box(R, D - R, H - t, H, R, W - R, shell);
  // The tray stops short of a graphics card standing upright on the shroud at the front (SUP 01), which has the full
  // width of the case to itself.
  const upright = C.gm?.find((m) => m.kind === 'upright');
  // It also stops at a side bracket beside the board, which is set into it.
  const trayBracket = C.zones.filter((z) => z.tray).map((z) => z.x - 4);
  const trayEnd = Math.min(upright?.x !== undefined && upright.y !== undefined && upright.y <= H - 96 ? upright.x - 6 : D - R, ...trayBracket);
  box(R, trayEnd, R, H - R, trayZ - 2, trayZ, inner);

  // Top panel
  const topM = LK.tp === 'glass' ? glass : LK.tp === 'solid' ? shell : perf;
  const top = box(R, D - R, 0, t, R, W - R, topM);
  top.castShadow = LK.tp === 'solid';
  const lid: THREE.Object3D[] = [top];
  if (LK.tp === 'solid') {
    // Closed tops still breathe: a vent slot along each long edge.
    lid.push(box(R + 20, D - R - 20, -0.5, t + 0.5, R + 4, R + 14, perfFor(D, 10)));
    lid.push(box(R + 20, D - R - 20, -0.5, t + 0.5, W - R - 14, W - R - 4, perfFor(D, 10)));
  }
  // Rear: perforated around the slots, as on nearly every case.
  box(0, t, R, H - R, R, W - R, perfFor(W, H));

  // Front panel
  const fz0 = R;
  const fz1 = W - R - cut;
  const fy1 = H - R - band;
  if (band) box(D - t, D, fy1, H - R, R, W - R, shell);
  if (LK.face) {
    drawFace(LK.face, fy1);
  } else if (LK.fr === 'glass') {
    const f = box(D - t, D, R, fy1, fz0, fz1 + (pillar ? 0 : R), glass);
    f.castShadow = false;
  } else if (LK.fr === 'solid') {
    // A closed panel standing a little proud, with intake slots down its edges when it has them.
    const g = LK.gap ? 12 : 0;
    box(D - t, D + 4, R, fy1, fz0 + g, fz1 - g, shell);
    if (g) {
      const dark = perfFor(g, H);
      dark.color.set('#0c0d10');
      box(D - t, D, R, fy1, fz0, fz0 + g, dark);
      box(D - t, D, R, fy1, fz1 - g, fz1, dark);
    }
  } else if (LK.fr === 'wood') {
    // Wooden slats in front of a dark mesh.
    const m = perfFor(W, H);
    m.color.set(white ? '#c8ccd3' : '#141619');
    box(D - t - 8, D - 8, R, fy1, fz0, fz1, m);
    const n = Math.max(5, Math.round((fz1 - fz0) / 19));
    const pitch = (fz1 - fz0) / n;
    for (let i = 0; i < n; i++) {
      const z0 = fz0 + i * pitch + 3;
      box(D - 8, D, R + 4, fy1 - 4, z0, z0 + pitch - 6, wood);
    }
  } else if (LK.fold) {
    // Two mesh facets meeting in a ridge 16 mm proud of the frame (Meshify).
    const half = (fz1 - fz0) / 2;
    const ridge = 16;
    const len = Math.hypot(half, ridge);
    const ang = Math.atan2(ridge, half);
    for (const sgn of [-1, 1]) {
      const cz = (fz0 + fz1) / 2 + (sgn * half) / 2;
      panel(D - t / 2 + ridge / 2, (R + fy1) / 2, cz, t, fy1 - R, len, -sgn * ang, perfFor(len, H));
    }
  } else {
    const f = box(D - t, D, R, fy1, fz0, fz1, perfFor(W, H));
    f.castShadow = false;
  }
  // Cut corners: one strip of glass at 45°, or a bend in four steps.
  if (cut) {
    const steps = LK.cn === 'curve' ? 4 : 1;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * (Math.PI / 2);
      const a1 = ((i + 1) / steps) * (Math.PI / 2);
      // Arc centre sits `cut` in from both faces; a0 = 0 is the front face, π/2 the side face.
      const p0 = [D - cut + Math.cos(a0) * cut, W - cut + Math.sin(a0) * cut] as const;
      const p1 = [D - cut + Math.cos(a1) * cut, W - cut + Math.sin(a1) * cut] as const;
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2] as const;
      const g = panel(mid[0], (R + fy1) / 2, mid[1], len, fy1 - R, t, -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), glass);
      g.renderOrder = 2;
      if (steps === 1) {
        // Thin bars top and bottom of the angled strip.
        for (const y of [R / 2, H - R / 2]) panel(mid[0], y, mid[1], len, R, R, -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), shell);
      }
    }
  }

  // Main side panel: glass, mesh or solid steel.
  const sx1 = D - (pillar ? R : 0) - cut;
  const sideM = sidePanel === 'glass' ? glass : sidePanel === 'mesh' ? perfFor(D, H) : shell;
  const sideBand = LK.sb ?? 0;
  const side = box(R, sx1, R, H - R - band - sideBand, W - t, W, sideM);
  side.castShadow = sidePanel === 'solid';
  side.renderOrder = 2;
  if (band) box(R, D - R, H - R - band, H - R, W - t, W, shell);
  if (sideBand) {
    // A closed band under the glass with a slatted vent at its rear end (Thermaltake Retro).
    const y0 = H - R - sideBand;
    box(R, sx1, y0, H - R, W - t, W, shell);
    const vx1 = R + Math.round((sx1 - R) * 0.42);
    box(R + 12, vx1, y0 + 12, H - R - 12, W - 0.5, W + 0.5, darkVent);
    const ribs: Rect[] = [];
    for (let x = R + 14; x + 3 <= vx1 - 2; x += 7) ribs.push([x, x + 3.5, y0 + 12, H - R - 12, W - 0.5, W + 1.5]);
    bars(ribs, shell);
  }
  if (LK.rib) {
    // Ribs down the front edges wrap round onto both side panels (FLP02).
    const ribs: Rect[] = [];
    for (let y = R + 6; y + 4 <= H - R - 6; y += 9) {
      ribs.push([D - 16, D - 2, y, y + 4.5, W - 0.5, W + 1.5], [D - 16, D - 2, y, y + 4.5, -1.5, 0.5]);
      if (LK.face) ribs.push([D + 2, D + 4.5, y, y + 4.5, W - 25, W - R], [D + 2, D + 4.5, y, y + 4.5, R, 25]);
    }
    bars(ribs, shell);
  }

  // Built-in lighting.
  if (LK.led === 'edges') {
    for (const z of [R + 1, W - R - cut - 3]) box(D - 1, D + 1.5, R + 10, H - R - 10, z, z + 2, glow('#ff2d95', 'rainbow'));
  } else if (LK.led === 'base') {
    box(R, D, H - R - 6, H - R - 2, W - 1, W + 1, glow('#ff2d95', 'rainbow'));
    box(D - 1, D + 1, H - R - 6, H - R - 2, R, W - R, glow('#ff2d95', 'rainbow'));
  }
  // Rear expansion-slot covers
  for (let i = 0; i < 7; i++) box(0.5, t + 1, SLOT1_MM + C.bd.y - 8 + i * SLOT_PITCH_MM, SLOT1_MM + C.bd.y + 6 + i * SLOT_PITCH_MM, midZ - 55, midZ + 15, inner);
  // Feet
  for (const x of [30, D - 60]) for (const z of [20, W - 50]) box(x, x + 30, H, H + 10, z, z + 30, mat({ color: '#0b0c10', roughness: 0.9 }));

  mark('case');

  // ----- PSU shroud and power supply -----
  const W_ = s.psu;
  const bl = C.psu.len;
  const vCard = itx && !!s.gpu && effectiveGpuMount(cp, s.gpuMount) === 'vertical';
  if (shrouded) box(R, shroudEnd(C), H - 96, H - t, trayZ, W - t - 2, shell);
  mark('shroud');
  if (W_) {
    const atx = W_.specs.ff === 'ATX';
    const len = W_.specs.len;
    const px = itx || C.psu.at === 'front' ? D - 9 - len : 9;
    // Black powder-coated steel, as nearly every power supply is.
    const psuMat = mat({ color: '#1c1e23', metalness: 0.45, roughness: 0.55 });
    if (C.psu.at === 'front-up') {
      // Standing against the front panel, above the graphics card, its length across the case.
      const ph = atx ? 86 : 64;
      const pw = atx ? 150 : 125;
      // In front of the tray, clear of a side fan bracket set into it.
      const l = Math.min(len, W - t - 4 - (trayZ + 2));
      // A vertical card in a small case runs the full length beside the glass (NR200P: up to 330 mm), so the power
      // supply sits back against the tray to let it pass; otherwise it stands against the glass side.
      const z0 = vCard ? trayZ + 2 : W - t - 4 - l;
      box(D - 9 - ph, D - 9, C.psu.y ?? PSU_UP_Y, (C.psu.y ?? PSU_UP_Y) + pw, z0, z0 + l, psuMat);
    } else if (dual && !shrouded) {
      // On its side in the rear chamber.
      const th = atx ? 86 : 64;
      const z0 = Math.max(3, (trayZ - th) / 2);
      box(px, px + len, H - 9 - (atx ? 150 : 125), H - 9, z0, z0 + th, psuMat);
    } else {
      const ph = atx ? 86 : 64;
      const pw = atx ? 150 : 125;
      // Centred in the main chamber, but kept inside the glass where the tray sits far over (SUP 01).
      const pz = Math.min(midZ, W - t - 4 - pw / 2);
      const y0 = H - 9 - ph;
      box(px, px + len, y0, H - 9, pz - pw / 2, pz + pw / 2, psuMat);
      // The maker's label on the side facing the glass, and the modular cable sockets on the end facing into the case.
      box(px + len * 0.12, px + len * 0.88, y0 + ph * 0.25, y0 + ph * 0.75, pz + pw / 2, pz + pw / 2 + 0.6, mat({ color: '#2b2e35', metalness: 0.3, roughness: 0.6 }));
      box(px + len * 0.12, px + len * 0.88, y0 + ph * 0.25 - 2, y0 + ph * 0.25, pz + pw / 2, pz + pw / 2 + 0.8, mat({ color: '#8a8f99', metalness: 0.8, roughness: 0.3 }));
      if (W_.specs.mod !== 'None') {
        const ex = px === 9 ? px + len : px;
        const sock = mat({ color: '#0c0d10', roughness: 0.8 });
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < Math.floor((pw - 18) / 26); c++)
            box(ex - (px === 9 ? 0 : 1.5), ex + (px === 9 ? 1.5 : 0), y0 + 14 + r * 26, y0 + 32 + r * 26, pz - pw / 2 + 12 + c * 26, pz - pw / 2 + 32 + c * 26, sock);
      }
    }
  }
  void bl;
  mark('psu');

  // ----- motherboard and what sits on it -----
  const M = s.mobo;
  let sx = 0;
  let sy = 0;
  let gy = C.bd.y + (itx ? 100 : 92);
  const gx = GPU_REAR_X;
  let b: SlotRect | null = null;
  let slotAt: THREE.Vector3 | null = null;
  /** Where the memory sits and how far it stands off the board, so a cooler's fins and fans can clear it. */
  let ramArea: { x0: number; x1: number; y0: number; y1: number; top: number } | null = null;
  if (M) {
    const [bw, bh] = BOARD_SIZE[M.specs.ff];
    b = { x: C.bd.x, y: C.bd.y + (itx ? 0 : M.specs.ff === 'ITX' ? SLOT1_MM - ITX_SLOT_MM : 0), w: bw, h: bh };
    sx = b.x + b.w * 0.4;
    // Slots sit at fixed ATX positions; the socket sits the measured (or typical) distance above the first x16 slot.
    sy = b.y + slotFromTop(M.specs.ff) + ((M.specs.pcie ?? 1) - 1) * SLOT_PITCH_MM - (M.specs.sd ?? SOCKET_TO_SLOT_MM);
    // Colours from the maker's product pictures (specs.look); boards not checked yet are drawn black.
    const lk = M.specs.look ?? { pcb: 'black', hs: 'black' };
    const pcbWhite = lk.pcb === 'white';
    box(b.x, b.x + b.w, b.y, b.y + b.h, boardZ - 2, boardZ, mat({ color: pcbWhite ? '#b8bcc3' : '#15181f', roughness: pcbWhite ? 0.6 : 0.7 }));
    const hsCol = { black: '#2c3038', grey: '#5f656f', silver: '#9ea3ab', white: '#eceef1' }[lk.hs];
    const hs = mat({ color: hsCol, metalness: lk.hs === 'white' ? 0.15 : 0.7, roughness: lk.hs === 'white' ? 0.45 : 0.35 });
    // VRM heatsinks are finned: a light stripe map tinted by the heatsink colour (one texture, shared by both blocks).
    const vrmTex = fins('white').clone();
    vrmTex.repeat.set(5, 1);
    textures.add(vrmTex);
    const vrm = mat({ color: hsCol, map: vrmTex, metalness: lk.hs === 'white' ? 0.15 : 0.7, roughness: lk.hs === 'white' ? 0.45 : 0.35 });
    // Heatsink and cover heights and outlines aren't published by makers: these are typical (I/O cover 24 mm, VRM 18 mm,
    // chipset 8 mm). The VRM block beside the socket is 14 mm, where a low-profile cooler's fins start, so they sit on it.
    // Rear I/O cover along the back edge, above the first slot.
    box(b.x + 2, b.x + 30, b.y + 4, b.y + Math.min(120, b.h * 0.45), boardZ, boardZ + 24, hs);
    // VRM heatsinks in an L round the socket: along the top edge, and between the I/O cover and the socket.
    box(b.x + 32, Math.min(b.x + b.w * 0.55, sx + 40), b.y + 4, b.y + 22, boardZ, boardZ + 18, vrm);
    if (sx - 30 - (b.x + 32) >= 10) box(b.x + 32, sx - 30, b.y + 24, Math.min(sy + 36, b.y + b.h * 0.5), boardZ, boardZ + 14, vrm);
    // Chipset heatsink and M.2 cover, lower right.
    box(b.x + b.w * 0.6, b.x + b.w * 0.85, b.y + b.h * 0.7, b.y + b.h * 0.9, boardZ, boardZ + 8, hs);
    // CPU socket at the package's real size: AMD AM4/AM5 40 x 40 mm, Intel LGA1700/1851 37.5 x 45 mm (long side
    // top to bottom), on a dark socket body, under a steel load plate.
    const [pw, ph] = /^LGA/.test(M.specs.sk) ? [37.5, 45] : [40, 40];
    box(sx - pw / 2 - 4, sx + pw / 2 + 4, sy - ph / 2 - 4, sy + ph / 2 + 4, boardZ, boardZ + 3, mat({ color: '#23262c', roughness: 0.8 }));
    box(sx - pw / 2, sx + pw / 2, sy - ph / 2, sy + ph / 2, boardZ + 3, boardZ + 5, mat({ color: '#8c929e', metalness: 0.9, roughness: 0.3 }));
    // 24-pin power connector
    box(b.x + b.w - 14, b.x + b.w - 4, b.y + b.h * 0.3, b.y + b.h * 0.3 + 52, boardZ, boardZ + 14, mat({ color: '#1b1b1b' }));

    mark('board');
    // Memory: sticks 133 mm long.
    const Rm = s.ram;
    const slots = M.specs.ram ?? 4;
    // Memory slots start about 62% across a full-width board; on Mini-ITX they sit by the right-hand edge.
    const ramX = (i: number) => (M.specs.ff === 'ITX' ? b!.x + b!.w - 18 - (slots - i) * 9 : b!.x + b!.w * 0.62 + i * 9);
    {
      const ht = Rm ? (Rm.specs.ht ?? (Rm.specs.rgb ? 44 : 34)) : 4;
      ramArea = { x0: Math.min(ramX(0), ramX(slots - 1)) - 1, x1: Math.max(ramX(0), ramX(slots - 1)) + 7, y0: b.y + 14, y1: b.y + 14 + Math.min(133, b.h * 0.6), top: boardZ + ht };
    }
    const slotMat = mat({ color: '#22252b', roughness: 0.6 });
    const latch = mat({ color: pcbWhite ? '#b8bcc3' : '#3a3f49', roughness: 0.5 });
    for (let i = 0; i < slots; i++) {
      const x = ramX(i);
      const y1 = b.y + 14 + Math.min(133, b.h * 0.6);
      box(x, x + 6, b.y + 14, y1, boardZ, boardZ + 4, slotMat);
      // Clips at each end of the slot.
      box(x, x + 6, b.y + 9, b.y + 14, boardZ, boardZ + 8, latch);
      if (y1 + 5 < b.y + b.h) box(x, x + 6, y1, y1 + 5, boardZ, boardZ + 8, latch);
    }
    if (Rm) {
      // Fill slots 2 and 4 first, as boards recommend for two sticks.
      const order = Rm.specs.k === 2 && slots >= 4 ? [1, 3] : Array.from({ length: Rm.specs.k }, (_, i) => i);
      const ramMat = mat({ color: Rm.specs.c, metalness: 0.5, roughness: 0.4 });
      const len = Math.min(133, b.h * 0.6);
      for (const i of order) {
        const x = ramX(i) - 0.5;
        // Height off the board from the maker where known; typical sticks are 34 mm, or 44 mm with a light bar.
        const ht = Rm.specs.ht ?? (Rm.specs.rgb ? 44 : 34);
        const bar = Rm.specs.rgb ? Math.min(8, ht * 0.2) : 0;
        box(x, x + 7, b.y + 14, b.y + 14 + len, boardZ + 4, boardZ + ht - bar, ramMat);
        if (Rm.specs.rgb) box(x + 1, x + 6, b.y + 15, b.y + 13 + len, boardZ + ht - bar, boardZ + ht, glow('#ff2d95', 'rainbow'));
      }
    }
    mark('ram');
    // M.2 drive
    if (s.stor?.specs.m) box(b.x + 30, b.x + 110, b.y + b.h * 0.47, b.y + b.h * 0.47 + 22, boardZ, boardZ + 3, mat({ color: '#244', roughness: 0.6 }));
    // The card plugs into the first x16 slot, below the socket, in small cases too (it used to be drawn at a fixed
    // height there, which put it through the CPU cooler).
    const slotY = b.y + slotFromTop(M.specs.ff) + ((M.specs.pcie ?? 1) - 1) * SLOT_PITCH_MM;
    gy = Math.round(slotY - 6);
    // A x16 connector is 89 mm long (PCI Express CEM spec), with its retention clip at the front end.
    box(b.x + 50, b.x + 50 + PCIE_X16_MM, slotY - 3, slotY + 3, boardZ, boardZ + 10, mat({ color: '#0b0d12' }));
    box(b.x + 50 + PCIE_X16_MM, b.x + 56 + PCIE_X16_MM, slotY - 3.5, slotY + 3.5, boardZ, boardZ + 11, mat({ color: pcbWhite ? '#b8bcc3' : '#3a3f49' }));
    slotAt = P(b.x + 50 + PCIE_X16_MM / 2, slotY, boardZ + 10);
  }
  mark('board');
  if (s.stor && !s.stor.specs.m) {
    // 2.5"/3.5" drive cage under the shroud, at the front.
    box(D - 150, D - 40, H - 80, H - 54, midZ - 50, midZ + 50, mat({ color: '#3a3f4a', metalness: 0.6, roughness: 0.4 }));
  }
  mark('drive');

  // ----- fans -----
  const fanGeo = new Map<string, FanGeometry>();
  const fanParts = (size: number, bare: boolean, depth = 25) => {
    const key = `${size}:${bare ? 1 : 0}:${depth}`;
    let f = fanGeo.get(key);
    if (f) return f;
    f = fanGeometry(size, depth, bare);
    for (const g of [f.frame, f.stator, f.blade, f.hub, f.ring]) geos.add(g);
    fanGeo.set(key, f);
    return f;
  };

  /**
   * Turn a fan (built facing +z, open blade side at -z, struts at +z, pushing air towards +z) to blow along `flow`.
   * A standard fan takes air in at the open blade side and lets it out past the struts. A reverse-blade fan is the
   * other way round: it is turned so the struts face upstream and the open blade side faces where the air goes, with
   * mirror-image blades spinning the same way, so it still blows along `flow`.
   */
  const orientFan = (g: THREE.Object3D, flow: THREE.Vector3, rev: boolean, rotor: THREE.Object3D | null | undefined) => {
    const f = flow.clone().normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rev ? f.negate() : f);
    if (rev) {
      g.scale.x = -1;
      if (rotor) rotor.userData.dir = -1;
    }
  };
  /**
   * The maker's model to draw for a case fan position, once it has loaded (the viewer loads it and rebuilds): the one
   * chosen for that position, else the fans picked under Case Fans, or the same line's 120 or 140 mm fan when the
   * position is the other size (so 120 mm NF-A12x25 G2 fans also show as NF-A14x25 G2 in 140 mm positions).
   */
  const cadFor = (zs: FanZoneState): THREE.Group | null => {
    if (zs.model === 'none') return null;
    const slug = zs.model ?? cadFanForSize(s.fan?.slug, zs.size);
    return slug && cadSize(slug) === zs.size ? cadModel(slug) : null;
  };
  /**
   * A fan centred on a case-frame point, blowing along `flow` (model space). The open blade side faces where the air
   * comes from and the struts sit on the outlet side, as on a real fan; `rev` (reverse-blade fans) swaps the sides, see
   * orientFan. `bare` leaves out the square frame (fans in a graphics card shroud).
   */
  /** One canvas for every TL LCD fan's screen in this build (they show the same default screen). */
  let fanScreen: THREE.Texture | null | undefined;
  const fanScreenTex = () => {
    if (fanScreen !== undefined) return fanScreen;
    const cv = document.createElement('canvas');
    paintScreen(cv, FAN_LCD, null);
    fanScreen = new THREE.CanvasTexture(cv);
    fanScreen.colorSpace = THREE.SRGBColorSpace;
    textures.add(fanScreen);
    return fanScreen;
  };
  const addFan = (size: number, slot: FanSlot, x: number, y: number, z: number, flow: THREE.Vector3, o: { frameColor?: string; bladeColor?: string; bare?: boolean; cad?: THREE.Group | null; rev?: boolean; depth?: number; tall?: number; look?: FanLookId | null; row?: THREE.Vector3; phase?: number; seg?: { i: number; n: number } } = {}) => {
    /**
     * Puts the fan in place. `tall` (mm) draws it that tall away from the board (model z), for a cooler's round-frame
     * fan that stands shorter there than its size.
     */
    const place = (g: THREE.Object3D) => {
      let o2 = g;
      if (o.tall && o.tall < size) {
        o2 = new THREE.Group();
        o2.add(g);
        o2.scale.z = o.tall / size;
      }
      o2.position.copy(P(x, y, z));
      group.add(o2);
    };
    if (o.cad) {
      // Geometry and materials belong to the shared model cache, so they are not added to geos/mats for disposal.
      const g = o.cad.clone(true);
      const rotor = g.getObjectByName('rotor');
      if (rotor) {
        rotor.userData.dir = 1;
        rotors.push(rotor);
      }
      orientFan(g, flow, !!o.rev, rotor);
      place(g);
      return;
    }
    if (o.look) {
      // A popular fan drawn in its own look (fanStyles.ts). Its local x is turned to run along the row, so lights on
      // the joining edges line up from fan to fan.
      // Drawn at its real thickness (28 mm TL, Air Fusion, SL V2 120): see slotFan for where it sits.
      // A reverse fan is mirrored across its local x, so a one-piece frame's segments count from the other end.
      const seg = o.seg && o.rev ? { i: o.seg.n - 1 - o.seg.i, n: o.seg.n } : o.seg;
      const sf = styledFan(o.look, size, o.depth ?? lookDepth(o.look, size), slot, o.phase ?? 0, {
        geo: (g) => (geos.add(g), g),
        mat: (m) => (mats.add(m), m),
        screen: fanScreenTex,
      }, seg);
      for (const t of sf.hueMaps) hueMaps.add(t);
      sf.rotor.userData.dir = 1;
      rotors.push(sf.rotor);
      const zA = flow.clone().normalize();
      if (o.rev) zA.negate();
      const xA = (o.row ?? new THREE.Vector3(1, 0, 0)).clone();
      xA.addScaledVector(zA, -xA.dot(zA));
      if (xA.lengthSq() < 1e-6) xA.set(0, 1, 0).addScaledVector(zA, -zA.y);
      xA.normalize();
      const yA = new THREE.Vector3().crossVectors(zA, xA);
      sf.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xA, yA, zA));
      if (o.rev) {
        sf.group.scale.x = -1;
        sf.rotor.userData.dir = -1;
      }
      sf.group.traverse((m) => ((m as THREE.Mesh).isMesh && ((m as THREE.Mesh).castShadow = true)));
      place(sf.group);
      return;
    }
    const f = fanParts(size, !!o.bare, o.depth);
    const fc = o.frameColor ?? FAN_COLORS[slot.color];
    const frameM = mat({ color: fc, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
    const lit = slot.rgb !== 'none';
    // Black blades are a shade lighter than the frame so their shape reads; RGB fans have milky see-through blades.
    const bladeM = lit
      ? mat({ color: slot.color === 'Black' ? '#30343d' : fc, roughness: 0.35, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
      : mat({ color: o.bladeColor ?? (slot.color === 'Black' ? '#262931' : fc), roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide });
    // The AI photo's reference picture lights translucent blades in the fan's colour, as RGB fans look in photos.
    if (lit) bladeM.userData.glow = slot.rgb === 'rainbow' ? '#ff2d95' : slot.glow;
    const g = new THREE.Group();
    const fm = new THREE.Mesh(f.frame, frameM);
    fm.castShadow = true;
    g.add(fm, new THREE.Mesh(f.stator, frameM));
    const rotor = new THREE.Group();
    for (let i = 0; i < f.blades; i++) {
      const bm = new THREE.Mesh(f.blade, bladeM);
      bm.rotation.z = (i * Math.PI * 2) / f.blades;
      rotor.add(bm);
    }
    rotor.add(new THREE.Mesh(f.hub, lit ? glow(slot.glow, slot.rgb) : frameM));
    rotor.userData.dir = 1;
    rotors.push(rotor);
    g.add(rotor);
    if (lit) {
      const gm = glow(slot.glow, slot.rgb);
      for (const zz of [-f.depth / 2 + 3, f.depth / 2 - 3]) {
        const ring = new THREE.Mesh(f.ring, gm);
        ring.position.z = zz;
        g.add(ring);
      }
    }
    orientFan(g, flow, !!o.rev, rotor);
    place(g);
  };

  const arrows: THREE.Object3D[] = [];
  const arrowM = mat({ color: '#4f8cff', emissive: '#2f6bff', emissiveIntensity: 0.8, transparent: true, opacity: 0.8 });
  const arrow = (from: THREE.Vector3, dir: THREE.Vector3, len: number) => {
    const shaft = new THREE.CylinderGeometry(4.5, 4.5, len * 0.65, 10);
    const head = new THREE.ConeGeometry(13, len * 0.35, 16);
    geos.add(shaft);
    geos.add(head);
    const a = new THREE.Group();
    const m1 = new THREE.Mesh(shaft, arrowM);
    m1.position.y = len * 0.325;
    const m2 = new THREE.Mesh(head, arrowM);
    m2.position.y = len * 0.825;
    a.add(m1, m2);
    a.position.copy(from);
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    a.userData.base = from.clone();
    a.userData.dir = dir.clone().normalize();
    arrows.push(a);
    // Guides, not parts: hidden when the view is sent for an AI photo.
    a.userData.guide = true;
    group.add(a);
  };

  // The radiator, if any: it takes the spot against the case wall (or bracket) and its fans move to its inner side.
  const L = s.cool;
  const rp = s.radPos;
  const rz: Zone | null = L && L.type === 'AIO' && L.specs.r && rp && s.fans[rp] ? (C.zones.find((q) => q.id === rp) ?? null) : null;
  const radT = L?.specs.t ?? 27;
  const radCount = rz && L?.specs.r ? radFans(L.specs.r) : 0;
  /** A position that only exists with another side panel (the North's mesh-panel bracket) is left empty. */
  // A position the card's mount rules out (NR200P left side with a vertical card) is left empty too.
  const hidden = (z: Zone) => (z.need === 'mesh' && sidePanel !== 'mesh') || zoneBlockedByGpu(cp, z, s.gpuMount);

  /**
   * What fan slot i of a position draws: the maker's model, a look of its own (and its share of a one-piece frame), and
   * its frame thickness (mm). The radiator's fans are the ones the AIO comes with, in their own look where we have it,
   * unless a fan model is picked for that position; otherwise the position's fan model, or the fans picked under Case
   * Fans. Thickness comes from the catalogue (the AIO's `ft`, the fan's `t`), else the look, else 25 mm.
   */
  const slotFan = (z: Zone, i: number): { cad: THREE.Group | null; look: FanLookId | null; seg?: { i: number; n: number }; d: number } => {
    const zs = s.fans[z.id]!;
    const withRad = z === rz && i < radCount;
    const aio = withRad && !zs.model ? aioFanLookFor(L?.slug, zs.size) : null;
    const cad = aio ? null : cadFor(zs);
    let look = aio ?? (cad || zs.model === 'none' ? null : fanLookFor(zs.model ?? s.fan?.slug, zs.size));
    // A one-piece frame (FOBR 360, Air Fusion 3, Thermaltake and Thermalright unibody AIO fans) only where the position
    // takes exactly its fans, all on and all on the radiator or all off it; elsewhere it can't be fitted, so a plain fan
    // is drawn. An AIO's own unibody covers its radiator's fans, the first ones of the row.
    const uni = look ? LOOK_INFO[look].uni : undefined;
    let seg: { i: number; n: number } | undefined;
    if (uni) {
      const n = aio ? radCount : zs.slots.length;
      const radAll = aio || z !== rz || radCount === 0 || radCount >= n;
      if (n !== uni || !zs.slots.slice(0, n).every((q) => q.on) || !radAll) look = null;
      else {
        // Its place along the row (model x, or case y going down), whichever end the zone counts from.
        const at = (k: number) => {
          const r = slotRect(z, zs.size, k, zs.slots.length, zs.shift);
          return alongX(z) ? r.x : r.y;
        };
        seg = { i: zs.slots.slice(0, n).filter((_, k) => at(k) < at(i)).length, n };
      }
    }
    const d = aio ? (L?.specs.ft ?? lookDepth(aio, zs.size)) : cad ? 25 : (s.thick?.[z.id] ?? (look ? lookDepth(look, zs.size) : 25));
    return { cad, look, seg, d };
  };
  /**
   * How far (mm) a fan thicker than its edge-on position's outline moves into the case, so its outer face stays where a
   * 25 mm fan's would be: against the wall, or 1 mm clear of the radiator.
   */
  const thickShift = (z: Zone, d: number) => (z.ax === 'v' ? Math.max(0, (d - (z.w ?? 25)) / 2) : z.ax === 'h' ? Math.max(0, (d - (z.h ?? 25)) / 2) : 0);

  /** Depth across the case (z, mm) of the centre of a fan in this zone, d mm thick. */
  const fanZ = (z: Zone, size: number, withRad: boolean, d = 25) => {
    const r = withRad ? radT + 1 : 0;
    // Behind the tray: against the far side panel, or in front of a radiator mounted there.
    if (z.back) return t + 1 + r + d / 2;
    // Bracket beside the board, set just behind the tray plane (so a long graphics card clears it): fans face the
    // glass with any radiator behind them.
    // A fan thicker than the room behind the tray plane comes forward so it stays inside the case.
    if (z.tray) return Math.max(trayZ - 2 - d / 2, t + 1 + d / 2);
    // Brackets just inside a side panel.
    if (z.ax === 'fh' || z.ax === 'fv') return W - t - 1 - r - d / 2;
    // Edge mounts (front, top, rear, bottom) sit across the main chamber.
    return Math.min(W - t - size / 2 - 2, Math.max(trayZ + size / 2 + 2, midZ));
  };
  /** Unit vector (model space) pointing into the case from this zone's mount. */
  const inwardOf = (z: Zone) => {
    if (z.ax[0] !== 'f') return new THREE.Vector3(z.inw[0], -z.inw[1], 0);
    // Fans behind the tray, and tray brackets, draw from the far side; side-panel brackets from the panel.
    return new THREE.Vector3(0, 0, z.back || z.tray ? 1 : -1);
  };

  /** A box in case mm: [x0, x1, y0, y1, z0, z1]. */
  type Ext = [number, number, number, number, number, number];
  const shroudTop = H - 96;
  /**
   * How far (mm) a floor position's fans and radiator rise to sit on top of the power supply shroud, where the
   * position's outline dips a few mm into it (the shroud's height is typical, not measured, so the two can disagree).
   */
  const lift = (z: Zone) => {
    if (!shrouded || z.ax !== 'h' || z.inw[1] >= 0 || z.x >= shroudEnd(C)) return 0;
    const dip = z.y + (z.h ?? 25) - shroudTop;
    return dip > 0 && dip <= 6 ? dip : 0;
  };
  /** Along x (top, bottom, flat side brackets) or along y (front, rear, upright side brackets). */
  const alongX = (z: Zone) => z.ax === 'h' || z.ax === 'fh';
  /** Where a fan of this zone sits (case mm), as drawn below, its row slid d mm along the rail. */
  const fanExt = (z: Zone, size: number, i: number, n: number, shift: number | undefined, d: number): Ext => {
    const g = { ...slotRect(z, size, i, n, shift) };
    if (alongX(z)) g.x += d;
    else g.y += d;
    g.y -= lift(z);
    const ft = slotFan(z, i).d;
    const ts = thickShift(z, ft);
    const [cx, cy, cz] = [g.x + g.w / 2 + Math.sign(z.inw[0]) * (z.ax === 'v' ? ts : 0), g.y + g.h / 2 + Math.sign(z.inw[1]) * (z.ax === 'h' ? ts : 0), fanZ(z, size, false, ft)];
    // Kept a little wider than the frame: the turned blades' boxes, as the fit tests measure the fan, reach about
    // 3.5 mm past it each way.
    const e = size / 2 + 4;
    const f = ft / 2;
    if (z.ax === 'v') return [cx - f, cx + f, cy - e, cy + e, cz - e, cz + e];
    if (z.ax === 'h') return [cx - e, cx + e, cy - f, cy + f, cz - e, cz + e];
    return [cx - e, cx + e, cy - e, cy + e, cz - f, cz + f];
  };
  /** Overlap volume of two boxes, counting only overlaps over 1 mm every way (as the fit tests do). */
  const hit = (a: Ext, b: Ext) => {
    const d = [0, 2, 4].map((k) => Math.min(a[k + 1]!, b[k + 1]!) - Math.max(a[k]!, b[k]!));
    return d.every((v) => v > 1) ? d[0]! * d[1]! * d[2]! : 0;
  };
  /** Length (mm) of a position's rail: top and bottom as measured, others as long as the longest fan row it takes. */
  const railLen = (z: Zone) => (z.ax === 'h' && z.w ? z.w : Math.max(...Object.entries(z.opts).map(([k, n]) => Number(k) * n)));
  /**
   * The radiator's outline (case mm) in its zone, slid `slide` mm along its rail: the core under its fans, an end tank
   * past each end (from the maker's full length, or about 18 mm when that isn't known) where the case has room, and its depth across the case.
   */
  const radGeom = (z: Zone, slide: number) => {
    const fz = s.fans[z.id]!;
    const rr = { ...radiatorRect(z, L!.specs.r!, fz.size, fz.slots.length, fz.shift, radT) };
    // The thickest fan of the position: a radiator on a tray bracket sits behind all of them.
    const rfd = Math.max(...fz.slots.map((_, i) => slotFan(z, i).d));
    const long = rr.w > rr.h;
    if (long) rr.x += slide;
    else rr.y += slide;
    rr.y -= lift(z);
    const face = z.ax[0] === 'f';
    let z0: number;
    let z1: number;
    if (z.back) [z0, z1] = [t + 1, t + 1 + radT];
    else if (z.tray) [z0, z1] = [Math.max(t + 1, trayZ - 2 - rfd - 1 - radT), trayZ - 2 - rfd - 1];
    else if (face) [z0, z1] = [W - t - 1 - radT, W - t - 1];
    else {
      const cz = fanZ(z, fz.size, true);
      [z0, z1] = [cz - fz.size / 2 - 2, cz + fz.size / 2 + 2];
    }
    const [a0, a1] = long ? [rr.x, rr.x + rr.w] : [rr.y, rr.y + rr.h];
    const [lo, hi] = long ? [R + 1, D - R - 1] : [R + 1, H - R - 1];
    const tk = radTank(L!);
    const t0: [number, number] = a0 - lo >= 8 ? [Math.max(lo, a0 - tk), a0] : [a0, a0 + tk];
    const t1: [number, number] = hi - a1 >= 8 ? [a1, Math.min(hi, a1 + tk)] : [a1 - tk, a1];
    // What it takes up, for checking what it runs into: the radiator with its end tanks, and its own fans on the inner
    // side (over the core only).
    const fanD = fanZ(z, fz.size, true, rfd);
    const [c0, c1] = [t0[1], t1[0]];
    let ext: Ext[];
    if (z.ax === 'v') {
      const [f0, f1] = z.inw[0] < 0 ? [rr.x - rfd - 1, rr.x] : [rr.x + rr.w, rr.x + rr.w + rfd + 1];
      ext = [[rr.x, rr.x + rr.w, t0[0], t1[1], z0, z1], [f0, f1, c0, c1, z0, z1]];
    } else if (z.ax === 'h') {
      const [f0, f1] = z.inw[1] > 0 ? [rr.y + rr.h, rr.y + rr.h + rfd + 1] : [rr.y - rfd - 1, rr.y];
      ext = [[t0[0], t1[1], rr.y, rr.y + rr.h, z0, z1], [c0, c1, f0, f1, z0, z1]];
    } else {
      const fd: [number, number] = [fanD - rfd / 2, fanD + rfd / 2];
      ext = long
        ? [[t0[0], t1[1], rr.y, rr.y + rr.h, z0, z1], [c0, c1, rr.y, rr.y + rr.h, ...fd]]
        : [[rr.x, rr.x + rr.w, t0[0], t1[1], z0, z1], [rr.x, rr.x + rr.w, c0, c1, ...fd]];
    }
    return { rr, long, face, z0, z1, t0, t1, ext };
  };
  /**
   * Radiators and fans sit on slotted rails, and a builder slides them along until they clear each other: a front
   * radiator's end tank and the first top fan meet in the front-top corner, a bottom radiator's tank and the power
   * supply shroud. First the radiator slides (up to 30 mm either way, staying on its rail), then any fan row of another
   * position that still runs into it slides along its own rail, if the user hasn't placed that row. Each moves the
   * least that clears the most; nothing moves when nothing is in the way.
   */
  let radSlide = 0;
  const rowSlide: Record<string, number> = {};
  if (rz && L?.specs.r && !hidden(rz)) {
    const toCase = (b: THREE.Box3): Ext => [b.min.x + D / 2, b.max.x + D / 2, H / 2 - b.max.y, H / 2 - b.min.y, b.min.z + W / 2, b.max.z + W / 2];
    const parts: Ext[] = group.children
      .filter((o) => ['board', 'ram', 'psu', 'shroud'].includes(o.userData.part as string))
      .map((o) => toCase(new THREE.Box3().setFromObject(o)));
    /** Fans of a position, its row slid d mm. Spare fans in the radiator's own row are left to the user. */
    const rowExts = (z: Zone, d: number) => {
      const zs = s.fans[z.id];
      if (!zs || hidden(z) || z === rz) return [];
      return zs.slots.flatMap((f, i) => (f.on ? [fanExt(z, zs.size, i, zs.slots.length, zs.shift, d)] : []));
    };
    const fanBoxes = C.zones.flatMap((z) => rowExts(z, 0));
    const cost = (ext: Ext[], against: Ext[]) => against.reduce((n, o) => n + ext.reduce((m, e) => m + hit(e, o), 0), 0);
    /** Least slide in [min, max] (mm) that leaves the lowest cost, trying 1 mm steps outwards from no slide. */
    const leastSlide = (min: number, max: number, c: (d: number) => number) => {
      let [best, at] = [c(0), 0];
      for (let d = 1; d <= 30 && best > 0; d++)
        for (const sl of [-d, d]) {
          if (sl < min - 0.01 || sl > max + 0.01) continue;
          const v = c(sl);
          if (v < best) [best, at] = [v, sl];
        }
      return at;
    };
    const r0 = alongX(rz) ? rz.x : rz.y;
    const caseEnd = alongX(rz) ? D - R - 1 : H - R - 1;
    const base = radGeom(rz, 0);
    const [a0, a1] = base.long ? [base.rr.x, base.rr.x + base.rr.w] : [base.rr.y, base.rr.y + base.rr.h];
    const [e0, e1] = base.long ? [base.ext[0]![0], base.ext[0]![1]] : [base.ext[0]![2], base.ext[0]![3]];
    // Stay on the rail, and inside the case.
    const min = Math.max(r0 - a0, R + 1 - e0);
    const max = Math.min(r0 + railLen(rz) - a1, caseEnd - e1);
    radSlide = leastSlide(Math.min(0, min), Math.max(0, max), (d) => cost(radGeom(rz, d).ext, [...parts, ...fanBoxes]));
    const rad = radGeom(rz, radSlide).ext;
    for (const z of C.zones) {
      const zs = s.fans[z.id];
      if (!zs || zs.shift !== undefined || !rowExts(z, 0).some((e) => rad.some((r) => hit(e, r)))) continue;
      const n = zs.slots.length;
      // Top and bottom rows start centred on their rail; the others start at its first end.
      const slack = z.ax === 'h' ? railSlack(z, zs.size, n) : Math.max(0, railLen(z) - zs.size * n);
      const [lo, hi] = z.ax === 'h' ? [-slack / 2, slack / 2] : [0, slack];
      rowSlide[z.id] = leastSlide(lo, hi, (d) => cost(rowExts(z, d), [...rad, ...parts]));
    }
  }

  for (const z of C.zones) {
    const zs = s.fans[z.id];
    if (!zs || hidden(z)) continue;
    const off = z === rz ? radFanOffset(z, radT) : { dx: 0, dy: 0 };
    zs.slots.forEach((f, i) => {
      if (!f.on) return;
      const withRad = z === rz && i < radCount;
      const g = slotRect(z, zs.size, i, zs.slots.length, zs.shift);
      // Slid along the rail to clear the radiator (see radSlide), and up onto the shroud (see lift).
      const along = withRad ? radSlide : z === rz ? 0 : (rowSlide[z.id] ?? 0);
      const { cad, look, seg, d } = slotFan(z, i);
      const ts = thickShift(z, d);
      const cx = g.x + g.w / 2 + (withRad ? off.dx : 0) + (alongX(z) ? along : 0) + (z.ax === 'v' ? Math.sign(z.inw[0]) * ts : 0);
      const cy = g.y + g.h / 2 + (withRad ? off.dy : 0) + (alongX(z) ? 0 : along) - lift(z) + (z.ax === 'h' ? Math.sign(z.inw[1]) * ts : 0);
      const cz = fanZ(z, zs.size, withRad, d);
      const inward = inwardOf(z);
      // Air goes inward for intake, outward for exhaust.
      const flow = zs.dir === 'in' ? inward.clone() : inward.clone().negate();
      // Rows run along x in case mm (model x) or down y (model -y).
      const row = alongX(z) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, -1, 0);
      // The AIO's own fans are standard-blade; the position's reverse setting is for the fans picked there.
      const rev = !!s.reverse?.[z.id] && !(withRad && !zs.model && aioFanLookFor(L?.slug, zs.size));
      addFan(zs.size, f, cx, cy, cz, flow, { cad, rev, look, row, phase: (seg?.i ?? i) / 3, seg, depth: d });
      group.children[group.children.length - 1]!.userData.zone = z.id;
      if (opt.airflow) {
        const c = P(cx, cy, cz);
        // Intake arrows sit outside the case pointing in. Exhaust arrows sit just inside, on the fan's inner face,
        // pointing out at it: outside they would be hidden behind the panel (or inside a radiator) from most angles.
        const len = 56;
        const start = zs.dir === 'in' ? c.clone().addScaledVector(inward, -(len + 18 + (withRad ? radT + 2 : 0))) : c.clone().addScaledVector(inward, d / 2 + 8 + len);
        arrow(start, flow, len);
      }
    });
  }

  mark('fans');

  // ----- radiator -----
  /** Where the radiator's core and end tanks are drawn, and where the tubes leave it. */
  let radTube: { at: THREE.Vector3; dir: THREE.Vector3; across: THREE.Vector3 } | null = null;
  if (rz && L?.specs.r && !hidden(rz)) {
    // The fins cover the fan row; the end tanks stick out past it at both ends, so the tubes leave clear of the fans.
    const { rr, long, face, z0, z1, t0, t1 } = radGeom(rz, radSlide);
    // White versions of an AIO have a white radiator (see aioWhite).
    const white = aioWhite(L);
    const ftx = fins(white ? 'white' : 'black').clone();
    textures.add(ftx);
    ftx.repeat.set(long ? rr.w / 6 : 1, long ? 1 : rr.h / 6);
    if (!long) ftx.rotation = Math.PI / 2;
    const core = mat({ map: ftx, metalness: 0.3, roughness: 0.7 });
    const tank = mat({ color: white ? '#e6e8ec' : '#15171d', metalness: white ? 0.2 : 0.4, roughness: 0.5 });
    const span = (p: [number, number], m: THREE.Material) =>
      long ? box(p[0], p[1], rr.y, rr.y + rr.h, z0, z1, m) : box(rr.x, rr.x + rr.w, p[0], p[1], z0, z1, m);
    span([t0[1], t1[0]], core);
    span(t0, tank);
    span(t1, tank);
    // A radiator against a side panel is seen face-on through it: show the flat water channels running between the
    // end tanks, about every 9 mm across the core, with the fins between them, as on a real radiator's face.
    if (face) {
      const fz = rz.back || rz.tray ? z0 - 0.6 : z1 + 0.6;
      const chan = mat({ color: '#3a3f49', metalness: 0.6, roughness: 0.45 });
      const [c0, c1] = long ? [rr.y + 4, rr.y + rr.h - 4] : [rr.x + 4, rr.x + rr.w - 4];
      for (let c = c0; c <= c1; c += 9) {
        if (long) box(t0[1], t1[0], c, c + 1.6, fz - 0.4, fz + 0.4, chan);
        else box(c, c + 1.6, t0[1], t1[0], fz - 0.4, fz + 0.4, chan);
      }
    }

    // Tubes leave the end tank the user picked (or the recommended one), from the face towards the inside of the case.
    const end = effectiveTubeEnd(rz, s.radTubes);
    const atFar = end === 'bottom' || end === 'front';
    const along = ((atFar ? t1 : t0)[0] + (atFar ? t1 : t0)[1]) / 2;
    let px: number;
    let py: number;
    let pz: number;
    let dir: THREE.Vector3;
    if (rz.ax === 'v') {
      [px, py, pz] = [rz.inw[0] < 0 ? rr.x : rr.x + rr.w, along, (z0 + z1) / 2];
      dir = new THREE.Vector3(Math.sign(rz.inw[0]) || -1, 0, 0);
    } else if (rz.ax === 'h') {
      [px, py, pz] = [along, rz.inw[1] > 0 ? rr.y + rr.h : rr.y, (z0 + z1) / 2];
      dir = new THREE.Vector3(0, rz.inw[1] > 0 ? -1 : 1, 0);
    } else {
      const toward = rz.back || rz.tray ? 1 : -1;
      [px, py, pz] = long ? [along, rr.y + rr.h / 2, toward > 0 ? z1 : z0] : [rr.x + rr.w / 2, along, toward > 0 ? z1 : z0];
      dir = new THREE.Vector3(0, 0, toward);
    }
    // The two fittings sit side by side across the end tank: across the radiator's width, square to the way they point.
    const across = rz.ax === 'v' || rz.ax === 'h' ? new THREE.Vector3(0, 0, 1) : long ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    radTube = { at: P(px, py, pz), dir, across };
  }

  mark('radiator');

  // ----- CPU cooler -----
  // Drawn from the cooler's look in the catalogue: one or two towers of fins (or a top-down cooler), its fans in the
  // maker's sizes and colours, the top cover and any display on it. Coolers without a look get a plain single tower.
  if (b && L && L.type === 'Air') {
    const h = Math.min(L.specs.h ?? 155, W - boardZ - 8);
    const lk: AirLook = L.specs.air ?? { tw: h <= 70 ? 'down' : 1, fans: [h <= 70 ? 92 : 120], col: 'alu', fc: 'black' };
    const ftx = fins(lk.col === 'black' ? 'black' : lk.col === 'white' ? 'white' : 'alu').clone();
    textures.add(ftx);
    ftx.repeat.set(1, 12);
    ftx.rotation = Math.PI / 2;
    const finM = mat({ map: ftx, metalness: lk.col === 'white' ? 0.2 : 0.7, roughness: lk.col === 'white' ? 0.5 : 0.35 });
    const topM = mat({ color: lk.col === 'alu' ? '#c3c8d0' : lk.col === 'white' ? '#f1f2f4' : '#1d1f24', metalness: lk.col === 'alu' ? 0.85 : 0.4, roughness: 0.35 });
    // Nickel-plated heat pipes on painted coolers, bare copper on the rest.
    const cu = mat(lk.col === 'alu' || lk.col === 'alu-black' ? { color: '#c27a4a', metalness: 0.9, roughness: 0.3 } : { color: lk.col === 'white' ? '#e3e4e8' : '#3a3c42', metalness: 0.8, roughness: 0.3 });
    const fanLook = (): [FanSlot, { frameColor?: string; bladeColor?: string }] => {
      const plain = { on: true, color: 'Black', rgb: 'none', glow: '#000' } as FanSlot;
      if (lk.fc === 'noctua') return [plain, { frameColor: '#d9c7a7', bladeColor: '#7b4e3d' }];
      if (lk.fc === 'grey') return [plain, { frameColor: '#6d7178', bladeColor: '#7d828a' }];
      if (lk.fc === 'white') return [{ ...plain, color: 'White' }, {}];
      if (lk.fc === 'argb') return [{ ...plain, rgb: 'rainbow', glow: '#ff2d95' }, {}];
      return [plain, {}];
    };
    const [slot, fo] = fanLook();
    const big = Math.max(...lk.fans, 92);
    const wy = big + 8; // fin stack width across the board
    /** Lowest point (z) a piece over [x0, x1] may start at so it clears the memory. */
    const clear = (x0: number, x1: number, z: number) =>
      ramArea && x1 > ramArea.x0 && x0 < ramArea.x1 && sy + wy / 2 > ramArea.y0 && sy - wy / 2 < ramArea.y1 ? Math.max(z, ramArea.top + 2) : z;
    const pipe = (x: number, y: number, z0: number, z1: number) => {
      const pg = new THREE.CylinderGeometry(3, 3, z1 - z0, 12);
      geos.add(pg);
      const m = new THREE.Mesh(pg, cu);
      m.rotation.x = Math.PI / 2;
      m.position.copy(P(x, y, (z0 + z1) / 2));
      group.add(m);
    };
    const screen = (x0: number, x1: number) => {
      // The temperature display set into the top cover, facing up.
      const m = mat({ color: '#0b1020', emissive: '#29a3ff', emissiveIntensity: 0.9, roughness: 0.3 });
      box(x0, x1, sy - wy * 0.18, sy + wy * 0.18, boardZ + h, boardZ + h + 1, m);
    };
    // Copper base on the CPU.
    box(sx - 22, sx + 22, sy - 20, sy + 20, boardZ + 5, boardZ + 14, cu);
    if (lk.tw === 'down') {
      // Top-down: fins over the board, fan on top blowing down onto the board.
      const fan = lk.fans[0] ?? 92;
      const ft = h <= 70 ? 14 : 25;
      const half = (fan + 6) / 2;
      const z0 = clear(sx - half, sx + half, boardZ + 14);
      const z1 = Math.max(z0 + 10, boardZ + h - ft);
      for (const dy of [-12, 0, 12]) pipe(sx - 6, sy + dy, boardZ + 10, z1 - 2);
      box(sx - half, sx + half, sy - half, sy + half, z0, z1, finM);
      addFan(fan, slot, sx, sy, z1 + ft / 2, new THREE.Vector3(0, 0, -1), { ...fo, depth: ft });
      if (opt.airflow) arrow(P(sx, sy, z1 + ft + 45), new THREE.Vector3(0, 0, -1), 36);
    } else {
      const dualT = lk.tw === 2;
      const td = dualT ? (big >= 140 ? 50 : 42) : big >= 140 ? 54 : big <= 92 ? 42 : 50;
      // Towers as [rear x, front x]: one centred over the socket, or two either side of a 25 mm fan.
      const towers: [number, number][] = dualT ? [[sx - 12.5 - td, sx - 12.5], [sx + 12.5, sx + 12.5 + td]] : [[sx - td / 2, sx + td / 2]];
      const top = boardZ + h;
      for (const [x0, x1] of towers) {
        const z0 = clear(x0, x1, boardZ + 40);
        for (const dy of [-wy * 0.3, -wy * 0.1, wy * 0.1, wy * 0.3]) pipe(x0 + (x1 - x0) * 0.35, sy + dy, boardZ + 14, top - 4);
        box(x0, x1, sy - wy / 2, sy + wy / 2, z0, top - 4, finM);
        box(x0, x1, sy - wy / 2, sy + wy / 2, top - 4, top, topM);
        if (lk.scr) screen(x0 + 6, x1 - 6);
      }
      // Fan positions: single tower front then back; dual tower middle then front.
      const front = towers[towers.length - 1]![1] + 12.5;
      const spots = dualT ? [sx, front] : [front, towers[0]![0] - 12.5];
      lk.fans.forEach((fan, i) => {
        const x = spots[i];
        if (x === undefined) return;
        const overRam = clear(x - 12.5, x + 12.5, boardZ) > boardZ;
        if (overRam && L.specs.rc && s.ram?.specs.ht) {
          // The maker gives the memory height the fan clears (rc) as well as the cooler's height: in its standard spot
          // the fan stands from rc to the top of the cooler (a round-frame fan is shorter there than its 140 mm
          // corners). Over taller memory it slides up just the difference, which is the height the checks use
          // (airCoolerHeight), so the drawing and the compatibility check agree.
          const up = Math.max(0, Math.ceil(s.ram.specs.ht - L.specs.rc));
          // Its frame is drawn 4 mm clear of the memory so the turning blades never look like they touch it.
          const f0 = boardZ + L.specs.rc + up + 4;
          const f1 = boardZ + h + up;
          addFan(fan, slot, x, sy, (f0 + f1) / 2, new THREE.Vector3(-1, 0, 0), { ...fo, tall: Math.min(fan, f1 - f0) });
          return;
        }
        // Fans sit level with the top of the fins, sliding up over tall memory as on the real coolers.
        // Kept inside the side panel where it can be, but never pushed down into the memory.
        const zc = Math.max(Math.min(top - 4 - fan / 2, W - t - 4 - fan / 2), clear(x - 12.5, x + 12.5, boardZ + 14) + 4 + fan / 2);
        addFan(fan, slot, x, sy, zc, new THREE.Vector3(-1, 0, 0), fo);
      });
      // Air goes in at the front fan and out of the back of the fins, towards the rear of the case.
      if (opt.airflow) {
        const mid = top - 4 - big / 2;
        const back = new THREE.Vector3(-1, 0, 0);
        arrow(P(front + 60, sy, mid), back, 36);
        arrow(P(towers[0]![0] - 30, sy, mid), back, 36);
      }
    }
  }

  mark('cooler');

  // ----- graphics card -----
  const G = s.gpu;
  if (G) {
    const p = placeGpu(cp, G, L, rp, s.gpuMount, gy);
    const over = G.specs.l > p.lim;
    const len = G.specs.l;
    const th = p.th;
    const shroudM = mat({ color: G.specs.c, metalness: 0.45, roughness: 0.45, emissive: over ? '#ff0000' : '#000', emissiveIntensity: over ? 0.35 : 0 });
    // White cards have a light backplate and white fans to match.
    const whiteCard = colourWord(G.specs.c) === 'white';
    const back = mat({ color: whiteCard ? '#d9dbe0' : '#22252d', metalness: whiteCard ? 0.4 : 0.8, roughness: 0.3 });
    const bracketM = mat({ color: '#9aa0aa', metalness: 0.9, roughness: 0.3 });
    const finTx = (n: number, kind: 'alu' | 'black' = 'alu') => {
      const ftx = fins(kind).clone();
      textures.add(ftx);
      ftx.repeat.set(n / 6, 1);
      return mat({ map: ftx, metalness: 0.6, roughness: 0.5 });
    };
    // The maker's fan count where checked, else a guess from the length. Founders Edition cards have one fan at each
    // end, blowing through the card; the rest spread theirs evenly.
    const n = Math.max(1, G.specs.fans ?? (len >= 260 ? 3 : 2));
    const fe = G.specs.fe === 1;
    const fs = Math.round(Math.min(fe ? 95 : 100, (fe ? len * 0.34 : (len - 20) / n - 6), p.cardH - 16));
    const fanPos = (i: number) => (fe ? (i === 0 ? fs / 2 + 14 : len - fs / 2 - 14) : 12 + (len - 24) * ((i + 0.5) / n));
    const black = { on: true, color: whiteCard ? 'White' : 'Black', rgb: 'none', glow: '#000' } as const;
    const fanLook = { frameColor: whiteCard ? '#e3e5e9' : '#1d2027', bare: true };
    // Lighting only on cards that have it: an RGB bar, or a white-lit logo.
    const lightM = G.specs.led === 'rgb' ? glow('#ff2d95', 'rainbow') : G.specs.led === 'white' ? mat({ color: '#fff', emissive: '#ffffff', emissiveIntensity: 1.4 }) : null;
    if (p.mount === 'flat') {
      const ht = Math.min(p.cardH, W - boardZ - 12);
      const z0 = boardZ + 2;
      const gy0 = p.y;
      // Backplate on top, shroud below, fans on the underside.
      box(gx, gx + len, gy0, gy0 + 5, z0, z0 + ht, back);
      box(gx, gx + len, gy0 + 5, gy0 + th - 22, z0, z0 + ht, shroudM);
      // Heatsink fins between the shroud and the fans, and the shroud's edges around the fans.
      box(gx + 6, gx + len - 6, gy0 + th - 22, gy0 + th - 10, z0 + 10, z0 + ht - 10, finTx(len));
      box(gx, gx + len, gy0 + th - 22, gy0 + th, z0, z0 + 8, shroudM);
      box(gx, gx + len, gy0 + th - 22, gy0 + th, z0 + ht - 8, z0 + ht, shroudM);
      // PCIe bracket at the rear.
      box(1, 4, gy0 - 4, gy0 + th + 2, z0 + 8, z0 + ht - 10, bracketM);
      // Light bar on the glass-facing edge.
      if (lightM) box(gx + len * (fe ? 0.4 : 0.55), gx + len * (fe ? 0.6 : 0.93), gy0 + 12, gy0 + 17, z0 + ht, z0 + ht + 1.5, lightM);
      // Flow-through ends: the fins show through the backplate above each Founders Edition fan.
      if (fe) for (let i = 0; i < 2; i++) box(gx + fanPos(i) - fs / 2, gx + fanPos(i) + fs / 2, gy0 - 0.5, gy0 + 1, z0 + 8, z0 + ht - 8, finTx(fs, 'black'));
      for (let i = 0; i < n; i++) addFan(fs, black, gx + fanPos(i), gy0 + th - 12.5, z0 + ht / 2, new THREE.Vector3(0, 1, 0), fanLook);
    } else if (p.mount === 'vertical') {
      // Fans face the glass, about 20 mm behind it (8 mm in a small case, where the card fills the width); the
      // backplate faces the board.
      const zf = W - t - (itx ? 8 : 20);
      const zb = Math.max(boardZ + 12, zf - th);
      box(p.x, p.x + len, p.y, p.y + p.h, zb, zb + 5, back);
      box(p.x + 6, p.x + len - 6, p.y + 6, p.y + p.h - 6, zb + 5, zf - 22, finTx(len));
      box(p.x, p.x + len, p.y, p.y + 8, zb + 5, zf, shroudM);
      box(p.x, p.x + len, p.y + p.h - 8, p.y + p.h, zb + 5, zf, shroudM);
      box(p.x, p.x + len, p.y, p.y + p.h, zf - 22, zf - 18, shroudM);
      box(1, 4, p.y + 4, p.y + p.h - 4, zb - 2, zf + 2, bracketM);
      if (lightM) box(p.x + 10, p.x + len * 0.5, p.y + 1, p.y + 5, zf - 1, zf + 0.5, lightM);
      for (let i = 0; i < n; i++) addFan(Math.round(Math.min(fs, p.h - 20)), black, p.x + fanPos(i), p.y + p.h / 2, zf - 10, new THREE.Vector3(0, 0, -1), fanLook);
      if (slotAt) riser(slotAt, P(p.x + 40, p.y + p.h, zb + 8));
    } else {
      // Standing on its end with fans facing the front panel, centred across the case.
      const ht = Math.min(p.cardH, W - 20);
      const z0 = Math.max(t + 4, (W - ht) / 2);
      box(p.x, p.x + 5, p.y, p.y + p.h, z0, z0 + ht, back);
      box(p.x + 5, p.x + th - 22, p.y, p.y + p.h, z0, z0 + ht, shroudM);
      const ftx = fins().clone();
      textures.add(ftx);
      ftx.repeat.set(1, len / 6);
      ftx.rotation = Math.PI / 2;
      box(p.x + th - 22, p.x + th - 10, p.y + 6, p.y + p.h - 6, z0 + 10, z0 + ht - 10, mat({ map: ftx, metalness: 0.6, roughness: 0.5 }));
      box(p.x + th - 22, p.x + th, p.y, p.y + p.h, z0, z0 + 8, shroudM);
      box(p.x + th - 22, p.x + th, p.y, p.y + p.h, z0 + ht - 8, z0 + ht, shroudM);
      box(p.x - 2, p.x + th + 2, p.y + p.h, p.y + p.h + 3, z0 + 8, z0 + ht - 10, bracketM);
      if (lightM) box(p.x + 8, p.x + 12, p.y + p.h * 0.1, p.y + p.h * 0.5, z0 + ht, z0 + ht + 1.5, lightM);
      for (let i = 0; i < n; i++) addFan(fs, black, p.x + th - 12.5, p.y + fanPos(i), z0 + ht / 2, new THREE.Vector3(-1, 0, 0), fanLook);
      if (slotAt) riser(slotAt, P(p.x + th / 2, p.y + p.h - 10, z0 + ht / 2));
    }
  }

  /** A flat riser ribbon from the board's slot to a card on a riser mount. */
  function riser(from: THREE.Vector3, to: THREE.Vector3) {
    const curve = new THREE.CubicBezierCurve3(from, from.clone().add(new THREE.Vector3(0, -70, 20)), to.clone().add(new THREE.Vector3(0, -50, 0)), to);
    const tg = new THREE.TubeGeometry(curve, 40, 4, 6, false);
    geos.add(tg);
    const m = new THREE.Mesh(tg, mat({ color: '#2a2d35', roughness: 0.7 }));
    m.scale.set(1, 1, 1);
    m.userData.part = 'riser';
    group.add(m);
  }

  mark('gpu');

  // ----- AIO pump and tubes -----
  // The block is drawn at the size and shape the maker gives (a 64 mm round cap where not checked). Pumps with a screen
  // show it on the face towards the glass, with what the user picked; the rest get the usual RGB ring.
  if (b && L && L.type === 'AIO') {
    const pb = pumpBlock(L);
    const z0 = boardZ + 6;
    const z1 = z0 + pb.h;
    const lcd = L.specs.lcd;
    /** What the screen shows, as a texture painted at `at`'s pixel size, repainted when the user's picture loads. */
    const look = lcd ? pumpLookFor(L.slug) : null;
    const screenTexture = (at: PumpScreen) => {
      const cv = document.createElement('canvas');
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      textures.add(tex);
      const paint = (img?: HTMLImageElement) => {
        paintScreen(cv, at, s.lcd, img, look);
        tex.needsUpdate = true;
      };
      paint();
      if (s.lcd?.show === 'image' && s.lcd.image) {
        const img = new Image();
        img.onload = () => {
          paint(img);
          // The viewer draws only when something changes, so ask it for a frame now the picture is in.
          (group.userData.redraw as (() => void) | undefined)?.();
        };
        img.src = s.lcd.image;
      }
      return tex;
    };
    // Popular screen AIOs have their own pump head (pumpStyles.ts): block, screen shape and bezel, lights, colour.
    let tubeAt = P(sx, sy, z0 + pb.h * 0.6);
    let tubeReach = pb.w / 2 + 2;
    let sleeve = '#121318';
    if (look && lcd) {
      const finish = pumpFinish(L.slug);
      const accent = pumpColour(L.slug)?.[2];
      const sp = styledPump(
        { look, finish, accent, pump: pb, lcd, screen: screenTexture(screenCanvas(look, lcd)) },
        { geo: (g) => (geos.add(g), g), mat: (m) => (mats.add(m), m), tex: (t) => (textures.add(t), t) },
      );
      sp.group.position.copy(P(sx, sy, z0));
      group.add(sp.group);
      for (const t of sp.hueMaps) hueMaps.add(t);
      tubeAt = sp.group.position.clone().add(sp.tube.at);
      tubeReach = sp.tube.reach;
      // Sleeves match the cooler on the white versions that ship with white sleeves.
      if (finish === 'white' && PUMP_LOOK_INFO[look].sleeve) sleeve = '#e4e6ea';
    } else {
      const white = aioWhite(L);
      if (white) sleeve = '#e4e6ea';
      const body = mat({ color: white ? '#eceef1' : '#1a1d24', metalness: white ? 0.2 : 0.5, roughness: 0.4 });
      if (pb.sh === 'round') {
        const pg = new THREE.CylinderGeometry(pb.w / 2, pb.w / 2, pb.h, 64);
        geos.add(pg);
        const pump = new THREE.Mesh(pg, body);
        pump.rotation.x = Math.PI / 2;
        pump.position.copy(P(sx, sy, (z0 + z1) / 2));
        pump.castShadow = true;
        group.add(pump);
      } else {
        box(sx - pb.w / 2, sx + pb.w / 2, sy - pb.d / 2, sy + pb.d / 2, z0, z1, body);
      }
      if (lcd) {
        const [lw, lh] = screenMm(lcd);
        // A thin glass bezel round the screen, then the screen itself just above it.
        const bez = mat({ color: '#07080b', metalness: 0.2, roughness: 0.15 });
        const bg = pb.sh === 'round' || lcd.sh === 'round' ? new THREE.CircleGeometry(Math.min(pb.w / 2, Math.max(lw, lh) / 2 + 3), 64) : new THREE.PlaneGeometry(Math.min(pb.w, lw + 6), Math.min(pb.d, lh + 6));
        geos.add(bg);
        const bm = new THREE.Mesh(bg, bez);
        bm.position.copy(P(sx, sy, z1 + 0.3));
        group.add(bm);
        // Screens give off their own light, so they are not shaded or tone-mapped.
        const sm = new THREE.MeshBasicMaterial({ map: screenTexture(lcd), toneMapped: false });
        mats.add(sm);
        const sg = lcd.sh === 'round' ? new THREE.CircleGeometry(lw / 2, 64) : new THREE.PlaneGeometry(lw, lh);
        geos.add(sg);
        const screen = new THREE.Mesh(sg, sm);
        screen.position.copy(P(sx, sy, z1 + 0.6));
        group.add(screen);
      } else {
        const cap = new THREE.CylinderGeometry(Math.min(26, pb.w * 0.4), Math.min(26, pb.w * 0.4), 2, 48);
        geos.add(cap);
        const capM = new THREE.Mesh(cap, glow('#ff2d95', 'rainbow'));
        capM.rotation.x = Math.PI / 2;
        capM.position.copy(P(sx, sy, z1 + 1));
        group.add(capM);
      }
    }
    mark('pump');
    if (radTube) addTubes(radTube.at, radTube.dir, tubeAt, tubeReach, radTube.across, sleeve);
  }
  mark('tubes');

  /**
   * The two tubes, from the radiator's end tank to the pump. They leave the tank square to its face, find their way
   * through the open space of the case around the other parts (see tubeRoute.ts), and come into whichever side of the
   * pump has a clear way in, as a builder would lay them. Should no clear way exist, they take a simple bend.
   */
  function addTubes(a0: THREE.Vector3, d: THREE.Vector3, pumpAt: THREE.Vector3, reach: number, across: THREE.Vector3, sleeve = '#121318') {
    const tubeM = mat({ color: sleeve, roughness: 0.75 });
    const avoid = new Set(['gpu', 'ram', 'fans', 'radiator', 'psu', 'shroud', 'board', 'pump', 'drive', 'cooler']);
    const obstacles: THREE.Box3[] = [];
    for (const o of group.children) if (avoid.has(o.userData.part as string) && !o.userData.guide) obstacles.push(new THREE.Box3().setFromObject(o));
    // The open space of the main chamber: inside the panels, in front of the tray.
    const bounds = new THREE.Box3(P(R + t, H - t, trayZ), P(D - R - t, R + t, W - t - 1));
    // Out of a flat radiator the tubes hang most of the way down (or up) to the pump's height before turning.
    const startArm = d.y !== 0 ? Math.abs(a0.y - pumpAt.y) * 0.8 : undefined;
    const route = routeTubes({ start: a0, startDir: d, pump: pumpAt, pumpReach: reach, startArm, bounds, obstacles });
    let curve: THREE.Curve<THREE.Vector3>;
    if (route) curve = smoothPath(route.points, route.clear);
    else {
      const dx = a0.x - pumpAt.x;
      const dy = a0.y - pumpAt.y;
      const side = Math.abs(dx) >= Math.abs(dy) * 0.6 ? new THREE.Vector3(Math.sign(dx) || 1, 0, 0) : new THREE.Vector3(0, Math.sign(dy) || 1, 0);
      const e = pumpAt.clone().addScaledVector(side, reach);
      const arm = Math.max(30, Math.min(110, a0.distanceTo(pumpAt) * 0.4));
      curve = new THREE.CubicBezierCurve3(a0, a0.clone().addScaledVector(d, arm), e.clone().addScaledVector(side, arm), e);
    }
    for (const c of tubePair(curve, across, 9)) {
      const tg = new THREE.TubeGeometry(c, Math.max(48, Math.ceil(c.getLength() / 6)), 6, 12, false);
      geos.add(tg);
      const tube = new THREE.Mesh(tg, tubeM);
      tube.castShadow = true;
      group.add(tube);
    }
  }

  return {
    group,
    rotors,
    rainbow,
    hueMaps: [...hueMaps],
    arrows,
    arrowMat: arrowM,
    lid,
    size: [D, H + 10, W],
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      textures.forEach((x) => x.dispose());
    },
  };
}

/** A short description of the build for an image model, written from the chosen parts and fans. */
export function describeBuild(s: SceneInput, opt: Pick<Scene3dOptions, 'colour' | 'side'> = {}): string {
  const c = s.case;
  const fs: string[] = [];
  if (c) {
    for (const z of c.specs.zones) {
      const zs = s.fans[z.id];
      const l = zs?.slots.filter((f) => f.on) ?? [];
      if (!zs || !l.length) continue;
      const styles = [
        ...new Set(l.map((f) => `${f.color.toLowerCase()}${f.rgb === 'none' ? ' unlit' : f.rgb === 'rainbow' ? ' rainbow RGB' : ` ${colourWord(f.glow)} glowing RGB`}`)),
      ].join('/');
      fs.push(`${l.length} ${z.label.replace(/ \(.*\)/, '').toLowerCase()} ${zs.size} mm ${styles} fan${l.length > 1 ? 's' : ''}`);
    }
  }
  const parts: string[] = [];
  if (s.mobo) parts.push(`${s.mobo.name} motherboard`);
  if (s.cool) {
    const lcd = s.cool.specs.lcd;
    const sl = pumpLookFor(s.cool.slug);
    const content = sl && (!s.lcd || s.lcd.show === 'stock') ? `showing ${STOCK_WORDS[sl]}` : describeLcdContent(s.lcd);
    const screen = lcd ? `, its pump facing the glass has ${describeScreen(lcd)} ${content}` : '';
    const col = aioWhite(s.cool) ? 'white ' : '';
    parts.push(s.cool.type === 'AIO' ? `${col}${s.cool.brand} ${s.cool.name} liquid cooler with a ${s.cool.specs.r} mm radiator${screen}` : `${s.cool.name} tower air cooler`);
  }
  if (s.ram) parts.push(`${s.ram.specs.k} sticks of ${s.ram.specs.rgb ? 'RGB ' : ''}memory`);
  if (s.gpu) {
    const m = effectiveGpuMount(c, s.gpuMount);
    const how = m === 'vertical' ? ', mounted vertically on a riser with its fans facing the glass' : m === 'upright' ? ', standing upright at the front of the case on a riser' : '';
    parts.push(`${s.gpu.name} graphics card${how}`);
  }
  const size = c
    ? ` (${c.specs.lay === 'itx' || c.specs.H < 380 ? 'compact small form factor case' : c.specs.H >= 500 ? 'full tower' : 'mid tower'}, ${Math.round(c.specs.H)} mm tall, ${Math.round(c.specs.W)} mm wide, ${Math.round(c.specs.D)} mm deep)`
    : '';
  return `${c ? describeCase(c, opt) : 'black mid-tower PC case with a tempered glass side panel'}${size}. Parts: ${parts.join(', ') || 'none yet'}. Fans: ${fs.join('; ') || 'none'}.`;
}

/** The details of a retro front in words, e.g. "three 5.25 inch floppy bay covers, a control panel ...". */
function retroWords(face: FrontPart[]): string {
  const n = (k: FrontPart['k']) => face.filter((p) => p.k === k).length;
  const num = ['', 'a', 'two', 'three', 'four'];
  const out: string[] = [];
  if (n('bay')) out.push(`${num[n('bay')] ?? n('bay')} 5.25 inch floppy bay cover${n('bay') > 1 ? 's' : ''}`);
  if (n('odd')) out.push('an optical drive bay');
  if (n('fdd')) out.push('a 3.5 inch floppy drive');
  if (n('ctl')) out.push('a grey control panel with a red power switch, turbo button and red LED display');
  if (n('slats')) out.push(`slatted ${face.some((p) => p.k === 'slats' && p.d === 'v') ? 'vertical ' : ''}air vents`);
  return out.length > 1 ? `${out.slice(0, -1).join(', ')} and ${out[out.length - 1]}` : out[0] ?? 'drive bays';
}

const PANEL_WORDS: Record<string, string> = { mesh: 'perforated mesh', glass: 'tempered glass', solid: 'solid', wood: 'wooden slat' };

/** The case's colour and panels in words, e.g. "white Lian Li Lancool 216 PC case with a perforated mesh front ...". */
export function describeCase(c: Part<CaseSpecs>, opt: Pick<Scene3dOptions, 'colour' | 'side'> = {}): string {
  const L = caseLook(c);
  const col = L.col[Math.min(L.col.length - 1, Math.max(0, opt.colour ?? 0))]!;
  const side = opt.side && L.sd.includes(opt.side) ? opt.side : L.sd[0]!;
  const bits = [
    L.face ? `a retro front with ${retroWords(L.face)}` : `a ${PANEL_WORDS[L.fr]} front${L.fold ? ' folded into angled facets' : ''}${L.gap ? ' with intake slots down its edges' : ''}`,
    `a ${PANEL_WORDS[side]} side panel`,
    `a ${PANEL_WORDS[L.tp]} top`,
  ];
  if (L.rib) bits.push('ribbed front edges');
  if (L.cn === 'pano') bits.push('front and side glass meeting with no corner pillar');
  if (L.cn === 'angle') bits.push('a 45 degree angled glass strip at the front corner');
  if (L.cn === 'curve') bits.push('curved glass wrapping round the front corner');
  if (L.trim && col[2]) bits.push('wood trim round the front and top');
  if (L.led) bits.push(L.led === 'edges' ? 'RGB light strips down the front edges' : 'an RGB light strip along the base');
  return `${col[0].toLowerCase()} ${c.brand} ${c.name} PC case with ${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}`;
}
