/**
 * Catalogue fans the 3D view draws in their own look (frame shape, blades, hub and where the lights are), built in
 * code from the maker's product photos and spec pages (see docs/FAN_LOOKS.md). Fans with a maker CAD model
 * (cadList.ts) use that instead. Kept apart from fanStyles.ts so the parts picker can tag them without three.js.
 */

import { colourBase } from '@pcbuilder/shared';

export type FanLookId = 'sl-v2' | 'sl-inf' | 'tl' | 'tl-lcd' | 'rota-sl' | 'rota-pro' | 'air-fusion' | 'light-wings' | 'fobr' | 'air-fusion-3';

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
  'rota-sl': { sizes: [120] },
  'rota-pro': { sizes: [120] },
  'air-fusion': { sizes: [120], depth: { 120: 28 } },
  'light-wings': { sizes: [120] },
  fobr: { sizes: [120], uni: 3 },
  'air-fusion-3': { sizes: [120], depth: { 120: 28 }, uni: 3 },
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
};

/** Whether the 3D view draws this fan in its own look. */
export const hasFanLook = (slug: string | null | undefined): boolean => !!slug && colourBase(slug) in FAN_LOOKS;

/** The look to draw for this fan in a mount of this size, or null (the line isn't made in that size). */
export function fanLookFor(slug: string | null | undefined, size: number): FanLookId | null {
  const look = slug ? FAN_LOOKS[colourBase(slug)] : undefined;
  return look && LOOK_INFO[look].sizes.includes(size) ? look : null;
}

/** Frame thickness (mm) of a look at a size. */
export const lookDepth = (look: FanLookId, size: number): number => LOOK_INFO[look].depth?.[size] ?? 25;
