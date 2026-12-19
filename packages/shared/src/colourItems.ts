import type { BuildData, Category } from './types';

/**
 * Colour versions are sold as separate products, so each one is its own catalogue item: its own slug, name, picture
 * and price. The first colour keeps the original slug (so old saved builds, prices and links still point at it); the
 * others get the colour added to the slug, for example `fan-lian-li-uni-fan-tl-120-white`.
 *
 * COLOUR_ITEMS lists each product line that is sold in several colours, by the slug of its first colour, with the
 * colours in the order the old colour choice offered them. It is used to move old saved builds (which saved a colour
 * choice) onto the right item, and to find the other colours of an item. The catalogue test checks that every item
 * listed here is in parts.json. `size` is the fan size, so a build's Case Fans pick is matched to the right positions.
 */
export const COLOUR_ITEMS: Record<string, { c: string[]; size?: number }> = {
  'cool-thermalright-frozen-warframe-360-black': { c: ['Black', 'White', 'Red/Black'] },
  'cool-lian-li-hydroshift-ii-lcd-c-360tl': { c: ['Black', 'White'] },
  'cool-lian-li-hydroshift-ii-lcd-c-360cl': { c: ['Black', 'White'] },
  'cool-lian-li-galahad-ii-lcd-360': { c: ['Black', 'White'] },
  'cool-lian-li-galahad-ii-lcd-360-sl-inf': { c: ['Black', 'White'] },
  'cool-lian-li-galahad-ii-lcd-280': { c: ['Black', 'White'] },
  'cool-thermalright-frozen-warframe-240-black': { c: ['Black', 'White', 'Red/Black'] },
  'cool-lian-li-hydroshift-ii-lcd-s-360tl': { c: ['Black', 'White'] },
  'cool-lian-li-hydroshift-ii-lcd-s-360cl': { c: ['Black', 'White'] },
  'cool-tryx-holo-argb-360': { c: ['Black', 'White'] },
  'cool-tryx-panorama-argb-240': { c: ['Black', 'White'] },
  'cool-tryx-panorama-argb-280': { c: ['Black', 'White'] },
  'cool-tryx-panorama-argb-360': { c: ['Black', 'White'] },
  'cool-tryx-panorama-se-360': { c: ['Black', 'White'] },
  'cool-tryx-panorama-se-v2-360': { c: ['Black', 'White'] },
  'cool-tryx-stage-argb-360': { c: ['Black', 'White'] },
  'cool-thermaltake-magfloe-360-ultra-argb-sync': { c: ['Black', 'Snow'] },
  'cool-thermaltake-magfloe-420-ultra-argb-sync': { c: ['Black', 'Snow'] },
  'cool-thermaltake-magcurve-360-ultra-argb-sync': { c: ['Black', 'Snow'] },
  'cool-thermaltake-th360-v3-ultra-argb-sync': { c: ['Black', 'Snow'] },
  'cool-thermaltake-lb360-ultra-argb-sync': { c: ['Black', 'Snow'] },
  'cool-thermalright-frozen-warframe-pro-360': { c: ['Black', 'White', 'Red/Black'] },
  'cool-thermalright-grand-vision-240': { c: ['Black', 'White'] },
  'cool-thermalright-grand-vision-360': { c: ['Black', 'White'] },
  'cool-thermalright-hyper-vision-360': { c: ['Black', 'White'] },
  'cool-thermalright-trofeo-vision-360': { c: ['Black', 'White'] },
  'cool-thermalright-wonder-vision-360': { c: ['Black', 'White'] },
  'cool-thermalright-core-matrix-240-vision': { c: ['Black', 'White'] },
  'cool-thermalright-core-matrix-360-vision': { c: ['Black', 'White'] },
  'cool-lian-li-hydroshift-ii-oled-curved-360tl': { c: ['Black', 'White'] },
  'fan-corsair-rs120-argb-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-be-quiet-silent-wings-4-140mm-pwm-high-speed': { c: ['Black', 'White'], size: 140 },
  'fan-lian-li-uni-fan-tl-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-arctic-p12-pwm-pst-a-rgb-0db': { c: ['Black', 'White'], size: 120 },
  'fan-be-quiet-pure-wings-3-120mm-pwm': { c: ['Black', 'White'], size: 120 },
  'fan-arctic-p14-pwm-pst-a-rgb': { c: ['Black', 'White'], size: 140 },
  'fan-arctic-p14-pwm-pst': { c: ['Black', 'White'], size: 140 },
  'fan-be-quiet-light-wings-120mm-pwm-high-speed-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-be-quiet-silent-wings-pro-4-120mm-pwm': { c: ['Black', 'White'], size: 120 },
  'fan-arctic-p12-max': { c: ['Black', 'White'], size: 120 },
  'fan-be-quiet-pure-wings-3-140mm-pwm-high-speed': { c: ['Black', 'White'], size: 140 },
  'fan-lian-li-uni-fan-sl-inf-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-be-quiet-pure-wings-3-140mm-pwm': { c: ['Black', 'White'], size: 140 },
  'fan-lian-li-uni-fan-sl-inf-120-reverse-blade': { c: ['Black', 'White'], size: 120 },
  'fan-thermalright-tl-c12c-s': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-sl-v2-120': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-sl-v2-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl-lcd-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl-lcd-120': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-p28-120': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-p28-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl-120-wireless-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl120-lcd-wireless-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-sl-wireless-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-sl-wireless-lcd-120-3-pack': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl-120': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-tl-140': { c: ['Black', 'White'], size: 140 },
  'fan-lian-li-uni-fan-sl-inf-120': { c: ['Black', 'White'], size: 120 },
  'fan-phanteks-d30-120': { c: ['Black', 'White'], size: 120 },
  'fan-lian-li-uni-fan-sl-inf-140': { c: ['Black', 'White'], size: 140 },
  'fan-thermalright-tl-c12-pro': { c: ['Black', 'White'], size: 120 },
  'fan-tryx-rota-sl-argb-120': { c: ['Black', 'White'], size: 120 },
  'fan-tryx-rota-sl-argb-120-reverse': { c: ['Black', 'White'], size: 120 },
  'fan-tryx-rota-pro-120': { c: ['Black', 'White'], size: 120 },
  'fan-formula-v-line-air-fusion-1': { c: ['Black', 'White'], size: 120 },
  'fan-formula-v-line-air-fusion-1-reverse': { c: ['Black', 'White'], size: 120 },
  'fan-tryx-fobr-argb-360': { c: ['Black', 'White'], size: 120 },
  'fan-formula-v-line-air-fusion-3': { c: ['Black', 'White'], size: 120 },
  'fan-formula-v-line-air-fusion-3-reverse': { c: ['Black', 'White'], size: 120 },
};

