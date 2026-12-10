import { buildApp } from './app';
import { createPgDb } from './db';
import { loadDotEnv, loadEnv } from './env';
import { runMigrations } from './migrate';
import { seedDatabase } from './seed';

async function main() {
  loadDotEnv();
  const env = loadEnv();
  const db = createPgDb(env.DATABASE_URL);
  if (env.AUTO_MIGRATE) {
    const applied = await runMigrations(db);
    if (applied.length) console.log('Applied migrations:', applied.join(', '));
    // First boot: fill the catalogue so the site is usable immediately.
    const count = (await db.query<{ n: number }>('select count(*)::int as n from parts'))[0]!.n;
    if (count === 0) console.log('Seeded empty database:', await seedDatabase(db));
  }
  const app = await buildApp({ db, env });
  await app.listen({ port: env.PORT, host: '0.0.0.0' });

  const stop = async () => {
    await app.close();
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
