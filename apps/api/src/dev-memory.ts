/**
 * Runs the API against an in-memory Postgres (PGlite): no Docker or database needed.
 * Data is lost when the process stops. For trying the app out and for browser tests only.
 */
import { PGlite } from '@electric-sql/pglite';
import { buildApp } from './app';
import { wrapPglite } from './db';
import { loadEnv } from './env';
import { runMigrations } from './migrate';
import { seedDatabase } from './seed';

const db = wrapPglite(new PGlite() as any);
await runMigrations(db);
await seedDatabase(db);
const env = loadEnv({
  NODE_ENV: 'development',
  DATABASE_URL: 'memory',
  JWT_SECRET: 'dev-only-secret-dev-only-secret-dev-only',
  ADMIN_API_KEY: process.env.ADMIN_API_KEY ?? 'dev-admin-key-change-me',
  PORT: process.env.PORT ?? '3001',
} as NodeJS.ProcessEnv);
const app = await buildApp({ db, env });
await app.listen({ port: env.PORT, host: '127.0.0.1' });
