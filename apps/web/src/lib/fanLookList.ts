/**
 * Catalogue fans the 3D view draws in their own look (frame shape, blades, hub and where the lights are), built in
 * code from the maker's product photos and spec pages (see docs/FAN_LOOKS.md). Fans with a maker CAD model
 * (cadList.ts) use that instead. Kept apart from fanStyles.ts so the parts picker can tag them without three.js.
 */

import { colourBase } from '@pcbuilder/shared';

export type FanLookId =
  | 'sl-v2'
  | 'sl-inf'
  | 'tl'
  | 'tl-lcd'
  | 'rota-sl'
  | 'rota-pro'
  | 'air-fusion'
  | 'light-wings'
  | 'fobr'
  | 'air-fusion-3'
  | 'rx120'
  | 'd30'
  | 'p12-argb'
  // Fans that come with an AIO (see AIO_FAN_LOOKS):
  | 'swafan-ex'
  | 'toughfan-ex'
  | 'tt-uni'
  | 'tl-p12'
  | 'tl-h12'
  | 'tr-arc'
  | 'tr-uni'
  | 'tl-m12q'
  | 'galahad-rgb';

interface LookInfo {
  /** Mount sizes the maker sells this line in, so a 120 mm pick also shows in the line's look at 140 mm. */
  sizes: number[];
  /** Frame thickness in mm by size, from the maker's spec (25 when left out). */
  depth?: Record<number, number>;
  /**
   * One-piece frames holding this many fans in a row (TRYX FOBR 360, Air Fusion 3). Each fan position draws its part
   * of the frame, so they only show as one piece where a position takes exactly that many fans in a row.
   */
  uni?: number;
}

export const LOOK_INFO: Record<FanLookId, LookInfo> = {
  'sl-v2': { sizes: [120, 140], depth: { 120: 28, 140: 25 } },
  'sl-inf': { sizes: [120, 140] },
  tl: { sizes: [120, 140], depth: { 120: 28, 140: 28 } },
  'tl-lcd': { sizes: [120, 140], depth: { 120: 28, 140: 28 } },
  // TRYX sells the ROTA SL ARGB in 140 too (the PANORAMA 280 comes with them).
  'rota-sl': { sizes: [120, 140] },
  'rota-pro': { sizes: [120] },
  'air-fusion': { sizes: [120], depth: { 120: 28 } },
  'light-wings': { sizes: [120] },
  fobr: { sizes: [120], uni: 3 },
  'air-fusion-3': { sizes: [120], depth: { 120: 28 }, uni: 3 },
  rx120: { sizes: [120, 140] },
  d30: { sizes: [120], depth: { 120: 30 } },
  'p12-argb': { sizes: [120, 140], depth: { 140: 27 } },
  'swafan-ex': { sizes: [120, 140] },
  'toughfan-ex': { sizes: [120] },
  'tt-uni': { sizes: [120], uni: 3 },
  'tl-p12': { sizes: [120] },
  'tl-h12': { sizes: [120], depth: { 120: 28 } },
  'tr-arc': { sizes: [120] },
  'tr-uni': { sizes: [120], uni: 3 },
  'tl-m12q': { sizes: [120] },
  'galahad-rgb': { sizes: [120, 140] },
};

/**
 * Catalogue slug -> look. Pack and reverse-blade versions of a fan look the same from the front. Colour items are
 * listed by their first colour's slug (see colourItems.ts); the other colours share the look.
 */
export const FAN_LOOKS: Record<string, FanLookId> = {
  'fan-lian-li-uni-fan-sl-v2-120': 'sl-v2',
  'fan-lian-li-uni-fan-sl-v2-120-3-pack': 'sl-v2',
  'fan-lian-li-uni-fan-sl-inf-120': 'sl-inf',
  'fan-lian-li-uni-fan-sl-inf-120-3-pack': 'sl-inf',
  'fan-lian-li-uni-fan-sl-inf-120-reverse-blade': 'sl-inf',
  'fan-lian-li-uni-fan-sl-inf-140': 'sl-inf',
  'fan-lian-li-uni-fan-tl-120': 'tl',
  'fan-lian-li-uni-fan-tl-120-3-pack': 'tl',
  'fan-lian-li-uni-fan-tl-140': 'tl',
  'fan-lian-li-uni-fan-tl-lcd-120': 'tl-lcd',
  'fan-lian-li-uni-fan-tl-lcd-120-3-pack': 'tl-lcd',
  'fan-tryx-rota-sl-argb-120': 'rota-sl',
  'fan-tryx-rota-sl-argb-120-reverse': 'rota-sl',
  'fan-tryx-rota-pro-120': 'rota-pro',
  'fan-formula-v-line-air-fusion-1': 'air-fusion',
  'fan-formula-v-line-air-fusion-1-reverse': 'air-fusion',
  'fan-be-quiet-light-wings-120mm-pwm-high-speed-3-pack': 'light-wings',
  'fan-tryx-fobr-argb-360': 'fobr',
  'fan-formula-v-line-air-fusion-3': 'air-fusion-3',
  'fan-formula-v-line-air-fusion-3-reverse': 'air-fusion-3',
  'fan-phanteks-d30-120': 'd30',
  'fan-arctic-p12-pwm-pst-a-rgb-0db': 'p12-argb',
  'fan-arctic-p14-pwm-pst-a-rgb': 'p12-argb',
};

