import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  PORT: z.coerce.number().int().default(3001),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ADMIN_API_KEY: z.string().min(8, 'ADMIN_API_KEY must be at least 8 characters'),
  /** Set to true when the site is served over HTTPS so session cookies are Secure. */
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  AUTO_MIGRATE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /**
   * Google Gemini key for reading case photos (free from https://aistudio.google.com/apikey). Leave unset and
   * users fill in the add-a-case form themselves.
   */
  GEMINI_API_KEY: z.string().trim().optional().transform((v) => v || undefined),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.8-flash'),
  /** Live Google Search for spec pages: 'auto' uses it when the key is allowed it (free keys usually aren't). */
  GEMINI_SEARCH: z.enum(['auto', 'on', 'off']).default('auto'),
  /** Optional: Cloudflare account id and Workers AI token for AI photos of the 3D view (docs/AI_RENDER.md). */
  CF_ACCOUNT_ID: z.string().regex(/^[a-f0-9]{32}$/i, 'CF_ACCOUNT_ID must be the 32-character account id').optional().or(z.literal('').transform(() => undefined)),
  CF_AI_TOKEN: z.string().min(20).optional().or(z.literal('').transform(() => undefined)),
  /**
   * Private preview: when set, every page and API call needs this password first (one login per device),
   * and search engines are told not to index the site. Leave unset for a public site.
   */
  SITE_PASSWORD: z.string().trim().optional().transform((v) => v || undefined),
  /** Folder with the built web app (apps/web/dist). When set, the API also serves the website itself. */
  WEB_DIST: z.string().trim().optional().transform((v) => v || undefined),
  INGEST_CRON: z.string().default('0 */6 * * *'),
  INGEST_ON_START: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof schema>;

/** Load a .env file from the repo root if there is one (Node 20.12+). Real environment variables win. */
export function loadDotEnv(): void {
  for (const path of ['.env', '../.env', '../../.env']) {
    try {
      process.loadEnvFile(path);
      return;
    } catch {
      /* try the next location */
    }
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment:\n${msg}`);
  }
  return parsed.data;
}
