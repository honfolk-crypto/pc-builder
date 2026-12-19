/**
 * Graphics card lines the 3D view draws in their own look: shroud trim, fan rings and hub, where the lights are, the
 * backplate's blow-through cut-out and the power plugs on the top edge. Built from reviews' descriptions and the makers'
 * spec pages (see docs/GPU_LOOKS.md); the models are made in gpuStyles.ts. Kept apart from it so the parts picker can
 * tell which cards have a look without loading three.js.
 *
 * Positions are fractions: x along the card from the bracket (0) to the far end (1), y across it from the slot edge
 * (0) to the top edge that faces the glass (1).
 */
import type { GpuSpecs, Part } from '@pcbuilder/shared';

export type GpuLookId =
  | 'fe'
  | 'asus-tuf'
  | 'asus-prime'
  | 'asus-dual'
  | 'rog-astral'
  | 'msi-gaming'
  | 'msi-ventus'
  | 'msi-suprim'
  | 'msi-vanguard'
  | 'sapphire-pulse'
  | 'sapphire-pure'
  | 'sapphire-nitro'
  | 'gb-windforce'
  | 'gb-eagle'
  | 'gb-gaming'
  | 'aorus'
  | 'zotac-solid'
  | 'zotac-twin'
  | 'pny'
  | 'pny-argb'
  | 'xfx-swift'
  | 'xfx-quicksilver'
  | 'xfx-mercury'
  | 'asrock-steel-legend'
  | 'asrock-challenger'
  | 'asrock-taichi'
  | 'intel-le';

/** Something raised on the fan side of the shroud. */
export type FaceTrim =
  /** A thin line along the card at height y (fraction), from x0 to x1. */
  | { k: 'line'; y: number; x0: number; x1: number; col: string; w?: number }
  /** A plate (metal where `metal`), e.g. TUF's bare aluminium end strips or the Vanguard's dark aluminium panels. */
  | { k: 'plate'; x0: number; x1: number; y0: number; y1: number; col: string; metal?: 1 }
  /** A ring round every fan opening. */
  | { k: 'bezel'; col: string; metal?: 1; w: number }
  /** The shroud in a second colour from x onwards, its edge slanted (Steel Legend's grey and white split). */
  | { k: 'split'; x: number; col: string };

/** A light. `edge` and `logo` sit on the top edge, `face` on the fan side, `hubs` lights the fan hubs and blades. */
export type GpuLight =
  | { k: 'edge'; x0: number; x1: number }
  | { k: 'logo'; x0: number; x1: number }
  | { k: 'face'; x0: number; x1: number; y0: number; y1: number }
  | { k: 'hubs' }
  | { k: 'rings' }
  /** A small screen on the top edge (AORUS Master). */
  | { k: 'screen'; x0: number; x1: number };

export interface GpuLook {
  /** Shroud colour where the line's own differs from the catalogue colour (Suprim's silver). Left out: catalogue colour. */
  shroud?: string;
  /** Metal shroud (brushed aluminium) rather than plastic. */
  metal?: 1;
  trim: FaceTrim[];
  /** Fan blades joined at the tips by an outer ring. */
  ring: boolean;
  /** Blades per fan, where reviews give it; else 9. */
  blades?: number;
  /** Colour of the hub sticker, and of the ring round it (Pulse red, ZOTAC gold). */
  hub: string;
  hubRing?: string;
  lights: GpuLight[];
  /** Backplate colour, and lines printed on it. */
  bp: string;
  bpLines?: string;
  /** Blow-through cut-out in the backplate over the far end (fraction of the length). 0 for none. */
  cut: number;
  /** The top edge shows the fins between a few shroud wraps (most cards), or is closed. */
  open: boolean;
  /** Raised section in the middle of the top edge, in this colour (Pulse's grey). */
  band?: string;
  /** Power plugs: where along the top edge, and whether hidden under a cover (Nitro+). Count comes from powerPlugs. */
  plug: { at: number; hidden?: 1; plugs?: PowerPlugs };
  /** A fourth fan on the backplate side, over the blow-through (ROG Astral). */
  backFan?: 1;
}

export type PowerPlugs = '16pin' | '1x8' | '2x8' | '3x8';

const DARK = '#1b1d22';
const GREY = '#4a4f58';

