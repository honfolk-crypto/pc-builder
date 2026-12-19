import {
  BOARD_SIZE,
  FORM_FACTOR_LABEL,
  type CaseSpecs,
  type Category,
  type CoolSpecs,
  type CpuSpecs,
  type FanSpecs,
  type GpuMountKind,
  type GpuMountSpec,
  type GpuSpecs,
  type MoboSpecs,
  type Part,
  type Problem,
  type PsuSpecs,
  type RamSpecs,
  type StorSpecs,
  type Zone,
} from './types';

export interface ResolvedBuild {
  case?: Part<CaseSpecs> | null;
  mobo?: Part<MoboSpecs> | null;
  cpu?: Part<CpuSpecs> | null;
  cool?: Part<CoolSpecs> | null;
  ram?: Part<RamSpecs> | null;
  gpu?: Part<GpuSpecs> | null;
  stor?: Part | null;
  /** Extra drives beyond the main one. */
  extraStor?: Part<StorSpecs>[] | null;
  psu?: Part<PsuSpecs> | null;
  fan?: Part<FanSpecs> | null;
  /** Chosen radiator position (zone id). Ignored if the case cannot mount the radiator there. */
  radPos?: string | null;
  /** Chosen way to mount the graphics card. Ignored if the case has no such mount. */
  gpuMount?: GpuMountKind | null;
}

/** Ways this case can hold a graphics card, the usual one first. */
export function gpuMounts(c?: Part<CaseSpecs> | null): GpuMountKind[] {
  if (!c) return ['flat'];
  const out: GpuMountKind[] = c.specs.noFlat ? [] : ['flat'];
  for (const m of c.specs.gm ?? []) if (!out.includes(m.kind)) out.push(m.kind);
  const def = c.specs.gm?.find((m) => m.def)?.kind;
  if (def) out.sort((a, b) => Number(b === def) - Number(a === def));
  return out.length ? out : ['flat'];
}

/** The mount actually used: the requested one if the case has it, else the case's usual one. */
export function effectiveGpuMount(c: Part<CaseSpecs> | null | undefined, want?: GpuMountKind | null): GpuMountKind {
  const all = gpuMounts(c);
  return want && all.includes(want) ? want : all[0]!;
}

/** True when the maker says this position can't be used with the card mounted this way (NR200P left side, vertical card). */
export const zoneBlockedByGpu = (c: Part<CaseSpecs> | null | undefined, z: Zone, gpuMount?: GpuMountKind | null): boolean =>
  !!z.nv && effectiveGpuMount(c, gpuMount) === 'vertical';

/** The case's details for a non-standard mount, if it has one. */
export const gpuMountSpec = (c: Part<CaseSpecs> | null | undefined, kind: GpuMountKind): GpuMountSpec | undefined =>
  kind === 'flat' ? undefined : c?.specs.gm?.find((m) => m.kind === kind);

/** Typical thickness (mm) for a card whose maker figure isn't recorded: about 2.5 slots, or 3 slots for long cards. */
export const gpuThickness = (g: Part<GpuSpecs>): number => g.specs.th ?? (g.specs.l >= 300 ? 61 : 51);

export const GPU_MOUNT_LABEL: Record<GpuMountKind, string> = {
  flat: 'In the motherboard slot (standard)',
  vertical: 'Vertical, facing the glass (riser)',
  upright: 'Standing upright (riser)',
};

/** Fan size a radiator of this length is built around. 140, 280 and 420 mm radiators use 140 mm fans. */
export const radBase = (len: number): 120 | 140 => (len === 140 || len === 280 || len === 420 ? 140 : 120);
/** Number of fans on a radiator of this length. */
export const radFans = (len: number): number => len / radBase(len);

export const isAio = (cooler?: Part<CoolSpecs> | null): boolean => cooler?.type === 'AIO';

const fmList = (a: string[]) => a.map((f) => FORM_FACTOR_LABEL[f as keyof typeof FORM_FACTOR_LABEL] ?? f).join(', ');

/**
 * Whether a radiator of this length fits a mount position. 'listed': the case maker lists it. 'inferred': the maker
 * lists only a longer radiator with the same fan size (say 360 mm), and a shorter one (240 mm) bolts to the same fan
 * holes, leaving one fan space free. null: it doesn't fit.
 */
