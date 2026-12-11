import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { loadEnv } from '../src/env';
import { createTestDb } from './helpers';

const dist = mkdtempSync(join(tmpdir(), 'web-dist-'));
mkdirSync(join(dist, 'assets'));
writeFileSync(join(dist, 'index.html'), '<!doctype html><div id="root"></div>');
writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'console.log(1)');

async function makeApp(extra: Record<string, string>) {
  const db = await createTestDb();
  const env = loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'memory', JWT_SECRET: 'x'.repeat(40), ADMIN_API_KEY: 'test-admin-key', WEB_DIST: dist, ...extra } as NodeJS.ProcessEnv);
  return buildApp({ db, env });
}

describe('private preview password', () => {
  let app: Awaited<ReturnType<typeof makeApp>>;
  beforeAll(async () => {
    app = await makeApp({ SITE_PASSWORD: 'open sesame' });
  });
  afterAll(() => app.close());

  async function unlock(): Promise<string> {
    const res = await app.inject({ method: 'POST', url: '/site-login', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'password=open+sesame&next=%2Fb%2Fabc' });
    expect(res.statusCode).toBe(303);
    expect(res.headers.location).toBe('/b/abc');
    const c = res.cookies.find((x) => x.name === 'site_pass')!;
    expect(c.httpOnly).toBe(true);
    return `site_pass=${c.value}`;
  }

  it('shows the password page instead of the site, and blocks the API', async () => {
    const page = await app.inject({ url: '/b/abc' });
    expect(page.statusCode).toBe(401);
    expect(page.body).toContain('type="password"');
    expect(page.body).not.toContain('id="root"');
    expect(page.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect((await app.inject({ url: '/api/parts?category=cpu' })).statusCode).toBe(401);
    expect((await app.inject({ url: '/assets/app-abc123.js' })).statusCode).toBe(401);
  });

  it('keeps the health check and robots.txt open', async () => {
    expect((await app.inject({ url: '/api/health' })).statusCode).toBe(200);
    const robots = await app.inject({ url: '/robots.txt' });
    expect(robots.body).toContain('Disallow: /');
  });

  it('rejects a wrong password', async () => {
    const res = await app.inject({ method: 'POST', url: '/site-login', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'password=nope' });
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain('not right');
    expect(res.cookies.find((x) => x.name === 'site_pass')).toBeUndefined();
  });

  it('never redirects to another site after login', async () => {
    const res = await app.inject({ method: 'POST', url: '/site-login', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'password=open+sesame&next=%2F%2Fevil.example' });
    expect(res.headers.location).toBe('/');
  });

  it('serves the site and API once unlocked', async () => {
    const cookie = await unlock();
    const page = await app.inject({ url: '/b/abc', headers: { cookie } });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('id="root"');
    expect((await app.inject({ url: '/', headers: { cookie } })).body).toContain('id="root"');
    const asset = await app.inject({ url: '/assets/app-abc123.js', headers: { cookie } });
    expect(asset.statusCode).toBe(200);
    expect(asset.headers['cache-control']).toContain('immutable');
    expect((await app.inject({ url: '/api/parts?category=cpu', headers: { cookie } })).statusCode).toBe(200);
    expect((await app.inject({ url: '/api/nope', headers: { cookie } })).statusCode).toBe(404);
  });

  it('a cookie from a different password does not work', async () => {
    const other = await makeApp({ SITE_PASSWORD: 'something else' });
    const cookie = await unlock();
    expect((await other.inject({ url: '/', headers: { cookie } })).statusCode).toBe(401);
    await other.close();
  });
});

describe('without SITE_PASSWORD', () => {
  it('serves everything with no password page', async () => {
    const app = await makeApp({});
    const page = await app.inject({ url: '/' });
    expect(page.statusCode).toBe(200);
    expect(page.headers['x-robots-tag']).toBeUndefined();
    await app.close();
  });
});
