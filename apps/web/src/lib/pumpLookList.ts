/**
 * Screen AIOs the 3D view draws with their own pump head (block shape, finish, screen shape and bezel, and where the
 * lights are), built in code from the maker's spec pages and product photos (see docs/AIO_LOOKS.md). The models are in
 * pumpStyles.ts; this list is kept apart so the parts picker and the screen controls can use it without three.js.
 */

import { colourBase, itemColour } from '@pcbuilder/shared';

export type PumpLookId =
  | 'holo'
  | 'panorama'
  | 'panorama-se'
  | 'stage'
  | 'magfloe'
  | 'magcurve'
  | 'th-v3'
  | 'lb-ultra'
  | 'warframe'
  | 'warframe-pro'
  | 'grand-vision'
  | 'hyper-vision'
  | 'trofeo'
  | 'wonder-vision'
  | 'core-matrix'
  | 'galahad-lcd'
  | 'hs2-lcd-c'
  | 'hs2-lcd-s'
  | 'hs2-oled';

/**
 * A colour the cooler is sold in: the maker's name for it, whether the body is drawn black or white, and an accent
 * colour for trim (the Frozen Warframe's grip panels on its red version).
 */
export type PumpColour = [name: string, finish: 'black' | 'white', accent?: string];

interface LookInfo {
  /** Colours the maker sells, the first shown first. */
  cols: PumpColour[];
  /**
   * 1 when the tube sleeves match the cooler colour (white sleeves on the white version), from maker photos. Every
   * look listed so far ships its white (Snow) version with white sleeves (checked on the makers' own photos, Dec 2026).
   */
  sleeve?: 1;
}

const BW: PumpColour[] = [
  ['Black', 'black'],
  ['White', 'white'],
];
/** Thermaltake calls its white "Snow". */
/** Thermalright also sells the Frozen Warframe line in black with red trim. */
const WARFRAME: PumpColour[] = [...BW, ['Red/Black', 'black', '#c4202b']];
const SNOW: PumpColour[] = [
  ['Black', 'black'],
  ['Snow', 'white'],
];

export const PUMP_LOOK_INFO: Record<PumpLookId, LookInfo> = {
  holo: { cols: BW, sleeve: 1 },
  panorama: { cols: BW, sleeve: 1 },
  'panorama-se': { cols: BW, sleeve: 1 },
  stage: { cols: BW, sleeve: 1 },
  magfloe: { cols: SNOW, sleeve: 1 },
  magcurve: { cols: SNOW, sleeve: 1 },
  'th-v3': { cols: SNOW, sleeve: 1 },
  'lb-ultra': { cols: SNOW, sleeve: 1 },
  warframe: { cols: WARFRAME, sleeve: 1 },
  'warframe-pro': { cols: WARFRAME, sleeve: 1 },
  'grand-vision': { cols: BW, sleeve: 1 },
  'hyper-vision': { cols: BW, sleeve: 1 },
  trofeo: { cols: BW, sleeve: 1 },
  'wonder-vision': { cols: BW, sleeve: 1 },
  'core-matrix': { cols: BW, sleeve: 1 },
  'galahad-lcd': { cols: BW, sleeve: 1 },
  'hs2-lcd-c': { cols: BW, sleeve: 1 },
  'hs2-lcd-s': { cols: BW, sleeve: 1 },
  'hs2-oled': { cols: BW, sleeve: 1 },
};

/**
 * Catalogue slug -> pump look. Fan-bundle versions (TL, CL, SL-INF) share the pump. Each colour is its own catalogue
 * item; they are listed here by their first colour's slug (see colourItems.ts) and share the look.
 */
export const PUMP_LOOKS: Record<string, PumpLookId> = {
  'cool-tryx-holo-argb-360': 'holo',
  'cool-tryx-panorama-argb-240': 'panorama',
  'cool-tryx-panorama-argb-280': 'panorama',
  'cool-tryx-panorama-argb-360': 'panorama',
  'cool-tryx-panorama-se-360': 'panorama-se',
  'cool-tryx-panorama-se-v2-360': 'panorama-se',
  'cool-tryx-stage-argb-360': 'stage',
  'cool-thermaltake-magfloe-360-ultra-argb-sync': 'magfloe',
  'cool-thermaltake-magfloe-420-ultra-argb-sync': 'magfloe',
  'cool-thermaltake-magcurve-360-ultra-argb-sync': 'magcurve',
  'cool-thermaltake-th360-v3-ultra-argb-sync': 'th-v3',
  'cool-thermaltake-lb360-ultra-argb-sync': 'lb-ultra',
  'cool-thermalright-frozen-warframe-240-black': 'warframe',
  'cool-thermalright-frozen-warframe-360-black': 'warframe',
  'cool-thermalright-frozen-warframe-pro-360': 'warframe-pro',
  'cool-thermalright-grand-vision-240': 'grand-vision',
  'cool-thermalright-grand-vision-360': 'grand-vision',
  'cool-thermalright-hyper-vision-360': 'hyper-vision',
  'cool-thermalright-trofeo-vision-360': 'trofeo',
  'cool-thermalright-wonder-vision-360': 'wonder-vision',
  'cool-thermalright-core-matrix-240-vision': 'core-matrix',
  'cool-thermalright-core-matrix-360-vision': 'core-matrix',
  'cool-lian-li-galahad-ii-lcd-280': 'galahad-lcd',
  'cool-lian-li-galahad-ii-lcd-360': 'galahad-lcd',
  'cool-lian-li-galahad-ii-lcd-360-sl-inf': 'galahad-lcd',
  'cool-lian-li-hydroshift-ii-lcd-c-360tl': 'hs2-lcd-c',
  'cool-lian-li-hydroshift-ii-lcd-c-360cl': 'hs2-lcd-c',
  'cool-lian-li-hydroshift-ii-lcd-s-360tl': 'hs2-lcd-s',
  'cool-lian-li-hydroshift-ii-lcd-s-360cl': 'hs2-lcd-s',
  'cool-lian-li-hydroshift-ii-oled-curved-360tl': 'hs2-oled',
};

/** Whether the 3D view draws this cooler's pump head in its own look. */
export const hasPumpLook = (slug: string | null | undefined): boolean => !!slug && colourBase(slug) in PUMP_LOOKS;

export const pumpLookFor = (slug: string | null | undefined): PumpLookId | null => (slug ? (PUMP_LOOKS[colourBase(slug)] ?? null) : null);

/** The colour to draw this cooler in (name, body, accent): the colour of its catalogue item. Undefined without a look. */
export function pumpColour(slug: string | null | undefined): PumpColour | undefined {
  const l = pumpLookFor(slug);
  if (!l) return undefined;
  const cols = PUMP_LOOK_INFO[l].cols;
  const name = itemColour(slug);
  return cols.find((c) => c[0] === name) ?? cols[0];
}

/** Whether the body is drawn black or white. */
export const pumpFinish = (slug: string | null | undefined): 'black' | 'white' => pumpColour(slug)?.[1] ?? 'black';

/** The cooler's colour as a one-item list (empty when it has no look of its own), for the screen controls. */
export const pumpColours = (slug: string | null | undefined): PumpColour[] => {
  const c = pumpColour(slug);
  return c ? [c] : [];
};
