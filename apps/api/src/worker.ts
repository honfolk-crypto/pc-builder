import cron from 'node-cron';
import { createPgDb } from './db';
import { loadDotEnv, loadEnv } from './env';
import { runMigrations } from './migrate';
import { ingestAll } from './ingest/run';

/** Background worker: refreshes retailer prices on a schedule. Run alongside the API. */
async function main() {
  loadDotEnv();
  const env = loadEnv();
  if (!cron.validate(env.INGEST_CRON)) throw new Error(`Invalid INGEST_CRON: ${env.INGEST_CRON}`);
  const db = createPgDb(env.DATABASE_URL);
  if (env.AUTO_MIGRATE) await runMigrations(db);

  let running = false;
  const tick = async () => {
    if (running) return console.log('previous ingest still running, skipping');
    running = true;
    try {
      await ingestAll(db);
    } catch (err) {
      console.error('ingest failed', err);
    } finally {
      running = false;
    }
  };

  cron.schedule(env.INGEST_CRON, tick);
  console.log(`worker started, ingest schedule: ${env.INGEST_CRON}`);
  if (env.INGEST_ON_START) void tick();

  const stop = async () => {
    await db.close();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
