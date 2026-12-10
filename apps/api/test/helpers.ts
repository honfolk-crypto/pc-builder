import { PGlite } from '@electric-sql/pglite';
import { buildApp, type AppDeps } from '../src/app';
import { wrapPglite, type Db } from '../src/db';
import { loadEnv } from '../src/env';
import { runMigrations } from '../src/migrate';
import { seedDatabase } from '../src/seed';

export const ADMIN_KEY = 'test-admin-key';

/** A fresh in-memory Postgres (PGlite) with the schema applied and the catalogue seeded. */
export async function createTestDb(): Promise<Db> {
  const db = wrapPglite(new PGlite() as any);
  await runMigrations(db);
  await seedDatabase(db);
  return db;
}

export async function createTestApp(extra: Pick<AppDeps, 'analyseCase'> = {}) {
  const db = await createTestDb();
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory', JWT_SECRET: 'x'.repeat(40), ADMIN_API_KEY: ADMIN_KEY } as NodeJS.ProcessEnv);
  const app = await buildApp({ db, env, ...extra });
  return { app, db, env };
}

/** Pull the session cookie out of a response so tests can act as that user. */
export function sessionCookie(res: { cookies: { name: string; value: string }[] }): string {
  const c = res.cookies.find((x) => x.name === 'session');
  if (!c) throw new Error('no session cookie in response');
  return `session=${c.value}`;
}
