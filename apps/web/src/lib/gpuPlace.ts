import { effectiveGpuMount, GPU_REAR_X, hasShroud, gpuLimit, gpuMountSpec, gpuThickness, type CaseSpecs, type CoolSpecs, type GpuMountKind, type GpuSpecs, type Part } from '@pcbuilder/shared';

/** Where the graphics card sits, in case mm (x rear to front, y top to bottom), as seen through the glass. */
export interface GpuPlace {
  mount: GpuMountKind;
  /** The card's outline as drawn from the glass side. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Thickness (mm): towards the glass for a flat or upright card, away from it for a vertical one. */
  th: number;
  /** Height of the card's board and cooler across the slot (mm), which makers rarely publish. */
  cardH: number;
  /** Longest card the case allows this way. */
  lim: number;
}

/** Card height across the slot: the maker's figure, or typically about 125 mm, 140 mm for long cards. */
export const gpuCardHeight = (g: Part<GpuSpecs>) => g.specs.h ?? (g.specs.l >= 300 ? 140 : 125);

/**
 * Place the card. flatY is the top of the card when it plugs into the board (just above the x16 slot line).
 * A vertical card hangs low, facing the glass, just above the PSU shroud or bottom fans; an upright card stands at the front.
 */
export function placeGpu(c: Part<CaseSpecs>, g: Part<GpuSpecs>, cool: Part<CoolSpecs> | null, radPos: string | null, want: GpuMountKind | null | undefined, flatY: number): GpuPlace {
  const C = c.specs;
  const mount = effectiveGpuMount(c, want);
  const spec = gpuMountSpec(c, mount);
  const lim = gpuLimit(c, cool, radPos, mount);
  const th = gpuThickness(g);
  const cardH = gpuCardHeight(g);
  const gx = GPU_REAR_X;
  if (mount === 'vertical') {
    // Lowest thing the card must clear: the PSU shroud in a standard case, else the bottom fans.
    // A radiator at the bottom pushes its fans up by its thickness.
    const radUp = (id: string) => (cool?.type === 'AIO' && radPos === id ? (cool.specs.t ?? 27) + 1 : 0);
    const bottomFans = C.zones.filter((z) => z.ax === 'h' && z.inw[1] < 0).map((z) => z.y - radUp(z.id));
    const floor = hasShroud(C) ? C.H - 96 : Math.min(C.H - 12, ...bottomFans);
    // Usually the card stays below the CPU area. Where the maker gives a lower cooler limit for this mount (NR200P:
    // 76 mm), the card sits in front of the board, so it only has to clear what is below it.
    const top = spec?.cc ? C.bd.y : C.bd.y + 120;
    const y = spec?.y ?? Math.max(top, floor - 8 - cardH);
    return { mount, x: gx, y, w: g.specs.l, h: cardH, th, cardH, lim };
  }
  if (mount === 'upright') {
    // Without a maker position, stand it just behind the front fans, leaving room for a radiator there.
    const front = Math.min(C.D, ...C.zones.filter((z) => z.ax === 'v' && z.inw[0] < 0).map((z) => z.x));
    const x = spec?.x ?? (front < C.D ? front - 40 - th : C.D - 30 - th);
    const floorFans = C.zones.filter((z) => z.ax === 'h' && z.inw[1] < 0 && z.x + (z.w ?? 0) > x && z.x < x + th).map((z) => z.y - 3);
    // A maker position gives the lowest the card stands (on the PSU shroud in the SUP 01); a card shorter than the
    // longest allowed sits centred in that space, as the bracket's raised position allows.
    const bottom = spec?.y !== undefined ? spec.y - Math.max(0, Math.round(((spec.len ?? lim) - g.specs.l) / 2)) : Math.min(C.H - 15, ...floorFans);
    return { mount, x, y: bottom - g.specs.l, w: th, h: g.specs.l, th, cardH, lim };
  }
  return { mount, x: gx, y: flatY, w: g.specs.l, h: th, th, cardH, lim };
}

/** Where the PSU shroud ends towards the front: short of an upright card standing at the front. */
export function shroudEnd(C: CaseSpecs): number {
  const up = C.gm?.find((m) => m.kind === 'upright');
  // A card that stands on the shroud (its lowest point is above the shroud) leaves the shroud running to the front.
  if (up && up.y !== undefined && up.y <= C.H - 96) return C.D - 6;
  return up ? (up.x ?? C.D - 120) - 6 : C.D - 60;
}
