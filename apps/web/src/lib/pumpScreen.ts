import { DEFAULT_LCD, type LcdChoice, type PumpScreen } from '@pcbuilder/shared';
import type { PumpLookId } from './pumpLookList';
import { paintStock } from './screenArt';

/**
 * Draws what an AIO pump screen shows, for the 3D model (as a canvas texture) and the flat plan (as SVG). The
 * temperature is a sample reading: the preview has no live sensor, it shows what the default screen looks like.
 */
export const SAMPLE_TEMP = 42;

/** Pixel size of the canvas for a screen, keeping its shape (round and square screens are square). */
export function canvasSize(l: PumpScreen): [number, number] {
  const [a, b] = l.px;
  // Big panels (curved and wide screens over 5") get more pixels so the text stays sharp across them.
  const k = (l.in > 5 ? 720 : 320) / Math.max(a, b);
  return [Math.round(a * k), Math.round(b * k)];
}

/** Paint the screen onto a canvas. `img` is the user's picture once it has loaded. */
export function paintScreen(cv: HTMLCanvasElement, l: PumpScreen, choice: LcdChoice | null | undefined, img?: HTMLImageElement | null, look?: PumpLookId | null) {
  // Coolers drawn in their own look show their maker's default screen until the user picks something else.
  const c = choice ?? (look ? { ...DEFAULT_LCD, show: 'stock' as const } : DEFAULT_LCD);
  const [w, h] = canvasSize(l);
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#020305';
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  const m = Math.min(w, h);
  if (c.show === 'image' && img && img.complete && img.naturalWidth) {
    // Fill the screen, cropping the picture's longer side.
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * k;
    const ih = img.naturalHeight * k;
    g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
    return;
  }
  if (c.show === 'stock' && look) {
    paintStock(g, w, h, look);
    return;
  }
  if (c.show === 'temp' || c.show === 'stock') {
    const wide = l.sh === 'rect' && w > h;
    // A portrait panel (the MAGCurve's, painted upright: its lower part faces the glass and the top wraps over the
    // block) stacks the two readings instead, the gauge on the front.
    const tall = l.sh === 'rect' && h > w;
    const r = m * (wide ? 0.36 : 0.4);
    const gx = wide ? w * 0.3 : cx;
    const gy = tall ? h * 0.7 : cy;
    // Track and filled arc, open at the bottom like NZXT and Lian Li gauges.
    const a0 = Math.PI * 0.75;
    const a1 = Math.PI * 2.25;
    g.lineCap = 'round';
    g.lineWidth = m * 0.07;
    g.strokeStyle = '#1e232d';
    g.beginPath();
    g.arc(gx, gy, r, a0, a1);
    g.stroke();
    g.strokeStyle = c.color;
    g.shadowColor = c.color;
    g.shadowBlur = m * 0.05;
    g.beginPath();
    g.arc(gx, gy, r, a0, a0 + (a1 - a0) * (SAMPLE_TEMP / 100));
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = '#f8fafc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.round(m * 0.26)}px system-ui, sans-serif`;
    g.fillText(`${SAMPLE_TEMP}°`, gx, gy + m * 0.02);
    g.fillStyle = c.color;
    g.font = `600 ${Math.round(m * 0.08)}px system-ui, sans-serif`;
    g.fillText('CPU', gx, gy - r * 0.55);
    if (wide) {
      // Wide screens show a second reading beside the gauge, as the Frozen Warframe's default page does.
      g.textAlign = 'left';
      g.fillStyle = '#94a3b8';
      g.font = `600 ${Math.round(m * 0.09)}px system-ui, sans-serif`;
      g.fillText('GPU', w * 0.6, cy - m * 0.17);
      g.fillStyle = '#f8fafc';
      g.font = `600 ${Math.round(m * 0.2)}px system-ui, sans-serif`;
      g.fillText('48°', w * 0.6, cy + m * 0.06);
    }
    if (tall) {
      g.textAlign = 'center';
      g.fillStyle = '#94a3b8';
      g.font = `600 ${Math.round(m * 0.09)}px system-ui, sans-serif`;
      g.fillText('GPU', cx, h * 0.16);
      g.fillStyle = '#f8fafc';
      g.font = `600 ${Math.round(m * 0.2)}px system-ui, sans-serif`;
      g.fillText('48°', cx, h * 0.27);
    }
    return;
  }
  if (c.show === 'text' && c.text) {
    g.fillStyle = c.color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = m * 0.3;
    g.font = `700 ${size}px system-ui, sans-serif`;
    const max = (l.sh === 'round' ? 0.78 : 0.88) * w;
    const tw = g.measureText(c.text).width;
    if (tw > max) size *= max / tw;
    g.font = `700 ${Math.round(size)}px system-ui, sans-serif`;
    g.shadowColor = c.color;
    g.shadowBlur = m * 0.04;
    g.fillText(c.text, cx, cy);
    return;
  }
  // Off: dark glass with a faint reflection.
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1a1f29');
  grad.addColorStop(0.45, '#05070a');
  grad.addColorStop(1, '#0b0e13');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}

