import { describe, expect, it } from 'vitest';
import { checkFeed } from '../src/ingest/check';
import { guessFields } from '../src/ingest/feed';

describe('feed checker', () => {
  it('guesses the columns of common affiliate and shopping feeds', () => {
    expect(guessFields(['aw_deep_link', 'product_name', 'aw_product_id', 'merchant_product_id', 'search_price', 'mpn', 'in_stock', 'delivery_cost'])).toEqual({
      sku: 'merchant_product_id', title: 'product_name', mpn: 'mpn', price: 'search_price', stock: 'in_stock', url: 'aw_deep_link', shipping: 'delivery_cost',
    });
    // Google Merchant style
    expect(guessFields(['id', 'title', 'link', 'price', 'availability', 'mpn', 'gtin'])).toMatchObject({ sku: 'id', title: 'title', price: 'price', stock: 'availability', url: 'link', mpn: 'mpn' });
    // Different spelling and case
    expect(guessFields(['SKU', 'Product Name', 'Model Number', 'Price', 'Deeplink URL'])).toMatchObject({ sku: 'SKU', title: 'Product Name', mpn: 'Model Number', price: 'Price', url: 'Deeplink URL' });
  });

  const parts = [
    { slug: 'cpu-a', mpn: '100-100001084WOF' },
    { slug: 'psu-b', mpn: 'CP-9020293-NA' },
    { slug: 'case-c', mpn: null },
  ];

  it('reports what a feed would match without touching the database', () => {
    const csv = [
      'id,title,price,availability,mpn',
      'A1,Ryzen 7 9800X3D,749.00 AUD,in_stock,100-100001084WOF',
      'A2,RM850e white,159,out_of_stock,CP-9020293-AU',
      'A3,RM850e black,155,in_stock,CP-9020293-AU',
      'A4,Something else,10,in_stock,',
      'A5,No price,,in_stock,',
    ].join('\n');
    const r = checkFeed(csv, { format: 'csv' }, parts);
    expect(r).toMatchObject({ rows: 4, skipped: 1, unmatched: 1, sharedParts: 1, partCount: 3 });
    expect(r.matched.map((m) => m.part)).toEqual(['cpu-a', 'psu-b', 'psu-b']);
    expect(r.config.fields).toMatchObject({ sku: 'id', price: 'price', mpn: 'mpn' });
  });

  it('explains which columns it could not work out', () => {
    expect(() => checkFeed('foo,bar\n1,2\n', { format: 'csv' }, parts)).toThrow(/sku, title, price.*Columns in this feed: foo, bar/);
  });
});
