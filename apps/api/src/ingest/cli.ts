import { fileURLToPath } from 'node:url';
import { createPgDb } from '../db';
import { loadDotEnv } from '../env';
import { checkFeedSource, formatCheck } from './check';
import type { FeedConfig } from './feed';
import { ingestAll, ingestRetailer } from './run';

/** Usage: npm run ingest            (all enabled retailers)
 *        npm run ingest -- mwave    (one retailer, even if disabled)
 *        npm run ingest -- --check <feed URL or file> [--format csv|json] [--items data.products] [--delimiter ";"]
 *                                   [--sku COL] [--title COL] [--mpn COL] [--price COL] [--stock COL] [--url COL]
 *          Dry run: reads a feed, guesses its columns and shows how many products match our parts. Needs no database. */
async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const ci = args.indexOf('--check');
  if (ci >= 0) {
    const source = args[ci + 1];
    if (!source) throw new Error('Give a feed URL or file after --check');
    const opt = (name: string) => {
      const i = args.indexOf(`--${name}`);
      return i >= 0 ? args[i + 1] : undefined;
    };
    const fields = Object.fromEntries(['sku', 'title', 'mpn', 'price', 'stock', 'url', 'shipping'].map((f) => [f, opt(f)]).filter(([, v]) => v));
    const format = opt('format') as 'csv' | 'json' | undefined;
    const result = await checkFeedSource(source, { format, itemsPath: opt('items'), delimiter: opt('delimiter') ?? ',', fields: fields as Partial<FeedConfig['fields']> as FeedConfig['fields'] });
    console.log(formatCheck(result));
    return;
  }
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
