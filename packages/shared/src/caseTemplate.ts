import type { CaseSpecs, FormFactor, Zone } from './types';

/**
 * Turning a few plain facts about a case into a full case template.
 *
 * Users can add a case that isn't in the catalogue from photos. The AI (or the user, by hand) fills in CaseFacts:
 * the numbers printed on a spec sheet. buildCaseTemplate then places the fan and radiator positions in millimetres
 * the same way the hand-made catalogue cases do, so the compatibility checker and the to-scale preview work on it
 * unchanged. The AI is never asked for drawing coordinates: those come from the rules below.
 */

/** Where fans or radiators can go. On a dual-chamber case "front" is the side intake beside the motherboard. */
export const MOUNT_KEYS = ['front', 'top', 'rear', 'bottom', 'sidepanel'] as const;
export type MountKey = (typeof MOUNT_KEYS)[number];

export const MOUNT_LABEL: Record<MountKey, string> = {
  front: 'Front',
  top: 'Top',
  rear: 'Rear',
  bottom: 'Bottom',
  sidepanel: 'Side panel (face-on)',
};

/** Fan sizes a mount can list. */
export const FAN_SIZES = [80, 92, 120, 140, 160, 180, 200] as const;
/** Radiator lengths a mount can list. */
export const RAD_SIZES = [120, 140, 240, 280, 360, 420, 480] as const;

export interface CaseMount {
  /** Fan size (mm, as a string key) to how many fit, e.g. {"120": 3, "140": 2}. */
  fans: Record<string, number>;
  /** Radiator lengths (mm) that fit. */
  rad: number[];
}

export interface CaseFacts {
  name: string;
  brand: string;
  /** Maker's part number, if known. */
  mpn?: string | null;
  /** Outside size in mm: depth (front to back), width (side to side), height. */
  D: number;
  W: number;
  H: number;
  ff: FormFactor[];
  /** Max graphics card length (mm). */
  gp: number;
  /** Max CPU air cooler height (mm). */
  cc: number;
  psu: { t: ('ATX' | 'SFX' | 'SFX-L')[]; len: number };
  /** 'std': one chamber with a PSU shroud along the bottom. 'dual': PSU in a second chamber behind the board. */
  layout: 'std' | 'dual';
  mounts: Partial<Record<MountKey, CaseMount>>;
  /** Fans in the box. */
  included: { pos: MountKey; count: number; size: number }[];
  notes: string[];
  /** Where the numbers came from: the maker's page when the AI found the exact model. */
  source: { label: string; url: string } | null;
}

/** Height (mm) of the PSU shroud plus floor on a single-chamber case, as on the catalogue cases. */
const SHROUD = 118;

const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** Keep the fan counts that physically fit in `room` mm, and radiators no longer than that. */
function fit(m: CaseMount, room: number, maxPerSize = 4): { opts: Record<string, number>; rad: number[] } {
  const opts: Record<string, number> = {};
  for (const [size, n] of Object.entries(m.fans)) {
    const s = Number(size);
    if (!FAN_SIZES.includes(s as (typeof FAN_SIZES)[number]) || !(n > 0)) continue;
    const most = Math.floor(room / s);
    const count = Math.min(Math.round(n), most, maxPerSize);
    if (count > 0) opts[String(s)] = count;
  }
  const rad = [...new Set(m.rad)].filter((r) => RAD_SIZES.includes(r as (typeof RAD_SIZES)[number]) && r <= room).sort((a, b) => a - b);
  return { opts, rad };
}

/** The type label shown in lists. */
export function caseTypeFor(f: Pick<CaseFacts, 'layout' | 'ff' | 'H'>): string {
  if (f.layout === 'dual') return 'Dual chamber';
  if (!f.ff.includes('ATX') && !f.ff.includes('EATX')) return f.ff.includes('mATX') ? 'Micro tower' : 'Compact ITX';
  return f.H >= 520 ? 'Full tower' : 'Mid tower';
}