export function radiatorFit(z: Zone, len: number): 'listed' | 'inferred' | null {
  if ((z.opts[String(radBase(len))] ?? 0) < radFans(len)) return null;
  if (z.rad.includes(len)) return 'listed';
  return z.rad.some((r) => r > len && radBase(r) === radBase(len)) ? 'inferred' : null;
}

/** The listed radiator length a fit is based on: the length itself, or the shortest longer one for an inferred fit. */
const basisLength = (z: Zone, len: number) =>
  z.rad.includes(len) ? len : Math.min(...z.rad.filter((r) => r > len && radBase(r) === radBase(len)));

/** Zone ids where this case can mount this AIO's radiator (right length and enough fan slots). */
export function radiatorOptions(c?: Part<CaseSpecs> | null, cooler?: Part<CoolSpecs> | null, gpuMount?: GpuMountKind | null): string[] {
  if (!c || !cooler || !isAio(cooler) || !cooler.specs.r) return [];
  const len = cooler.specs.r;
  // Positions the maker rules out with a vertical card (the card takes their space) drop out while it is vertical.
  return c.specs.zones.filter((z) => radiatorFit(z, len) && !zoneBlockedByGpu(c, z, gpuMount)).map((z) => z.id);
}

/** Radiator lengths (mm) the case maker lists for any position, shortest first. */
export const caseRadiators = (c: Part<CaseSpecs>): number[] => [...new Set(c.specs.zones.flatMap((z) => z.rad))].sort((a, b) => a - b);

/** Positions that take a one-piece fan frame (FanSpecs.uni): exactly that many fans of its size in a row. */
export function uniPositions(c: CaseSpecs, f: Pick<FanSpecs, 'size' | 'uni'>): CaseSpecs['zones'] {
  return f.uni ? c.zones.filter((z) => z.opts[String(f.size)] === f.uni) : [];
}

/** Thickness of an AIO's radiator plus its fans (mm). Radiators without a maker figure count as the usual 27 mm. */
export const radiatorStack = (cooler: Part<CoolSpecs>): number => (cooler.specs.t ?? 27) + (cooler.specs.ft ?? 25);

/** The most radiator-plus-fan thickness this position takes for a radiator of this length, if the maker says. */
export const zoneThickness = (z: Zone, len: number): number | undefined => z.th?.[String(radBase(len))];

/**
 * Height of an air cooler once its front fan is slid up to clear this memory (see CoolSpecs.rc). The fan then sticks
 * up above the heatsink by the difference.
 */
export const airCoolerHeight = (cooler: Part<CoolSpecs>, ram?: Part<RamSpecs> | null): number =>
  (cooler.specs.h ?? 0) + (cooler.specs.rc && ram?.specs.ht ? Math.max(0, Math.ceil(ram.specs.ht - cooler.specs.rc)) : 0);

/** True when the case maker's thickness limit for this position is less than the radiator and its fans. */
export function radiatorTooThick(z: Zone, cooler: Part<CoolSpecs>): boolean {
  const lim = cooler.specs.r ? zoneThickness(z, cooler.specs.r) : undefined;
  return lim !== undefined && radiatorStack(cooler) > lim;
}

/**
 * Order in which radiator positions are recommended: top exhaust first (hot air rises and leaves straight away, and the
 * pump stays below the radiator), then a side bracket beside the board, then the front intake, then side-panel and
 * behind-the-tray brackets, the rear, and last the bottom.
 */
export function radPriority(z: Zone): number {
  if (z.ax === 'h') return z.inw[1] > 0 ? 0 : 5;
  if (z.tray) return 1;
  if (z.ax === 'v') return z.inw[0] < 0 ? 2 : 4;
  return 3;
}

/**
 * Where this AIO's radiator is best mounted in this case: the first fitting position in radPriority order (top exhaust
 * first) that has room for the radiator's thickness and, where the maker gives a limit, the memory under it.
 */
