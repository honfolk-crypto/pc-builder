import { radBase, radFans } from './compat';
import type { CaseSpecs, CoolSpecs, Part, TubeEnd, Zone } from './types';

export type FanColor = 'Black' | 'White' | 'Red' | 'Grey';
export type FanRgb = 'none' | 'static' | 'rainbow';

export interface FanSlot {
  on: boolean;
  color: FanColor;
  rgb: FanRgb;
  glow: string;
}
export interface FanZoneState {
  size: number;
  dir: 'in' | 'out';
  slots: FanSlot[];
  /**
   * Where the fans sit along a top or bottom rail that is longer than they need: 0 = rear end, 1 = front end.
   * Left out means centred.
   */
  shift?: number;
  /**
   * Which catalogue fan this position uses (its slug), so one build can mix fan models: it sets the price, whether the
   * fans are reverse-blade, and the detailed 3D model when that fan has one. 'none' means a plain fan with no product
   * picked. Left out means the fans picked under Case Fans, when they are this size.
   */
  model?: string;
}
/** Fan configuration keyed by zone id. */
export type FanState = Record<string, FanZoneState>;
export type FanPreset = 'starter' | 'silent' | 'airflow' | 'show';

export const FAN_COLORS: Record<FanColor, string> = { Black: '#1c1f26', White: '#e8eaee', Red: '#b3202c', Grey: '#383c43' };
/** Sample price per fan in cents. Replace with real fan products later. */
export const fanPriceCents = (f: FanSlot) => 1200 + (f.rgb !== 'none' ? 800 : 0) + (f.rgb === 'rainbow' ? 400 : 0);

export const newSlot = (): FanSlot => ({ on: false, color: 'Black', rgb: 'none', glow: '#00e5ff' });
const sizes = (z: Zone) => Object.keys(z.opts).map(Number);

/** Fan state for a case, keeping any settings from a previous state for zones that still exist. */
export function buildFanState(c: CaseSpecs | undefined, prev: FanState = {}): FanState {
  const next: FanState = {};
  if (!c) return next;
  for (const z of c.zones) {
    const old = prev[z.id];
    const ks = sizes(z);
    const size = old && z.opts[String(old.size)] ? old.size : z.opts['120'] ? 120 : ks[0]!;
    const n = z.opts[String(size)]!;
    next[z.id] = {
      size,
      dir: old ? old.dir : z.dir,
      slots: Array.from({ length: n }, (_, i) => old?.slots[i] ?? newSlot()),
      ...(old?.shift !== undefined ? { shift: old.shift } : {}),
      ...(old?.model ? { model: old.model } : {}),
    };
  }
  return next;
}

/** Change a zone's fan size and resize its slot list to match. Returns a new state. */
export function setZoneSize(c: CaseSpecs, state: FanState, zoneId: string, size: number): FanState {
  const z = c.zones.find((q) => q.id === zoneId);
  const cur = state[zoneId];
  if (!z || !cur || !z.opts[String(size)]) return state;
  const n = z.opts[String(size)]!;
  const slots = Array.from({ length: n }, (_, i) => cur.slots[i] ?? newSlot());
  return { ...state, [zoneId]: { ...cur, size, slots } };
}

/**
 * Which way radiator fans blow by default. Front and bottom radiators take cool air in, as builders and case makers set
 * them up; everywhere else (top, rear, side brackets) they push the CPU's heat straight out of the case.
 */
export const radiatorFanDir = (z: Zone): 'in' | 'out' => ((z.ax === 'v' && z.inw[0] < 0) || (z.ax === 'h' && z.inw[1] < 0) ? 'in' : 'out');

/**
 * Turn on and size the fans that the chosen AIO radiator needs. With setDir (when the radiator has just moved or
 * changed), the fans there are also turned to the usual direction for that spot (see radiatorFanDir); otherwise a
 * direction the user chose is kept.
 */
export function applyRadiatorFans(c: CaseSpecs, state: FanState, cooler: Part<CoolSpecs> | null | undefined, radPos: string | null, setDir = false): FanState {
  if (!cooler || cooler.type !== 'AIO' || !cooler.specs.r || !radPos || !state[radPos]) return state;
  let next = setZoneSize(c, state, radPos, radBase(cooler.specs.r));
  const cur = next[radPos]!;
  const z = c.zones.find((q) => q.id === radPos);
  const slots = cur.slots.map((s, i) => (i < radFans(cooler.specs.r!) ? { ...s, on: true } : s));
  next = { ...next, [radPos]: { ...cur, slots, ...(setDir && z ? { dir: radiatorFanDir(z) } : {}) } };
  return next;
}

