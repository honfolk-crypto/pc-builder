import {
  BOARD_SIZE,
  SLOT1_MM,
  SLOT_PITCH_MM,
  FAN_COLORS,
  gpuLimit,
  radiatorRect,
  slotRect,
  type CaseSpecs,
  type CoolSpecs,
  type FanSlot,
  type FanState,
  type GpuSpecs,
  type MoboSpecs,
  type Part,
  type PsuSpecs,
  type RamSpecs,
  type StorSpecs,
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
  radPos: string | null;
  fans: FanState;
  selected: string | null;
  spin: boolean;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function edgeFan(z: Zone, dir: 'in' | 'out', g: { x: number; y: number; w: number; h: number }, f: FanSlot): string {
  const fc = FAN_COLORS[f.color];
  const v = z.ax === 'v';
  let s = `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="3" fill="${fc}" stroke="#000a" stroke-width="1.5"/>`;
  for (let k = 1; k < 5; k++) {
    const p = k / 5;
    s += v
      ? `<line x1="${g.x + 4}" y1="${g.y + g.h * p + 4}" x2="${g.x + g.w - 4}" y2="${g.y + g.h * p - 4}" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>`
      : `<line x1="${g.x + g.w * p + 4}" y1="${g.y + 4}" x2="${g.x + g.w * p - 4}" y2="${g.y + g.h - 4}" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>`;
  }
  if (f.rgb !== 'none') {
    s += `<g class="${f.rgb === 'rainbow' ? 'rainbow' : ''}" style="filter:drop-shadow(0 0 5px ${f.glow})"><rect x="${g.x + 2}" y="${g.y + 2}" width="${g.w - 4}" height="${g.h - 4}" rx="2" fill="none" stroke="${f.rgb === 'rainbow' ? '#ff2d95' : f.glow}" stroke-width="2.5"/></g>`;
  }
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
  s += `<g stroke="var(--accent)" fill="var(--accent)" stroke-width="2.5" opacity=".85"><line x1="${st[0]}" y1="${st[1]}" x2="${en[0]}" y2="${en[1]}"/><polygon stroke="none" points="${en[0]},${en[1]} ${en[0]! - dx * 7 - dy * 4},${en[1]! - dy * 7 + dx * 4} ${en[0]! - dx * 7 + dy * 4},${en[1]! - dy * 7 - dx * 4}"/></g>`;
  return s;
}

function faceFan(g: { x: number; y: number; w: number; h: number }, f: FanSlot, spin: boolean): string {
  const k = g.w / 120;
  const fc = FAN_COLORS[f.color];
  const rg = f.rgb === 'none' ? '#555b68' : f.glow;
  let blades = '';
  for (let i = 0; i < 9; i++) {
    blades += `<path d="M0,-12 C14,-26 30,-44 14,-50 C0,-52 -8,-30 0,-12" transform="rotate(${i * 40})" fill="${fc}" stroke="#0006" stroke-width="1"/>`;
  }
  return `<g transform="translate(${g.x + g.w / 2},${g.y + g.h / 2}) scale(${k})"><rect x="-60" y="-60" width="120" height="120" rx="10" fill="${fc}" stroke="#0007" stroke-width="2"/><circle r="53" fill="#0b0d12"/>
<g class="${f.rgb === 'rainbow' ? 'rainbow' : ''}" style="${f.rgb === 'none' ? '' : 'filter:drop-shadow(0 0 7px ' + f.glow + ')'}"><circle r="53" fill="none" stroke="${f.rgb === 'rainbow' ? '#ff2d95' : rg}" stroke-width="5"/></g>
<g class="blades" style="${spin ? '' : 'animation:none'}">${blades}</g><circle r="14" fill="${fc}" stroke="#0008" stroke-width="2"/></g>`;
}

const EMPTY = `<rect x="70" y="70" width="440" height="440" rx="18" fill="none" stroke="var(--muted)" stroke-width="2" stroke-dasharray="8 6"/><text x="290" y="296" text-anchor="middle" fill="var(--muted)" font-size="18" font-family="system-ui,sans-serif">Choose a case to start</text>`;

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
  const lim = gpuLimit(cp, L, rp);
  const itx = C.lay === 'itx';
  let h = `<g transform="translate(${tx},${ty})${k < 1 ? ` scale(${k.toFixed(4)})` : ''}" font-family="system-ui,sans-serif">`;
  h += `<rect x="-4" y="-4" width="${D + 8}" height="${H + 8}" rx="16" fill="var(--shell)"/><rect x="4" y="4" width="${D - 8}" height="${H - 8}" rx="10" fill="var(--glass)"/>`;

  // PSU bay and PSU
  const bl = C.psu.len;
  const bx = itx ? D - 9 - bl : 9;
  const pH = W && W.specs.ff === 'ATX' ? 86 : 64;
  if (C.lay === 'std') h += `<rect x="4" y="${H - 96}" width="${D - 60}" height="92" fill="var(--shroud)" stroke="#0007"/>`;
  h += `<rect x="${bx}" y="${H - 95}" width="${bl}" height="86" rx="4" fill="none" stroke="#8a93a6" stroke-dasharray="5 4" opacity=".7"/>`;
  if (W) {
    const px = itx ? D - 9 - W.specs.len : 9;
    h += `<rect x="${px}" y="${H - 9 - pH}" width="${W.specs.len}" height="${pH}" rx="4" fill="#3a4258" opacity=".9" stroke="#0008"/><text x="${px + 8}" y="${H - 9 - pH + 16}" fill="#cfd5e3" font-size="11">PSU ${W.specs.w} W</text>`;
  }

  // Motherboard, memory, storage, CPU
  let gy = C.bd.y + (itx ? 100 : 92);
  const gx = C.bd.x - 4;
  let b: { x: number; y: number; w: number; h: number } | null = null;
  let sx = 0;
  let sy = 0;
  if (M) {
    const [bw, bh] = BOARD_SIZE[M.specs.ff];
    b = { x: C.bd.x, y: C.bd.y + (itx ? 0 : M.specs.ff === 'ITX' ? 40 : 0), w: bw, h: bh };
    sx = b.x + b.w * 0.4;
    sy = b.y + Math.min(62, b.h * 0.3);
    h += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="5" fill="var(--board)" stroke="#2c3346"/><rect x="${b.x + 6}" y="${b.y + 8}" width="52" height="${Math.min(100, b.h * 0.4)}" rx="3" fill="#232a3c"/>`;
    if (R) {
      for (let i = 0; i < R.specs.k; i++) {
        const x = b.x + b.w * 0.62 + i * 11;
        h += `<rect x="${x}" y="${b.y + 14}" width="8" height="${Math.min(80, b.h * 0.4)}" rx="2" fill="${R.specs.c}" stroke="#0006"/>`;
        if (R.specs.rgb) h += `<rect class="rgbr" x="${x + 2}" y="${b.y + 16}" width="4" height="${Math.min(80, b.h * 0.4) - 4}" fill="#ff2d95"/>`;
      }
    }
    if (ST && ST.specs.m) h += `<rect x="${b.x + 12}" y="${b.y + b.h * 0.45}" width="62" height="14" rx="2" fill="#3b4663" stroke="#788"/>`;
    if (U) h += `<rect x="${sx - 14}" y="${sy - 14}" width="28" height="28" rx="3" fill="#7d8597"/>`;
    // The card plugs into the board's first x16 slot. Its backplate sits just above the slot line and the cooler hangs below.
    if (!itx) {
      const slotY = b.y + SLOT1_MM + ((M.specs.pcie ?? 1) - 1) * SLOT_PITCH_MM;
      gy = Math.round(slotY - 6);
      h += `<rect x="${b.x + 50}" y="${slotY - 3}" width="${Math.min(90, b.w * 0.37)}" height="6" rx="1" fill="#0b0d12" stroke="#4a5166"/>`;
    }
  }

  // Radiator
  let rr: { x: number; y: number; w: number; h: number } | null = null;
  let rz: Zone | null = null;
  if (L && L.type === 'AIO' && L.specs.r && rp && s.fans[rp]) {
    rz = C.zones.find((q) => q.id === rp) ?? null;
    if (rz) {
      rr = radiatorRect(rz, L.specs.r, s.fans[rp]!.size);
      h += `<rect x="${rr.x}" y="${rr.y}" width="${rr.w}" height="${rr.h}" rx="4" fill="#262b38" stroke="#0009"/>`;
      const long = rr.w > rr.h;
      for (let k = 1; k < 6; k++) {
        h += long
          ? `<line x1="${rr.x + (rr.w * k) / 6}" y1="${rr.y + 3}" x2="${rr.x + (rr.w * k) / 6}" y2="${rr.y + rr.h - 3}" stroke="#5b6478" opacity=".5"/>`
          : `<line x1="${rr.x + 3}" y1="${rr.y + (rr.h * k) / 6}" x2="${rr.x + rr.w - 3}" y2="${rr.y + (rr.h * k) / 6}" stroke="#5b6478" opacity=".5"/>`;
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
    } else {
      const top = sy - 62;
      const ht = 125;
      h += `<rect x="${sx - 38}" y="${top}" width="50" height="${ht}" rx="3" fill="#5b6478" stroke="#0007"/>`;
      for (let y = top + 6; y < top + ht - 3; y += 6) h += `<line x1="${sx - 36}" y1="${y}" x2="${sx + 10}" y2="${y}" stroke="#8a93a6" opacity=".55"/>`;
      h += `<rect x="${sx + 13}" y="${top + 2}" width="25" height="${ht - 4}" rx="4" fill="#1d2130" stroke="#9aa"/>`;
      h += `<rect x="${sx + 21}" y="${sy - 22}" width="9" height="44" rx="3" fill="#3a4050"/>`;
    }
  }

  // GPU, seen edge-on as it sits in the case: a long, flat shroud with a backplate on top and fins below.
  // Makers don't all publish thickness, so it is drawn at a typical size: about 2.5 slots, or 3 slots for long cards.
  const gt = G && G.specs.l >= 300 ? 60 : 50;
  if (G) {
    const over = G.specs.l > lim;
    const L2 = G.specs.l;
    const op = itx ? 0.55 : 1;
    h += `<g opacity="${op}">`;
    h += `<rect x="${gx}" y="${gy}" width="${L2}" height="5" rx="2" fill="#2b303c"/>`;
    h += `<rect x="${gx}" y="${gy + 5}" width="${L2}" height="${gt - 5}" rx="6" fill="${G.specs.c}" stroke="${over ? '#ef4444' : '#778'}" stroke-width="${over ? 3 : 1.5}" ${itx ? 'stroke-dasharray="6 4"' : ''}/>`;
    for (let x = gx + 14; x < gx + L2 - 10; x += 9) h += `<line x1="${x}" y1="${gy + gt - 16}" x2="${x}" y2="${gy + gt - 4}" stroke="#0007"/>`;
    h += `<rect class="rgbr" x="${gx + L2 * 0.55}" y="${gy + 12}" width="${L2 * 0.38}" height="4" rx="2" fill="#ff2d95"/>`;
    h += `</g>`;
    h += `<text x="${gx + 8}" y="${gy + 22}" fill="#aab" font-size="11">GPU ${L2} mm${itx ? ' (separate compartment)' : ''}</text>`;
  }
  h += `<g stroke="#f59e0b" fill="#f59e0b"><line x1="${gx + lim}" y1="${gy - 12}" x2="${gx + lim}" y2="${gy + gt + 12}" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${gx + lim - 4}" y="${gy - 16}" text-anchor="end" font-size="11" stroke="none">GPU limit ${lim} mm</text></g>`;

  // AIO pump block and hoses
  if (b && L && L.type === 'AIO') {
    if (rr) {
      const px = Math.max(rr.x, Math.min(rr.x + rr.w, sx));
      const py = Math.max(rr.y, Math.min(rr.y + rr.h, sy));
      h += `<path d="M${sx - 6},${sy} Q${(sx + px) / 2},${sy - 50} ${px},${py}" fill="none" stroke="#111" stroke-width="7"/><path d="M${sx + 6},${sy + 4} Q${(sx + px) / 2 + 10},${sy - 40} ${px + 8},${py + 8}" fill="none" stroke="#111" stroke-width="7"/>`;
    }
    h += `<circle cx="${sx}" cy="${sy}" r="26" fill="#20242f" stroke="#9aa" stroke-width="2"/><circle class="rgbr" cx="${sx}" cy="${sy}" r="14" fill="#ff2d95" opacity=".85"/>`;
  }

  // Fans (clickable slots)
  for (const z of C.zones) {
    const zs = s.fans[z.id];
    if (!zs) continue;
    zs.slots.forEach((f, i) => {
      const g = slotRect(z, zs.size, i);
      const id = `${z.id}:${i}`;
      const face = z.ax[0] === 'f';
      h += `<g class="slot" data-id="${id}" role="button" aria-label="${esc(z.label)} fan ${i + 1}, ${f.on ? 'installed' : 'empty'}">`;
      h += f.on ? (face ? faceFan(g, f, s.spin) : edgeFan(z, zs.dir, g, f)) : `<rect class="ring" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="${face ? 10 : 3}"/>`;
      if (s.selected === id) h += `<rect x="${g.x - 3}" y="${g.y - 3}" width="${g.w + 6}" height="${g.h + 6}" rx="${face ? 12 : 5}" fill="none" stroke="var(--accent)" stroke-width="3"/>`;
      h += `<rect class="hit" x="${g.x - 4}" y="${g.y - 4}" width="${g.w + 8}" height="${g.h + 8}"/></g>`;
    });
  }
  if (rz && rr && L?.specs.r) {
    const face = rz.ax[0] === 'f';
    const rot = !face && rr.w < rr.h ? `transform="rotate(-90 ${rr.x + rr.w / 2} ${rr.y + rr.h / 2})"` : '';
    h += `<text x="${rr.x + rr.w / 2}" y="${face ? rr.y - 8 : rr.y + rr.h / 2 + 4}" text-anchor="middle" fill="#cfd5e3" font-size="11" ${rot}>${L.specs.r} mm radiator</text>`;
  }
  h += `<text x="${bx + 6}" y="${H - 100}" fill="#8a93a6" font-size="11">PSU bay · max ${bl} mm</text>`;
  h += `<text x="0" y="${H + 30}" fill="var(--muted)" font-size="12">◀ REAR</text><text x="${D}" y="${H + 30}" text-anchor="end" fill="var(--muted)" font-size="12">FRONT ▶</text><line x1="${D / 2 - 50}" y1="${H + 24}" x2="${D / 2 + 50}" y2="${H + 24}" stroke="var(--muted)" stroke-width="2"/><text x="${D / 2}" y="${H + 38}" text-anchor="middle" fill="var(--muted)" font-size="11">100 mm</text>`;
  h += `</g>`;
  return h;
}