export function recommendedRadPos(b: Pick<ResolvedBuild, 'case' | 'cool' | 'ram' | 'gpuMount'>): string | null {
  const opts = radiatorOptions(b.case, b.cool, b.gpuMount);
  if (!opts.length) return null;
  const zones = opts.map((id) => b.case!.specs.zones.find((z) => z.id === id)!).sort((p, q) => radPriority(p) - radPriority(q));
  const ok = (z: Zone) => {
    if (radiatorTooThick(z, b.cool!)) return false;
    const rl = b.cool!.specs.r ? ramLimit(z, b.cool!.specs.r) : undefined;
    return !(b.ram?.specs.ht && rl !== undefined && b.ram.specs.ht > rl);
  };
  return (zones.find(ok) ?? zones.find((z) => !radiatorTooThick(z, b.cool!)) ?? zones[0]!).id;
}

/** The radiator position actually used: the requested one if valid, else the recommended one (recommendedRadPos). */
export function effectiveRadPos(b: ResolvedBuild): string | null {
  const opts = radiatorOptions(b.case, b.cool, b.gpuMount);
  if (b.radPos && opts.includes(b.radPos)) return b.radPos;
  return recommendedRadPos(b);
}

/** Tallest memory that clears this radiator in this position, where the case maker says. */
export const ramLimit = (z: Zone, len: number): number | undefined => z.rh?.[String(basisLength(z, len))];

/** Max GPU length for this case and mount, lowered if the chosen radiator position reduces it. */
/**
 * Depth (mm, from the far side panel) of the motherboard tray in the preview: the maker's figure where known, else a
 * typical value. Dual-chamber cases keep the power supply and cables behind it.
 */
export function trayDepth(C: CaseSpecs): number {
  return C.tz ?? (C.lay === 'dual' ? Math.max(30, C.W - 195) : C.lay === 'itx' ? 18 : Math.min(28, C.W * 0.12));
}

/** An ATX power supply on its side is 86 mm tall; a rear chamber narrower than this can't hold one. */
const PSU_ON_SIDE_MM = 90;

/**
 * Whether the power supply sits under a shroud at the bottom of the main chamber. True for ordinary towers, and for
 * "dual-chamber" style cases whose space behind the tray is too narrow for a power supply (panoramic-glass cases such
 * as the 3500X or Sky Two put it under a shroud).
 */
export const hasShroud = (C: CaseSpecs) => !C.psu.at && (C.lay === 'std' || (C.lay === 'dual' && trayDepth(C) < PSU_ON_SIDE_MM));

/**
 * Where a graphics card's rear end sits (mm from the rear panel's inside face). Makers measure the longest card from
 * the expansion-slot bracket at the rear panel, so the card starts there, not at the motherboard's edge.
 */
export const GPU_REAR_X = 5;

/** Top (mm from the case top) of a power supply standing against the front panel ('front-up'). */
export const PSU_UP_Y = 60;

export function gpuLimit(c: Part<CaseSpecs>, cooler?: Part<CoolSpecs> | null, radPos?: string | null, mount: GpuMountKind = effectiveGpuMount(c)): number {
  const spec = gpuMountSpec(c, mount);
  // An upright card with no maker figure must at least fit the case's inside height.
  let limit = spec?.len ?? (mount === 'upright' ? Math.min(c.specs.gp, c.specs.H - 40) : c.specs.gp);
  // An upright card stands away from the front and top radiator spots, so radiators don't shorten it.
  if (mount !== 'upright' && c.specs.gpRad && cooler && isAio(cooler) && radPos) {
    // A shorter radiator than the maker lists sits in the same spot, so use the listed one's clearance.
    const z = c.specs.zones.find((q) => q.id === radPos);
    const len = z && cooler.specs.r ? basisLength(z, cooler.specs.r) : cooler.specs.r;
    const reduced = c.specs.gpRad[`${radPos}:${len}`];
    if (reduced !== undefined) limit = Math.min(limit, reduced);
  }
  return limit;
}

/** Rough peak power draw: CPU and video card power plus 120 W for the board, memory, drives and fans. */
export function estimatedWattage(b: Pick<ResolvedBuild, 'cpu' | 'gpu'>): number {
  return (b.cpu?.specs.tdp ?? 0) + (b.gpu?.specs.tdp ?? 0) + 120;
}

/**
 * True when a board of this chipset was sold before this CPU came out, so it may need a BIOS update first.
 * Boards sold today usually have it already, so this is a note, not a problem.
 */