const stockCache = new Map<string, string>();
/** The cooler's default screen as a small PNG for the flat plan (browser only; null where there is no canvas). */
function stockUrl(l: PumpScreen, look: PumpLookId): string | null {
  const key = `${look}:${l.px.join('x')}`;
  const have = stockCache.get(key);
  if (have) return have;
  if (typeof document === 'undefined') return null;
  try {
    const cv = document.createElement('canvas');
    paintScreen(cv, l, { show: 'stock', color: DEFAULT_LCD.color }, null, look);
    const url = cv.toDataURL('image/png');
    if (!url.startsWith('data:image/png')) return null;
    stockCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** The screen as SVG, centred on (x, y), w × h mm. */
export function screenSvg(x: number, y: number, w: number, h: number, l: PumpScreen, choice: LcdChoice | null | undefined, look?: PumpLookId | null): string {
  const c = choice ?? (look ? { ...DEFAULT_LCD, show: 'stock' as const } : DEFAULT_LCD);
  const round = l.sh === 'round';
  const shape = round ? `<circle cx="${x}" cy="${y}" r="${w / 2}"` : `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="2"`;
  let s = `<clipPath id="lcdclip">${shape}/></clipPath>${shape} fill="#020305" stroke="#3a4150" stroke-width="1"/>`;
  const m = Math.min(w, h);
  const stock = c.show === 'stock' && look ? stockUrl(l, look) : null;
  if (stock) {
    s += `<image href="${stock}" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#lcdclip)"/>`;
  } else if (c.show === 'image' && c.image) {
    s += `<image href="${esc(c.image)}" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#lcdclip)"/>`;
  } else if (c.show === 'temp' || c.show === 'stock') {
    const wide = l.sh === 'rect';
    const r = m * (wide ? 0.36 : 0.4);
    const gx = wide ? x - w * 0.2 : x;
    const len = 2 * Math.PI * r;
    const arc = len * 0.75;
    const fill = arc * (SAMPLE_TEMP / 100);
    const common = `cx="${gx}" cy="${y}" r="${r}" fill="none" stroke-width="${m * 0.07}" stroke-linecap="round" transform="rotate(135 ${gx} ${y})"`;
    s += `<circle ${common} stroke="#1e232d" stroke-dasharray="${arc} ${len}"/>`;
    s += `<circle ${common} stroke="${c.color}" stroke-dasharray="${fill} ${len}"/>`;
    s += `<text x="${gx}" y="${y + m * 0.1}" text-anchor="middle" fill="#f8fafc" font-size="${m * 0.26}" font-weight="600">${SAMPLE_TEMP}°</text>`;
    s += `<text x="${gx}" y="${y - r * 0.5}" text-anchor="middle" fill="${c.color}" font-size="${m * 0.08}" font-weight="600">CPU</text>`;
    if (wide) s += `<text x="${x + w * 0.1}" y="${y - m * 0.14}" fill="#94a3b8" font-size="${m * 0.09}" font-weight="600">GPU</text><text x="${x + w * 0.1}" y="${y + m * 0.12}" fill="#f8fafc" font-size="${m * 0.2}" font-weight="600">48°</text>`;
  } else if (c.show === 'text' && c.text) {
    const max = (round ? 0.78 : 0.88) * w;
    const size = Math.min(m * 0.3, (max / Math.max(1, c.text.length)) * 1.7);
    s += `<text x="${x}" y="${y + size * 0.35}" text-anchor="middle" fill="${c.color}" font-size="${size}" font-weight="700" clip-path="url(#lcdclip)">${esc(c.text)}</text>`;
  }
  return s;
}
