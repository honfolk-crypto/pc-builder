import { describe, expect, it } from 'vitest';
import { AMAZON_AU_TAG, amazonSearchUrl } from './affiliate';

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