export function mayNeedBios(board: Part<MoboSpecs>, cpu: Part<CpuSpecs>): boolean {
  const chip = board.specs.chipset;
  const n = cpu.name;
  if (!chip || board.specs.sk !== cpu.specs.sk) return false;
  switch (cpu.specs.sk) {
    case 'AM4':
      return /Ryzen \d 5\d{3}/.test(n);
    case 'AM5':
      if (/9850X3D|9950X3D2/.test(n)) return true;
      return /Ryzen \d 9\d{3}/.test(n) && ['A620', 'B650', 'B650E', 'X670', 'X670E'].includes(chip);
    case 'LGA1700':
      if (/i\d-14\d{3}/.test(n)) return true;
      return /i\d-13\d{3}/.test(n) && ['H610', 'B660', 'H670', 'Z690'].includes(chip);
    case 'LGA1851':
      return / Plus$/.test(n);
  }
  return false;
}

/** True unless the cooler lists its sockets and this one isn't among them. LGA1851 takes LGA1700 mounting. */
export function coolerFitsSocket(cooler: Part<CoolSpecs>, socket: string): boolean {
  const sk = cooler.specs.sk;
  if (!sk) return true;
  return sk.includes(socket) || (socket === 'LGA1851' && sk.includes('LGA1700'));
}

/** How many fans of this size the case can hold across all its mounts. */
export function caseFanSlots(c: Part<CaseSpecs>, size: number): number {
  return c.specs.zones.reduce((n, z) => n + (z.opts[String(size)] ?? 0), 0);
}

/** The main drive plus any extra drives. */
export function allDrives(b: ResolvedBuild): Part<StorSpecs>[] {
  return [b.stor as Part<StorSpecs> | null | undefined, ...(b.extraStor ?? [])].filter((d): d is Part<StorSpecs> => !!d);
}

/**
 * Can this case hold a board of this size? A hard rule: the builder never keeps a board the case can't take (a Mini-ITX
 * case such as the NR200P only takes Mini-ITX boards), so the picker hides such boards and the 3D view never has to
 * draw an ATX board inside a small-form-factor case.
 */
export function boardFitsCase(c: Pick<CaseSpecs, 'ff'>, m: Pick<MoboSpecs, 'ff'>): boolean {
  return c.ff.includes(m.ff);
}

/** The reason a board and case can't go together, or null when they can. */
export function boardSizeClash(c: Part<CaseSpecs> | null | undefined, m: Part<MoboSpecs> | null | undefined): string | null {
  if (!c || !m || boardFitsCase(c.specs, m.specs)) return null;
  return `The ${c.name} only takes ${fmList(c.specs.ff)} boards, not ${FORM_FACTOR_LABEL[m.specs.ff]}`;
}

