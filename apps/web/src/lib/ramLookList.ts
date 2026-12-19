/**
 * Memory kits the 3D view draws in their line's own look: the heatspreader's top outline, finish and insert, and the
 * light bar (a diffuser, a row of LEDs, or a wide diffuser down the sides). Models in ramStyles.ts; sources and best
 * guesses in docs/RAM_LOOKS.md. Kept apart so the parts picker can tell which kits have a look without three.js.
 */
import type { Part, RamSpecs } from '@pcbuilder/shared';

export type RamLookId =
  | 'z5'
  | 'z-neo-ddr4'
  | 'ripjaws-s5'
  | 'ripjaws-v'
  | 'ripjaws-m5'
  | 'flare-x5'
  | 'dominator-platinum'
  | 'dominator-titanium'
  | 'vengeance-rgb'
  | 'vengeance-rgb-pro'
  | 'vengeance'
  | 'vengeance-lpx'
  | 'fury-beast'
  | 'fury-beast-rgb'
  | 'fury-renegade'
  | 'crucial-bare'
  | 'crucial-pro'
  | 'lancer'
  | 'lancer-rgb'
  | 'ares-rgb'
  | 'viper-venom'
  | 'delta-rgb'
  | 'vulcan-z';

export interface RamLook {
  /**
   * Outline of the heatspreader's top edge: flat; 'ends' stepped down at both ends (LPX); 'peak' raised in the middle;
   * 'teeth' a row of tall fins (Ripjaws V); 'slant' rising towards one end; 'none' a bare board with chips.
   */
  top: 'flat' | 'ends' | 'peak' | 'teeth' | 'slant' | 'none';
  /** Brushed metal (shiny) or matt paint. */
  metal: boolean;
  /** An insert on the outer face, from x0 to x1 (fractions of the length) and y0 to y1 (of the height), in this colour. */
  insert?: { x0: number; x1: number; y0: number; y1: number; col: string; metal?: 1 };
  /** Light: a diffuser bar along the top this tall (mm), a row of separate LEDs, or a wide diffuser down the sides. */
  light?: { k: 'bar' | 'leds' | 'wide'; h: number; n?: number };
  /** Colour of the top bar holding the LEDs (Dominator), else the spreader's. */
  cap?: string;
}

const BRUSHED_DARK = '#3a3d44';
const SILVER = '#b8bcc3';

