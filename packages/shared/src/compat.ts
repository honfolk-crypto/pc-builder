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
  return out.length ? out : ['flat'];
}

/** The mount actually used: the requested one if the case has it, else the case's usual one. */
export function effectiveGpuMount(c: Part<CaseSpecs> | null | undefined, want?: GpuMountKind | null): GpuMountKind {
  const all = gpuMounts(c);
  return want && all.includes(want) ? want : all[0]!;
}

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
export function radiatorOptions(c?: Part<CaseSpecs> | null, cooler?: Part<CoolSpecs> | null): string[] {
  if (!c || !cooler || !isAio(cooler) || !cooler.specs.r) return [];
  const len = cooler.specs.r;
  return c.specs.zones.filter((z) => radiatorFit(z, len)).map((z) => z.id);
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
export function recommendedRadPos(b: Pick<ResolvedBuild, 'case' | 'cool' | 'ram'>): string | null {
  const opts = radiatorOptions(b.case, b.cool);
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
  const opts = radiatorOptions(b.case, b.cool);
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

/** Everything that stops these parts working together. */
export function checkCompat(b: ResolvedBuild): Problem[] {
  const out: Problem[] = [];
  const bad = (categories: Category[], message: string) => out.push({ categories, message });
  const { case: C, mobo: M, cpu: U, cool: L, ram: R, gpu: G, psu: W } = b;
  const rp = effectiveRadPos(b);

  if (C && M && !C.specs.ff.includes(M.specs.ff)) {
    bad(['case', 'mobo'], `${FORM_FACTOR_LABEL[M.specs.ff]} board does not fit this case (it supports ${fmList(C.specs.ff)})`);
  }
  if (C && G) {
    const mount = effectiveGpuMount(C, b.gpuMount);
    const lim = gpuLimit(C, L, rp, mount);
    const how = mount === 'flat' ? '' : ` ${mount === 'vertical' ? 'vertically' : 'upright'}`;
    if (G.specs.l > lim) {
      const base = gpuMountSpec(C, mount)?.len ?? C.specs.gp;
      bad(['case', 'gpu'], `GPU is ${G.specs.l} mm long, this case allows ${lim} mm${how}${lim < base ? ' with that radiator' : ''}`);
    }
    const th = gpuMountSpec(C, mount)?.th;
    if (th && G.specs.th && G.specs.th > th) {
      bad(['case', 'gpu'], `GPU is ${G.specs.th} mm thick, this case allows ${th} mm when mounted${how}`);
    }
  }
  if (C && L && !isAio(L)) {
    const m = G ? effectiveGpuMount(C, b.gpuMount) : 'flat';
    const vcc = gpuMountSpec(C, m)?.cc;
    const cc = vcc ? Math.min(vcc, C.specs.cc) : C.specs.cc;
    const h = airCoolerHeight(L, R);
    if (h > cc) {
      const raised = h > (L.specs.h ?? 0) ? ` with its front fan raised ${h - (L.specs.h ?? 0)} mm to clear the memory` : '';
      bad(raised ? ['case', 'cool', 'ram'] : ['case', 'cool'], `Cooler is ${h} mm tall${raised}, this case allows ${cc} mm${cc < C.specs.cc ? ` with the card mounted ${m === 'vertical' ? 'vertically' : 'upright'}` : ''}`);
    }
  }
  if (C && L && isAio(L) && radiatorOptions(C, L).length === 0) {
    bad(['case', 'cool'], `This case has no mount for a ${L.specs.r} mm radiator`);
  }
  const rz = C && rp ? C.specs.zones.find((z) => z.id === rp) : undefined;
  if (rz && L && isAio(L) && L.specs.r) {
    if (radiatorTooThick(rz, L)) {
      bad(['case', 'cool'], `The radiator and its fans are ${radiatorStack(L)} mm thick; the ${rz.label.toLowerCase()} position takes ${zoneThickness(rz, L.specs.r)} mm`);
    }
    const rl = ramLimit(rz, L.specs.r);
    if (R?.specs.ht && rl !== undefined && R.specs.ht > rl) {
      bad(['case', 'cool', 'ram'], `Memory is ${R.specs.ht} mm tall; with a ${L.specs.r} mm radiator at the ${rz.label.toLowerCase()} this case clears ${rl} mm`);
    }
  }
  if (C && W) {
    const fits = C.specs.psu.t.includes(W.specs.ff) || (C.specs.psu.sfx && (W.specs.ff === 'SFX' || W.specs.ff === 'SFX-L'));
    if (!fits) {
      bad(['case', 'psu'], `${W.specs.ff} power supplies do not fit this case (it takes ${C.specs.psu.t.join(' / ')})`);
    } else if (W.specs.len > C.specs.psu.len) {
      bad(['case', 'psu'], `PSU is ${W.specs.len} mm long, this case allows ${C.specs.psu.len} mm`);
    }
  }
  if (C && b.fan) {
    const F = b.fan.specs;
    const slots = caseFanSlots(C, F.size);
    if (slots === 0) bad(['case', 'fan'], `This case has no ${F.size} mm fan mounts`);
    else if (F.n > slots) bad(['case', 'fan'], `This pack has ${F.n} fans but the case has room for ${slots} × ${F.size} mm`);
  }
  if (M && U && M.specs.sk !== U.specs.sk) bad(['mobo', 'cpu'], `CPU is ${U.specs.sk}, board is ${M.specs.sk}`);
  if (M && R && M.specs.mem !== R.specs.mem) bad(['mobo', 'ram'], `Memory is ${R.specs.mem}, board takes ${M.specs.mem}`);
  if (M && R && R.specs.k > M.specs.ram) bad(['mobo', 'ram'], `Board has only ${M.specs.ram} memory slots`);
  if (L && U && L.specs.tdp != null && L.specs.tdp < U.specs.tdp) bad(['cool', 'cpu'], `Cooler is rated ${L.specs.tdp} W, CPU is ${U.specs.tdp} W`);
  if (L && U && !coolerFitsSocket(L, U.specs.sk)) bad(['cool', 'cpu'], `Cooler does not list support for ${U.specs.sk} (it lists ${L.specs.sk!.join(', ')})`);
  if (M && M.specs.m2 != null) {
    const m2 = allDrives(b).filter((d) => d.specs.m === 1).length;
    if (m2 > M.specs.m2) bad(['mobo', 'stor'], `The build has ${m2} M.2 drives but this board has ${M.specs.m2} M.2 slot${M.specs.m2 === 1 ? '' : 's'}`);
  }
  if (W) {
    const need = estimatedWattage(b);
    if (W.specs.w < need) bad(['psu', 'cpu', 'gpu'], `PSU may be too small (about ${need} W needed)`);
  }
  return out;
}

/** Non-blocking information about the build. */
export function buildNotes(b: ResolvedBuild): string[] {
  const notes: string[] = [];
  const { case: C, cool: L, psu: W, cpu: U, gpu: G, mobo: M } = b;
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

/** Board footprint for drawing. */
export const boardSize = (m: Part<MoboSpecs>): [number, number] => BOARD_SIZE[m.specs.ff];
