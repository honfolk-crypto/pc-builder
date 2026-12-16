import { z } from 'zod';

/** Trim spaces, line breaks and wrapping quotes from a pasted secret; empty means unset. */
export function tidySecret(v: string | undefined): string | undefined {
  const t = (v ?? '').trim().replace(/^(['"`])(.*)\1$/s, '$2').trim();
  return t || undefined;
}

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
  /**
   * Values pasted into a hosting dashboard often carry spaces, quotes or a "Bearer " prefix; those are tidied here,
   * and a value that still looks wrong is kept as typed so /api/render/status can say which one to fix. A bad value
   * never stops the site from starting.
   */
  CF_ACCOUNT_ID: z.string().optional().transform(tidySecret),
  CF_AI_TOKEN: z.string().optional().transform((v) => tidySecret(v)?.replace(/^bearer\s+/i, '') || undefined),
  /**
   * Most Workers AI "neurons" the AI photo button may use in one UTC day. The free plan gives 10,000 a day; the
   * default keeps a little spare so the free allowance is never exceeded.
   */
  AI_DAILY_NEURONS: z.coerce.number().int().min(0).default(9500),
  /**
   * Private preview: when set, every page and API call needs this password first (one login per device),
   * and search engines are told not to index the site. Leave unset for a public site.
   */
  SITE_PASSWORD: z.string().trim().optional().transform((v) => v || undefined),
  /**
   * Optional: Resend API key (https://resend.com, free tier) for verify-your-email and password-reset emails.
   * Unset means no email is sent, nobody has to verify, and "Forgot password" says resets aren't set up.
   */
  RESEND_API_KEY: z.string().optional().transform(tidySecret),
  /** Who the emails come from. Must be on a domain verified in Resend; onboarding@resend.dev only reaches your own inbox. */
  MAIL_FROM: z.string().trim().min(3).default('Pick Me Mate <onboarding@resend.dev>'),
  /** The site's public address, used in emailed links (for example https://pickmemate.com). Render sets RENDER_EXTERNAL_URL itself. */
  PUBLIC_URL: z.string().trim().url().optional().or(z.literal('').transform(() => undefined)),
  RENDER_EXTERNAL_URL: z.string().trim().url().optional().or(z.literal('').transform(() => undefined)),
  /** Folder with the built web app (apps/web/dist). When set, the API also serves the website itself. */
  WEB_DIST: z.string().trim().optional().transform((v) => v || undefined),
  /** Refresh Pgrid prices once a day while the server runs (apps/api/src/pgrid.ts). Pgrid needs no key. */
  PGRID_DAILY: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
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
