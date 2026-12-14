import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { createTestApp, sessionCookie, signUp } from './helpers';

let app: FastifyInstance;
let db: Db;
let alice: string;
let bob: string;
beforeAll(async () => {
  ({ app, db } = await createTestApp());
  alice = sessionCookie(await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('alice@example.com', 'correct horse') }));
  bob = sessionCookie(await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('bob@example.com', 'bobs password') }));
}, 60_000);
afterAll(async () => {
  await app.close();
  await db.close();
});

const json = (res: { body: string }) => JSON.parse(res.body);
const fans = { front: { size: 120, dir: 'in', slots: [{ on: true, color: 'Black', rgb: 'none', glow: '#00e5ff' }] } };
const cheap = { case: 'case-lian-li-lancool-216', mobo: 'mobo-msi-mag-b650-tomahawk-wifi' };
const pricey = { ...cheap, cpu: 'cpu-amd-ryzen-7-7800x3d', gpu: 'gpu-sapphire-pulse-radeon-rx-9070-xt' };
// A 1 × 1 PNG.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function save(cookie: string, name: string, parts: object) {
  const res = await app.inject({ method: 'POST', url: '/api/builds', payload: { name, data: { parts, radPos: null, fans } }, headers: { cookie } });
  return json(res).slug as string;
}
const share = (cookie: string | undefined, slug: string, body: object) =>
  app.inject({ method: 'PUT', url: `/api/builds/${slug}/share`, payload: body, headers: cookie ? { cookie } : {} });
const gallery = async (qs = '', cookie?: string) => json(await app.inject({ url: `/api/gallery${qs}`, headers: cookie ? { cookie } : {} }));

describe('build gallery', () => {
  let cheapSlug: string;
  let priceySlug: string;

  it('keeps saved builds out of the gallery until the owner shares them', async () => {
    cheapSlug = await save(alice, 'Budget box', cheap);
    priceySlug = await save(bob, 'Big rig', pricey);
    expect((await gallery()).total).toBe(0);
  });

  it('only lets the logged-in owner share a build', async () => {
    expect((await share(undefined, cheapSlug, { public: true })).statusCode).toBe(401);
    expect((await share(bob, cheapSlug, { public: true })).statusCode).toBe(404);
    const anon = json(await app.inject({ method: 'POST', url: '/api/builds', payload: { name: 'x', data: { parts: cheap, radPos: null, fans } } })).slug;
    expect((await share(alice, anon, { public: true })).statusCode).toBe(404);
  });

  it('shares a build with a write-up and a cover picture, and works out its price', async () => {
    const res = await share(alice, cheapSlug, { public: true, author: 'Alice', description: 'Quiet and cheap', photo: PNG });
    expect(res.statusCode).toBe(200);
    const b = json(res);
    expect(b.share).toMatchObject({ public: true, author: 'Alice', description: 'Quiet and cheap', hasPhoto: true, likes: 0 });
    expect(b.share.priceCents).toBeGreaterThan(0);
    expect(b.share.publishedAt).toBeTruthy();

    const photo = await app.inject(`/api/builds/${cheapSlug}/photo`);
    expect(photo.statusCode).toBe(200);
    expect(photo.headers['content-type']).toBe('image/png');
    expect(photo.rawPayload.subarray(1, 4).toString()).toBe('PNG');
  });

  it('rejects a cover that is not a picture', async () => {
    expect((await share(alice, cheapSlug, { public: true, photo: 'data:text/html;base64,PGI+' })).statusCode).toBe(400);
  });

  it('lists shared builds with their headline parts and sorts by price', async () => {
    await share(bob, priceySlug, { public: true });
    const all = await gallery('?sort=price-low');
    expect(all.total).toBe(2);
    expect(all.items.map((i: any) => i.slug)).toEqual([cheapSlug, priceySlug]);
    expect(all.items[1].highlights.cpu.name).toMatch(/7800X3D/);
    expect(all.items[1].share.author).toBeNull();
    expect((await gallery('?sort=price-high')).items[0].slug).toBe(priceySlug);
    const under = await gallery(`?max=${all.items[0].share.priceCents}`);
    expect(under.items.map((i: any) => i.slug)).toEqual([cheapSlug]);
    expect((await gallery('?q=7800x3d')).items.map((i: any) => i.slug)).toEqual([priceySlug]);
    expect((await gallery('?sort=sideways')).error).toBeDefined();
  });

  it('counts likes once per person and sorts popular builds first', async () => {
    expect((await app.inject({ method: 'POST', url: `/api/builds/${priceySlug}/like` })).statusCode).toBe(401);
    for (const who of [alice, alice, bob]) await app.inject({ method: 'POST', url: `/api/builds/${priceySlug}/like`, headers: { cookie: who } });
    const top = await gallery('?sort=popular', alice);
    expect(top.items[0]).toMatchObject({ slug: priceySlug, share: { likes: 2, liked: true } });
    const unliked = json(await app.inject({ method: 'DELETE', url: `/api/builds/${priceySlug}/like`, headers: { cookie: alice } }));
    expect(unliked).toEqual({ liked: false, likes: 1 });
  });

  it('counts views from other people only', async () => {
    await app.inject({ url: `/api/builds/${cheapSlug}`, headers: { cookie: alice } });
    await app.inject(`/api/builds/${cheapSlug}`);
    const b = json(await app.inject(`/api/builds/${cheapSlug}`));
    expect(b.share.views).toBe(2);
  });

  it('takes a build out of the gallery and hides its picture', async () => {
    await share(alice, cheapSlug, { public: false });
    expect((await gallery()).items.map((i: any) => i.slug)).toEqual([priceySlug]);
    expect((await app.inject(`/api/builds/${cheapSlug}/photo`)).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/builds/${cheapSlug}/photo`, headers: { cookie: alice } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/builds/${cheapSlug}/like`, headers: { cookie: bob } })).statusCode).toBe(404);
  });

  it('needs an account that still exists, and drops builds whose account is gone', async () => {
    const carol = sessionCookie(await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('carol@example.com', 'carols password') }));
    const slug = await save(carol, 'Carol rig', cheap);
    expect((await share(carol, slug, { public: true })).statusCode).toBe(200);
    expect((await gallery()).items.map((i: any) => i.slug)).toContain(slug);
    await db.query("delete from users where email = 'carol@example.com'");
    expect((await gallery()).items.map((i: any) => i.slug)).not.toContain(slug);
    const other = await save(alice, 'Another', cheap);
    await db.query("update builds set user_id = null where slug = $1", [other]);
    expect((await share(carol, other, { public: true })).statusCode).toBe(401);
  });
});
