import { buildApp } from './app';
import { createPgDb, wrapPglite, type Db } from './db';
import { loadDotEnv, loadEnv } from './env';
import { runMigrations } from './migrate';
import { startDailyPgrid } from './pgrid';
import { seedDatabase } from './seed';

async function main() {
  loadDotEnv();
  const env = loadEnv();
  // DATABASE_URL=memory runs on an in-memory Postgres: nothing is kept across restarts (free preview hosting).
  const db: Db = env.DATABASE_URL === 'memory' ? await createMemoryDb() : createPgDb(env.DATABASE_URL);
  if (env.AUTO_MIGRATE) {
    const applied = await runMigrations(db);
    if (applied.length) console.log('Applied migrations:', applied.join(', '));
    // Load the catalogue on every start: an empty database is filled, and a kept database (Neon, the Oracle server)
    // picks up parts added or changed in parts.json since the last deploy. Safe to repeat; feed prices are kept.
    console.log('Loaded catalogue:', await seedDatabase(db));
  }
  const app = await buildApp({ db, env });
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  // Refresh Pgrid prices once a day and save a daily snapshot for the price history charts (docs/PRICES.md).
  if (env.PGRID_DAILY) startDailyPgrid(db);

  const stop = async () => {
    await app.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

async function createMemoryDb(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  return wrapPglite(new PGlite() as any);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