/** Everything that stops these parts working together. */
export function checkCompat(b: ResolvedBuild): Problem[] {
  const out: Problem[] = [];
  const bad = (categories: Category[], message: string, fix?: string) => out.push(fix ? { categories, message, fix } : { categories, message });
  const { case: C, mobo: M, cpu: U, cool: L, ram: R, gpu: G, psu: W } = b;
  const rp = effectiveRadPos(b);

  if (C && M && !boardFitsCase(C.specs, M.specs)) {
    bad(['case', 'mobo'], `${FORM_FACTOR_LABEL[M.specs.ff]} board does not fit this case (it supports ${fmList(C.specs.ff)})`, `Pick a board size this case takes (${fmList(C.specs.ff)}), or a case that takes ${FORM_FACTOR_LABEL[M.specs.ff]} boards`);
  }
  if (C && G) {
    const mount = effectiveGpuMount(C, b.gpuMount);
    const lim = gpuLimit(C, L, rp, mount);
    const how = mount === 'flat' ? '' : ` ${mount === 'vertical' ? 'vertically' : 'upright'}`;
    if (G.specs.l > lim) {
      const base = gpuMountSpec(C, mount)?.len ?? C.specs.gp;
      bad(['case', 'gpu'], `GPU is ${G.specs.l} mm long, this case allows ${lim} mm${how}${lim < base ? ' with that radiator' : ''}`, lim < base ? `Pick a card up to ${lim} mm long, or move the radiator to another position` : `Pick a card up to ${lim} mm long, or a roomier case`);
    }
    const th = gpuMountSpec(C, mount)?.th;
    if (th && G.specs.th && G.specs.th > th) {
      bad(['case', 'gpu'], `GPU is ${G.specs.th} mm thick, this case allows ${th} mm when mounted${how}`, `Pick a card up to ${th} mm thick${gpuMounts(C).length > 1 ? ', or mount it another way' : ''}`);
    }
  }
  if (C && L && !isAio(L)) {
    const m = G ? effectiveGpuMount(C, b.gpuMount) : 'flat';
    const vcc = gpuMountSpec(C, m)?.cc;
    const cc = vcc ? Math.min(vcc, C.specs.cc) : C.specs.cc;
    const h = airCoolerHeight(L, R);
    if (h > cc) {
      const raised = h > (L.specs.h ?? 0) ? ` with its front fan raised ${h - (L.specs.h ?? 0)} mm to clear the memory` : '';
      bad(raised ? ['case', 'cool', 'ram'] : ['case', 'cool'], `Cooler is ${h} mm tall${raised}, this case allows ${cc} mm${cc < C.specs.cc ? ` with the card mounted ${m === 'vertical' ? 'vertically' : 'upright'}` : ''}`, `Pick a cooler up to ${cc} mm tall${raised ? ', or lower memory' : ''}${caseRadiators(C).length ? ', or a liquid cooler' : ''}`);
    }
  }
  const anyRadMount = !!C && !!L && gpuMounts(C).some((m) => radiatorOptions(C, L, m).length > 0);
  if (C && L && isAio(L) && anyRadMount && radiatorOptions(C, L, b.gpuMount).length === 0) {
    bad(['case', 'cool', 'gpu'], `This case has no place for a ${L.specs.r} mm radiator with the graphics card mounted vertically`, 'Mount the card in the motherboard slot, or pick a liquid cooler that fits another position');
  }
  if (C && L && isAio(L) && !anyRadMount) {
    bad(['case', 'cool'], `This case has no mount for a ${L.specs.r} mm radiator`, caseRadiators(C).length ? `Pick a liquid cooler with a ${caseRadiators(C).join(', ')} mm radiator, or an air cooler` : 'Pick an air cooler, or a case with radiator mounts');
  }
  const rz = C && rp ? C.specs.zones.find((z) => z.id === rp) : undefined;
  if (rz && L && isAio(L) && L.specs.r) {
    if (radiatorTooThick(rz, L)) {
      bad(['case', 'cool'], `The radiator and its fans are ${radiatorStack(L)} mm thick; the ${rz.label.toLowerCase()} position takes ${zoneThickness(rz, L.specs.r)} mm`, 'Move the radiator to another position, or pick a slimmer liquid cooler');
    }
    const rl = ramLimit(rz, L.specs.r);
    if (R?.specs.ht && rl !== undefined && R.specs.ht > rl) {
      bad(['case', 'cool', 'ram'], `Memory is ${R.specs.ht} mm tall; with a ${L.specs.r} mm radiator at the ${rz.label.toLowerCase()} this case clears ${rl} mm`, `Move the radiator to another position, or pick memory up to ${rl} mm tall`);
    }
  }
  if (C && W) {
    const fits = C.specs.psu.t.includes(W.specs.ff) || (C.specs.psu.sfx && (W.specs.ff === 'SFX' || W.specs.ff === 'SFX-L'));
    if (!fits) {
      bad(['case', 'psu'], `${W.specs.ff} power supplies do not fit this case (it takes ${C.specs.psu.t.join(' / ')})`, `Pick a power supply this case takes (${C.specs.psu.t.join(' or ')})`);
    } else if (W.specs.len > C.specs.psu.len) {
      bad(['case', 'psu'], `PSU is ${W.specs.len} mm long, this case allows ${C.specs.psu.len} mm`, `Pick a power supply up to ${C.specs.psu.len} mm long`);
    }
  }
  if (C && b.fan) {
    const F = b.fan.specs;
    const slots = caseFanSlots(C, F.size);
    const other = F.size === 140 ? 120 : 140;
    if (slots === 0) bad(['case', 'fan'], `This case has no ${F.size} mm fan mounts`, caseFanSlots(C, other) ? `Pick ${other} mm fans` : undefined);
    else if (F.n > slots) bad(['case', 'fan'], `This pack has ${F.n} fans but the case has room for ${slots} × ${F.size} mm`, `Pick a smaller pack (up to ${slots} fans)`);
    else if (F.uni) {
      // One frame holding F.uni fans: it needs a position that takes exactly that many in a row (a 2-fan spot is too
      // short; a 4-fan spot's fan holes are spaced for single fans).
      const fits = uniPositions(C.specs, F);
      const frame = `one ${F.uni * F.size} mm frame holding ${F.uni} fans`;
      if (!fits.length) bad(['case', 'fan'], `This fan is ${frame}; no position in this case takes exactly ${F.uni} × ${F.size} mm fans`, `Pick single ${F.size} mm fans or a pack`);
    }
  }
  if (M && U && M.specs.sk !== U.specs.sk) bad(['mobo', 'cpu'], `CPU is ${U.specs.sk}, board is ${M.specs.sk}`, `Pick an ${U.specs.sk} board, or an ${M.specs.sk} CPU`);
  if (M && R && M.specs.mem !== R.specs.mem) bad(['mobo', 'ram'], `Memory is ${R.specs.mem}, board takes ${M.specs.mem}`, `Pick ${M.specs.mem} memory`);
  if (M && R && R.specs.k > M.specs.ram) bad(['mobo', 'ram'], `Board has only ${M.specs.ram} memory slots`, `Pick a kit of ${M.specs.ram} sticks or fewer`);
  if (L && U && L.specs.tdp != null && L.specs.tdp < U.specs.tdp) bad(['cool', 'cpu'], `Cooler is rated ${L.specs.tdp} W, CPU is ${U.specs.tdp} W`, `Pick a cooler rated for ${U.specs.tdp} W or more`);
  if (L && U && !coolerFitsSocket(L, U.specs.sk)) bad(['cool', 'cpu'], `Cooler does not list support for ${U.specs.sk} (it lists ${L.specs.sk!.join(', ')})`, `Pick a cooler that lists ${U.specs.sk}, or check whether the maker sells a mounting kit for it`);
  if (M && M.specs.m2 != null) {
    const m2 = allDrives(b).filter((d) => d.specs.m === 1).length;
    if (m2 > M.specs.m2) bad(['mobo', 'stor'], `The build has ${m2} M.2 drives but this board has ${M.specs.m2} M.2 slot${M.specs.m2 === 1 ? '' : 's'}`, `Remove ${m2 - M.specs.m2} M.2 drive${m2 - M.specs.m2 === 1 ? '' : 's'}, use a SATA drive instead, or pick a board with more M.2 slots`);
  }
  if (W) {
    const need = estimatedWattage(b);
    if (W.specs.w < need) bad(['psu', 'cpu', 'gpu'], `PSU may be too small (about ${need} W needed)`, `Pick a power supply of at least ${Math.ceil(need / 50) * 50} W`);
  }
  return out;
}

