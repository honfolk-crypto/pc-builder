import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Part } from '@pcbuilder/shared';
import { createPgDb, type Db } from './db';
import { loadDotEnv } from './env';
import { runMigrations } from './migrate';
import { importPrices, readPriceCsv } from './prices';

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

/** Insert or update the parts catalogue, retailers and the prices in prices.csv. Safe to run repeatedly. */
export async function seedDatabase(db: Db) {
  const parts = readJson<Part[]>('parts.json');
  const prices = readPriceCsv();
  if (prices.errors.length) throw new Error('prices.csv has problems:\n' + prices.errors.join('\n'));

  await db.transaction(async (tx) => {
    for (const p of parts) {
      await tx.query(
        `insert into parts (category, slug, name, brand, type, mpn, specs, sample_price_cents, image, maker_url)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         on conflict (slug) do update set name = excluded.name, brand = excluded.brand, type = excluded.type,
           mpn = coalesce(excluded.mpn, parts.mpn), specs = excluded.specs, sample_price_cents = excluded.sample_price_cents,
           image = coalesce(excluded.image, parts.image), maker_url = coalesce(excluded.maker_url, parts.maker_url)`,
        [p.category, p.slug, p.name, p.brand, p.type, p.mpn ?? null, JSON.stringify(p.specs), p.samplePriceCents, p.image ?? null, p.makerUrl ?? null],
      );
    }
    for (const r of RETAILERS) {
      await tx.query('insert into retailers (slug, name, website) values ($1,$2,$3) on conflict (slug) do update set name = excluded.name, website = coalesce(retailers.website, excluded.website)', [
        slugify(r.name),
        r.name,
        r.website,
      ]);
    }
  });
  // Spreadsheet prices never overwrite a price that a feed or a later import already set.
  await importPrices(db, prices.rows, { overwrite: false });
  return { parts: parts.length, retailers: RETAILERS.length, prices: prices.rows.length };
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
