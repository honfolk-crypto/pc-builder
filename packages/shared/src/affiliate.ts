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

/** An Amazon AU search for the part, carrying the tracking ID, or null when no tracking ID is set. */
export function amazonSearchUrl(part: { brand: string; name: string }, tag: string = AMAZON_AU_TAG): string | null {
  if (!tag) return null;
  const words = part.name.toLowerCase().startsWith(part.brand.toLowerCase()) ? part.name : `${part.brand} ${part.name}`;
  return `https://www.amazon.com.au/s?k=${encodeURIComponent(words.trim())}&tag=${encodeURIComponent(tag)}`;
}