export const GPU_LOOKS: Record<GpuLookId, GpuLook> = {
  // NVIDIA Founders Edition: cast dark grey frame, two fans with rings both on the front, fins showing through the back
  // behind each fan, white V lights and a backlit GeForce RTX on the top edge, 12V-2x6 set into the middle at an angle.
  fe: {
    trim: [{ k: 'plate', x0: 0.36, x1: 0.64, y0: 0.08, y1: 0.92, col: '#26282d', metal: 1 }],
    ring: true,
    blades: 7,
    hub: '#202227',
    lights: [{ k: 'face', x0: 0.44, x1: 0.56, y0: 0.47, y1: 0.53 }, { k: 'logo', x0: 0.2, x1: 0.42 }],
    bp: '#3a3d45',
    cut: 0,
    open: false,
    plug: { at: 0.5 },
  },
  // TUF Gaming (RTX 50, RX 9070): brushed black aluminium front with bare aluminium strips at the ends, thick rings
  // round each fan, backlit TUF logo and silver stripe at the far end of the top edge, grey striped backplate.
  'asus-tuf': {
    trim: [
      { k: 'plate', x0: 0, x1: 0.05, y0: 0, y1: 1, col: '#a3a8b0', metal: 1 },
      { k: 'plate', x0: 0.95, x1: 1, y0: 0, y1: 1, col: '#a3a8b0', metal: 1 },
      { k: 'bezel', col: '#3b4048', w: 4 },
    ],
    metal: 1,
    ring: true,
    hub: '#2a2d33',
    lights: [{ k: 'logo', x0: 0.8, x1: 0.95 }],
    bp: '#3c4048',
    bpLines: '#6b7079',
    cut: 0.3,
    open: true,
    plug: { at: 0.55 },
  },
  // Prime: flat plastic front with white accent lines, 11-blade fans joined by an outer ring, no lights.
  'asus-prime': {
    trim: [
      { k: 'line', y: 0.06, x0: 0.04, x1: 0.96, col: '#e6e8ec', w: 1.2 },
      { k: 'line', y: 0.94, x0: 0.04, x1: 0.96, col: '#e6e8ec', w: 1.2 },
    ],
    ring: true,
    blades: 11,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.55 },
  },
  // Dual: the two-fan Prime style, grey trim, no lights.
  'asus-dual': {
    trim: [
      { k: 'line', y: 0.06, x0: 0.06, x1: 0.94, col: GREY, w: 1.5 },
      { k: 'line', y: 0.94, x0: 0.06, x1: 0.94, col: GREY, w: 1.5 },
    ],
    ring: true,
    blades: 11,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.55 },
  },
  // ROG Astral: four fans (three on the front with chrome rings, one on the back over the blow-through), a soft light
  // bar along the top edge above the ROG logo.
  'rog-astral': {
    trim: [{ k: 'bezel', col: '#c9ced6', metal: 1, w: 3 }],
    metal: 1,
    ring: true,
    hub: '#1c1f26',
    lights: [{ k: 'edge', x0: 0.3, x1: 0.95 }],
    bp: '#20232a',
    cut: 0.3,
    open: false,
    plug: { at: 0.55 },
    backFan: 1,
  },
  // Gaming Trio / Gaming: metallic grey base with black accents and dark see-through sides that show lit fins; a lit
  // silver logo and stripes towards the far end of the top edge; dragon over the blow-through.
  'msi-gaming': {
    shroud: '#5c6068',
    trim: [
      { k: 'plate', x0: 0, x1: 1, y0: 0, y1: 0.12, col: '#1d1f24' },
      { k: 'plate', x0: 0, x1: 1, y0: 0.88, y1: 1, col: '#1d1f24' },
    ],
    ring: true,
    blades: 7,
    hub: '#25272c',
    lights: [{ k: 'edge', x0: 0.1, x1: 0.62 }, { k: 'logo', x0: 0.64, x1: 0.8 }],
    bp: '#2a2c31',
    cut: 0.26,
    open: false,
    plug: { at: 0.62 },
  },
  // Ventus (and Shadow): plastic, black with shades of grey and metallic highlights, no lights.
  'msi-ventus': {
    trim: [
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.04, y1: 0.1, col: GREY },
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.9, y1: 0.96, col: GREY },
    ],
    ring: true,
    blades: 9,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.58 },
  },
  // Suprim: silver metal with grey highlights, RGB near the fans, lit Suprim text and corner logo.
  'msi-suprim': {
    shroud: '#a9adb3',
    metal: 1,
    trim: [{ k: 'bezel', col: '#6d7179', metal: 1, w: 3 }],
    ring: true,
    hub: '#3a3d44',
    lights: [{ k: 'edge', x0: 0.15, x1: 0.75 }, { k: 'logo', x0: 0.78, x1: 0.95 }],
    bp: '#a2a6ad',
    cut: 0.26,
    open: false,
    plug: { at: 0.6 },
  },
  // Vanguard: black with three dark aluminium panels, recessed lights the full length above and below the middle
  // strip, a lit crystal logo over the third fan; brushed silver backplate.
  'msi-vanguard': {
    trim: [
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.06, y1: 0.16, col: '#3c3f46', metal: 1 },
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.84, y1: 0.94, col: '#3c3f46', metal: 1 },
    ],
    ring: true,
    blades: 7,
    hub: '#25272c',
    lights: [
      { k: 'face', x0: 0.02, x1: 0.98, y0: 0.165, y1: 0.18 },
      { k: 'face', x0: 0.02, x1: 0.98, y0: 0.82, y1: 0.835 },
      { k: 'logo', x0: 0.7, x1: 0.92 },
    ],
    bp: '#b0b4ba',
    cut: 0.26,
    open: true,
    plug: { at: 0.6 },
  },
  // Pulse: black plastic with red accent lines, 7-blade fans with an outer ring, hub with a red ring, raised grey
  // section in the middle of the top edge, no lights; 8-pin plugs on the top edge.
  'sapphire-pulse': {
    trim: [
      { k: 'line', y: 0.05, x0: 0.05, x1: 0.95, col: '#c8102e', w: 1.4 },
      { k: 'line', y: 0.95, x0: 0.05, x1: 0.95, col: '#c8102e', w: 1.4 },
    ],
    ring: true,
    blades: 7,
    hub: '#9ea3ab',
    hubRing: '#c8102e',
    lights: [],
    bp: DARK,
    bpLines: '#c8102e',
    cut: 0.3,
    open: true,
    band: '#5a5f68',
    plug: { at: 0.62 },
  },
  // Pure: the Pulse cooler in white with grey trim and a white backplate.
  'sapphire-pure': {
    trim: [
      { k: 'line', y: 0.05, x0: 0.05, x1: 0.95, col: '#9aa0a8', w: 1.4 },
      { k: 'line', y: 0.95, x0: 0.05, x1: 0.95, col: '#9aa0a8', w: 1.4 },
    ],
    ring: true,
    blades: 7,
    hub: '#c9ccd2',
    hubRing: '#8a9099',
    lights: [],
    bp: '#e3e5e9',
    cut: 0.3,
    open: true,
    plug: { at: 0.62 },
  },
  // Nitro+: grey with highlights, an RGB zone along the top edge, a metal backplate cover that hides the power plug.
  'sapphire-nitro': {
    shroud: '#4b4f57',
    metal: 1,
    trim: [{ k: 'bezel', col: '#2a2d33', w: 3 }],
    ring: true,
    blades: 7,
    hub: '#9ea3ab',
    lights: [{ k: 'edge', x0: 0.08, x1: 0.92 }],
    bp: '#33363d',
    cut: 0.22,
    open: false,
    plug: { at: 0.85, hidden: 1 },
  },
  // WINDFORCE: black plastic with grey accents, no lights.
  'gb-windforce': {
    trim: [
      { k: 'plate', x0: 0.03, x1: 0.97, y0: 0.05, y1: 0.1, col: GREY },
      { k: 'plate', x0: 0.03, x1: 0.97, y0: 0.9, y1: 0.95, col: GREY },
    ],
    ring: false,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.6 },
  },
  // EAGLE SFF: raised textured areas and a subtle LED strip along the top edge.
  'gb-eagle': {
    trim: [{ k: 'plate', x0: 0.03, x1: 0.97, y0: 0.82, y1: 0.95, col: '#30333a' }],
    ring: false,
    hub: '#2a2d33',
    lights: [{ k: 'edge', x0: 0.4, x1: 0.9 }],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.6 },
  },
  // GAMING (OC): black with grey accents; an ARGB strip behind a sliding see-through logo near the far end of the top
  // edge; 8-pin plugs set into the card.
  'gb-gaming': {
    trim: [
      { k: 'plate', x0: 0.03, x1: 0.97, y0: 0.05, y1: 0.11, col: GREY },
      { k: 'plate', x0: 0.03, x1: 0.97, y0: 0.89, y1: 0.95, col: GREY },
    ],
    ring: false,
    hub: '#2a2d33',
    lights: [{ k: 'edge', x0: 0.62, x1: 0.94 }],
    bp: '#26292f',
    cut: 0.25,
    open: true,
    plug: { at: 0.5 },
  },
  // AORUS: black with silver trim, lit rings round the fans; the Master adds a small screen on the top edge.
  aorus: {
    trim: [{ k: 'bezel', col: '#8c9199', metal: 1, w: 2.5 }],
    ring: false,
    hub: '#2a2d33',
    lights: [{ k: 'rings' }, { k: 'edge', x0: 0.7, x1: 0.94 }],
    bp: '#26292f',
    cut: 0.25,
    open: false,
    plug: { at: 0.55 },
  },
  // SOLID: gunmetal shroud with slits, BladeLink fans (blades joined by an outer ring) with reflective gold centres and
  // gold accents, RGB only in the ZOTAC GAMING logo on the top edge; 12VHPWR in the middle of the card.
  'zotac-solid': {
    shroud: '#3d4148',
    trim: [
      { k: 'line', y: 0.07, x0: 0.05, x1: 0.95, col: '#c9a54a', w: 1 },
      { k: 'line', y: 0.93, x0: 0.05, x1: 0.95, col: '#c9a54a', w: 1 },
    ],
    ring: true,
    hub: '#c9a54a',
    lights: [{ k: 'logo', x0: 0.7, x1: 0.9 }],
    bp: '#2c2f35',
    cut: 0.25,
    open: true,
    plug: { at: 0.5 },
  },
  // Twin Edge (and AMP): two BladeLink fans, grey trim, no lights; white on the White Editions.
  'zotac-twin': {
    trim: [{ k: 'line', y: 0.5, x0: 0.47, x1: 0.53, col: GREY, w: 30 }],
    ring: true,
    hub: '#3a3d44',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.5 },
  },
  // PNY (OC) Triple / Dual / Slim / Single: black with grey bars, no lights.
  pny: {
    trim: [
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.04, y1: 0.09, col: GREY },
      { k: 'plate', x0: 0.02, x1: 0.98, y0: 0.91, y1: 0.96, col: GREY },
    ],
    ring: false,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.22,
    open: true,
    plug: { at: 0.55 },
  },
  // PNY ARGB EPIC-X: light bars along the front and the top edge.
  'pny-argb': {
    trim: [],
    ring: false,
    hub: '#2a2d33',
    lights: [
      { k: 'face', x0: 0.02, x1: 0.98, y0: 0.05, y1: 0.08 },
      { k: 'face', x0: 0.02, x1: 0.98, y0: 0.92, y1: 0.95 },
      { k: 'edge', x0: 0.1, x1: 0.9 },
    ],
    bp: DARK,
    cut: 0.22,
    open: true,
    plug: { at: 0.55 },
  },
  // Swift: mostly black soft-touch plastic, a lit XFX logo at the end of the top edge; white on the White Edition.
  'xfx-swift': {
    trim: [{ k: 'bezel', col: '#2a2d33', w: 2 }],
    ring: false,
    hub: '#2a2d33',
    lights: [{ k: 'logo', x0: 0.84, x1: 0.96 }],
    bp: DARK,
    cut: 0.3,
    open: true,
    plug: { at: 0.6 },
  },
  // Quicksilver: brushed silver metal front.
  'xfx-quicksilver': {
    shroud: '#9da2a9',
    metal: 1,
    trim: [{ k: 'bezel', col: '#2a2d33', w: 2 }],
    ring: false,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.3,
    open: true,
    plug: { at: 0.6 },
  },
  // Mercury with RGB: light bars between the fans and along the top edge.
  'xfx-mercury': {
    trim: [{ k: 'bezel', col: '#2a2d33', w: 2 }],
    ring: false,
    hub: '#2a2d33',
    lights: [
      { k: 'face', x0: 0.02, x1: 0.98, y0: 0.47, y1: 0.53 },
      { k: 'edge', x0: 0.1, x1: 0.92 },
    ],
    bp: DARK,
    cut: 0.3,
    open: false,
    plug: { at: 0.6 },
  },
  // Steel Legend: light grey and white split at an angle near the middle fan, see-through fans lit from the hub, a
  // backlit logo between the first two fans; white backplate with big cut-outs at the end; 8-pin plugs set in 20 mm.
  'asrock-steel-legend': {
    shroud: '#c3c6cc',
    trim: [{ k: 'split', x: 0.45, col: '#eef0f3' }],
    ring: true,
    hub: '#e8eaee',
    lights: [{ k: 'hubs' }, { k: 'face', x0: 0.3, x1: 0.36, y0: 0.4, y1: 0.6 }],
    bp: '#e6e7ea',
    bpLines: '#a7abb2',
    cut: 0.25,
    open: true,
    plug: { at: 0.6 },
  },
  // Challenger: plain black with grey trim, no lights.
  'asrock-challenger': {
    trim: [
      { k: 'line', y: 0.08, x0: 0.06, x1: 0.94, col: GREY, w: 2 },
      { k: 'line', y: 0.92, x0: 0.06, x1: 0.94, col: GREY, w: 2 },
    ],
    ring: false,
    hub: '#2a2d33',
    lights: [],
    bp: DARK,
    cut: 0.25,
    open: true,
    plug: { at: 0.6 },
  },
  // Taichi: black with metallic trim and an RGB bar along the top edge.
  'asrock-taichi': {
    trim: [{ k: 'bezel', col: '#7d828a', metal: 1, w: 3 }],
    metal: 1,
    ring: true,
    hub: '#2a2d33',
    lights: [{ k: 'edge', x0: 0.15, x1: 0.9 }],
    bp: '#2a2c31',
    cut: 0.25,
    open: false,
    plug: { at: 0.6 },
  },
  // Arc Limited Edition: all matte black, a white-lit Arc logo, blow-through cut-out.
  'intel-le': {
    trim: [],
    ring: false,
    hub: '#1b1d22',
    lights: [{ k: 'logo', x0: 0.42, x1: 0.62 }],
    bp: '#1d1f24',
    cut: 0.3,
    open: false,
    plug: { at: 0.75 },
  },
};

