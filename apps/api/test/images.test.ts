import type { Part } from '@pcbuilder/shared';
import { describe, expect, it } from 'vitest';
import { fetchPictures, icecatUrl, pickImage, type Fetcher } from '../src/images';

const part = (slug: string, extra: Partial<Part> = {}): Part => ({ slug, category: 'cpu', name: slug, brand: 'AMD', type: null, specs: {}, samplePriceCents: null, ...extra });

const icecatBody = (pic: string) => ({
  msg: 'OK',
  data: {
    Image: { HighPic: pic.replace('500', 'high'), Pic500x500: pic },
    Gallery: [{ IsMain: 'N', Pic500x500: 'https://images.icecat.biz/other.jpg' }, { IsMain: 'Y', Pic500x500: pic }],
  },
});

describe('icecatUrl', () => {
  it('looks up by brand and part number, or by barcode', () => {
    const byMpn = new URL(icecatUrl(part('x', { mpn: '100-100001084WOF' }), 'me')!);
    expect(Object.fromEntries(byMpn.searchParams)).toMatchObject({ lang: 'EN', shopname: 'me', Brand: 'AMD', ProductCode: '100-100001084WOF' });
    expect(new URL(icecatUrl(part('x', { brand: 'WD', mpn: 'WDS100T2X0E' }), 'me')!).searchParams.get('Brand')).toBe('Western Digital');
    expect(new URL(icecatUrl(part('x', { gtin: '0730143316361' }), 'me')!).searchParams.get('GTIN')).toBe('0730143316361');
    expect(icecatUrl(part('x'), 'me')).toBeNull();
  });
});

describe('pickImage', () => {
  it('prefers the main gallery picture at 500 px', () => {
    expect(pickImage(icecatBody('http://images.icecat.biz/500/a.jpg'))).toBe('https://images.icecat.biz/500/a.jpg');
    expect(pickImage({ data: { Image: { HighPic: 'https://x/a.png' } } })).toBe('https://x/a.png');
    expect(pickImage({ COMMENT: 'not found' })).toBeNull();
  });
});

describe('fetchPictures', () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  const fetcher: Fetcher = async (url) => {
    if (url.includes('ProductCode=GOOD')) return { ok: true, status: 200, contentType: 'application/json', json: async () => icecatBody('https://images.icecat.biz/500/good.png'), bytes: async () => png };
    if (url.includes('ProductCode=')) return { ok: false, status: 404, contentType: 'application/json', json: async () => ({ Message: 'The requested product is not present in the Icecat database' }), bytes: async () => png };
    if (url.endsWith('good.png')) return { ok: true, status: 200, contentType: 'image/png', json: async () => null, bytes: async () => png };
    throw new Error('unexpected ' + url);
  };

  it('downloads pictures, points parts at them and reports the rest', async () => {
    const parts = [part('cpu-good', { mpn: 'GOOD' }), part('cpu-missing', { mpn: 'NOPE' }), part('cpu-no-code'), part('cpu-has', { image: '/parts/cpu-has.jpg', mpn: 'GOOD' })];
    const saved: Record<string, Uint8Array> = {};
    const r = await fetchPictures(parts, { user: 'me', fetcher, save: (f, b) => (saved[f] = b), pauseMs: 0 });
    expect(r.found).toEqual(['cpu-good']);
    expect(r.notFound).toEqual([{ slug: 'cpu-missing', reason: 'The requested product is not present in the Icecat database' }]);
    expect(r.noCode).toEqual(['cpu-no-code']);
    expect(r.skipped).toBe(1);
    expect(parts[0]!.image).toBe('/parts/cpu-good.png');
    expect(Object.keys(saved)).toEqual(['cpu-good.png']);
  });

  it('replaces existing pictures with force, and can be limited to some parts', async () => {
    const parts = [part('cpu-has', { image: '/parts/old.jpg', mpn: 'GOOD' }), part('cpu-other', { mpn: 'GOOD' })];
    const r = await fetchPictures(parts, { user: 'me', fetcher, save: () => {}, force: true, only: ['cpu-has'], pauseMs: 0 });
    expect(r.found).toEqual(['cpu-has']);
    expect(parts[0]!.image).toBe('/parts/cpu-has.png');
    expect(parts[1]!.image).toBeUndefined();
  });
});