/** Non-blocking information about the build. */
export function buildNotes(b: ResolvedBuild): string[] {
  const notes: string[] = [];
  const { case: C, cool: L, psu: W, cpu: U, gpu: G, mobo: M } = b;
  if (C && b.fan?.specs.uni) {
    const fits = uniPositions(C.specs, b.fan.specs);
    if (fits.length)
      notes.push(`The fan is one ${b.fan.specs.uni * b.fan.specs.size} mm frame holding ${b.fan.specs.uni} fans: it fits the ${fits.map((z) => z.label.toLowerCase()).join(' or ')} position only, and the other positions need their own fans`);
  }
  if (M && U && mayNeedBios(M, U)) {
    notes.push(`The ${M.specs.chipset} board may need a BIOS update before it will start with this CPU. Check the board's CPU support list; boards sold now often have it already`);
  }
  if (U && U.specs.igpu === 0 && !G) notes.push('This CPU has no built-in graphics, so the build needs a video card');
  if (L && U && L.specs.tdp == null) {
    notes.push(`The cooler's maker doesn't publish a heat rating, so check reviews to be sure it suits a ${U.specs.tdp} W CPU`);
  }
  if (G?.specs.psu && W && W.specs.w < G.specs.psu) {
    notes.push(`The video card's maker recommends at least a ${G.specs.psu} W power supply`);
  }
  if (L && !isAio(L) && L.specs.rc && b.ram?.specs.ht && b.ram.specs.ht > L.specs.rc) {
    const up = Math.ceil(b.ram.specs.ht - L.specs.rc);
    notes.push(`The memory is ${b.ram.specs.ht} mm tall and the cooler's front fan clears ${L.specs.rc} mm. Slide the fan up ${up} mm, which makes the cooler ${airCoolerHeight(L, b.ram)} mm tall, or pick lower memory`);
  }
  if (!C) return notes;
  const rp = effectiveRadPos(b);
  const zone = rp ? C.specs.zones.find((z) => z.id === rp) : undefined;
  if (L && isAio(L) && zone) {
    notes.push(`Radiator: ${L.specs.r} mm mounted at ${zone.label.toLowerCase()}`);
    if (radiatorFit(zone, L.specs.r!) === 'inferred') {
      notes.push(`The case maker doesn't list a ${L.specs.r} mm radiator there, only longer ones. It bolts to the same fan holes and leaves a fan space free`);
    }
    const rn = zone.rn?.[String(basisLength(zone, L.specs.r!))];
    if (rn) notes.push(rn);
    const top = zone.ax === 'h' && zone.inw[1] > 0;
    const R = b.ram;
    if (top && R && ramLimit(zone, L.specs.r!) === undefined && (R.specs.ht ?? 0) >= 44) {
      notes.push(`The memory is ${R.specs.ht} mm tall and the radiator is on top. The case maker doesn't give a memory clearance there, so check reviews of this case, or mount the radiator at the front`);
    }
    if (zoneThickness(zone, L.specs.r!) !== undefined && !radiatorTooThick(zone, L)) {
      notes.push(`Radiator and fans: ${radiatorStack(L)} mm thick${L.specs.t ? '' : ' (typical size; the maker figure is not in our list)'}, within the ${zoneThickness(zone, L.specs.r!)} mm this position takes`);
    }
  }
  if (G) {
    const mount = effectiveGpuMount(C, b.gpuMount);
    const spec = gpuMountSpec(C, mount);
    if (spec && spec.riser === 0) {
      notes.push(`Mounting the video card ${mount === 'vertical' ? 'vertically' : 'upright'} needs a riser cable and bracket, sold separately${spec.kit ? ` (${spec.kit})` : ''}. Pick a PCIe 4.0 riser or better`);
    } else if (spec) {
      notes.push(`The case comes with the riser cable that connects the ${mount} video card to the board`);
    }
    if (spec?.th && !G.specs.th) {
      notes.push(`This case takes cards up to ${spec.th} mm thick when mounted ${mount === 'vertical' ? 'vertically' : 'upright'}. The card's thickness isn't in our list yet, so check it on the maker's page`);
    }
    if (mount === 'vertical' && !spec?.th) {
      notes.push(`A vertical card sits close to the glass. Leave at least a finger's width between its fans and the panel; very thick cards can run hot`);
    }
  }
  if (W && C.specs.psu.sfx && (W.specs.ff === 'SFX' || W.specs.ff === 'SFX-L')) {
    notes.push('An SFX power supply in this case needs an ATX adapter bracket');
  }
  return notes;
}

