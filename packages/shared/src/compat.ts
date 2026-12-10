import {
  BOARD_SIZE,
  FORM_FACTOR_LABEL,
  type CaseSpecs,
  type Category,
  type CoolSpecs,
  type CpuSpecs,
  type GpuSpecs,
  type MoboSpecs,
  type Part,
  type Problem,
  type PsuSpecs,
  type RamSpecs,
} from './types';

export interface ResolvedBuild {
  case?: Part<CaseSpecs> | null;
  mobo?: Part<MoboSpecs> | null;
  cpu?: Part<CpuSpecs> | null;
  cool?: Part<CoolSpecs> | null;
  ram?: Part<RamSpecs> | null;
  gpu?: Part<GpuSpecs> | null;
  stor?: Part | null;
  psu?: Part<PsuSpecs> | null;
  /** Chosen radiator position (zone id). Ignored if the case cannot mount the radiator there. */
  radPos?: string | null;
}

/** Fan size a radiator of this length is built around. 140 and 280 mm radiators use 140 mm fans. */
export const radBase = (len: number): 120 | 140 => (len === 140 || len === 280 ? 140 : 120);
/** Number of fans on a radiator of this length. */
export const radFans = (len: number): number => len / radBase(len);

export const isAio = (cooler?: Part<CoolSpecs> | null): boolean => cooler?.type === 'AIO';

const fmList = (a: string[]) => a.map((f) => FORM_FACTOR_LABEL[f as keyof typeof FORM_FACTOR_LABEL] ?? f).join(', ');

/** Zone ids where this case can mount this AIO's radiator (right length and enough fan slots). */
export function radiatorOptions(c?: Part<CaseSpecs> | null, cooler?: Part<CoolSpecs> | null): string[] {
  if (!c || !cooler || !isAio(cooler) || !cooler.specs.r) return [];
  const len = cooler.specs.r;
  return c.specs.zones
    .filter((z) => z.rad.includes(len) && (z.opts[String(radBase(len))] ?? 0) >= radFans(len))
    .map((z) => z.id);
}

/** The radiator position actually used: the requested one if valid, else the first valid position. */
export function effectiveRadPos(b: ResolvedBuild): string | null {
  const opts = radiatorOptions(b.case, b.cool);
  return b.radPos && opts.includes(b.radPos) ? b.radPos : (opts[0] ?? null);
}

/** Max GPU length for this case, lowered if the chosen radiator position reduces it. */
export function gpuLimit(c: Part<CaseSpecs>, cooler?: Part<CoolSpecs> | null, radPos?: string | null): number {
  let limit = c.specs.gp;
  if (c.specs.gpRad && cooler && isAio(cooler) && radPos) {
    const reduced = c.specs.gpRad[`${radPos}:${cooler.specs.r}`];
    if (reduced !== undefined) limit = Math.min(limit, reduced);
  }
  return limit;
}

/** True unless the cooler lists its sockets and this one isn't among them. LGA1851 takes LGA1700 mounting. */
export function coolerFitsSocket(cooler: Part<CoolSpecs>, socket: string): boolean {
  const sk = cooler.specs.sk;
  if (!sk) return true;
  return sk.includes(socket) || (socket === 'LGA1851' && sk.includes('LGA1700'));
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
    const lim = gpuLimit(C, L, rp);
    if (G.specs.l > lim) {
      bad(['case', 'gpu'], `GPU is ${G.specs.l} mm long, this case allows ${lim} mm${lim < C.specs.gp ? ' with that radiator' : ''}`);
    }
  }
  if (C && L && !isAio(L) && (L.specs.h ?? 0) > C.specs.cc) {
    bad(['case', 'cool'], `Cooler is ${L.specs.h} mm tall, this case allows ${C.specs.cc} mm`);
  }
  if (C && L && isAio(L) && radiatorOptions(C, L).length === 0) {
    bad(['case', 'cool'], `This case has no mount for a ${L.specs.r} mm radiator`);
  }
  if (C && W) {
    const fits = C.specs.psu.t.includes(W.specs.ff) || (C.specs.psu.sfx && (W.specs.ff === 'SFX' || W.specs.ff === 'SFX-L'));
    if (!fits) {
      bad(['case', 'psu'], `${W.specs.ff} power supplies do not fit this case (it takes ${C.specs.psu.t.join(' / ')})`);
    } else if (W.specs.len > C.specs.psu.len) {
      bad(['case', 'psu'], `PSU is ${W.specs.len} mm long, this case allows ${C.specs.psu.len} mm`);
    }
  }
  if (M && U && M.specs.sk !== U.specs.sk) bad(['mobo', 'cpu'], `CPU is ${U.specs.sk}, board is ${M.specs.sk}`);
  if (M && R && M.specs.mem !== R.specs.mem) bad(['mobo', 'ram'], `Memory is ${R.specs.mem}, board takes ${M.specs.mem}`);
  if (M && R && R.specs.k > M.specs.ram) bad(['mobo', 'ram'], `Board has only ${M.specs.ram} memory slots`);
  if (L && U && L.specs.tdp != null && L.specs.tdp < U.specs.tdp) bad(['cool', 'cpu'], `Cooler is rated ${L.specs.tdp} W, CPU is ${U.specs.tdp} W`);
  if (L && U && !coolerFitsSocket(L, U.specs.sk)) bad(['cool', 'cpu'], `Cooler does not list support for ${U.specs.sk} (it lists ${L.specs.sk!.join(', ')})`);
  if (W) {
    const need = (U?.specs.tdp ?? 0) + (G?.specs.tdp ?? 0) + 120;
    if (W.specs.w < need) bad(['psu', 'cpu', 'gpu'], `PSU may be too small (about ${need} W needed)`);
  }
  return out;
}

/** Non-blocking information about the build. */
export function buildNotes(b: ResolvedBuild): string[] {
  const notes: string[] = [];
  const { case: C, cool: L, psu: W, cpu: U, gpu: G } = b;
  if (U && U.specs.igpu === 0 && !G) notes.push('This CPU has no built-in graphics, so the build needs a video card');
  if (L && U && L.specs.tdp == null) {
    notes.push(`The cooler's maker doesn't publish a heat rating, so check reviews to be sure it suits a ${U.specs.tdp} W CPU`);
  }
  if (G?.specs.psu && W && W.specs.w < G.specs.psu) {
    notes.push(`The video card's maker recommends at least a ${G.specs.psu} W power supply`);
  }
  if (!C) return notes;
  const rp = effectiveRadPos(b);
  const zone = rp ? C.specs.zones.find((z) => z.id === rp) : undefined;
  if (L && isAio(L) && zone) {
    notes.push(`Radiator: ${L.specs.r} mm mounted at ${zone.label.toLowerCase()}`);
    const rn = zone.rn?.[String(L.specs.r)];
    if (rn) notes.push(rn);
  }
  if (W && C.specs.psu.sfx && (W.specs.ff === 'SFX' || W.specs.ff === 'SFX-L')) {
    notes.push('An SFX power supply in this case needs an ATX adapter bracket');
  }
  return notes;
}

/** Board footprint for drawing. */
export const boardSize = (m: Part<MoboSpecs>): [number, number] => BOARD_SIZE[m.specs.ff];
