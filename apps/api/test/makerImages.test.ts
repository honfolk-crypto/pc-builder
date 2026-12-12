import type { Part } from '@pcbuilder/shared';
import { describe, expect, it } from 'vitest';
import { fetchMakerPictures, pickPagePicture, robotsAllow } from '../src/makerImages';

const part = (slug: string, extra: Partial<Part> = {}): Part => ({ slug, category: 'case', name: slug, brand: 'Lian Li', type: null, specs: {}, samplePriceCents: null, ...extra });

describe('pickPagePicture', () => {
  it('reads og:image in either attribute order and makes it absolute https', () => {
    expect(pickPagePicture('<meta property="og:image" content="/img/a.png">', 'https://maker.com/p/x')).toBe('https://maker.com/img/a.png');
    expect(pickPagePicture('<meta content="http://cdn.maker.com/b.jpg?x=1&amp;y=2" property="og:image" />', 'https://maker.com/')).toBe('https://cdn.maker.com/b.jpg?x=1&y=2');
  });
  it('falls back to twitter:image and JSON-LD product data, and skips logos', () => {
    expect(pickPagePicture('<meta property="og:image" content="/logo.png"><meta name="twitter:image" content="https://m.com/t.jpg">', 'https://m.com')).toBe('https://m.com/t.jpg');
    const ld = '<script type="application/ld+json">{"@type":"Product","image":["https://m.com/p.webp"]}</script>';
    expect(pickPagePicture(ld, 'https://m.com')).toBe('https://m.com/p.webp');
    expect(pickPagePicture('<p>nothing</p>', 'https://m.com')).toBeNull();
  });
});

describe('robotsAllow', () => {
  it('follows the rules for all robots, longest match first', () => {
    const r = 'User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /private/\nDisallow: /shop\nAllow: /shop/pics/\n';
    expect(robotsAllow(r, '/products/x')).toBe(true);
    expect(robotsAllow(r, '/private/a')).toBe(false);
    expect(robotsAllow(r, '/shop/cart')).toBe(false);
    expect(robotsAllow(r, '/shop/pics/a.jpg')).toBe(true);
    expect(robotsAllow('', '/anything')).toBe(true);
  });
});

describe('fetchMakerPictures', () => {
  const jpg = new Uint8Array(5000);
  const fetcher = async (url: string) => {
    const page = (html: string) => ({ ok: true, status: 200, contentType: 'text/html', json: async () => null, text: async () => html, bytes: async () => jpg });
    if (url === 'https://m.com/robots.txt') return page('User-agent: *\nDisallow: /secret');
    if (url === 'https://m.com/good') return page('<meta property="og:image" content="https://m.com/good.jpg">');
    if (url === 'https://m.com/bare') return page('<html></html>');
    if (url === 'https://m.com/good.jpg') return { ok: true, status: 200, contentType: 'image/jpeg', json: async () => null, text: async () => '', bytes: async () => jpg };
    return { ok: false, status: 403, contentType: 'text/html', json: async () => null, text: async () => '', bytes: async () => jpg };
  };

  it('saves into /parts/maker/ and reports parts without a usable page', async () => {
    const parts = [
      part('case-good', { makerUrl: 'https://m.com/good' }),
      part('case-same-page', { makerUrl: 'https://m.com/good' }),
      part('case-bare', { makerUrl: 'https://m.com/bare' }),
      part('case-blocked', { makerUrl: 'https://m.com/blocked' }),
      part('case-robots', { makerUrl: 'https://m.com/secret/x' }),
      part('case-has', { makerUrl: 'https://m.com/good', image: '/parts/icecat/case-has.jpg' }),
      part('case-no-page'),
    ];
    const saved: string[] = [];
    const r = await fetchMakerPictures(parts, { fetcher, save: (f) => { saved.push(f); }, pauseMs: 0 });
    expect(r.found).toEqual(['case-good', 'case-same-page']);
    expect(r.notFound.map((n) => n.slug)).toEqual(['case-bare', 'case-blocked', 'case-robots']);
    expect(r.skipped).toBe(2);
    expect(parts[0]!.image).toBe('/parts/maker/case-good.jpg');
    expect(parts[5]!.image).toBe('/parts/icecat/case-has.jpg');
    expect(saved).toEqual(['maker/case-good.jpg', 'maker/case-same-page.jpg']);
  });
});