/**
 * The fastest memory the processor runs without overclocking (MT/s), from the CPU maker's spec pages. Faster kits work,
 * but only once their XMP or EXPO profile is turned on in the BIOS. Undefined when the family isn't known.
 */
export function cpuMemSpeed(cpu: Part<CpuSpecs>, mem: string): number | undefined {
  const n = cpu.name;
  if (mem === 'DDR4') return cpu.specs.sk === 'AM4' || cpu.specs.sk === 'LGA1700' ? 3200 : undefined;
  if (mem !== 'DDR5') return undefined;
  switch (cpu.specs.sk) {
    case 'AM5':
      if (/Ryzen \d 9\d{3}/.test(n)) return 5600;
      if (/Ryzen \d [78]\d{3}/.test(n)) return 5200;
      return undefined;
    case 'LGA1700': {
      const m = /i(\d)-(1[234])(\d)\d{2}/.exec(n);
      if (!m) return undefined;
      const [, tier, gen, model] = m;
      if (gen === '12') return 4800;
      // 13th and 14th gen: the i3 and the i5s below x600 are built on the 12th gen die and keep its 4800 limit.
      return tier === '3' || (tier === '5' && Number(model) < 6) ? 4800 : 5600;
    }
    case 'LGA1851':
      return / Plus$/.test(n) ? 7200 : 6400;
  }
  return undefined;
}

