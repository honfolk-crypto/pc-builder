import { fileURLToPath } from 'node:url';
import { createPgDb } from '../db';
import { loadDotEnv } from '../env';
import { ingestAll, ingestRetailer } from './run';

/** Usage: npm run ingest            (all enabled retailers)
 *        npm run ingest -- mwave    (one retailer, even if disabled) */
async function main() {
  loadDotEnv();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required');
  const db = createPgDb(url);
  try {
    const slug = process.argv[2];
    if (slug) console.log(JSON.stringify(await ingestRetailer(db, slug), null, 2));
    else console.log(JSON.stringify(await ingestAll(db), null, 2));
  } finally {
    await db.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