const kebab = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The slug of one colour of a product line, from the line's first-colour slug. */
export function colourSlug(base: string, colour: string): string {
  const fam = COLOUR_ITEMS[base];
  if (!fam || colour === fam.c[0]) return base;
  const first = '-' + kebab(fam.c[0]!);
  const stem = base.endsWith(first) ? base.slice(0, -first.length) : base;
  return `${stem}-${kebab(colour)}`;
}

/** Every colour item: slug -> its line's first-colour slug and its colour. */
const ITEM_OF = new Map<string, { base: string; colour: string }>();
for (const [base, { c }] of Object.entries(COLOUR_ITEMS)) for (const colour of c) ITEM_OF.set(colourSlug(base, colour), { base, colour });

/** The first-colour slug of the product line an item belongs to (the slug itself when it isn't a colour item). */
export const colourBase = (slug: string): string => ITEM_OF.get(slug)?.base ?? slug;

/** The colour of a colour item, or undefined for parts that aren't split by colour. */
export const itemColour = (slug: string | null | undefined): string | undefined => (slug ? ITEM_OF.get(slug)?.colour : undefined);

/** The other colours the same product is sold in, each with its own slug (the item itself included, first colour first). */
export function colourSiblings(slug: string): { colour: string; slug: string }[] {
  const base = colourBase(slug);
  return (COLOUR_ITEMS[base]?.c ?? []).map((colour) => ({ colour, slug: colourSlug(base, colour) }));
}

/** Version of the saved build format. 2: colours are separate items (no colour choice saved on fans or coolers). */
export const BUILD_DATA_VERSION = 2;

/**
 * Moves a build saved before colours were separate items onto the colour items: a screen AIO with a colour picked
 * (lcd.finish) becomes that colour's item, and fan positions whose fans were set to another colour use that colour's
 * item. Builds already in the new format are returned as they are.
 */
export function withColourItems(data: BuildData): BuildData {
  if ((data.v ?? 1) >= BUILD_DATA_VERSION) return data;
  const parts = { ...data.parts } as Record<Category, string | null>;
  let lcd = data.lcd;
  if (lcd && lcd.finish !== undefined) {
    const fam = parts.cool ? COLOUR_ITEMS[parts.cool] : undefined;
    const colour = fam?.c[lcd.finish];
    if (parts.cool && colour) parts.cool = colourSlug(parts.cool, colour);
    const { finish: _old, ...rest } = lcd;
    lcd = rest;
  }
  const fans: BuildData['fans'] = { ...data.fans };
  const caseFan = parts.fan && COLOUR_ITEMS[parts.fan] ? parts.fan : null;
  const caseFanZones: [string, string][] = [];
  for (const [id, z] of Object.entries(fans)) {
    if (z.model === 'none') continue;
    const slug = z.model ?? (caseFan && COLOUR_ITEMS[caseFan]!.size === z.size ? caseFan : null);
    const fam = slug ? COLOUR_ITEMS[slug] : undefined;
    if (!slug || !fam) continue;
    const picked = (z.slots.find((f) => f.on) ?? z.slots[0])?.color;
    const colour = picked && fam.c.includes(picked) ? picked : fam.c[0]!;
    if (z.model) fans[id] = { ...z, model: colourSlug(slug, colour) };
    else caseFanZones.push([id, colour]);
  }
  const shared = new Set(caseFanZones.map(([, c]) => c));
  if (caseFan && shared.size === 1) parts.fan = colourSlug(caseFan, [...shared][0]!);
  else if (caseFan) for (const [id, colour] of caseFanZones) if (colourSlug(caseFan, colour) !== caseFan) fans[id] = { ...fans[id]!, model: colourSlug(caseFan, colour) };
  return { ...data, parts, fans, ...(lcd ? { lcd } : {}), v: BUILD_DATA_VERSION };
}