/** Line rules on "brand name", first match wins. */
const RULES: [RegExp, GpuLookId][] = [
  [/Founders Edition/i, 'fe'],
  [/^ASUS .*TUF/i, 'asus-tuf'],
  [/^ASUS .*ROG Astral/i, 'rog-astral'],
  [/^ASUS .*Prime/i, 'asus-prime'],
  [/^ASUS .*Dual/i, 'asus-dual'],
  [/^MSI .*Suprim/i, 'msi-suprim'],
  [/^MSI .*Vanguard/i, 'msi-vanguard'],
  [/^MSI .*(Ventus|Shadow)/i, 'msi-ventus'],
  [/^MSI .*Gaming/i, 'msi-gaming'],
  [/^Sapphire .*Pulse/i, 'sapphire-pulse'],
  [/^Sapphire .*Pure/i, 'sapphire-pure'],
  [/^Sapphire .*Nitro/i, 'sapphire-nitro'],
  [/^Gigabyte .*AORUS/i, 'aorus'],
  [/^Gigabyte .*Windforce/i, 'gb-windforce'],
  [/^Gigabyte .*Eagle/i, 'gb-eagle'],
  [/^Gigabyte .*Gaming/i, 'gb-gaming'],
  [/^Gigabyte .*Low Profile/i, 'gb-windforce'],
  [/^ZOTAC .*Solid/i, 'zotac-solid'],
  [/^ZOTAC .*(Twin Edge|AMP)/i, 'zotac-twin'],
  [/^PNY .*ARGB/i, 'pny-argb'],
  [/^PNY /i, 'pny'],
  [/^XFX .*Quicksilver/i, 'xfx-quicksilver'],
  [/^XFX .*Mercury/i, 'xfx-mercury'],
  [/^XFX .*Swift/i, 'xfx-swift'],
  [/^ASRock .*Steel Legend/i, 'asrock-steel-legend'],
  [/^ASRock .*Challenger/i, 'asrock-challenger'],
  [/^ASRock .*Taichi/i, 'asrock-taichi'],
  [/^Intel .*Limited Edition/i, 'intel-le'],
];

