/**
 * Which catalogue parts have a detailed 3D model made from the maker's own CAD file (see docs/CAD_MODELS.md).
 * Kept apart from cadModels.ts so the parts picker can show "3D model" / "No model" without loading three.js.
 */

export interface CadEntry {
  /** File under public/models/. */
  file: string;
  /** Nominal fan size in mm (the mount it fits). */
  size: number;
  /** Brand and name, as in the catalogue, for the fan editor's list. */
  name: string;
  /** The same fan line in the other size (120 <-> 140 mm), for "use in every position". */
  pair?: string;
}

/** Catalogue slug -> model. Colour and pack versions of one fan share the maker's model for that look. */
export const CAD_MODELS: Record<string, CadEntry> = {
  'fan-noctua-nf-a12x25-pwm': { file: 'fans/noctua-nf-a12x25.glb', size: 120, name: "Noctua NF-A12x25 PWM" },
  'fan-noctua-nf-a12x25-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a12x25-chromax.glb', size: 120, name: "Noctua NF-A12x25 PWM chromax.black.swap" },
  'fan-noctua-nf-a12x25-g2-pwm': { file: 'fans/noctua-nf-a12x25-g2.glb', size: 120, name: "Noctua NF-A12x25 G2 PWM" },
  'fan-noctua-nf-a12x25-g2-pwm-sx2-pp-2-pack': { file: 'fans/noctua-nf-a12x25-g2.glb', size: 120, name: "Noctua NF-A12x25 G2 PWM Sx2-PP (2 pack)" },
  'fan-noctua-nf-a12x25-g2-pwm-chromax-black': { file: 'fans/noctua-nf-a12x25-g2-chromax.glb', size: 120, name: "Noctua NF-A12x25 G2 PWM chromax.black" },
  'fan-noctua-nf-a12x15-pwm': { file: 'fans/noctua-nf-a12x15.glb', size: 120, name: "Noctua NF-A12x15 PWM" },
  'fan-noctua-nf-a12x15-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a12x15-chromax.glb', size: 120, name: "Noctua NF-A12x15 PWM chromax.black.swap" },
  'fan-noctua-nf-a14-pwm': { file: 'fans/noctua-nf-a14.glb', size: 140, name: "Noctua NF-A14 PWM" },
  'fan-noctua-nf-a14-pwm-chromax-black-swap': { file: 'fans/noctua-nf-a14-chromax.glb', size: 140, name: "Noctua NF-A14 PWM chromax.black.swap" },
  'fan-noctua-nf-a14-industrialppc-3000-pwm': { file: 'fans/noctua-nf-a14-ippc.glb', size: 140, name: "Noctua NF-A14 industrialPPC-3000 PWM" },
  'fan-noctua-nf-a14x25-g2-pwm': { file: 'fans/noctua-nf-a14x25-g2.glb', size: 140, name: "Noctua NF-A14x25 G2 PWM" },
  'fan-noctua-nf-a14x25-g2-pwm-sx2-pp-2-pack': { file: 'fans/noctua-nf-a14x25-g2.glb', size: 140, name: "Noctua NF-A14x25 G2 PWM Sx2-PP (2 pack)" },
  'fan-noctua-nf-a14x25-g2-pwm-chromax-black': { file: 'fans/noctua-nf-a14x25-g2-chromax.glb', size: 140, name: "Noctua NF-A14x25 G2 PWM chromax.black" },
  'fan-noctua-nf-a15-pwm': { file: 'fans/noctua-nf-a15.glb', size: 140, name: "Noctua NF-A15 PWM" },
  'fan-noctua-nf-f12-pwm': { file: 'fans/noctua-nf-f12.glb', size: 120, name: "Noctua NF-F12 PWM" },
  'fan-noctua-nf-f12-pwm-chromax-black-swap': { file: 'fans/noctua-nf-f12-chromax.glb', size: 120, name: "Noctua NF-F12 PWM chromax.black.swap" },
  'fan-noctua-nf-f12-industrialppc-3000-pwm': { file: 'fans/noctua-nf-f12-ippc.glb', size: 120, name: "Noctua NF-F12 industrialPPC-3000 PWM" },
  'fan-noctua-nf-p12-redux-1300-pwm': { file: 'fans/noctua-nf-p12-redux.glb', size: 120, name: "Noctua NF-P12 redux-1300 PWM" },
  'fan-noctua-nf-p12-redux-1700-pwm': { file: 'fans/noctua-nf-p12-redux.glb', size: 120, name: "Noctua NF-P12 redux-1700 PWM" },
  'fan-noctua-nf-p14s-redux-1200-pwm': { file: 'fans/noctua-nf-p14s-redux.glb', size: 140, name: "Noctua NF-P14s redux-1200 PWM" },
  'fan-noctua-nf-p14s-redux-1500-pwm': { file: 'fans/noctua-nf-p14s-redux.glb', size: 140, name: "Noctua NF-P14s redux-1500 PWM" },
  'fan-noctua-nf-s12a-pwm': { file: 'fans/noctua-nf-s12a.glb', size: 120, name: "Noctua NF-S12A PWM" },
  'fan-noctua-nf-s12a-pwm-chromax-black-swap': { file: 'fans/noctua-nf-s12a-chromax.glb', size: 120, name: "Noctua NF-S12A PWM chromax.black.swap" },
};

// Matching 120 and 140 mm fans of one line, so one choice can fill a case whose positions differ in size.
const PAIRS: [string, string][] = [
  ['fan-noctua-nf-a12x25-g2-pwm', 'fan-noctua-nf-a14x25-g2-pwm'],
  ['fan-noctua-nf-a12x25-g2-pwm-sx2-pp-2-pack', 'fan-noctua-nf-a14x25-g2-pwm-sx2-pp-2-pack'],
  ['fan-noctua-nf-a12x25-g2-pwm-chromax-black', 'fan-noctua-nf-a14x25-g2-pwm-chromax-black'],
  ['fan-noctua-nf-a12x25-pwm', 'fan-noctua-nf-a14-pwm'],
  ['fan-noctua-nf-a12x25-pwm-chromax-black-swap', 'fan-noctua-nf-a14-pwm-chromax-black-swap'],
  ['fan-noctua-nf-f12-industrialppc-3000-pwm', 'fan-noctua-nf-a14-industrialppc-3000-pwm'],
  ['fan-noctua-nf-p12-redux-1700-pwm', 'fan-noctua-nf-p14s-redux-1500-pwm'],
  ['fan-noctua-nf-p12-redux-1300-pwm', 'fan-noctua-nf-p14s-redux-1200-pwm'],
];
for (const [a, b] of PAIRS) {
  CAD_MODELS[a]!.pair = b;
  CAD_MODELS[b]!.pair = a;
}

/** Whether a part has a detailed 3D model. */
export const hasCadModel = (slug: string | null | undefined): boolean => !!slug && slug in CAD_MODELS;

/** Fans with a model that fit a mount of this size, by name. */
export function cadFansOfSize(size: number): { slug: string; name: string }[] {
  return Object.entries(CAD_MODELS)
    .filter(([, e]) => e.size === size)
    .map(([slug, e]) => ({ slug, name: e.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The model of this fan, or its matching line, for a mount of the given size; null if there is none. */
export function cadFanForSize(slug: string | null | undefined, size: number): string | null {
  const e = slug ? CAD_MODELS[slug] : undefined;
  if (!e) return null;
  if (e.size === size) return slug!;
  return e.pair && CAD_MODELS[e.pair]?.size === size ? e.pair : null;
}