/**
 * The fans an AIO comes with, by cooler slug, drawn on its radiator in their own look (from the maker's spec and
 * product photos in the AIO looks sheet, see docs/AIO_LOOKS.md). A fan model picked for that position still wins.
 * Coolers left out (PANORAMA SE, HydroShift II CL) come with fans nobody has sheeted, so they keep the plain fan.
 */
export const AIO_FAN_LOOKS: Record<string, FanLookId> = {
  'cool-tryx-holo-argb-360': 'fobr',
  'cool-tryx-panorama-argb-240': 'rota-sl',
  'cool-tryx-panorama-argb-280': 'rota-sl',
  'cool-tryx-panorama-argb-360': 'rota-sl',
  'cool-tryx-panorama-se-v2-360': 'fobr',
  'cool-tryx-stage-argb-360': 'rota-sl',
  'cool-thermaltake-magfloe-360-ultra-argb-sync': 'swafan-ex',
  'cool-thermaltake-magfloe-420-ultra-argb-sync': 'swafan-ex',
  'cool-thermaltake-magcurve-360-ultra-argb-sync': 'toughfan-ex',
  'cool-thermaltake-th360-v3-ultra-argb-sync': 'tt-uni',
  'cool-thermaltake-lb360-ultra-argb-sync': 'tt-uni',
  'cool-thermalright-frozen-warframe-240-black': 'tl-p12',
  'cool-thermalright-frozen-warframe-360-black': 'tl-p12',
  'cool-thermalright-frozen-warframe-pro-360': 'tl-p12',
  'cool-thermalright-grand-vision-240': 'tl-h12',
  'cool-thermalright-grand-vision-360': 'tl-h12',
  'cool-thermalright-hyper-vision-360': 'tr-arc',
  'cool-thermalright-trofeo-vision-360': 'tr-uni',
  'cool-thermalright-wonder-vision-360': 'tr-uni',
  'cool-thermalright-core-matrix-240-vision': 'tl-m12q',
  'cool-thermalright-core-matrix-360-vision': 'tl-m12q',
  'cool-lian-li-galahad-ii-lcd-280': 'galahad-rgb',
  'cool-lian-li-galahad-ii-lcd-360': 'galahad-rgb',
  'cool-lian-li-galahad-ii-lcd-360-sl-inf': 'sl-inf',
  'cool-lian-li-hydroshift-ii-lcd-c-360tl': 'tl',
  'cool-lian-li-hydroshift-ii-lcd-s-360tl': 'tl',
  'cool-lian-li-hydroshift-ii-oled-curved-360tl': 'tl',
  'cool-corsair-icue-link-titan-360-rx-rgb': 'rx120',
};

/** The look of the fans this AIO comes with, at the radiator's fan size, or null. */
export function aioFanLookFor(coolerSlug: string | null | undefined, size: number): FanLookId | null {
  const look = coolerSlug ? AIO_FAN_LOOKS[colourBase(coolerSlug)] : undefined;
  return look && LOOK_INFO[look].sizes.includes(size) ? look : null;
}

/** Whether the 3D view draws this fan in its own look. */
export const hasFanLook = (slug: string | null | undefined): boolean => !!slug && colourBase(slug) in FAN_LOOKS;

/** The look to draw for this fan in a mount of this size, or null (the line isn't made in that size). */
export function fanLookFor(slug: string | null | undefined, size: number): FanLookId | null {
  const look = slug ? FAN_LOOKS[colourBase(slug)] : undefined;
  return look && LOOK_INFO[look].sizes.includes(size) ? look : null;
}

/** Frame thickness (mm) of a look at a size. */
export const lookDepth = (look: FanLookId, size: number): number => LOOK_INFO[look].depth?.[size] ?? 25;
