/**
 * Runs the API against an in-memory Postgres (PGlite): no Docker or database needed.
 * Data is lost when the process stops. For trying the app out and for browser tests only.
 */
import { PGlite } from '@electric-sql/pglite';
import { buildApp } from './app';
import { wrapPglite } from './db';
import { loadDotEnv, loadEnv } from './env';
import { runMigrations } from './migrate';
import { seedDatabase } from './seed';

loadDotEnv(); // picks up GEMINI_API_KEY from .env, if set
const db = wrapPglite(new PGlite() as any);
await runMigrations(db);
await seedDatabase(db);
const env = loadEnv({
  NODE_ENV: 'development',
  DATABASE_URL: 'memory',
  JWT_SECRET: 'dev-only-secret-dev-only-secret-dev-only',
  ADMIN_API_KEY: process.env.ADMIN_API_KEY ?? 'dev-admin-key-change-me',
  PORT: process.env.PORT ?? '3001',
  // Optional: read case photos with Gemini (see docs/CASE_UPLOADS.md).
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  GEMINI_SEARCH: process.env.GEMINI_SEARCH,
  // Optional: AI photos of the 3D view (see docs/AI_RENDER.md).
  CF_ACCOUNT_ID: process.env.CF_ACCOUNT_ID,
  CF_AI_TOKEN: process.env.CF_AI_TOKEN,
  AI_DAILY_NEURONS: process.env.AI_DAILY_NEURONS,
} as NodeJS.ProcessEnv);
const app = await buildApp({ db, env });
await app.listen({ port: env.PORT, host: '127.0.0.1' });