/** Fresh fan layout for a preset (does not apply radiator fans; call applyRadiatorFans after). */
export function presetFanState(c: CaseSpecs, preset: FanPreset): FanState {
  let state = buildFanState(c);
  const on = (id: string, n: number, patch: Partial<FanSlot> = {}) => {
    const cur = state[id]!;
    state = { ...state, [id]: { ...cur, slots: cur.slots.map((s, i) => (i < n ? { ...s, on: true, ...patch } : s)) } };
  };
  if (preset === 'starter') {
    for (const [id, n, size, style] of c.stock) {
      if (!state[id]) continue;
      state = setZoneSize(c, state, id, size);
      on(id, n, style === 'rgb' ? { rgb: 'rainbow' } : {});
    }
  } else if (preset === 'airflow') {
    for (const z of c.zones) {
      const ks = sizes(z);
      state = setZoneSize(c, state, z.id, ks.includes(140) ? 140 : Math.max(...ks));
      on(z.id, 99);
    }
  } else if (preset === 'silent') {
    for (const z of c.zones) {
      const size = Math.max(...sizes(z));
      state = setZoneSize(c, state, z.id, size);
      const n = z.id === 'front' || z.id === 'side' ? Math.min(2, z.opts[String(size)]!) : z.id === 'rear' ? 1 : 0;
      on(z.id, n);
    }
  } else if (preset === 'show') {
    for (const z of c.zones) {
      if (z.id === 'bottom') continue;
      state = setZoneSize(c, state, z.id, z.opts['120'] ? 120 : sizes(z)[0]!);
      on(z.id, 99, { color: 'White', rgb: 'rainbow' });
    }
  }
  return state;
}

export interface SlotRect { x: number; y: number; w: number; h: number }

/** Spare rail length (mm) in a top or bottom position with n fans of this size; 0 elsewhere. */
export const railSlack = (z: Zone, size: number, n: number) => (z.ax === 'h' ? Math.max(0, (z.w ?? 0) - size * n) : 0);

/** Start (rear-most x, case mm) of the fan row in a top or bottom position, slid along the rail by shift. */
const rowStart = (z: Zone, size: number, n: number, shift = 0.5) => z.x + railSlack(z, size, n) * Math.min(1, Math.max(0, shift));

/** Rectangle (case mm) of fan slot i of n in a zone. Top and bottom rows slide along the rail by shift (default centred). */
export function slotRect(z: Zone, size: number, i: number, n = 1, shift?: number): SlotRect {
  if (z.ax === 'v') return { x: z.x, y: z.y + size * i, w: z.w ?? 25, h: size };
  if (z.ax === 'h') {
    const x0 = rowStart(z, size, n, shift);
    return { x: z.from === 'f' ? x0 + size * (n - i - 1) : x0 + size * i, y: z.y, w: size, h: z.h ?? 25 };
  }
  if (z.ax === 'fh') return { x: z.x + size * i, y: z.y, w: size, h: size };
  return { x: z.x, y: z.y + size * i, w: size, h: size };
}

/**
 * Tube ends a radiator in this zone can use, recommended first. Front radiators: tubes at the top, the short way across
 * to the pump, as most front-mounted builds have it (the radiator's top still sits above the pump). Side brackets:
 * tubes at the bottom, so the pump is never the highest point of the loop (trapped air collects at the top), as in
 * most O11-style builds. Flat radiators: tubes at the front, as Arctic's
 * manual shows for a top mount and most build photos have it: the tubes drop past the front of the memory and curve
 * into the pump, clear of the rear fan and the board's I/O cover (and, for a bottom radiator, of the graphics card).
 */
export function tubeEnds(z: Zone): TubeEnd[] {
  if (z.ax === 'v') return ['top', 'bottom'];
  return z.ax === 'fv' ? ['bottom', 'top'] : ['front', 'rear'];
}

/** The tube end actually used: the requested one if this zone allows it, else the recommended one. */
export const effectiveTubeEnd = (z: Zone, t: TubeEnd | null | undefined): TubeEnd => (t && tubeEnds(z).includes(t) ? t : tubeEnds(z)[0]!);

/**
 * Rectangle (case mm) of a radiator of length len and thickness t mounted in a zone. It sits against the case wall
 * (or the bracket, for face-on mounts) with its fans on the inner side, so from inside the case, and through the glass,
 * you see the fans rather than the bare radiator. See radFanOffset for where the fans move to.
 */