/** Build the case specs used by the checker and the preview. Out-of-range fan counts and radiators are dropped. */
export function buildCaseTemplate(f: CaseFacts): CaseSpecs {
  const D = clampInt(f.D, 150, 800);
  const W = clampInt(f.W, 100, 800);
  const H = clampInt(f.H, 150, 900);
  const dual = f.layout === 'dual';
  const zones: Zone[] = [];
  const add = (key: MountKey, z: Omit<Zone, 'id' | 'label' | 'opts' | 'rad'>, room: number) => {
    const m = f.mounts[key];
    if (!m) return;
    const { opts, rad } = fit(m, room);
    if (!Object.keys(opts).length) return;
    const id = dual && key === 'front' ? 'side' : key;
    const label = dual && key === 'front' ? 'Side (beside the motherboard)' : key === 'bottom' && !dual ? 'Bottom (PSU shroud)' : MOUNT_LABEL[key];
    zones.push({ id, label, ...z, opts, rad });
  };
  if (dual) {
    // The side bracket of a dual-chamber case stands on the tray plane in front of the board, fans facing the glass.
    add('front', { ax: 'fv', x: Math.min(D - 128, Math.max(D - 152, 294)), y: 26, from: 't', inw: [0, 0], dir: 'in', tray: 1 }, H - 30);
  } else {
    add('front', { ax: 'v', x: D - 27, y: 26, w: 25, from: 't', inw: [-1, 0], dir: 'in' }, H - 30);
  }
  // Top and bottom rails start past the rear fan, but run further forward when the maker lists a longer fan row
  // (a 360 mm top on a short case), staying inside the case.
  const rail = (key: MountKey, start: number, usual: number) => {
    const m = f.mounts[key];
    const row = m ? Math.max(0, ...Object.entries(m.fans).map(([k, n]) => Number(k) * Math.round(n))) : 0;
    const w = Math.min(Math.max(usual, row), D - 16);
    return { x: Math.min(start, D - 8 - w), w };
  };
  const top = rail('top', 60, D - 70);
  add('top', { ax: 'h', x: top.x, y: 2, w: top.w, h: 25, from: 'f', inw: [0, 1], dir: 'out' }, top.w);
  add('rear', { ax: 'v', x: 2, y: 44, w: 25, from: 't', inw: [1, 0], dir: 'out' }, Math.min(H - 60, 290));
  const bottom = rail('bottom', 60, dual ? D - 70 : D - 130);
  add('bottom', { ax: 'h', x: bottom.x, y: dual ? H - 27 : H - SHROUD, w: bottom.w, h: 25, from: 'f', inw: [0, -1], dir: 'in' }, bottom.w);
  add('sidepanel', { ax: 'fv', x: Math.round(D / 2 + 33), y: 60, from: 't', inw: [-1, 0], dir: 'in' }, H - 60);
  if (!zones.length) {
    // Every case has at least a rear exhaust; the preview needs one position to draw.
    zones.push({ id: 'rear', label: 'Rear', ax: 'v', x: 2, y: 44, w: 25, from: 't', inw: [1, 0], dir: 'out', opts: { '120': 1 }, rad: [] });
  }
  const zoneId = (k: MountKey) => (dual && k === 'front' ? 'side' : k);
  const stock: [string, number, number][] = [];
  for (const inc of f.included) {
    const z = zones.find((q) => q.id === zoneId(inc.pos));
    const most = z?.opts[String(inc.size)];
    if (most) stock.push([z.id, Math.min(Math.round(inc.count), most), inc.size]);
  }
  const ff = f.ff.length ? [...new Set(f.ff)] : (['ATX'] as FormFactor[]);
  const inc = f.included.length ? f.included.map((i) => `${i.count}×${i.size} mm ${MOUNT_LABEL[i.pos].toLowerCase()}`).join(' + ') : 'None listed';
  return {
    D,
    W,
    H,
    ff,
    gp: clampInt(f.gp, 100, 600),
    cc: clampInt(f.cc, 30, 250),
    psu: {
      t: f.psu.t.length ? [...new Set(f.psu.t)] : ['ATX'],
      len: clampInt(f.psu.len, 80, 400),
      pos: dual ? 'rear chamber, behind the motherboard tray' : 'bottom rear, under the PSU shroud',
    },
    lay: dual ? 'dual' : 'std',
    bd: { x: 46, y: dual ? 66 : 56 },
    zones,
    stock,
    sv: 0,
    inc,
    notes: f.notes.map((n) => n.trim()).filter(Boolean).slice(0, 8),
    src: f.source?.url ? [f.source.label || 'Source', f.source.url] : ['Added from photos (not checked)', ''],
  };
}
