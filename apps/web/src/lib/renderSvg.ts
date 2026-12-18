import { placeGpu, shroudEnd } from './gpuPlace';
import { screenSvg } from './pumpScreen';
import { pumpLookFor } from './pumpLookList';
import {
  BOARD_SIZE,
  PCIE_X16_MM,
  effectiveGpuMount,
  zoneBlockedByGpu,
  hasShroud,
  GPU_REAR_X,
  PSU_UP_Y,
  gpuThickness,
  SLOT1_MM,
  ITX_SLOT_MM,
  slotFromTop,
  SLOT_PITCH_MM,
  SOCKET_TO_SLOT_MM,
  FAN_COLORS,
  gpuLimit,
  radiatorRect,
  radTank,
  radFanOffset,
  radFans,
  effectiveTubeEnd,
  slotRect,
  pumpBlock,
  screenFaceMm,
  type CaseSpecs,
  type CoolSpecs,
  type FanSlot,
  type FanState,
  type GpuMountKind,
  type GpuSpecs,
  type LcdChoice,
  type MoboSpecs,
  type Part,
  type PsuSpecs,
  type RamSpecs,
  type StorSpecs,
  type TubeEnd,
  type Zone,
} from '@pcbuilder/shared';

export interface SceneInput {
  case: Part<CaseSpecs> | null;
  mobo: Part<MoboSpecs> | null;
  cpu: Part | null;
  cool: Part<CoolSpecs> | null;
  ram: Part<RamSpecs> | null;
  gpu: Part<GpuSpecs> | null;
  stor: Part<StorSpecs> | null;
  psu: Part<PsuSpecs> | null;
  /** The case fans picked, if any: the 3D view shows the maker's model of them where it has one. */
  fan?: Part | null;
  radPos: string | null;
  radTubes?: TubeEnd | null;
  /** Requested graphics card mount; the case's usual one when absent. */
  gpuMount?: GpuMountKind | null;
  fans: FanState;
  /**
   * Positions whose fans are reverse-blade (by zone id). They blow the way the position is set, but the struts face
   * upstream and the open blade side faces downstream.
   */
  reverse?: Record<string, boolean>;
  /** Frame thickness (mm) of the fan model at each position (by zone id), when it isn't the usual 25 mm. */
  thick?: Record<string, number>;
  /** What the AIO pump screen shows, for coolers that have one. */
  lcd?: LcdChoice | null;
  selected: string | null;
  spin: boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * A fan seen edge-on. The dark bar is the strut side: downstream on a standard fan, upstream on a reverse-blade fan
 * (marked R). The arrow always shows which way the air goes.
 */
function edgeFan(z: Zone, dir: 'in' | 'out', g: { x: number; y: number; w: number; h: number }, f: FanSlot, rev = false): string {
  const fc = FAN_COLORS[f.color];
  const v = z.ax === 'v';
  let s = `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="3" fill="${fc}" stroke="#000a" stroke-width="1.5"/>`;
  // Which way the strut side faces across the fan's thickness: +1 into the case, -1 out of it (inw points in).
  const down = dir === 'in' ? 1 : -1;
  const strut = rev ? -down : down;
  const bar = 5;
  if (v) {
    const right = z.inw[0] * strut > 0;
    s += `<rect class="struts" x="${right ? g.x + g.w - bar - 1 : g.x + 1}" y="${g.y + 3}" width="${bar}" height="${g.h - 6}" fill="#000" fill-opacity=".45"/>`;
  } else {
    const lower = z.inw[1] * strut > 0;
    s += `<rect class="struts" x="${g.x + 3}" y="${lower ? g.y + g.h - bar - 1 : g.y + 1}" width="${g.w - 6}" height="${bar}" fill="#000" fill-opacity=".45"/>`;
  }
  for (let k = 1; k < 5; k++) {
    const p = k / 5;
    s += v
      ? `<line x1="${g.x + 4}" y1="${g.y + g.h * p + 4}" x2="${g.x + g.w - 4}" y2="${g.y + g.h * p - 4}" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>`
      : `<line x1="${g.x + g.w * p + 4}" y1="${g.y + 4}" x2="${g.x + g.w * p - 4}" y2="${g.y + g.h - 4}" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>`;
  }
  if (f.rgb !== 'none') {
    s += `<g class="${f.rgb === 'rainbow' ? 'rainbow' : ''}" style="filter:drop-shadow(0 0 5px ${f.glow})"><rect x="${g.x + 2}" y="${g.y + 2}" width="${g.w - 4}" height="${g.h - 4}" rx="2" fill="none" stroke="${f.rgb === 'rainbow' ? '#ff2d95' : f.glow}" stroke-width="2.5"/></g>`;
  }
  if (rev) s += `<text x="${g.x + g.w / 2}" y="${g.y + g.h / 2 + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">R</text>`;
  // Airflow arrow pointing into or out of the case.
  const c = [g.x + g.w / 2, g.y + g.h / 2];
  const th = (v ? g.w : g.h) / 2;
  const o1 = th + 8;
  const o2 = th + 26;
  const inw = z.inw;
  const p1 = [c[0]! - inw[0] * o2, c[1]! - inw[1] * o2];
  const p2 = [c[0]! - inw[0] * o1, c[1]! - inw[1] * o1];
  const st = dir === 'in' ? p1 : p2;
  const en = dir === 'in' ? p2 : p1;
  const dx = (en[0]! - st[0]!) / 18;
  const dy = (en[1]! - st[1]!) / 18;
  // Drifts gently along the air's path (see .airflow in styles.css); --dx/--dy is the drift, in the arrow's direction.
  const len = Math.hypot(en[0]! - st[0]!, en[1]! - st[1]!) || 1;
  s += `<g class="airflow" style="--dx:${(((en[0]! - st[0]!) / len) * 6).toFixed(2)}px;--dy:${(((en[1]! - st[1]!) / len) * 6).toFixed(2)}px" stroke="var(--accent)" fill="var(--accent)" stroke-width="2.5" opacity=".85"><line x1="${st[0]}" y1="${st[1]}" x2="${en[0]}" y2="${en[1]}"/><polygon stroke="none" points="${en[0]},${en[1]} ${en[0]! - dx * 7 - dy * 4},${en[1]! - dy * 7 + dx * 4} ${en[0]! - dx * 7 + dy * 4},${en[1]! - dy * 7 - dx * 4}"/></g>`;
  return s;
}

/** An airflow arrow from st to en, drawn and animated like the case fans' arrows. */
function flowArrow(st: [number, number], en: [number, number], cls = 'airflow'): string {
  const len = Math.hypot(en[0] - st[0], en[1] - st[1]) || 1;
  const ux = (en[0] - st[0]) / len;
  const uy = (en[1] - st[1]) / len;
  return `<g class="${cls}" style="--dx:${(ux * 6).toFixed(2)}px;--dy:${(uy * 6).toFixed(2)}px" stroke="var(--accent)" fill="var(--accent)" stroke-width="2.5" opacity=".85"><line x1="${st[0]}" y1="${st[1]}" x2="${en[0] - ux * 6}" y2="${en[1] - uy * 6}"/><polygon stroke="none" points="${en[0]},${en[1]} ${en[0] - ux * 13 - uy * 7},${en[1] - uy * 13 + ux * 7} ${en[0] - ux * 13 + uy * 7},${en[1] - uy * 13 - ux * 7}"/></g>`;
}

/**
 * A fan seen face-on from the glass side. towardViewer: the air comes out at the glass (⊙) or goes away from it (⊗).
 * A standard fan shows its struts on the side the air leaves from, a reverse-blade fan on the side it comes in at.
 */
function faceFan(g: { x: number; y: number; w: number; h: number }, f: FanSlot, spin: boolean, towardViewer?: boolean, rev = false): string {
  const k = g.w / 120;
  const fc = FAN_COLORS[f.color];
  const rg = f.rgb === 'none' ? '#555b68' : f.glow;
  let blades = '';
  for (let i = 0; i < 9; i++) {
    blades += `<path d="M0,-12 C14,-26 30,-44 14,-50 C0,-52 -8,-30 0,-12" transform="rotate(${i * 40})" fill="${fc}" stroke="#0006" stroke-width="1"/>`;
  }
  // The struts show when that side faces the glass.
  const strutsFront = towardViewer !== undefined && towardViewer !== rev;
  let struts = '';
  if (strutsFront) for (let i = 0; i < 4; i++) struts += `<rect class="struts" x="-3" y="-54" width="6" height="42" fill="${fc}" stroke="#0008" stroke-width="1" transform="rotate(${45 + i * 90})"/>`;
  // Airflow: a dot for air coming out towards the glass, a cross for air going in away from it.
  let mark = '';
  if (towardViewer !== undefined) {
    mark = `<g transform="translate(46,-46)" stroke="var(--accent)" stroke-width="2.5" fill="#0b0d12"><circle r="9"/>${towardViewer ? '<circle r="2.5" fill="var(--accent)" stroke="none"/>' : '<path d="M-5,-5 L5,5 M5,-5 L-5,5"/>'}</g>`;
    if (rev) mark += `<text x="-46" y="-40" text-anchor="middle" font-size="16" font-weight="700" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke">R</text>`;
  }
  return `<g transform="translate(${g.x + g.w / 2},${g.y + g.h / 2}) scale(${k})"><rect x="-60" y="-60" width="120" height="120" rx="10" fill="${fc}" stroke="#0007" stroke-width="2"/><circle r="53" fill="#0b0d12"/>
<g class="${f.rgb === 'rainbow' ? 'rainbow' : ''}" style="${f.rgb === 'none' ? '' : 'filter:drop-shadow(0 0 7px ' + f.glow + ')'}"><circle r="53" fill="none" stroke="${f.rgb === 'rainbow' ? '#ff2d95' : rg}" stroke-width="5"/></g>
<g class="blades" style="${spin ? '' : 'animation:none'}">${blades}</g>${struts}<circle r="14" fill="${fc}" stroke="#0008" stroke-width="2"/>${mark}</g>`;
}

const EMPTY = `<rect x="70" y="70" width="440" height="440" rx="18" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="8 6"/><text x="290" y="296" text-anchor="middle" fill="var(--muted)" font-size="18" font-family="system-ui,sans-serif">Choose a case to start</text>`;

/**
 * The two AIO tubes, from the radiator's end tank to the pump. They leave the tank into the case, then bend
 * round to come into the side of the pump, as real tubes do.
 */
function hoses(z: Zone, r: { x: number; y: number; w: number; h: number }, end: TubeEnd, sx: number, sy: number): string {
  let px: number;
  let py: number;
  let dx: number;
  let dy: number;
  if (z.ax === 'v') {
    px = z.inw[0] < 0 ? r.x : r.x + r.w;
    py = end === 'top' ? r.y + 7 : r.y + r.h - 7;
    [dx, dy] = [Math.sign(z.inw[0]) || -1, 0];
  } else if (z.ax === 'h') {
    px = end === 'front' ? r.x + r.w - 7 : r.x + 7;
    py = z.inw[1] > 0 ? r.y + r.h : r.y;
    [dx, dy] = [0, Math.sign(z.inw[1]) || 1];
  } else if (z.ax === 'fv') {
    px = r.x + r.w / 2;
    py = end === 'top' ? r.y + 7 : r.y + r.h - 7;
    [dx, dy] = [Math.sign(sx - px) || -1, 0];
  } else {
    px = end === 'front' ? r.x + r.w - 7 : r.x + 7;
    py = r.y + r.h / 2;
    [dx, dy] = [0, Math.sign(sy - py) || 1];
  }
  const side = Math.sign(px - sx) || 1;
  // Shorter bends when the radiator end is close to the pump, so the tubes don't loop back on themselves.
  const arm = Math.max(20, Math.min(70, Math.hypot(px - sx, py - sy) * 0.35));
  let out = '';
  for (const o of [-6, 6]) {
    // Spread the pair across the direction of travel.
    const ox = dy !== 0 ? o : 0;
    const oy = dx !== 0 ? o : 0;
    const a = [px + ox, py + oy];
    const c1 = [a[0]! + dx * arm, a[1]! + dy * arm];
    const e = [sx + side * 22, sy + o];
    const c2 = [e[0]! + side * arm, e[1]!];
    const d = `M${a[0]},${a[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${e[0]},${e[1]}`;
    out += `<path d="${d}" fill="none" stroke="#07080b" stroke-width="9" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#2a2f3a" stroke-width="5" stroke-linecap="round"/>`;
  }
  return out;
}

/** Draw the side view of the case with the chosen parts and fans as an SVG fragment (viewBox 0 0 580 580). */
export function renderScene(s: SceneInput): string {
  const cp = s.case;
  if (!cp) return EMPTY;
  const C = cp.specs;
  const { mobo: M, cpu: U, cool: L, ram: R, gpu: G, stor: ST, psu: W } = s;
  const D = C.D;
  const H = C.H;
  // Drawn at 1 unit per mm. Big cases (and the airflow arrows and labels around them) are shrunk to fit the 580 box.
  const k = Math.min(1, 564 / (D + 40), 564 / (H + 48));
  const tx = Math.round((580 - D * k) / 2);
  const ty = Math.round((580 - (H + 44) * k) / 2 + 4 * k);
  const rp = s.radPos;
  const mount = effectiveGpuMount(cp, s.gpuMount);
  const lim = gpuLimit(cp, L, rp, mount);
  const itx = C.lay === 'itx';
  let h = `<g transform="translate(${tx},${ty})${k < 1 ? ` scale(${k.toFixed(4)})` : ''}" font-family="system-ui,sans-serif">`;
  h += `<rect x="-4" y="-4" width="${D + 8}" height="${H + 8}" rx="16" fill="var(--shell)"/><rect x="4" y="4" width="${D - 8}" height="${H - 8}" rx="10" fill="var(--glass)"/>`;
  // Fans behind the motherboard tray are drawn faintly underneath everything else; see the fan loop below.
  const backAt = h.length;
  let back = '';

  // PSU bay and PSU
  const bl = C.psu.len;
  const up = C.psu.at === 'front-up';
  const bx = itx || C.psu.at === 'front' ? D - 9 - bl : 9;
  const pH = W && W.specs.ff === 'ATX' ? 86 : 64;
  if (hasShroud(C)) h += `<rect x="4" y="${H - 96}" width="${shroudEnd(C) - 4}" height="92" fill="var(--shroud)" stroke="#0007"/>`;
  // In a dual-chamber case the power supply sits behind the motherboard tray, so it is drawn faintly.
  const dualPsu = C.lay === 'dual' && !hasShroud(C);
  if (dualPsu) h += `<g opacity=".35">`;
  if (up) {
    // Standing against the front panel, above the graphics card.
    const pw = W && W.specs.ff !== 'ATX' ? 125 : 150;
    h += `<rect x="${D - 9 - 86}" y="${C.psu.y ?? PSU_UP_Y}" width="86" height="150" rx="4" fill="none" stroke="#8a93a6" stroke-dasharray="5 4" opacity=".7"/>`;
    if (W) h += `<rect x="${D - 9 - pH}" y="${C.psu.y ?? PSU_UP_Y}" width="${pH}" height="${pw}" rx="4" fill="#3a4258" opacity=".9" stroke="#0008"/><text x="${D - 9 - pH + 6}" y="${(C.psu.y ?? PSU_UP_Y) + 16}" fill="#cfd5e3" font-size="11">PSU</text>`;
  } else {
    h += `<rect x="${bx}" y="${H - 95}" width="${bl}" height="86" rx="4" fill="none" stroke="#8a93a6" stroke-dasharray="5 4" opacity=".7"/>`;
    if (W) {
      const px = itx || C.psu.at === 'front' ? D - 9 - W.specs.len : 9;
      h += `<rect x="${px}" y="${H - 9 - pH}" width="${W.specs.len}" height="${pH}" rx="4" fill="#3a4258" opacity=".9" stroke="#0008"/><text x="${px + 8}" y="${H - 9 - pH + 16}" fill="#cfd5e3" font-size="11">PSU ${W.specs.w} W</text>`;
    }
  }
  if (dualPsu) h += `</g>`;

  // Motherboard, memory, storage, CPU
  let gy = C.bd.y + (itx ? 100 : 92);
  const gx = GPU_REAR_X;
  let b: { x: number; y: number; w: number; h: number } | null = null;
  let sx = 0;
  let sy = 0;
  let slot: { x: number; y: number } | null = null;
  if (M) {
    const [bw, bh] = BOARD_SIZE[M.specs.ff];
    b = { x: C.bd.x, y: C.bd.y + (itx ? 0 : M.specs.ff === 'ITX' ? SLOT1_MM - ITX_SLOT_MM : 0), w: bw, h: bh };
    sx = b.x + b.w * 0.4;
    // Slots sit at fixed ATX positions; the socket sits the measured (or typical) distance above the first x16 slot.
    sy = b.y + slotFromTop(M.specs.ff) + ((M.specs.pcie ?? 1) - 1) * SLOT_PITCH_MM - (M.specs.sd ?? SOCKET_TO_SLOT_MM);
    h += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="5" fill="${M.specs.look?.pcb === 'white' ? '#b8bcc3' : 'var(--board)'}" stroke="#2c3346"/><rect x="${b.x + 6}" y="${b.y + 8}" width="52" height="${Math.min(100, b.h * 0.4)}" rx="3" fill="#232a3c"/>`;
    if (R) {
      for (let i = 0; i < R.specs.k; i++) {
        const x = M.specs.ff === 'ITX' ? b.x + b.w - 20 - (R.specs.k - i) * 11 : b.x + b.w * 0.62 + i * 11;
        h += `<rect x="${x}" y="${b.y + 14}" width="8" height="${Math.min(80, b.h * 0.4)}" rx="2" fill="${R.specs.c}" stroke="#0006"/>`;
        if (R.specs.rgb) h += `<rect class="rgbr" x="${x + 2}" y="${b.y + 16}" width="4" height="${Math.min(80, b.h * 0.4) - 4}" fill="#ff2d95"/>`;
      }
    }
    if (ST && ST.specs.m) h += `<rect x="${b.x + 12}" y="${b.y + b.h * 0.45}" width="62" height="14" rx="2" fill="#3b4663" stroke="#788"/>`;
    if (U) h += `<rect x="${sx - 14}" y="${sy - 14}" width="28" height="28" rx="3" fill="#7d8597"/>`;
    // The card plugs into the board's first x16 slot. Its backplate sits just above the slot line and the cooler hangs below.
    {
      const slotY = b.y + slotFromTop(M.specs.ff) + ((M.specs.pcie ?? 1) - 1) * SLOT_PITCH_MM;
      gy = Math.round(slotY - 6);
      h += `<rect x="${b.x + 50}" y="${slotY - 3}" width="${PCIE_X16_MM}" height="6" rx="1" fill="#0b0d12" stroke="#4a5166"/>`;
      slot = { x: b.x + 50 + PCIE_X16_MM / 2, y: slotY };
    }
  }

  const gt = G ? gpuThickness(G) : 50;

  // Radiator
  let rr: { x: number; y: number; w: number; h: number } | null = null;
  let rz: Zone | null = null;
  if (L && L.type === 'AIO' && L.specs.r && rp && s.fans[rp]) {
    rz = C.zones.find((q) => q.id === rp) ?? null;
    if (rz) {
      rr = radiatorRect(rz, L.specs.r, s.fans[rp]!.size, s.fans[rp]!.slots.length, s.fans[rp]!.shift, L.specs.t ?? 27);
      // The fan row covers the fins; the end tanks stick out past it at both ends, to the maker's full length (or a
      // typical 18 mm each), as far as the case walls allow, as in the 3D view.
      const tk = radTank(L);
      if (rr.w > rr.h) {
        const [x0, x1] = [Math.max(2, rr.x - tk), Math.min(D - 2, rr.x + rr.w + tk)];
        rr = { ...rr, x: x0, w: x1 - x0 };
      } else {
        const [y0, y1] = [Math.max(2, rr.y - tk), Math.min(H - 2, rr.y + rr.h + tk)];
        rr = { ...rr, y: y0, h: y1 - y0 };
      }
      const before = h;
      if (rz.back) h = `<g opacity=".4">`;
      h += `<rect x="${rr.x}" y="${rr.y}" width="${rr.w}" height="${rr.h}" rx="4" fill="#262b38" stroke="#0009"/>`;
      const long = rr.w > rr.h;
      for (let k = 1; k < 6; k++) {
        h += long
          ? `<line x1="${rr.x + (rr.w * k) / 6}" y1="${rr.y + 3}" x2="${rr.x + (rr.w * k) / 6}" y2="${rr.y + rr.h - 3}" stroke="#5b6478" opacity=".5"/>`
          : `<line x1="${rr.x + 3}" y1="${rr.y + (rr.h * k) / 6}" x2="${rr.x + rr.w - 3}" y2="${rr.y + (rr.h * k) / 6}" stroke="#5b6478" opacity=".5"/>`;
      }
      // End tanks at both ends of the radiator; the tubes leave from one of them.
      h += long
        ? `<rect x="${rr.x}" y="${rr.y}" width="${tk}" height="${rr.h}" rx="3" fill="#1b1f29" stroke="#0009"/><rect x="${rr.x + rr.w - tk}" y="${rr.y}" width="${tk}" height="${rr.h}" rx="3" fill="#1b1f29" stroke="#0009"/>`
        : `<rect x="${rr.x}" y="${rr.y}" width="${rr.w}" height="${tk}" rx="3" fill="#1b1f29" stroke="#0009"/><rect x="${rr.x}" y="${rr.y + rr.h - tk}" width="${rr.w}" height="${tk}" rx="3" fill="#1b1f29" stroke="#0009"/>`;
      if (rz.back) {
        back += h + `</g>`;
        h = before;
      }
    }
  }

  // Air cooler, as seen through the side panel. A tower cooler's heat pipes point at the viewer, so what shows is the side
  // of the fin stack with the fan edge-on on the intake (front) side. Fin depth isn't in the catalogue, so a typical
  // single tower is drawn (about 50 mm of fins plus a 25 mm fan). Low-profile coolers (70 mm or less) have the fan
  // on top, facing the viewer, so they are drawn face-on.
  if (b && L && L.type === 'Air') {
    if ((L.specs.h ?? 150) <= 70) {
      h += `<rect x="${sx - 50}" y="${sy - 50}" width="100" height="100" rx="8" fill="#5b6478" stroke="#0007"/>`;
      h += `<circle cx="${sx}" cy="${sy}" r="44" fill="#1d2130" stroke="#9aa"/><circle cx="${sx}" cy="${sy}" r="12" fill="#556"/>`;
      // The fan blows down onto the board, away from the glass: a cross, as on the case fans.
      h += `<g class="cooler-flow" transform="translate(${sx + 40},${sy - 40})" stroke="var(--accent)" stroke-width="2.5" fill="#0b0d12"><circle r="9"/><path d="M-5,-5 L5,5 M5,-5 L-5,5"/></g>`;
    } else {
      const top = sy - 62;
      const ht = 125;
      h += `<rect x="${sx - 38}" y="${top}" width="50" height="${ht}" rx="3" fill="#5b6478" stroke="#0007"/>`;
      for (let y = top + 6; y < top + ht - 3; y += 6) h += `<line x1="${sx - 36}" y1="${y}" x2="${sx + 10}" y2="${y}" stroke="#8a93a6" opacity=".55"/>`;
      h += `<rect x="${sx + 13}" y="${top + 2}" width="25" height="${ht - 4}" rx="4" fill="#1d2130" stroke="#9aa"/>`;
      h += `<rect x="${sx + 21}" y="${sy - 22}" width="9" height="44" rx="3" fill="#3a4050"/>`;
      // Air goes in at the fan (front side) and out of the back of the fins, towards the rear of the case.
      h += `<g class="cooler-flow">${flowArrow([sx + 70, sy - 34], [sx + 42, sy - 34])}${flowArrow([sx - 42, sy - 34], [sx - 70, sy - 34])}${flowArrow([sx + 70, sy + 34], [sx + 42, sy + 34])}${flowArrow([sx - 42, sy + 34], [sx - 70, sy + 34])}</g>`;
    }
  }

  // GPU. Makers don't all publish thickness, so cards without one are drawn at a typical size: about 2.5 slots, or 3
  // slots for long cards.
  if (G) {
    const p = placeGpu(cp, G, L, rp, mount, gy);
    const over = G.specs.l > lim;
    const op = itx && mount === 'flat' ? 0.55 : 1;
    const edge = `stroke="${over ? '#ef4444' : '#778'}" stroke-width="${over ? 3 : 1.5}"`;
    // The riser cable from the board's slot to the card, behind it.
    if (mount !== 'flat' && slot) {
      const ex = mount === 'vertical' ? p.x + 40 : p.x + p.w / 2;
      const ey = mount === 'vertical' ? p.y + p.h : p.y + p.h - 10;
      const d = `M${slot.x},${slot.y} C${slot.x},${slot.y + 70} ${ex},${ey + 40} ${ex},${ey}`;
      h += `<path d="${d}" fill="none" stroke="#0b0d12" stroke-width="9" opacity=".8"/><path d="${d}" fill="none" stroke="#6b7385" stroke-width="5" stroke-dasharray="2 3" opacity=".9"/>`;
    }
    h += `<g opacity="${op}">`;
    if (mount === 'flat') {
      // Seen edge-on as it sits in the case: a long, flat shroud with a backplate on top and fins below.
      h += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="5" rx="2" fill="#2b303c"/>`;
      h += `<rect x="${p.x}" y="${p.y + 5}" width="${p.w}" height="${p.h - 5}" rx="6" fill="${G.specs.c}" ${edge} ${itx ? 'stroke-dasharray="6 4"' : ''}/>`;
      for (let x = p.x + 14; x < p.x + p.w - 10; x += 9) h += `<line x1="${x}" y1="${p.y + p.h - 16}" x2="${x}" y2="${p.y + p.h - 4}" stroke="#0007"/>`;
      if (G.specs.led) h += `<rect class="${G.specs.led === 'rgb' ? 'rgbr' : ''}" x="${p.x + p.w * 0.55}" y="${p.y + 12}" width="${p.w * 0.38}" height="4" rx="2" fill="${G.specs.led === 'rgb' ? '#ff2d95' : '#ffffff'}"/>`;
    } else if (mount === 'vertical') {
      // Turned to face the glass: the whole fan side shows.
      h += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="8" fill="${G.specs.c}" ${edge}/>`;
      const n = Math.max(1, G.specs.fans ?? (p.w >= 260 ? 3 : 2));
      const r = Math.min(p.h / 2 - 10, (p.w - 24) / n / 2 - 4);
      for (let i = 0; i < n; i++) {
        const cx = p.x + 12 + (p.w - 24) * ((i + 0.5) / n);
        const cy = p.y + p.h / 2 + 4;
        h += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#14161c" stroke="#0009"/><circle cx="${cx}" cy="${cy}" r="${r * 0.28}" fill="#2b303c"/>`;
        for (let k = 0; k < 7; k++) h += `<line x1="${cx}" y1="${cy}" x2="${cx + r * 0.9 * Math.cos((k * 2 * Math.PI) / 7)}" y2="${cy + r * 0.9 * Math.sin((k * 2 * Math.PI) / 7)}" stroke="#3a4050" stroke-width="3"/>`;
      }
      if (G.specs.led) h += `<rect class="${G.specs.led === 'rgb' ? 'rgbr' : ''}" x="${p.x + 10}" y="${p.y + 6}" width="${p.w * 0.5}" height="4" rx="2" fill="${G.specs.led === 'rgb' ? '#ff2d95' : '#ffffff'}"/>`;
      // Rotated slot covers at the rear.
      h += `<rect x="${p.x - 6}" y="${p.y + 4}" width="6" height="${p.h - 8}" rx="1" fill="#9aa0aa"/>`;
    } else {
      // Standing on its end: the top edge of the card shows, fans facing the front.
      h += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="6" fill="${G.specs.c}" ${edge}/>`;
      h += `<rect x="${p.x}" y="${p.y}" width="5" height="${p.h}" rx="2" fill="#2b303c"/>`;
      for (let y = p.y + 14; y < p.y + p.h - 10; y += 9) h += `<line x1="${p.x + p.w - 16}" y1="${y}" x2="${p.x + p.w - 4}" y2="${y}" stroke="#0007"/>`;
      if (G.specs.led) h += `<rect class="${G.specs.led === 'rgb' ? 'rgbr' : ''}" x="${p.x + 12}" y="${p.y + p.h * 0.1}" width="4" height="${p.h * 0.38}" rx="2" fill="${G.specs.led === 'rgb' ? '#ff2d95' : '#ffffff'}"/>`;
    }
    h += `</g>`;
    const label = `GPU ${G.specs.l} mm${mount === 'vertical' ? ' (vertical)' : mount === 'upright' ? '' : itx ? ' (separate compartment)' : ''}`;
    h += mount === 'upright'
      ? `<text x="${p.x + p.w / 2 + 4}" y="${p.y + p.h / 2}" fill="#dde" font-size="11" text-anchor="middle" transform="rotate(-90 ${p.x + p.w / 2 + 4} ${p.y + p.h / 2})">${label}</text>`
      : `<text x="${p.x + 8}" y="${p.y + (mount === 'vertical' ? -6 : 22)}" fill="#aab" font-size="11">${label}</text>`;
  }
  if (mount === 'upright') {
    const p = placeGpu(cp, { slug: '', category: 'gpu', name: '', brand: '', type: null, samplePriceCents: null, specs: { l: lim, tdp: 0, c: '' } }, L, rp, mount, gy);
    const ly = p.y;
    h += `<g stroke="#f59e0b" fill="#f59e0b"><line x1="${p.x - 12}" y1="${ly}" x2="${p.x + p.w + 12}" y2="${ly}" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${p.x + p.w + 12}" y="${ly - 6}" text-anchor="end" font-size="11" stroke="none">GPU limit ${lim} mm</text></g>`;
  } else {
    const ty = mount === 'vertical' && G ? placeGpu(cp, G, L, rp, mount, gy) : null;
    const y0 = ty ? ty.y : gy;
    const y1 = ty ? ty.y + ty.h : gy + gt;
    h += `<g stroke="#f59e0b" fill="#f59e0b"><line x1="${gx + lim}" y1="${y0 - 12}" x2="${gx + lim}" y2="${y1 + 12}" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${gx + lim - 4}" y="${y0 - 16}" text-anchor="end" font-size="11" stroke="none">GPU limit ${lim} mm</text></g>`;
  }

