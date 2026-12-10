import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Part } from '@pcbuilder/shared';
import { createPgDb, type Db } from './db';
import { loadDotEnv } from './env';
import { runMigrations } from './migrate';

const dataDir = fileURLToPath(new URL('../../../packages/shared/data/', import.meta.url));
const readJson = <T>(name: string): T => JSON.parse(readFileSync(dataDir + name, 'utf8')) as T;

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Retailers to track. Feeds are configured later (see docs/PRICE_FEEDS.md); they start disabled. */
export const RETAILERS: { name: string; website: string | null }[] = [
  { name: 'Mwave', website: 'https://www.mwave.com.au' },
  { name: 'Scorptec', website: 'https://www.scorptec.com.au' },
  { name: 'Umart', website: 'https://www.umart.com.au' },
  { name: 'Centrecom', website: 'https://www.centrecom.com.au' },
  { name: 'PCCaseGear', website: 'https://www.pccasegear.com' },
  { name: 'Amazon AU', website: 'https://www.amazon.com.au' },
  { name: 'PCByte AU', website: null },
  { name: 'MegaBuy', website: null },
  { name: 'Technology Centre', website: null },
];

interface SeedOffers {
  partSlug: string;
  asOf: string;
  offers: { retailer: string; priceCents: number; stock: 'in' | 'out' | 'unknown'; shippingCents: number | null; url: string | null; note: string | null }[];
}

/** Insert or update the parts catalogue, retailers and the verified starter prices. Safe to run repeatedly. */
export async function seedDatabase(db: Db) {
  const parts = readJson<Part[]>('parts.json');
  const offers = readJson<SeedOffers[]>('seed-offers.json');

  await db.transaction(async (tx) => {
    for (const p of parts) {
      await tx.query(
        `insert into parts (category, slug, name, brand, type, specs, sample_price_cents)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (slug) do update set name = excluded.name, brand = excluded.brand, type = excluded.type,
           specs = excluded.specs, sample_price_cents = excluded.sample_price_cents`,
        [p.category, p.slug, p.name, p.brand, p.type, JSON.stringify(p.specs), p.samplePriceCents],
      );
    }
    for (const r of RETAILERS) {
      await tx.query('insert into retailers (slug, name, website) values ($1,$2,$3) on conflict (slug) do update set name = excluded.name, website = coalesce(retailers.website, excluded.website)', [
        slugify(r.name),
        r.name,
        r.website,
      ]);
    }
    for (const group of offers) {
      const part = (await tx.query<{ id: number }>('select id from parts where slug = $1', [group.partSlug]))[0];
      if (!part) throw new Error(`Seed offers reference unknown part ${group.partSlug}`);
      for (const o of group.offers) {
        const retailer = (await tx.query<{ id: number }>('select id from retailers where slug = $1', [slugify(o.retailer)]))[0];
        if (!retailer) throw new Error(`Seed offers reference unknown retailer ${o.retailer}`);
        // Do not overwrite a price a feed has already refreshed.
        await tx.query(
          `insert into offers (part_id, retailer_id, price_cents, shipping_cents, stock, url, note, checked_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (part_id, retailer_id) do nothing`,
          [part.id, retailer.id, o.priceCents, o.shippingCents, o.stock, o.url, o.note, group.asOf],
        );
      }
    }
  });
  return { parts: parts.length, retailers: RETAILERS.length, offerGroups: offers.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const db = createPgDb(url);
  runMigrations(db)
    .then(() => seedDatabase(db))
    .then((r) => console.log('Seeded', r))
    .finally(() => db.close());
}
