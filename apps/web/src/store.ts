import {
  applyRadiatorFans,
  boardSizeClash,
  buildFanState,
  BUILD_DATA_VERSION,
  CATEGORIES,
  effectiveRadPos,
  fillPack,
  newSlot,
  presetFanState,
  setZoneSize,
  type BuildData,
  type CaseSpecs,
  type CoolSpecs,
  type Category,
  type FanPreset,
  type FanProduct,
  type FanState,
  type GpuMountKind,
  type LcdChoice,
  type MoboSpecs,
  zoneBlockedByGpu,
  type PartDto,
  type TubeEnd,
  type Part,
  type ResolvedBuild,
} from '@pcbuilder/shared';

export type Parts = Partial<Record<Category, PartDto | null>>;

export interface BuilderState {
  parts: Parts;
  /** Extra storage drives beyond parts.stor. */
  extra: PartDto[];
  radPos: string | null;
  /** Requested radiator tube end; null means the recommended one for the position. */
  radTubes: TubeEnd | null;
  /** Requested graphics card mount; null means the case's usual one. */
  gpuMount: GpuMountKind | null;
  fans: FanState;
  /** What the AIO pump screen shows; null means the default (a temperature readout). */
  lcd: LcdChoice | null;
  sel: string | null;
  spin: boolean;
}

export const initialState: BuilderState = { parts: {}, extra: [], radPos: null, radTubes: null, gpuMount: null, fans: {}, lcd: null, sel: null, spin: true };

export type Action =
  | { type: 'setPart'; cat: Category; part: PartDto | null }
  | { type: 'addDrive'; part: PartDto }
  | { type: 'removeDrive'; index: number }
  | { type: 'setRadPos'; id: string }
  | { type: 'setRadTubes'; end: TubeEnd }
  | { type: 'setGpuMount'; mount: GpuMountKind }
  | { type: 'setFans'; fans: FanState }
  | { type: 'setLcd'; lcd: LcdChoice }
  | { type: 'select'; id: string }
  | { type: 'preset'; preset: FanPreset }
  | { type: 'spin' }
  | { type: 'load'; parts: Parts; extra?: PartDto[]; radPos: string | null; radTubes?: TubeEnd | null; gpuMount?: GpuMountKind | null; fans?: BuildData['fans']; lcd?: LcdChoice | null }
  | { type: 'clear' };

export const toResolved = (parts: Parts, radPos: string | null, extra: PartDto[] = [], gpuMount: GpuMountKind | null = null): ResolvedBuild =>
  ({ ...(parts as Record<string, Part | null>), extraStor: extra, radPos, gpuMount }) as unknown as ResolvedBuild;
/** View a stored part as one with typed specs. */
export const typed = <S>(p: PartDto | null | undefined) => (p ?? null) as unknown as Part<S> | null;
export const caseOf = (s: Pick<BuilderState, 'parts'>) => typed<CaseSpecs>(s.parts.case);

/**
 * What putting this part in the build does to the board: 'refused' for a board the case can't take (it is not added),
 * 'dropped' for a case that can't take the board already chosen (the board is taken out), otherwise null.
 */
export function boardEffect(parts: Parts, cat: Category, part: PartDto | null): { kind: 'refused' | 'dropped'; reason: string } | null {
  if (!part) return null;
  if (cat === 'mobo') {
    const reason = boardSizeClash(typed<CaseSpecs>(parts.case), typed<MoboSpecs>(part));
    return reason ? { kind: 'refused', reason } : null;
  }
  if (cat === 'case') {
    const reason = boardSizeClash(typed<CaseSpecs>(part), typed<MoboSpecs>(parts.mobo));
    return reason ? { kind: 'dropped', reason } : null;
  }
  return null;
}

function fixSelection(s0: BuilderState): BuilderState {
  const c = caseOf(s0);
  // Fan positions the card's mount rules out (NR200P left side with a vertical card) are taken away until it changes.
  const blocked = c ? c.specs.zones.filter((z) => s0.fans[z.id] && zoneBlockedByGpu(c, z, s0.gpuMount)).map((z) => z.id) : [];
  const s = blocked.length ? { ...s0, fans: Object.fromEntries(Object.entries(s0.fans).filter(([k]) => !blocked.includes(k))) } : s0;
  const ids = c ? c.specs.zones.filter((z) => s.fans[z.id]).map((z) => z.id) : [];
  const [zid, si] = (s.sel ?? '').split(':');
  const ok = zid && ids.includes(zid) && Number(si) < (s.fans[zid]?.slots.length ?? 0);
  return { ...s, sel: ok ? s.sel : ids.length ? `${ids[0]}:0` : null };
}

/**
 * Recompute the radiator position and radiator fans after parts changed. prev is the state before the change: when the
 * radiator moved, or the case or cooler changed, its fans are turned to the usual direction for the new spot.
 */
function normalize(s: BuilderState, prev?: BuilderState): BuilderState {
  const c = caseOf(s);
  const rp = effectiveRadPos(toResolved(s.parts, s.radPos, [], s.gpuMount));
  if (!c) return { ...s, radPos: rp, fans: {}, sel: null };
  const moved = !prev || rp !== prev.radPos || prev.parts.cool?.slug !== s.parts.cool?.slug || prev.parts.case?.slug !== s.parts.case?.slug;
  let fans = buildFanState(c.specs, s.fans);
  fans = applyRadiatorFans(c.specs, fans, typed<CoolSpecs>(s.parts.cool), rp, moved);
  return fixSelection({ ...s, radPos: rp, fans });
}