export const RAM_LOOKS: Record<RamLookId, RamLook> = {
  // Trident Z5 (Neo) RGB: aluminium spreader with a brushed insert, an eight-zone diffuser across the top.
  z5: { top: 'peak', metal: false, insert: { x0: 0.08, x1: 0.92, y0: 0.42, y1: 0.78, col: BRUSHED_DARK, metal: 1 }, light: { k: 'bar', h: 7 } },
  'z-neo-ddr4': { top: 'flat', metal: false, insert: { x0: 0.05, x1: 0.95, y0: 0.15, y1: 0.55, col: SILVER, metal: 1 }, light: { k: 'bar', h: 8 } },
  'ripjaws-s5': { top: 'slant', metal: false },
  'ripjaws-v': { top: 'teeth', metal: false },
  'ripjaws-m5': { top: 'flat', metal: false, light: { k: 'bar', h: 6 } },
  'flare-x5': { top: 'flat', metal: false },
  // Dominator Platinum: polished aluminium top bar with 12 separate CAPELLIX LEDs; Titanium: 11 LEDs, removable top.
  'dominator-platinum': { top: 'flat', metal: true, cap: SILVER, light: { k: 'leds', h: 6, n: 12 } },
  'dominator-titanium': { top: 'flat', metal: true, cap: '#8c9097', light: { k: 'leds', h: 6, n: 11 } },
  'vengeance-rgb': { top: 'peak', metal: false, light: { k: 'bar', h: 8 } },
  'vengeance-rgb-pro': { top: 'flat', metal: false, light: { k: 'bar', h: 12 } },
  vengeance: { top: 'flat', metal: false },
  'vengeance-lpx': { top: 'ends', metal: false },
  // FURY Beast: black anodised aluminium with indents on the sides; the RGB version adds a full-width diffused bar.
  'fury-beast': { top: 'peak', metal: false, insert: { x0: 0.1, x1: 0.42, y0: 0.35, y1: 0.7, col: '#26282d' } },
  'fury-beast-rgb': { top: 'peak', metal: false, insert: { x0: 0.1, x1: 0.42, y0: 0.35, y1: 0.7, col: '#26282d' }, light: { k: 'bar', h: 7 } },
  'fury-renegade': { top: 'slant', metal: true, insert: { x0: 0.5, x1: 1, y0: 0, y1: 1, col: '#1d1f24' } },
  'crucial-bare': { top: 'none', metal: false },
  'crucial-pro': { top: 'flat', metal: false },
  lancer: { top: 'flat', metal: false, insert: { x0: 0.6, x1: 0.95, y0: 0.2, y1: 0.8, col: BRUSHED_DARK, metal: 1 } },
  'lancer-rgb': { top: 'flat', metal: false, insert: { x0: 0.6, x1: 0.95, y0: 0.2, y1: 0.7, col: BRUSHED_DARK, metal: 1 }, light: { k: 'bar', h: 6 } },
  'ares-rgb': { top: 'flat', metal: false, light: { k: 'bar', h: 9 } },
  'viper-venom': { top: 'peak', metal: false, insert: { x0: 0.05, x1: 0.95, y0: 0.7, y1: 0.78, col: '#b3262f' } },
  // T-Force Delta RGB: a wide-angle diffuser that wraps the top and comes down the sides in a triangle.
  'delta-rgb': { top: 'flat', metal: false, light: { k: 'wide', h: 10 } },
  'vulcan-z': { top: 'ends', metal: false },
};

const RULES: [RegExp, RamLookId][] = [
  [/G\.Skill Trident Z5/i, 'z5'],
  [/G\.Skill Trident Z Neo/i, 'z-neo-ddr4'],
  [/G\.Skill Ripjaws S5/i, 'ripjaws-s5'],
  [/G\.Skill Ripjaws V/i, 'ripjaws-v'],
  [/G\.Skill Ripjaws M5/i, 'ripjaws-m5'],
  [/G\.Skill Flare X5/i, 'flare-x5'],
  [/Corsair Dominator Platinum/i, 'dominator-platinum'],
  [/Corsair Dominator Titanium/i, 'dominator-titanium'],
  [/Corsair Vengeance RGB Pro/i, 'vengeance-rgb-pro'],
  [/Corsair Vengeance RGB/i, 'vengeance-rgb'],
  [/Corsair Vengeance LPX/i, 'vengeance-lpx'],
  [/Corsair Vengeance/i, 'vengeance'],
  [/Kingston Fury Beast RGB/i, 'fury-beast-rgb'],
  [/Kingston Fury Beast/i, 'fury-beast'],
  [/Kingston Fury Renegade/i, 'fury-renegade'],
  [/Crucial Pro/i, 'crucial-pro'],
  [/^Crucial \d/i, 'crucial-bare'],
  [/XPG Lancer Blade RGB/i, 'lancer-rgb'],
  [/XPG Lancer/i, 'lancer'],
  [/Lexar ARES RGB/i, 'ares-rgb'],
  [/Patriot Viper Venom/i, 'viper-venom'],
  [/T-Force Delta RGB/i, 'delta-rgb'],
  [/T-Force Vulcan/i, 'vulcan-z'],
];

export function ramLookFor(r: Pick<Part<RamSpecs>, 'brand' | 'name'> | null | undefined): RamLookId | null {
  if (!r) return null;
  const s = `${r.brand} ${r.name}`;
  return RULES.find(([re]) => re.test(s))?.[1] ?? null;
}