export function radiatorRect(z: Zone, len: number, fanSize: number, n = 1, shift?: number, t = 27): SlotRect {
  if (z.ax === 'fh') return { x: z.x - 5, y: z.y - 5, w: len + 10, h: fanSize + 10 };
  if (z.ax === 'fv') return { x: z.x - 5, y: z.y - 5, w: fanSize + 10, h: len + 10 };
  if (z.ax === 'v') return { x: z.inw[0] < 0 ? z.x + (z.w ?? 25) - t : z.x, y: z.y, w: t, h: len };
  // Lined up with the first fans of the row, which are the ones the radiator uses.
  const x0 = rowStart(z, fanSize, n, shift);
  return { x: z.from === 'f' ? x0 + fanSize * n - len : x0, y: z.inw[1] > 0 ? z.y : z.y + (z.h ?? 25) - t, w: len, h: t };
}

/** Typical end tank (mm) past the fan row at each end of an AIO radiator, when the maker's full length isn't known. */
export const TYPICAL_TANK = 18;

/**
 * How far (mm) each end tank of this AIO's radiator sticks out past its fan row: half the difference between the
 * maker's full length (rl) and the fan-row length (r), or TYPICAL_TANK when rl isn't recorded.
 */
export function radTank(cooler: Pick<Part<CoolSpecs>, 'specs'>): number {
  const { r, rl } = cooler.specs;
  return r && rl && rl > r ? (rl - r) / 2 : TYPICAL_TANK;
}

/**
 * How far (case mm) the fans of an edge-on position move inwards when a radiator of thickness t is mounted there, since
 * the radiator takes the spot against the wall. Face-on positions keep their outline (the radiator sits behind the fans).
 */
export function radFanOffset(z: Zone, t = 27): { dx: number; dy: number } {
  if (z.ax === 'v') return { dx: (z.inw[0] < 0 ? -1 : 1) * (t + 1), dy: 0 };
  if (z.ax === 'h') return { dx: 0, dy: (z.inw[1] > 0 ? 1 : -1) * (t + 1) };
  return { dx: 0, dy: 0 };
}

export const fanCount = (s: FanState) => Object.values(s).reduce((t, z) => t + z.slots.filter((f) => f.on).length, 0);
/**
 * Fans in each zone that come in a box already: the case's verified stock fans, or the fans that ship with the AIO
 * whose radiator sits there (those replace the stock fans, so the larger count wins). Only counted at the size they
 * come in.
 */
export function freeFans(s: FanState, c?: CaseSpecs | null, cooler?: Part<CoolSpecs> | null, radPos?: string | null): Record<string, number> {
  const free: Record<string, number> = {};
  if (c?.sv) for (const [id, n, size] of c.stock) if (s[id]?.size === size) free[id] = (free[id] ?? 0) + n;
  if (cooler?.type === 'AIO' && cooler.specs.r && radPos && s[radPos]?.size === radBase(cooler.specs.r))
    free[radPos] = Math.max(free[radPos] ?? 0, radFans(cooler.specs.r));
  return free;
}

/** Price of the fans turned on, leaving out the ones that come with the case or the AIO (see freeFans). */
export function fanTotalCents(s: FanState, c?: CaseSpecs | null, cooler?: Part<CoolSpecs> | null, radPos?: string | null) {
  const free = freeFans(s, c, cooler, radPos);
  return Object.entries(s).reduce(
    (t, [id, z]) => t + z.slots.filter((f) => f.on).reduce((a, f, i) => a + (i < (free[id] ?? 0) ? 0 : fanPriceCents(f)), 0),
    0,
  );
}

/** What the fan sums need to know about a catalogue fan. */
export interface FanProduct {
  slug: string;
  specs: { size: number; n: number; rev?: 1 };
}

/**
 * The catalogue fan a position uses: its own choice, else the fans picked under Case Fans when they are this size.
 * null means plain fans with no product picked, priced at the sample rate.
 */
export function zoneFanSlug(zs: FanZoneState, caseFan?: FanProduct | null): string | null {
  if (zs.model === 'none') return null;
  if (zs.model) return zs.model;
  return caseFan && caseFan.specs.size === zs.size ? caseFan.slug : null;
}

/**
 * Whether a position's fans are reverse-blade: they still blow the way the position is set (intake or exhaust), but
 * are turned round so the open blade side faces downstream and the struts face upstream.
 */