/**
 * After picking a fan pack under Case Fans, turn on enough empty slots for every fan in the box (a 3-pack fills three),
 * where the fans are that size. Fans that come with the case or AIO don't count towards it.
 */
function withPack(s: BuilderState, fan: FanProduct): BuilderState {
  const c = caseOf(s);
  if (!c) return s;
  return { ...s, fans: fillPack(s.fans, fan.slug, fan.specs.n, { c: c.specs, cooler: typed<CoolSpecs>(s.parts.cool), radPos: s.radPos, caseFan: fan }) };
}

export function reducer(s: BuilderState, a: Action): BuilderState {
  switch (a.type) {
    case 'setPart': {
      // A case only ever holds a board size it takes: a board that doesn't fit is not added, and a new case that can't
      // take the chosen board takes it out.
      const effect = boardEffect(s.parts, a.cat, a.part);
      if (effect?.kind === 'refused') return s;
      const parts = { ...s.parts, [a.cat]: a.part, ...(effect?.kind === 'dropped' ? { mobo: null } : {}) };
      let next: BuilderState = { ...s, parts };
      if (a.cat === 'case') {
        const c = typed<CaseSpecs>(a.part);
        next = { ...next, fans: c ? presetFanState(c.specs, 'starter') : {}, sel: null };
      }
      const out = normalize(next, s);
      if (a.cat === 'fan' && a.part) return withPack(out, a.part as unknown as FanProduct);
      return out;
    }
    case 'addDrive':
      return { ...s, extra: [...s.extra, a.part] };
    case 'removeDrive':
      return { ...s, extra: s.extra.filter((_, i) => i !== a.index) };
    case 'setRadPos':
      return normalize({ ...s, radPos: a.id, radTubes: null }, s);
    case 'setRadTubes':
      return { ...s, radTubes: a.end };
    case 'setGpuMount':
      // A vertical card can rule out radiator positions (NR200P left side), so the radiator may need to move.
      return normalize({ ...s, gpuMount: a.mount }, s);
    case 'setFans':
      return { ...s, fans: a.fans };
    case 'setLcd':
      return { ...s, lcd: a.lcd };
    case 'select':
      return { ...s, sel: a.id };
    case 'preset': {
      const c = caseOf(s);
      if (!c) return s;
      return normalize({ ...s, fans: presetFanState(c.specs, a.preset) });
    }
    case 'spin':
      return { ...s, spin: !s.spin };
    case 'load': {
      const c = typed<CaseSpecs>(a.parts.case);
      let fans: FanState = c ? presetFanState(c.specs, 'starter') : {};
      if (c && a.fans) {
        // Keep the saved fan layout where it still matches this case's positions.
        for (const z of c.specs.zones) {
          const saved = a.fans[z.id];
          if (!saved || !z.opts[String(saved.size)]) continue;
          const n = z.opts[String(saved.size)]!;
          fans = { ...fans, [z.id]: { size: saved.size, dir: saved.dir, slots: Array.from({ length: n }, (_, i) => saved.slots[i] ?? newSlot()), ...(saved.shift !== undefined ? { shift: saved.shift } : {}), ...(saved.model ? { model: saved.model } : {}) } };
        }
      }
      const next = { ...initialState, spin: s.spin, parts: a.parts, extra: a.extra ?? [], radPos: a.radPos, radTubes: a.radTubes ?? null, gpuMount: a.gpuMount ?? null, lcd: a.lcd ?? null, fans };
      // A saved layout already has the radiator fans where the user set them, so keep their direction; only make sure
      // the radiator has its fans (an AIO always comes with them, and older or empty layouts may have them off).
      const rp = effectiveRadPos(toResolved(next.parts, next.radPos, [], next.gpuMount));
      if (!a.fans) return normalize({ ...next, radPos: rp });
      return fixSelection({ ...next, radPos: rp, fans: c ? applyRadiatorFans(c.specs, fans, typed<CoolSpecs>(a.parts.cool), rp) : fans });
    }
    case 'clear':
      return { ...initialState, spin: s.spin };
  }
}

export function toBuildData(s: BuilderState): BuildData {
  const parts: BuildData['parts'] = {};
  for (const { key } of CATEGORIES) parts[key] = s.parts[key]?.slug ?? null;
  const fans: BuildData['fans'] = {};
  for (const [id, z] of Object.entries(s.fans)) fans[id] = { size: z.size, dir: z.dir, slots: z.slots.map((f) => ({ ...f })), ...(z.shift !== undefined ? { shift: z.shift } : {}), ...(z.model ? { model: z.model } : {}) };
  return { parts, ...(s.extra.length ? { extraStor: s.extra.map((p) => p.slug) } : {}), radPos: s.radPos, ...(s.radTubes ? { radTubes: s.radTubes } : {}), ...(s.gpuMount ? { gpuMount: s.gpuMount } : {}), fans, ...(s.lcd ? { lcd: s.lcd } : {}), v: BUILD_DATA_VERSION };
}

export { setZoneSize };