type CardRef = Pick<Part<GpuSpecs>, 'brand' | 'name'>;

/** The look for a card, or null when its line has none yet (it gets the plain card). */
export function gpuLookFor(g: CardRef | null | undefined): GpuLookId | null {
  if (!g) return null;
  const s = `${g.brand} ${g.name}`;
  return RULES.find(([re]) => re.test(s))?.[1] ?? null;
}

/**
 * The power plugs on the card's top edge. Cards checked in reviews say so in their look (Pulse: two 8-pin; Steel
 * Legend: two 8-pin; GAMING OC RX 9070 XT: three 8-pin); the rest follow the usual rule for their chip and power.
 */
export function powerPlugs(g: Part<GpuSpecs>, look: GpuLookId | null): PowerPlugs {
  const chip = g.specs.chip ?? g.name;
  const w = g.specs.tdp;
  if (look === 'fe' || look === 'sapphire-nitro' || look === 'asrock-taichi') return '16pin';
  if (/GeForce/i.test(chip)) return w >= 240 ? '16pin' : '1x8';
  if (/Arc/i.test(chip)) return '1x8';
  if (look === 'sapphire-pulse' || look === 'sapphire-pure' || look === 'asrock-steel-legend') return w <= 160 ? '1x8' : '2x8';
  if (look === 'gb-gaming' && w >= 300) return '3x8';
  return w <= 160 ? '1x8' : w < 320 ? '2x8' : '3x8';
}