  // AIO pump block and hoses
  if (b && L && L.type === 'AIO') {
    if (rr && rz) h += hoses(rz, rr, effectiveTubeEnd(rz, s.radTubes), sx, sy);
    // The pump block at its real size and shape where the catalogue has it, with its screen if it has one.
    const pb = pumpBlock(L);
    h += pb.sh === 'round'
      ? `<circle cx="${sx}" cy="${sy}" r="${pb.w / 2}" fill="#20242f" stroke="#9aa" stroke-width="2"/>`
      : `<rect x="${sx - pb.w / 2}" y="${sy - pb.d / 2}" width="${pb.w}" height="${pb.d}" rx="8" fill="#20242f" stroke="#9aa" stroke-width="2"/>`;
    if (L.specs.lcd) {
      // A curved panel shows the half that faces the glass.
      const [lw, lh] = screenFaceMm(L.specs.lcd);
      h += screenSvg(sx, sy, lw, lh, L.specs.lcd, s.lcd, pumpLookFor(L.slug));
    } else {
      h += `<circle class="rgbr" cx="${sx}" cy="${sy}" r="${Math.min(14, pb.w * 0.22)}" fill="#ff2d95" opacity=".85"/>`;
    }
  }

  // Fans (clickable slots)
  for (const z of C.zones) {
    const zs = s.fans[z.id];
    if (!zs || zoneBlockedByGpu(cp, z, s.gpuMount)) continue;
    const front = h;
    if (z.back) h = '';
    // The radiator takes the spot against the wall, so the fans on it sit on its inner side.
    const off = z === rz && L?.specs.r ? radFanOffset(z, L.specs.t ?? 27) : null;
    const covered = off && L?.specs.r ? radFans(L.specs.r) : 0;
    const rev = !!s.reverse?.[z.id];
    zs.slots.forEach((f, i) => {
      const g0 = slotRect(z, zs.size, i, zs.slots.length, zs.shift);
      const g = off && i < covered ? { ...g0, x: g0.x + off.dx, y: g0.y + off.dy } : g0;
      const id = `${z.id}:${i}`;
      const face = z.ax[0] === 'f';
      h += `<g class="slot" data-id="${id}" role="button" aria-label="${esc(z.label)} fan ${i + 1}, ${f.on ? `installed, ${zs.dir === 'in' ? 'intake' : 'exhaust'}${rev ? ', reverse blade' : ''}` : 'empty'}"${z.back ? ' opacity=".4"' : ''}>`;
      // Face-on mounts: the glass is the viewer's side. Tray and far-side mounts point into the case towards it.
      const toward = face ? (zs.dir === 'in') === !!(z.back || z.tray) : undefined;
      h += f.on ? (face ? faceFan(g, f, s.spin, toward, rev) : edgeFan(z, zs.dir, g, f, rev)) : `<rect class="ring" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${face ? 10 : 3}"/>`;
      if (s.selected === id) h += `<rect x="${g.x - 3}" y="${g.y - 3}" width="${g.w + 6}" height="${g.h + 6}" rx="${face ? 12 : 5}" fill="none" stroke="var(--accent)" stroke-width="3"/>`;
      h += `<rect class="hit" x="${g.x - 4}" y="${g.y - 4}" width="${g.w + 8}" height="${g.h + 8}"/></g>`;
    });
    if (z.back) {
      back += h;
      h = front;
    }
  }
  if (rz && rr && L?.specs.r) {
    // Face-on radiators are labelled under them, naming their panel: above them the label landed on the top fans,
    // whose arrows point the other way.
    const face = rz.ax[0] === 'f';
    const rot = !face && rr.w < rr.h ? `transform="rotate(-90 ${rr.x + rr.w / 2} ${rr.y + rr.h / 2})"` : '';
    h += `<text x="${rr.x + rr.w / 2}" y="${face ? rr.y + rr.h + 15 : rr.y + rr.h / 2 + 4}" text-anchor="middle" fill="#cfd5e3" font-size="11" stroke="#14161c" stroke-width="3" paint-order="stroke" ${rot}>${L.specs.r} mm radiator${face ? ` on the ${esc(rz.label.replace(/\s*\(.*\)$/, '').toLowerCase())}` : ''} · ${s.fans[rz.id]?.dir === 'in' ? 'intake' : 'exhaust'}</text>`;
  }
  if (!dualPsu) h += `<text x="${bx + 6}" y="${H - 100}" fill="#8a93a6" font-size="11">PSU bay · max ${bl} mm</text>`;
  h += `<text x="0" y="${H + 30}" fill="var(--muted)" font-size="12">◀ REAR</text><text x="${D}" y="${H + 30}" text-anchor="end" fill="var(--muted)" font-size="12">FRONT ▶</text><line x1="${D / 2 - 50}" y1="${H + 24}" x2="${D / 2 + 50}" y2="${H + 24}" stroke="var(--muted)" stroke-width="2"/><text x="${D / 2}" y="${H + 38}" text-anchor="middle" fill="var(--muted)" font-size="11">100 mm</text>`;
  h += `</g>`;
  return h.slice(0, backAt) + back + h.slice(backAt);
}
