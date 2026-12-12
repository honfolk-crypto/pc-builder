import { allDrives, estimatedWattage, type ResolvedBuild } from './compat';
import type { FanState } from './fans';
import type { FormFactor } from './types';

/** One line of the power estimate. */
export interface PowerItem {
  /** Which part it is for, so the table can match it to a row. */
  key: 'cpu' | 'gpu' | 'mobo' | 'ram' | 'stor' | 'fans' | 'cool' | 'usb';
  label: string;
  watts: number;
  /** A short note on where the number comes from. */
  note: string;
}

export interface PowerEstimate {
  items: PowerItem[];
  /** Everything at full load at once, in watts. */
  peak: number;
  /** A rough figure for a typical gaming session, in watts (CPU and card rarely both max out). */
  gaming: number;
  /** Smallest power supply we'd suggest, rounded up to the next 50 W. */
  recommendedPsu: number;
  /** The video card maker's own recommendation, when it is higher than ours. */
  gpuMakerPsu: number | null;
}

/** Typical draw of the board itself (chipset, VRM losses, onboard audio and network), by size. */
const BOARD_W: Record<FormFactor, number> = { ITX: 30, mATX: 40, ATX: 50, EATX: 60 };
/** Per part, from typical maker figures: a DDR5 stick, an NVMe drive, a SATA SSD, a 3.5" hard drive, a case fan. */
const STICK_W = 4;
const NVME_W = 7;
const SATA_SSD_W = 4;
const HDD_W = 8;
const FAN_W = 2;
const LIT_FAN_W = 3;
const PUMP_W = 6;
const PUMP_LCD_W = 9;
const AIR_FAN_W = 2;
const USB_W = 10;

const up50 = (w: number) => Math.ceil(w / 50) * 50;

/**
 * Estimated power use of the build, part by part. CPU and graphics card use their rated power (for Intel, the turbo
 * limit), the rest typical figures. The suggested power supply leaves about 30% headroom over the peak (and never
 * less than the compatibility check asks for), so it runs quietly and copes with the short spikes modern cards make.
 */
export function estimatePower(b: ResolvedBuild, fans: FanState = {}): PowerEstimate {
  const items: PowerItem[] = [];
  const { cpu: U, gpu: G, mobo: M, ram: R, cool: L } = b;
  if (U) items.push({ key: 'cpu', label: 'Processor', watts: U.specs.tdp, note: 'rated power at full boost' });
  if (G) items.push({ key: 'gpu', label: 'Graphics card', watts: G.specs.tdp, note: 'board power' });
  if (M) items.push({ key: 'mobo', label: 'Motherboard', watts: BOARD_W[M.specs.ff] ?? 50, note: `typical ${M.specs.ff} board` });
  if (R) items.push({ key: 'ram', label: 'Memory', watts: R.specs.k * STICK_W + (R.specs.rgb ? R.specs.k : 0), note: `${R.specs.k} stick${R.specs.k === 1 ? '' : 's'}${R.specs.rgb ? ' with RGB' : ''}` });
  const drives = allDrives(b);
  if (drives.length) {
    const w = drives.reduce((t, d) => t + (d.specs.m ? NVME_W : d.type === 'HDD' ? HDD_W : SATA_SSD_W), 0);
    items.push({ key: 'stor', label: drives.length > 1 ? 'Drives' : 'Drive', watts: w, note: `${drives.length} drive${drives.length > 1 ? 's' : ''}` });
  }
  const slots = Object.values(fans).flatMap((z) => z.slots.filter((f) => f.on));
  if (slots.length) {
    const lit = slots.filter((f) => f.rgb !== 'none').length;
    items.push({ key: 'fans', label: 'Case fans', watts: (slots.length - lit) * FAN_W + lit * LIT_FAN_W, note: `${slots.length} fan${slots.length > 1 ? 's' : ''}${lit ? `, ${lit} lit` : ''}` });
  }
  if (L) {
    items.push(
      L.type === 'AIO'
        ? { key: 'cool', label: 'Liquid cooler pump', watts: L.specs.lcd ? PUMP_LCD_W : PUMP_W, note: L.specs.lcd ? 'pump and screen' : 'typical pump' }
        : { key: 'cool', label: 'Cooler fan', watts: AIR_FAN_W, note: 'fan on the heatsink' },
    );
  }
  if (items.length) items.push({ key: 'usb', label: 'USB devices', watts: USB_W, note: 'keyboard, mouse and the like' });
  const peak = items.reduce((t, i) => t + i.watts, 0);
  const rest = peak - (U?.specs.tdp ?? 0) - (G?.specs.tdp ?? 0);
  // Games load the card fully but the processor only partly.
  const gaming = Math.round((G ? G.specs.tdp * 0.9 : 0) + (U ? U.specs.tdp * (G ? 0.5 : 0.8) : 0) + rest * 0.8);
  const recommendedPsu = up50(Math.max(peak * 1.3, U || G ? estimatedWattage(b) : 0));
  const gpuMakerPsu = G?.specs.psu && G.specs.psu > recommendedPsu ? G.specs.psu : null;
  return { items, peak, gaming, recommendedPsu, gpuMakerPsu };
}

/** Cost in cents of running at this many watts for an hour, at a price per kWh in cents. */
export const costPerHour = (watts: number, centsPerKwh: number) => (watts / 1000) * centsPerKwh;
