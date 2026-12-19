import { withColourItems } from './colourItems';
import type { BuildData, Category } from './types';

/**
 * Parts taken out of the catalogue, and the listing that replaces each one. Saved builds and links still name the old
 * slugs, so they are swapped for the replacement when a build is opened.
 */
export const RETIRED_PARTS: Record<string, string> = {
  // Noctua's chromax.black.swap fans are the standard fans in black with swappable coloured pads: same size and specs,
  // so they are one listing ("Also sold as ...") rather than duplicates.
  'fan-noctua-nf-a12x25-pwm-chromax-black-swap': 'fan-noctua-nf-a12x25-pwm',
  'fan-noctua-nf-a12x15-pwm-chromax-black-swap': 'fan-noctua-nf-a12x15-pwm',
  'fan-noctua-nf-a14-pwm-chromax-black-swap': 'fan-noctua-nf-a14-pwm',
  'fan-noctua-nf-f12-pwm-chromax-black-swap': 'fan-noctua-nf-f12-pwm',
  'fan-noctua-nf-s12a-pwm-chromax-black-swap': 'fan-noctua-nf-s12a-pwm',
};

/** The slug to use now for a part a saved build names. */
export const currentSlug = (slug: string): string => RETIRED_PARTS[slug] ?? slug;

/**
 * A saved build with any retired parts (picked parts, extra drives and per-position fans) swapped for their replacement,
 * and an old colour choice moved onto the colour's own item.
 */
export function withCurrentParts(data: BuildData): BuildData {
  const parts: BuildData['parts'] = {};
  for (const [k, v] of Object.entries(data.parts) as [Category, string | null][]) parts[k] = v ? currentSlug(v) : v;
  const fans: BuildData['fans'] = {};
  for (const [id, z] of Object.entries(data.fans ?? {})) fans[id] = z.model ? { ...z, model: currentSlug(z.model) } : z;
  return withColourItems({ ...data, parts, ...(data.extraStor ? { extraStor: data.extraStor.map(currentSlug) } : {}), fans });
}
