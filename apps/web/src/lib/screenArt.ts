/**
 * Each screen AIO's own default screen, drawn in code in the style the maker shows it in its product renders (see
 * docs/AIO_LOOKS.md): TRYX's floating rock (HOLO), "X" logo (Panorama) and starburst tunnel (Stage), Thermaltake's
 * temperature pages over a space or landscape picture, Thermalright's clocks, and Lian Li's sensor pages. These are
 * our own drawings of what each default page shows, not the makers' pictures. Readings are samples, as the preview has
 * no live sensors.
 */
import type { PumpLookId } from './pumpLookList';

type G = CanvasRenderingContext2D;

const LIME = '#c8ff00';
const font = (g: G, px: number, weight = 600) => (g.font = `${weight} ${Math.round(px)}px system-ui, sans-serif`);

/** A small repeatable random sequence, so the art is the same every time. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function text(g: G, t: string, x: number, y: number, px: number, color: string, align: CanvasTextAlign = 'center', weight = 600) {
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  font(g, px, weight);
  g.fillText(t, x, y);
}

function fill(g: G, w: number, h: number, stops: [number, string][], vertical = true) {
  const gr = vertical ? g.createLinearGradient(0, 0, 0, h) : g.createLinearGradient(0, 0, w, 0);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}

/** Night sky with stars, a soft nebula and a planet's edge. */
function space(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#05040d'],
    [1, '#120a2a'],
  ]);
  const r = rng(7);
  const neb = g.createRadialGradient(w * 0.7, h * 0.35, 0, w * 0.7, h * 0.35, Math.max(w, h) * 0.6);
  neb.addColorStop(0, 'rgba(160,60,220,0.55)');
  neb.addColorStop(0.5, 'rgba(40,90,200,0.25)');
  neb.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = neb;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`;
    const s = r() * 1.6 + 0.4;
    g.fillRect(r() * w, r() * h, s, s);
  }
  const pr = Math.min(w, h) * 0.55;
  const pl = g.createRadialGradient(w * 0.85 - pr * 0.3, h * 1.05 - pr * 0.3, pr * 0.1, w * 0.85, h * 1.05, pr);
  pl.addColorStop(0, '#5aa8ff');
  pl.addColorStop(0.7, '#1b3f8a');
  pl.addColorStop(1, '#0a1530');
  g.fillStyle = pl;
  g.beginPath();
  g.arc(w * 0.85, h * 1.05, pr, 0, Math.PI * 2);
  g.fill();
}

/** Dusk mountains: sky gradient and two layers of ridges. */
function landscape(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#2b3f7a'],
    [0.55, '#e48a5a'],
    [1, '#f4c27a'],
  ]);
  const r = rng(3);
  for (const [col, base, amp] of [
    ['#3b2f55', 0.62, 0.18],
    ['#1a1830', 0.78, 0.14],
  ] as const) {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 14) g.lineTo(x, h * (base - amp * r()));
    g.lineTo(w, h);
    g.fill();
  }
}

/** A rounded, frosted reading tile. */
function tile(g: G, x: number, y: number, w: number, h: number, label: string, value: string, accent = '#ffffff') {
  g.fillStyle = 'rgba(10,12,18,0.55)';
  g.beginPath();
  g.roundRect?.(x, y, w, h, h * 0.18);
  g.fill();
  text(g, label, x + w / 2, y + h * 0.28, h * 0.2, accent);
  text(g, value, x + w / 2, y + h * 0.66, h * 0.38, '#ffffff', 'center', 700);
}

function hexGrid(g: G, w: number, h: number, size: number, stroke: string) {
  g.strokeStyle = stroke;
  g.lineWidth = Math.max(1, size * 0.06);
  const dx = size * 1.5;
  const dy = size * Math.sqrt(3);
  for (let i = -1; i * dx < w + size; i++)
    for (let j = -1; j * dy < h + size; j++) {
      const cx = i * dx;
      const cy = j * dy + (i % 2 ? dy / 2 : 0);
      g.beginPath();
      for (let k = 0; k <= 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = cx + size * Math.cos(a);
        const py = cy + size * Math.sin(a);
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke();
    }
}

function clock(g: G, x: number, y: number, px: number, color = '#ffffff') {
  text(g, '10:07', x, y, px, color, 'center', 700);
}

// ---------- TRYX ----------

/** HOLO: a grey rock with lime highlights and small HUD labels, on black (black shows as clear in the box). */
function holoRock(g: G, w: number, h: number) {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const r = rng(11);
  const cx = w * 0.42;
  const cy = h * 0.5;
  const R = Math.min(w, h) * 0.3;
  // A lumpy outline: smooth, with a few sharp chips.
  const pts: [number, number][] = [];
  const N = 48;
  const bumps = Array.from({ length: 6 }, () => [r() * Math.PI * 2, 0.06 + r() * 0.1] as const);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    let rr = 1 + bumps.reduce((v, [p, k]) => v + k * Math.cos(a * 2 + p) + k * 0.5 * Math.cos(a * 3 - p), 0) * 0.6;
    if (r() < 0.12) rr *= 0.9;
    pts.push([cx + Math.cos(a) * R * rr * 1.2, cy + Math.sin(a) * R * rr * 0.85]);
  }
  const outline = () => {
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % N]!;
      if (!i) g.moveTo((x + nx) / 2, (y + ny) / 2);
      else g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    });
    g.closePath();
  };
  const sh = g.createRadialGradient(cx - R * 0.45, cy - R * 0.45, R * 0.05, cx, cy, R * 1.35);
  sh.addColorStop(0, '#f1f1ec');
  sh.addColorStop(0.45, '#a3a5a1');
  sh.addColorStop(1, '#1c1e1e');
  g.fillStyle = sh;
  outline();
  g.fill();
  // Surface: speckles, pits and darker facets, kept inside the outline.
  g.save();
  outline();
  g.clip();
  for (let i = 0; i < 900; i++) {
    const x = cx + (r() - 0.5) * R * 2.6;
    const y = cy + (r() - 0.5) * R * 2;
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(20,20,20,${0.15 + r() * 0.25})` : `rgba(255,255,250,${0.1 + r() * 0.2})`;
    g.fillRect(x, y, 1 + r() * R * 0.03, 1 + r() * R * 0.03);
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(10,10,10,${0.12 + r() * 0.15})`;
    g.beginPath();
    const x = cx + (r() - 0.3) * R;
    const y = cy + (r() - 0.3) * R * 0.8;
    g.moveTo(x, y);
    g.lineTo(x + R * (0.2 + r() * 0.3), y + R * (r() - 0.2) * 0.3);
    g.lineTo(x + R * (r() * 0.3), y + R * (0.2 + r() * 0.3));
    g.closePath();
    g.fill();
  }
  g.restore();
  // Lime shards and glints along the right side.
  g.fillStyle = LIME;
  g.shadowColor = LIME;
  g.shadowBlur = R * 0.12;
  for (const [ox, oy, s] of [
    [0.75, -0.2, 0.22],
    [0.95, 0.35, 0.3],
    [0.55, 0.65, 0.16],
  ] as const) {
    const x = cx + ox * R;
    const y = cy + oy * R;
    g.beginPath();
    g.moveTo(x, y - s * R);
    g.lineTo(x + s * R * 0.35, y);
    g.lineTo(x, y + s * R * 0.9);
    g.lineTo(x - s * R * 0.25, y);
    g.closePath();
    g.fill();
  }
  g.shadowBlur = 0;
  // HUD: a dashed vertical scale and labelled leader lines.
  g.strokeStyle = 'rgba(230,240,220,0.7)';
  g.lineWidth = 1;
  g.setLineDash?.([3, 3]);
  g.beginPath();
  g.moveTo(w * 0.78, h * 0.15);
  g.lineTo(w * 0.78, h * 0.85);
  g.stroke();
  g.setLineDash?.([]);
  const lab = (x: number, y: number, tx: number, ty: number, t: string) => {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(tx, ty);
    g.stroke();
    text(g, t, tx + 3, ty, h * 0.035, 'rgba(230,240,220,0.85)', 'left');
  };
  lab(cx - R * 0.6, cy - R * 0.5, w * 0.1, h * 0.2, 'SURFACE FEATURE A1');
  lab(cx + R * 0.8, cy - R * 0.3, w * 0.8, h * 0.3, 'SURFACE FEATURE B3');
  lab(cx + R * 0.5, cy + R * 0.6, w * 0.8, h * 0.72, 'TARGET ACQUIRED');
}

/** Panorama: the TRYX "X" drawn across the corner on pale teal glass. `cx` is where the corner falls. */
function panoramaX(g: G, w: number, h: number, cx = 0.5) {
  fill(g, w, h, [
    [0, '#d9f2ef'],
    [0.5, '#9fd8d3'],
    [1, '#6fbcb7'],
  ]);
  const x = w * cx;
  const y = h / 2;
  const s = h * 0.36;
  const t = s * 0.34;
  const bar = (a: number, dark: string, light: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const gr = g.createLinearGradient(0, -t, 0, t);
    gr.addColorStop(0, light);
    gr.addColorStop(1, dark);
    g.fillStyle = gr;
    g.fillRect(-s * 1.3, -t / 2, s * 2.6, t);
    // A thick side face below, so the bar looks solid.
    g.fillStyle = 'rgba(20,40,40,0.45)';
    g.fillRect(-s * 1.3, t / 2, s * 2.6, t * 0.35);
    g.restore();
  };
  bar(Math.PI / 4, '#2b3434', '#5b6666');
  bar(-Math.PI / 4, '#1c2424', '#4a5555');
  g.strokeStyle = LIME;
  g.lineWidth = Math.max(1.5, h * 0.008);
  g.strokeRect(x - s * 0.08, y - s * 0.08, s * 0.16, s * 0.16);
}

/** Stage: a yellow-green zig-zag starburst tunnel on black, centred across both panels. */
function stageTunnel(g: G, w: number, h: number) {
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const n = 18;
  for (let k = 12; k >= 1; k--) {
    const R = (k / 12) * Math.max(w, h) * 0.62;
    g.beginPath();
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + k * 0.12;
      const rr = i % 2 ? R : R * 0.78;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr * 0.75;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = k % 2 ? (k % 4 === 1 ? LIME : '#f2ff4d') : '#050505';
    g.fill();
  }
}

// ---------- Thermaltake ----------

function ttTemp(g: G, w: number, h: number) {
  space(g, w, h);
  const m = Math.min(w, h);
  text(g, 'CPU', w * 0.3, h * 0.3, m * 0.09, '#9fe8ff');
  text(g, '53°C', w * 0.3, h * 0.45, m * 0.22, '#ffffff', 'center', 700);
}

function ttTiles(g: G, w: number, h: number) {
  landscape(g, w, h);
  const m = Math.min(w, h);
  tile(g, w * 0.08, h * 0.1, w * 0.4, m * 0.3, 'CPU', '53°C', '#ffd27a');
  tile(g, w * 0.52, h * 0.1, w * 0.4, m * 0.3, 'GPU', '28°C', '#9fe8ff');
}

/** MAGCurve, painted upright: the big reading on the front part, the picture running up over the top. */
function magcurve(g: G, w: number, h: number) {
  space(g, w, h);
  text(g, 'CPU', w / 2, h * 0.6, w * 0.1, '#9fe8ff');
  text(g, '53°C', w / 2, h * 0.72, w * 0.3, '#ffffff', 'center', 700);
}

// ---------- Thermalright ----------

function warframe(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#101722'],
    [1, '#05070b'],
  ]);
  const m = Math.min(w, h);
  g.globalAlpha = 0.12;
  for (let y = m * 0.12; y < h; y += m * 0.22) for (let x = (y / (m * 0.22)) % 2 ? 0 : m * 0.15; x < w; x += m * 0.3) text(g, 'FW', x, y, m * 0.14, '#9fb3c8', 'center', 800);
  g.globalAlpha = 1;
  text(g, 'FROZEN', w / 2, h * 0.42, m * 0.2, '#ffffff', 'center', 800);
  text(g, 'WARFRAME', w / 2, h * 0.62, m * 0.15, '#cfe6ff', 'center', 800);
}

function warframePro(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#1d6fd6'],
    [1, '#0a2a66'],
  ]);
  const m = Math.min(w, h);
  text(g, '2026/12/18', w / 2, h * 0.14, m * 0.07, '#d9ecff');
  clock(g, w / 2, h * 0.36, m * 0.24);
  tile(g, w * 0.08, h * 0.58, w * 0.4, m * 0.3, 'CPU', '45°', '#9fe8ff');
  tile(g, w * 0.52, h * 0.58, w * 0.4, m * 0.3, 'GPU', '52°', '#ffd27a');
}

function grandVision(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#0b0d14'],
    [1, '#05060a'],
  ]);
  const m = Math.min(w, h);
  hexGrid(g, w, h, m * 0.07, 'rgba(90,110,140,0.28)');
  for (const [c, y, a] of [
    ['rgba(0,220,255,0.55)', 0.25, -0.35],
    ['rgba(255,60,170,0.5)', 0.72, -0.3],
  ] as const) {
    g.save();
    g.translate(w / 2, h * y);
    g.rotate(a);
    const gr = g.createLinearGradient(-w, 0, w, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.5, c);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(-w, -m * 0.025, w * 2, m * 0.05);
    g.restore();
  }
  clock(g, w / 2, h / 2, m * 0.28);
}

function hyperVision(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#0c111c'],
    [1, '#04060a'],
  ]);
  const m = Math.min(w, h);
  g.strokeStyle = '#38d6ff';
  g.lineWidth = m * 0.025;
  g.shadowColor = '#38d6ff';
  g.shadowBlur = m * 0.04;
  g.beginPath();
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const px = w / 2 + Math.cos(a) * m * 0.4;
    const py = h / 2 + Math.sin(a) * m * 0.4;
    if (k) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.stroke();
  g.shadowBlur = 0;
  clock(g, w / 2, h * 0.47, m * 0.22);
  text(g, 'CPU 45°C', w / 2, h * 0.66, m * 0.07, '#9fe8ff');
}

/** Trofeo: clock and temperature on the left, the Earth on the right. */
function trofeo(g: G, w: number, h: number) {
  space(g, w, h);
  const R = h * 0.62;
  const ex = w * 0.78;
  const ey = h * 0.55;
  const sea = g.createRadialGradient(ex - R * 0.4, ey - R * 0.4, R * 0.1, ex, ey, R);
  sea.addColorStop(0, '#4fa3ff');
  sea.addColorStop(0.8, '#123c8c');
  sea.addColorStop(1, '#06163a');
  g.fillStyle = sea;
  g.beginPath();
  g.arc(ex, ey, R, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.clip();
  const r = rng(5);
  g.fillStyle = '#3f8f4a';
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.ellipse(ex + (r() - 0.5) * R * 1.4, ey + (r() - 0.5) * R * 1.4, R * (0.15 + r() * 0.25), R * (0.1 + r() * 0.15), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  clock(g, w * 0.24, h * 0.4, h * 0.34);
  text(g, '27°C', w * 0.24, h * 0.72, h * 0.16, '#9fe8ff');
}

/** Wonder Vision: a gold cube drawn so it seems to sit inside the block, at the corner. */
function wonderCube(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#14110a'],
    [1, '#050403'],
  ]);
  const cx = w / 2;
  const cy = h / 2;
  const s = h * 0.32;
  const face = (pts: [number, number][], c: string) => {
    g.fillStyle = c;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * s, cy + y * s) : g.moveTo(cx + x * s, cy + y * s)));
    g.closePath();
    g.fill();
  };
  face(
    [
      [0, -1],
      [0.87, -0.5],
      [0, 0],
      [-0.87, -0.5],
    ],
    '#f6d47a',
  );
  face(
    [
      [-0.87, -0.5],
      [0, 0],
      [0, 1],
      [-0.87, 0.5],
    ],
    '#c8952f',
  );
  face(
    [
      [0.87, -0.5],
      [0.87, 0.5],
      [0, 1],
      [0, 0],
    ],
    '#8f6418',
  );
  text(g, '45°C', w * 0.1, h * 0.85, h * 0.1, '#f6d47a', 'left');
}

function coreMatrix(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#161616'],
    [1, '#060606'],
  ]);
  const m = Math.min(w, h);
  text(g, 'CPU', w * 0.08, h * 0.25, m * 0.14, '#d9b45a', 'left');
  text(g, '45°C', w * 0.08, h * 0.52, m * 0.3, '#ffffff', 'left', 700);
  g.fillStyle = '#2a2a2a';
  g.fillRect(w * 0.08, h * 0.76, w * 0.84, m * 0.06);
  g.fillStyle = '#d9b45a';
  g.fillRect(w * 0.08, h * 0.76, w * 0.84 * 0.45, m * 0.06);
}

// ---------- Lian Li ----------

function galahad(g: G, w: number, h: number) {
  const m = Math.min(w, h);
  const cg = g.createConicGradient?.(0, w / 2, h / 2);
  if (cg) {
    ['#ff3d7f', '#ffb13d', '#e9ff3d', '#3dffb0', '#3db4ff', '#9a3dff', '#ff3d7f'].forEach((c, i, a) => cg.addColorStop(i / (a.length - 1), c));
    g.fillStyle = cg;
  } else g.fillStyle = '#6a3dff';
  g.fillRect(0, 0, w, h);
  const dim = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, m * 0.6);
  dim.addColorStop(0, 'rgba(0,0,0,0.75)');
  dim.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = dim;
  g.fillRect(0, 0, w, h);
  text(g, 'CPU', w / 2, h * 0.36, m * 0.1, '#ffffff');
  text(g, '58°C', w / 2, h * 0.54, m * 0.26, '#ffffff', 'center', 700);
}

function hs2c(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#0d1020'],
    [1, '#04050a'],
  ]);
  const m = Math.min(w, h);
  text(g, 'CPU', w / 2, h * 0.28, m * 0.1, '#8fd3ff');
  text(g, '23°', w / 2, h * 0.45, m * 0.26, '#ffffff', 'center', 700);
  text(g, 'PUMP', w / 2, h * 0.64, m * 0.08, '#8fd3ff');
  text(g, '2000', w / 2, h * 0.76, m * 0.12, '#ffffff');
}

function hs2s(g: G, w: number, h: number) {
  fill(g, w, h, [
    [0, '#16113a'],
    [1, '#05040f'],
  ]);
  const m = Math.min(w, h);
  text(g, 'WATER', w / 2, h * 0.2, m * 0.08, '#b7a8ff');
  text(g, '24°C', w / 2, h * 0.36, m * 0.2, '#ffffff', 'center', 700);
  text(g, 'PUMP', w / 2, h * 0.6, m * 0.08, '#b7a8ff');
  text(g, '2000 RPM', w / 2, h * 0.74, m * 0.13, '#ffffff', 'center', 700);
}

/** OLED Curved: flowing purple and cyan artwork with three reading tiles along the bottom. */
function hs2oled(g: G, w: number, h: number) {
  fill(
    g,
    w,
    h,
    [
      [0, '#1b0a3a'],
      [0.5, '#3a0f6a'],
      [1, '#0a2a4a'],
    ],
    false,
  );
  for (let i = 0; i < 5; i++) {
    g.strokeStyle = i % 2 ? 'rgba(0,230,255,0.55)' : 'rgba(200,90,255,0.55)';
    g.lineWidth = h * (0.03 + i * 0.01);
    g.beginPath();
    for (let x = 0; x <= w; x += w / 40) {
      const y = h * (0.35 + i * 0.06) + Math.sin(x / w * Math.PI * 3 + i) * h * 0.12;
      if (x) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
  const th = h * 0.24;
  tile(g, w * 0.08, h * 0.7, w * 0.24, th, 'CPU', '45°', '#8fe6ff');
  tile(g, w * 0.38, h * 0.7, w * 0.24, th, 'GPU', '52°', '#d7a8ff');
  tile(g, w * 0.68, h * 0.7, w * 0.24, th, 'WATER', '31°', '#8fe6ff');
}

const ART: Record<PumpLookId, (g: G, w: number, h: number) => void> = {
  holo: holoRock,
  panorama: (g, w, h) => panoramaX(g, w, h, 0.5),
  'panorama-se': (g, w, h) => panoramaX(g, w, h, 0.5),
  stage: stageTunnel,
  magfloe: ttTemp,
  magcurve,
  'th-v3': ttTiles,
  'lb-ultra': ttTiles,
  warframe,
  'warframe-pro': warframePro,
  'grand-vision': grandVision,
  'hyper-vision': hyperVision,
  trofeo,
  'wonder-vision': wonderCube,
  'core-matrix': coreMatrix,
  'galahad-lcd': galahad,
  'hs2-lcd-c': hs2c,
  'hs2-lcd-s': hs2s,
  'hs2-oled': hs2oled,
};

/** Paint the cooler's own default screen onto a w × h canvas context. */
export function paintStock(g: G, w: number, h: number, look: PumpLookId) {
  g.save();
  ART[look](g, w, h);
  g.restore();
}

/** What each default screen shows, in words for an image model. */
export const STOCK_WORDS: Record<PumpLookId, string> = {
  holo: 'a floating grey rock with lime green highlights and small sci-fi labels',
  panorama: 'a large dark 3D "X" logo on a pale teal background, drawn across the curved corner',
  'panorama-se': 'a large dark 3D "X" logo on a pale teal background',
  stage: 'a yellow-green zig-zag starburst tunnel on black, continued across both screens',
  magfloe: 'the CPU temperature "53°C" over a space picture',
  magcurve: 'the CPU temperature "53°C" in big white digits beside a space picture',
  'th-v3': 'two tiles, CPU 53°C and GPU 28°C, over a mountain landscape',
  'lb-ultra': 'two tiles, CPU 53°C and GPU 28°C, over a mountain landscape',
  warframe: 'the words "FROZEN WARFRAME" in white over a dark FW pattern',
  'warframe-pro': 'the date, a clock and CPU and GPU temperatures on blue',
  'grand-vision': 'a clock reading 10:07 over a dark hexagon pattern with cyan and pink streaks',
  'hyper-vision': 'a clock inside a glowing cyan hexagon',
  trofeo: 'a clock and "27°C" on the left and the Earth on the right',
  'wonder-vision': 'a gold 3D cube that seems to sit inside the block',
  'core-matrix': 'the CPU temperature in white with a gold bar',
  'galahad-lcd': 'the CPU temperature "58°C" over a colour swirl',
  'hs2-lcd-c': 'the CPU temperature and pump speed',
  'hs2-lcd-s': 'the water temperature 24°C and pump speed 2000 RPM',
  'hs2-oled': 'flowing purple and cyan artwork with three small temperature tiles along the bottom',
};