/** Chipsets that can't raise memory above the CPU's standard speed (no XMP). */
const NO_MEMORY_OC = ['H610'];
/** Board chipsets with no PCIe 5.0 M.2 slot, so a PCIe 5.0 drive runs at PCIe 4.0 speed (or 3.0 on some B840 slots). */
const NO_GEN5_M2 = ['A520', 'B550', 'X570', 'X570S', 'A620', 'B840', 'H610', 'B660', 'B760'];
/** Ryzen 8000 desktop chips (Phoenix) have PCIe 4.0 lanes only. */
const gen4OnlyCpu = (cpu: Part<CpuSpecs>) => cpu.specs.sk === 'AM5' && /Ryzen \d 8\d{3}/.test(cpu.name);

/**
 * Things that work together but need something done, or cost speed: shown apart from problems (which stop the build
 * working) and plain notes. Each says which parts it is about and what to do.
 */
export function buildWarnings(b: ResolvedBuild): Problem[] {
  const out: Problem[] = [];
  const { mobo: M, cpu: U, ram: R, cool: L } = b;
  if (R?.specs.speed && U && (!M || M.specs.mem === R.specs.mem)) {
    const max = cpuMemSpeed(U, R.specs.mem);
    if (max && R.specs.speed > max) {
      if (M?.specs.chipset && NO_MEMORY_OC.includes(M.specs.chipset)) {
        out.push({
          categories: ['mobo', 'ram'],
          message: `${M.specs.chipset} boards can't run memory faster than the CPU's standard ${max} MT/s, so this ${R.specs.speed} MT/s kit will run at ${max} MT/s`,
          fix: `Fine as it is, just slower. For full speed, pick an ${U.specs.sk} board with a ${M.specs.sk === 'LGA1700' ? 'B760 or Z790' : 'B-series or Z-series'} chipset`,
        });
      } else {
        const profile = U.specs.sk.startsWith('AM') ? 'EXPO' : 'XMP';
        out.push({
          categories: ['cpu', 'ram'],
          message: `The memory is rated ${R.specs.speed} MT/s, above the ${max} MT/s this CPU runs as standard. It starts at ${max} MT/s until you turn on its ${profile} profile`,
          fix: `After the first start, turn on ${profile} in the BIOS (one setting). Or pick ${max} MT/s memory`,
        });
      }
    }
  }
  if (M || U) {
    const slow = allDrives(b).filter((d) => d.specs.m === 1 && d.specs.if === 'PCIe 5.0');
    const byBoard = M?.specs.chipset && NO_GEN5_M2.includes(M.specs.chipset);
    const byCpu = U && gen4OnlyCpu(U);
    if (slow.length && (byBoard || byCpu)) {
      const who = byBoard ? `the ${M!.specs.chipset} board has no PCIe 5.0 M.2 slot` : `${U!.name} has PCIe 4.0 lanes only`;
      out.push({
        categories: byBoard ? ['mobo', 'stor'] : ['cpu', 'stor'],
        message: `The PCIe 5.0 drive${slow.length > 1 ? 's' : ''} will run at PCIe 4.0 speed at best, because ${who}`,
        fix: 'It still works. A PCIe 4.0 drive costs less and is just as fast here',
      });
    }
  }
  if (U && !L) {
    out.push({
      categories: ['cpu', 'cool'],
      message: 'No CPU cooler picked. Many CPUs, including most unlocked (K, X and X3D) ones, come without one',
      fix: "Add a cooler, unless the CPU's box lists one",
    });
  }
  return out;
}

/** Board footprint for drawing. */
export const boardSize = (m: Part<MoboSpecs>): [number, number] => BOARD_SIZE[m.specs.ff];
