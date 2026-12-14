/**
 * Amazon Australia affiliate links (Amazon Associates).
 *
 * Until the Associates account qualifies for Amazon's product API, the site links each part to an Amazon AU search
 * for it, with the store's tracking ID, and shows no Amazon price: Amazon only allows prices that come from its API.
 * Set AMAZON_AU_TAG to the tracking ID from Associates Central (it ends in -22, and appears in every link, so it is
 * not a secret). While it is empty, no Amazon links or disclosure are shown.
 */
export const AMAZON_AU_TAG = 'pickmemate-22';

/** The wording Amazon requires wherever its affiliate links appear. */
export const AMAZON_DISCLOSURE = 'As an Amazon Associate, Pick Me Mate earns from qualifying purchases.';

/**
 * Amazon AU product pages (ASINs) for parts whose exact listing has been found, keyed by part slug. Each one was
 * matched by name, size and variant against the amazon.com.au listing; parts without a confident match fall back to a
 * search. Listings change, so check one again if its link stops landing on the right product.
 */
export const AMAZON_AU_ASINS: Readonly<Record<string, string>> = {
  'mobo-msi-pro-b650m-a-wifi': 'B0BDS8TC1G',
  'cool-thermalright-peerless-assassin-120-se': 'B09LGY38L4',
  'ram-crucial-32gb-2-16gb-ddr5-5600-cl46': 'B0BLTGP2JX',
  'gpu-sapphire-pulse-radeon-rx-9060-xt-16gb': 'B0F9LN5VZ6',
  'stor-crucial-p310-1tb': 'B0DM9341L3',
  'psu-msi-mag-a750gl-pcie5': 'B0CC3QBGDL',
  'mon-aoc-24g4x': 'B0CPF8B7V7',
  'cpu-amd-ryzen-5-5600': 'B09VCHR1VH',
  'cool-be-quiet-pure-rock-2': 'B087VM7HT2',
  'ram-kingston-fury-beast-32gb-2-16gb-ddr4-3200-cl16': 'B097K2WKZW',
  'stor-crucial-p3-plus-1tb': 'B0B25NXWC7',
  'psu-corsair-cx650': 'B0CND7Z72Z',
  'cpu-intel-core-ultra-5-225f': 'B0DT7CW7VR',
  'gpu-asus-dual-geforce-rtx-5060-ti-16gb-oc': 'B0F58FTZ7W',
  'mon-asus-tuf-gaming-vg249q3a': 'B0CPLGT51G',
  'cpu-amd-ryzen-7-7800x3d': 'B0BTZB7F88',
  'ram-corsair-vengeance-32gb-2-16gb-ddr5-6000-cl30': 'B0C3RYHZJQ',
  'gpu-sapphire-pulse-radeon-rx-9070-xt': 'B0DTHMPWFR',
  'stor-samsung-990-pro-2tb': 'B0B9C4DKKG',
  'mon-msi-mag-274qrf-qd-e2': 'B0DWWWJZSN',
  'case-lian-li-lancool-iii': 'B0B46BGBBN',
  'mobo-msi-mpg-x870e-carbon-wifi': 'B0DCZXJ32B',
  'cpu-amd-ryzen-7-9800x3d': 'B0DKFMSMYK',
  'ram-corsair-vengeance-64gb-2-32gb-ddr5-6000-cl30': 'B0C5M6SJYW',
  'stor-samsung-9100-pro-2tb': 'B0DWFLPMM5',
  'psu-msi-mpg-a1000g-pcie5': 'B0B434DB7Y',
  'mon-msi-mpg-321urx-qd-oled': 'B0D34TLY9Z',
  'case-fractal-design-north-xl': 'B0CJCK95ZC',
  'mobo-msi-pro-z890-a-wifi': 'B0DH6W5M6R',
  'cpu-intel-core-ultra-7-265k': 'B0DFK2MH2D',
  'case-lian-li-lancool-216': 'B0BRP58KHT',
  'cool-noctua-nh-d15-g2': 'B0D5B6MXJF',
  'ram-kingston-fury-beast-64gb-2-32gb-ddr5-6000': 'B0CYHC9FQB',
  'gpu-msi-geforce-rtx-5070-ti-16g-shadow-3x-oc': 'B0DZD6QV9L',
  'stor-wd-black-sn850x-2tb': 'B0B7CMZ3QH',
  'mon-dell-27-plus-4k-s2725qs': 'B0F1GF1KFC',
  'mobo-msi-mpg-b650i-edge-wifi': 'B0BDS84JWH',
  'cpu-amd-ryzen-7-9700x': 'B0D6NMDNNX',
  'cool-noctua-nh-l12s': 'B075SF5QQ8',
  'stor-samsung-990-evo-plus-2tb': 'B0DGHB9V34',
};

/** An Amazon AU search for the part, carrying the tracking ID, or null when no tracking ID is set. */
export function amazonSearchUrl(part: { brand: string; name: string }, tag: string = AMAZON_AU_TAG): string | null {
  if (!tag) return null;
  const words = part.name.toLowerCase().startsWith(part.brand.toLowerCase()) ? part.name : `${part.brand} ${part.name}`;
  return `https://www.amazon.com.au/s?k=${encodeURIComponent(words.trim())}&tag=${encodeURIComponent(tag)}`;
}

/**
 * The part's Amazon AU link with the tracking ID: its product page when the listing is known, otherwise a search.
 * Null when no tracking ID is set.
 */
export function amazonUrl(part: { slug: string; brand: string; name: string }, tag: string = AMAZON_AU_TAG): string | null {
  if (!tag) return null;
  const asin = Object.hasOwn(AMAZON_AU_ASINS, part.slug) ? AMAZON_AU_ASINS[part.slug] : undefined;
  return asin ? `https://www.amazon.com.au/dp/${asin}?tag=${encodeURIComponent(tag)}` : amazonSearchUrl(part, tag);
}
