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
 * `plain: 1` when the maker's name for the first colour has no colour in it (Noctua's standard NH-D15 next to the
 * NH-D15 chromax.black): the first item keeps that name.
 */
export const COLOUR_ITEMS: Record<string, { c: string[]; size?: number; plain?: 1 }> = {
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
  // Cases
  'case-lian-li-lancool-216': { c: ['Black', 'White'] },
  'case-nzxt-h5-flow-2024': { c: ['Black', 'White'] },
  'case-corsair-4000d-airflow': { c: ['Black', 'White'] },
  'case-fractal-design-north': { c: ['Charcoal Black', 'Chalk White'] },
  'case-phanteks-eclipse-g360a': { c: ['Black', 'White'] },
  'case-lian-li-o11-dynamic-evo': { c: ['Black', 'White'] },
  'case-hyte-y60': { c: ['Black', 'Snow White', 'Red'] },
  'case-cooler-master-nr200p': { c: ['Black', 'White'] },
  'case-fractal-design-pop-2-air': { c: ['Black', 'White'] },
  'case-nzxt-h6-flow': { c: ['Black', 'White'] },
  'case-montech-air-903-max': { c: ['Black', 'White'] },
  'case-lian-li-lancool-207': { c: ['Black', 'White'] },
  'case-lian-li-lancool-iii': { c: ['Black', 'White'] },
  'case-phanteks-xt-pro-ultra': { c: ['Black', 'White'] },
  'case-deepcool-ch560': { c: ['Black', 'White'] },
  'case-antec-c8': { c: ['Black', 'White'] },
  'case-corsair-frame-4000d': { c: ['Black', 'White'] },
  'case-nzxt-h9-flow-2025': { c: ['Black', 'White'] },
  'case-fractal-design-north-xl': { c: ['Charcoal Black', 'Chalk White'] },
  'case-hyte-y70': { c: ['Black', 'Snow White', 'Taro Milk', 'Strawberry Milk', 'Blueberry Milk'] },
  'case-asus-prime-ap201': { c: ['Black', 'White'] },
  'case-montech-xr': { c: ['Black', 'White'] },
  'case-lian-li-lancool-217': { c: ['Black', 'White'] },
  'case-phanteks-nv5-mkii': { c: ['Black', 'White'] },
  'case-montech-king-95-pro': { c: ['Black', 'White', 'Red'] },
  'case-nzxt-h7-flow-2024': { c: ['Black', 'White'] },
  'case-fractal-design-meshify-2-compact': { c: ['Black', 'White'] },
  'case-lian-li-o11-vision-compact': { c: ['Black', 'White'] },
  'case-antec-c5-argb': { c: ['Black', 'White'] },
  'case-fractal-design-pop-mini-air-rgb': { c: ['Black', 'White'] },
  'case-corsair-5000d-core-airflow': { c: ['Black', 'White'] },
  'case-deepcool-cc560-v2': { c: ['Black', 'White'] },
  'case-corsair-3500x-argb': { c: ['Black', 'White'] },
  'case-fractal-design-meshify-3-rgb': { c: ['Black', 'White'] },
  'case-montech-air-100-argb': { c: ['Black', 'White'] },
  'case-be-quiet-pure-base-501-airflow': { c: ['Black', 'White'] },
  'case-phanteks-xt-pro': { c: ['Black', 'White'] },
  'case-montech-sky-two': { c: ['Black', 'White'] },
  'case-corsair-3000d-airflow': { c: ['Black', 'White'] },
  'case-fractal-design-pop-xl-air-rgb': { c: ['Black', 'White'] },
  'case-phanteks-eclipse-g400a': { c: ['Black', 'White'] },
  'case-fractal-design-epoch': { c: ['Black', 'White'] },
  'case-fractal-design-pop-2-vision': { c: ['Black', 'White'] },
  'case-lian-li-o11-dynamic-evo-rgb': { c: ['Black', 'White'] },
  'case-lian-li-o11-vision': { c: ['Black', 'White'] },
  'case-be-quiet-pure-base-501-dx': { c: ['Black', 'White'] },
  'case-fractal-design-meshify-2': { c: ['Black', 'White'] },
  'case-fractal-design-focus-2': { c: ['Black', 'White'] },
  'case-fractal-design-define-7': { c: ['Black', 'White'] },
  'case-fractal-design-define-7-compact': { c: ['Black', 'White'] },
  'case-fractal-design-define-7-xl': { c: ['Black', 'White'] },
  'case-lian-li-o11-dynamic-evo-xl': { c: ['Black', 'White'] },
  'case-lian-li-vector-v100r': { c: ['Black', 'White'] },
  'case-nzxt-h5-flow-rgb-2024': { c: ['Black', 'White'] },
  'case-lian-li-vector-v100-mini': { c: ['Black', 'White'] },
  'case-lian-li-vector-v100r-mini': { c: ['Black', 'White'] },
  'case-lian-li-sup-01': { c: ['Black', 'White'] },
  'case-hyte-y40': { c: ['Black', 'Snow White', 'Red'] },
  'case-corsair-6500x': { c: ['Black', 'White'] },
  'case-phanteks-nv7': { c: ['Black', 'White'] },
  'case-corsair-2500x': { c: ['Black', 'White'] },
  'case-nzxt-h9-elite': { c: ['Black', 'White'] },
  'case-deepcool-ch510': { c: ['Black', 'White'] },
  'case-antec-flux-pro': { c: ['Black', 'White'] },
  'case-lian-li-o11-air-mini': { c: ['Black', 'White'] },
  'case-asus-tuf-gaming-gt502': { c: ['Black', 'White'] },
  'case-thermaltake-view-270-tg-argb': { c: ['Black', 'White'] },
  'case-lian-li-o11-dynamic-mini-v2': { c: ['Black', 'White'] },
  'case-be-quiet-light-base-600-lx': { c: ['Black', 'White'] },
  'case-phanteks-evolv-x2': { c: ['Black', 'White'] },
  'case-deepcool-ch780': { c: ['Black', 'White'] },
  'case-montech-king-65-pro': { c: ['Black', 'White'] },
  'case-nzxt-h9-flow-2023': { c: ['Black', 'White'] },
  'case-lian-li-lancool-205-mesh': { c: ['Black', 'White'] },
  'case-fractal-pop-air-rgb': { c: ['Black', 'White'] },
  'case-cooler-master-td500-mesh-v2': { c: ['Black', 'White'] },
  'case-lian-li-a3-matx': { c: ['Black', 'White'] },
  // Coolers, memory, graphics cards and boards
  'cool-noctua-nh-l9a-am5': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-u12a': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-u9s': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-d15s': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-d12l': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-u12s': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-l9i-17xx': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-noctua-nh-d15': { c: ['Standard', 'chromax.black'], plain: 1 },
  'cool-thermalright-peerless-assassin-120-digital-black': { c: ['Black', 'White'] },
  'cool-thermalright-royal-pretor-130-digital-black': { c: ['Black', 'White'] },
  'cool-thermalright-aqua-elite-360-v3': { c: ['Black', 'White'], plain: 1 },
  'cool-thermalright-aqua-elite-240-v3': { c: ['Black', 'White'], plain: 1 },
  'cool-lian-li-galahad-ii-trinity-360': { c: ['Black', 'White'], plain: 1 },
  'cool-lian-li-galahad-ii-trinity-360-sl-inf': { c: ['Black', 'White'], plain: 1 },
  'ram-g-skill-trident-z5-rgb-64gb-2-32gb-ddr5-6000-cl30': { c: ['Black', 'White'], plain: 1 },
  'ram-crucial-pro-overclocking-32gb-2-16gb-ddr5-6000-cl36': { c: ['Black', 'White'], plain: 1 },
  'gpu-msi-geforce-rtx-5080-16g-ventus-3x': { c: ['Black', 'White'], plain: 1 },
  'gpu-gigabyte-geforce-rtx-5070-ti-eagle-sff-16g': { c: ['Black', 'ICE'], plain: 1 },
  'mobo-gigabyte-b650-aorus-elite-ax': { c: ['Black', 'ICE'], plain: 1 },
  'mobo-gigabyte-b850m-ds3h': { c: ['Black', 'ICE'], plain: 1 },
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
