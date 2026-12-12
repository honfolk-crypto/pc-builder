import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Env } from './env';

/**
 * Private preview: with SITE_PASSWORD set, nothing on the site (pages, pictures or API) is served until the
 * visitor has typed the password once on that device. Search engines are also told not to index anything.
 * This is a lock for a site that is not public yet, separate from the user accounts inside the app.
 */
export const SITE_COOKIE = 'site_pass';
const COOKIE_MAX_AGE = 90 * 24 * 60 * 60; // stay unlocked for 90 days on each device
const OPEN_PATHS = new Set(['/api/health', '/robots.txt', '/site-login']);

/** The cookie value proves the password was typed; changing SITE_PASSWORD (or JWT_SECRET) locks every device again. */
export function siteToken(env: Pick<Env, 'SITE_PASSWORD' | 'JWT_SECRET'>): string {
  return createHmac('sha256', env.JWT_SECRET).update(`site:${env.SITE_PASSWORD ?? ''}`).digest('base64url');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Only same-site paths, so the login form cannot be used to bounce people to another site. */
function safeNext(next: unknown): string {
  return typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function loginPage(next: string, wrong: boolean): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Pick Me Mate · private preview</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f1115;color:#e8eaed}
  form{background:#1a1d24;padding:28px;border-radius:12px;width:min(320px,86vw);box-shadow:0 8px 30px #0006}
  h1{font-size:20px;margin:0 0 6px} p{margin:0 0 18px;color:#9aa0a6;font-size:14px}
  input{width:100%;box-sizing:border-box;padding:11px;border-radius:8px;border:1px solid #3c4048;background:#0f1115;color:inherit;font-size:16px}
  button{margin-top:12px;width:100%;padding:11px;border:0;border-radius:8px;background:#1f5ed8;color:#fff;font-size:16px;cursor:pointer}
  .err{color:#ff7b72;margin:10px 0 0;font-size:14px}
</style></head><body>
<form method="post" action="/site-login">
  <h1>Pick Me <span style="color:#6ea6ff">Mate</span></h1><p>This preview is private. Enter the password to continue.</p>
  <input type="password" name="password" autocomplete="current-password" placeholder="Password" autofocus required>
  <input type="hidden" name="next" value="${escapeHtml(next)}">
  <button type="submit">Open site</button>
  ${wrong ? '<p class="err">That password is not right. Try again.</p>' : ''}
</form></body></html>`;
}

export function installSiteGate(app: FastifyInstance, env: Env): void {
  if (!env.SITE_PASSWORD) return;
  const token = siteToken(env);

  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Robots-Tag', 'noindex, nofollow');
  });

  app.addHook('onRequest', async (req, reply) => {
    const path = req.url.split('?')[0]!;
    if (OPEN_PATHS.has(path)) return;
    const cookie = req.cookies[SITE_COOKIE];
    if (cookie && same(cookie, token)) return;
    if (path.startsWith('/api/')) return reply.status(401).send({ error: 'site_password_required' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply.status(401).send({ error: 'site_password_required' });
    return reply.status(401).header('Cache-Control', 'no-store').type('text/html; charset=utf-8').send(loginPage(req.url, false));
  });

  app.get('/robots.txt', async (_req, reply) => reply.type('text/plain').send('User-agent: *\nDisallow: /\n'));

  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 4096 }, (_req, body, done) => {
    done(null, Object.fromEntries(new URLSearchParams(body as string)));
  });

  app.post('/site-login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const next = safeNext(body.next);
    const typed = typeof body.password === 'string' ? body.password : '';
    if (!same(siteToken({ ...env, SITE_PASSWORD: typed }), token)) {
      return reply.status(401).header('Cache-Control', 'no-store').type('text/html; charset=utf-8').send(loginPage(next, true));
    }
    reply.setCookie(SITE_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      maxAge: COOKIE_MAX_AGE,
    });
    return reply.redirect(next, 303);
  });
}