export function zoneReverse(zs: FanZoneState, caseFan: FanProduct | null | undefined, lookup: (slug: string) => FanProduct | undefined): boolean {
  const slug = zoneFanSlug(zs, caseFan);
  const p = slug ? (slug === caseFan?.slug ? caseFan : lookup(slug)) : undefined;
  return !!p && p.specs.size === zs.size && p.specs.rev === 1;
}

/** One fan product in the build: how many of its fans are installed, and how many boxes that takes. */
export interface FanLine {
  slug: string;
  /** Fans installed that use it (not counting fans that come with the case or the AIO). */
  fans: number;
  /** Fans per box: 1, or 2 / 3 / 5 for packs. */
  perPack: number;
  /** Boxes to buy: enough for every fan; at least one for the Case Fans pick. */
  packs: number;
  /** Fans bought but not installed (the rest of the last pack). */
  spare: number;
  /** Positions that use it, in case order. */
  zones: string[];
}
export interface FanBill {
  lines: FanLine[];
  /** Fans with no product picked: count and sample price. */
  plain: { fans: number; cents: number };
  /** Fans that come with the case or the AIO, not charged. */
  free: number;
}

export interface FanBillContext {
  c?: CaseSpecs | null;
  cooler?: Part<CoolSpecs> | null;
  radPos?: string | null;
  /** The fans picked under Case Fans. */
  caseFan?: FanProduct | null;
  /** Any other catalogue fan by slug (positions can each use their own). */
  lookup?: (slug: string) => FanProduct | undefined;
}

/**
 * What the fan layout costs, product by product. A 2 or 3 pack counts as that many fans: three fans of a 3-pack model
 * take one box, four take two. Fans that come with the case or the AIO are left out (see freeFans).
 */
export function fanBill(s: FanState, x: FanBillContext = {}): FanBill {
  const free = freeFans(s, x.c, x.cooler, x.radPos);
  const find = (slug: string) => (slug === x.caseFan?.slug ? x.caseFan : x.lookup?.(slug));
  const lines = new Map<string, FanLine>();
  const plain = { fans: 0, cents: 0 };
  let freeN = 0;
  const order = x.c ? x.c.zones.map((z) => z.id).filter((id) => s[id]) : Object.keys(s);
  for (const id of order) {
    const zs = s[id]!;
    const on = zs.slots.filter((f) => f.on);
    const nFree = Math.min(free[id] ?? 0, on.length);
    freeN += nFree;
    const paid = on.slice(nFree);
    if (!paid.length) continue;
    const slug = zoneFanSlug(zs, x.caseFan);
    const p = slug ? find(slug) : undefined;
    if (!p || p.specs.size !== zs.size) {
      plain.fans += paid.length;
      plain.cents += paid.reduce((t, f) => t + fanPriceCents(f), 0);
      continue;
    }
    const line = lines.get(p.slug) ?? { slug: p.slug, fans: 0, perPack: Math.max(1, p.specs.n), packs: 0, spare: 0, zones: [] };
    line.fans += paid.length;
    line.zones.push(id);
    lines.set(p.slug, line);
  }
  if (x.caseFan && !lines.has(x.caseFan.slug)) lines.set(x.caseFan.slug, { slug: x.caseFan.slug, fans: 0, perPack: Math.max(1, x.caseFan.specs.n), packs: 0, spare: 0, zones: [] });
  for (const l of lines.values()) {
    l.packs = Math.max(l.slug === x.caseFan?.slug ? 1 : 0, Math.ceil(l.fans / l.perPack));
    l.spare = l.packs * l.perPack - l.fans;
  }
  return { lines: [...lines.values()], plain, free: freeN };
}

/**
 * Turn on empty fan slots until `want` fans use this product (or there is no empty slot left), so a 3-pack fills three
 * positions. Only positions that use the product are filled, in case order, or just the given zones.
 */
export function fillPack(s: FanState, slug: string, want: number, x: FanBillContext = {}, zones?: string[]): FanState {
  const count = (st: FanState) => fanBill(st, x).lines.find((l) => l.slug === slug)?.fans ?? 0;
  const ids = (zones ?? (x.c ? x.c.zones.map((z) => z.id) : Object.keys(s))).filter((id) => s[id] && zoneFanSlug(s[id]!, x.caseFan) === slug);
  let next = s;
  for (const id of ids) {
    while (count(next) < want) {
      const zs = next[id]!;
      const i = zs.slots.findIndex((f) => !f.on);
      if (i < 0) break;
      next = { ...next, [id]: { ...zs, slots: zs.slots.map((f, k) => (k === i ? { ...f, on: true } : f)) } };
    }
  }
  return next;
}
