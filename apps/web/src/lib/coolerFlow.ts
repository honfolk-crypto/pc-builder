import type { CaseSpecs, CoolSpecs, FanState, Part, Zone } from '@pcbuilder/shared';

export interface CoolerFlow {
  /** One plain sentence on which way the cooler moves air. */
  text: string;
  /** True when the case fans work against the cooler (for example a rear intake blowing back at a tower cooler). */
  clash: boolean;
}

/** Air coolers this low (mm) have the fan on top, blowing down at the board. */
export const LOW_PROFILE_MM = 70;

const short = (label: string) => label.replace(/ \(.*\)/, '');
/** The rear wall mount: an edge-on mount on the rear (left in the flat plan) wall, air pointing into the case at +x. */
const isRear = (z: Zone) => z.ax === 'v' && z.inw[0] === 1;

/**
 * Which way the CPU cooler moves air in this case. A tower air cooler pulls air in from the front of the case and
 * pushes it out of the back of its fins, towards the rear fan. A low-profile cooler blows down onto the board. An AIO
 * moves air through its radiator the way that position's fans are set: in (cool outside air through the radiator) or
 * out (CPU heat straight out of the case).
 */
export function coolerFlow(c: Part<CaseSpecs> | null, L: Part<CoolSpecs> | null, radPos: string | null, fans: FanState): CoolerFlow | null {
  if (!L) return null;
  if (L.type === 'AIO') {
    const z = c && radPos ? c.specs.zones.find((q) => q.id === radPos) : undefined;
    const zs = z ? fans[z.id] : undefined;
    if (!z || !zs) return { text: 'Liquid cooler: pick a radiator spot to see which way its air goes.', clash: false };
    return zs.dir === 'in'
      ? { text: `Liquid cooler: the ${short(z.label).toLowerCase()} radiator is an intake, pulling outside air in through it. The CPU runs coolest this way, but the air it lets in is a little warmer.`, clash: false }
      : { text: `Liquid cooler: the ${short(z.label).toLowerCase()} radiator is an exhaust, pushing the CPU's heat straight out of the case.`, clash: false };
  }
  if ((L.specs.h ?? 150) <= LOW_PROFILE_MM) return { text: 'CPU cooler: the fan on top blows down onto the CPU and the board around it.', clash: false };
  const rear = c?.specs.zones.find(isRear);
  const rz = rear ? fans[rear.id] : undefined;
  const on = rz?.slots.some((f) => f.on);
  if (rear && rz && on && rz.dir === 'in') {
    return { text: 'CPU cooler: blows front to rear, but the rear fan is set to intake and pushes back against it. Set the rear fan to exhaust.', clash: true };
  }
  return {
    text: rear && rz && on ? 'CPU cooler: blows front to rear through the heatsink, straight into the rear exhaust fan.' : 'CPU cooler: blows front to rear through the heatsink, towards the back of the case.',
    clash: false,
  };
}
