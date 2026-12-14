import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMAZON_AU_ASINS, AMAZON_AU_TAG, amazonSearchUrl, amazonUrl } from './affiliate';

describe('amazonSearchUrl', () => {
  it('searches Amazon AU for brand and name with the tracking ID', () => {
    expect(amazonSearchUrl({ brand: 'Lian Li', name: 'Lancool 216' }, 'pickmemate-22')).toBe(
      'https://www.amazon.com.au/s?k=Lian%20Li%20Lancool%20216&tag=pickmemate-22',
    );
  });

  it("doesn't repeat a brand the name already starts with", () => {
    expect(amazonSearchUrl({ brand: 'AMD', name: 'AMD Ryzen 7 9800X3D' }, 't-22')).toContain('k=AMD%20Ryzen%207%209800X3D&');
  });

  it('gives no link without a tracking ID', () => {
    expect(amazonSearchUrl({ brand: 'AMD', name: 'Ryzen 5 7600' }, '')).toBeNull();
  });

  it('uses a real Amazon tracking ID once one is set', () => {
    if (AMAZON_AU_TAG) expect(AMAZON_AU_TAG).toMatch(/^[a-z0-9-]+-22$/);
  });
});

describe('amazonUrl', () => {
  const parts: { slug: string }[] = JSON.parse(readFileSync(new URL('../data/parts.json', import.meta.url), 'utf8'));
  const slugs = new Set(parts.map((p) => p.slug));

  it('links a part with a known listing straight to its product page', () => {
    expect(amazonUrl({ slug: 'case-lian-li-lancool-216', brand: 'Lian Li', name: 'Lancool 216' }, 'pickmemate-22')).toBe(
      'https://www.amazon.com.au/dp/B0BRP58KHT?tag=pickmemate-22',
    );
  });

  it('falls back to a search for other parts, and to nothing without a tracking ID', () => {
    const part = { slug: 'not-a-part', brand: 'Lian Li', name: 'Lancool 216' };
    expect(amazonUrl(part, 't-22')).toBe(amazonSearchUrl(part, 't-22'));
    expect(amazonUrl({ ...part, slug: 'case-lian-li-lancool-216' }, '')).toBeNull();
  });

  it('only holds real parts and well-formed ASINs', () => {
    for (const [slug, asin] of Object.entries(AMAZON_AU_ASINS)) {
      expect(slugs.has(slug), slug).toBe(true);
      expect(asin, slug).toMatch(/^B0[A-Z0-9]{8}$/);
    }
  });
});
