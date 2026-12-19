import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { ADMIN_KEY, createTestApp, sessionCookie, signUp } from './helpers';

let app: FastifyInstance;
let db: Db;
beforeAll(async () => {
  ({ app, db } = await createTestApp());
}, 60_000);
afterAll(async () => {
  await app.close();
  await db.close();
});

const json = (res: { body: string }) => JSON.parse(res.body);
const catalogue: { category: string }[] = JSON.parse(readFileSync(new URL('../../../packages/shared/data/parts.json', import.meta.url), 'utf8'));
const admin = { 'x-admin-key': ADMIN_KEY };

describe('parts and prices', () => {
  it('reports health', async () => {
    const res = await app.inject('/api/health');
    expect(res.statusCode).toBe(200);
    expect(json(res)).toEqual({ ok: true });
  });

  it('lists every seeded case', async () => {
    const res = await app.inject('/api/parts?category=case');
    const body = json(res);
    expect(res.statusCode).toBe(200);
    expect(body.total).toBe(catalogue.filter((p) => p.category === 'case').length);
    expect(body.items.map((p: any) => p.brand)).toContain('Fractal Design');
  });

  it('shows the lowest in-stock offer as the best price', async () => {
    const body = json(await app.inject('/api/parts?category=case&q=lancool%20216'));
    // Black and White are separate items; the store prices are for the black one, and the white one has none of its own.
    expect(body.items.map((p: any) => p.slug).sort()).toEqual(['case-lian-li-lancool-216', 'case-lian-li-lancool-216-white']);
    const black = body.items.find((p: any) => p.slug === 'case-lian-li-lancool-216');
    expect(black.best).toMatchObject({ priceCents: 14900, retailer: 'Mwave' });
    expect(black.offerCount).toBe(6);
    expect(body.items.find((p: any) => p.slug === 'case-lian-li-lancool-216-white').best).toBeNull();
  });

  it('leaves parts without offers priced as null', async () => {
    const body = json(await app.inject('/api/parts?category=case&q=north'));
    expect(body.items[0].best).toBeNull();
  });

  it('returns a part with offers, out-of-stock last', async () => {
    const body = json(await app.inject('/api/parts/case-lian-li-lancool-216'));
    const offers = body.offers;
    expect(offers[0]).toMatchObject({ retailer: 'Mwave', priceCents: 14900 });
    expect(offers[offers.length - 1]).toMatchObject({ retailer: 'PCCaseGear', stock: 'out' });
  });

  it('includes the maker link and part number from the catalogue', async () => {
    expect(json(await app.inject('/api/parts/case-lian-li-lancool-216')).part).toMatchObject({ makerUrl: 'https://lian-li.com/product/lancool-216/', image: '/parts/maker/case-lian-li-lancool-216.webp' });
    expect(json(await app.inject('/api/parts/cpu-amd-ryzen-7-9800x3d')).part).toMatchObject({ mpn: '100-100001084WOF' });
  });

  it('404s for unknown parts and rejects bad input', async () => {
    expect((await app.inject('/api/parts/nope')).statusCode).toBe(404);
    expect((await app.inject('/api/parts?category=toaster')).statusCode).toBe(400);
  });

  it('lists retailers including ones without data yet', async () => {
    const body = json(await app.inject('/api/retailers'));
    const names = body.retailers.map((r: any) => r.name);
    expect(names).toEqual(expect.arrayContaining(['Mwave', 'Scorptec', 'Umart', 'Centrecom', 'Amazon AU']));
    expect(body.retailers.find((r: any) => r.name === 'Umart').offerCount).toBe(0);
  });
});

describe('compatibility', () => {
  const check = (parts: Record<string, string | null>, radPos?: string) => app.inject({ method: 'POST', url: '/api/compat/check', payload: { parts, radPos } });

  it('flags a cooler that is too tall for the North', async () => {
    const res = await check({ case: 'case-fractal-design-north', cool: 'cool-noctua-nh-d15-g2' });
    expect(res.statusCode).toBe(200);
    expect(json(res).problems[0].message).toMatch(/168 mm tall.*145 mm/);
  });

  it('returns warnings with a fix next to the problems', async () => {
    const res = json(await check({ mobo: 'mobo-msi-mag-b550-tomahawk', stor: 'stor-samsung-9100-pro-2tb' }));
    expect(res.problems).toEqual([]);
    expect(res.warnings[0].message).toMatch(/PCIe 4.0 speed/);
    expect(res.warnings[0].fix).toMatch(/still works/);
  });

  it('lists case fans and checks them against the case', async () => {
    const list = json(await app.inject({ method: 'GET', url: '/api/parts?category=fan' }));
    const items = list.items ?? list;
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((p: any) => p.category === 'fan')).toBe(true);
    const res = json(await check({ case: 'case-lian-li-lancool-216', fan: 'fan-corsair-rs120-argb-3-pack' }));
    expect(res.problems).toEqual([]);
  });

  it('lists operating systems, which never cause problems', async () => {
    const list = json(await app.inject({ method: 'GET', url: '/api/parts?category=os' }));
    const items = list.items ?? list;
    expect(items.map((p: any) => p.category)).toContain('os');
    expect(items.every((p: any) => p.category === 'os')).toBe(true);
    const res = json(await check({ case: 'case-lian-li-lancool-216', os: 'os-microsoft-windows-11-home' }));
    expect(res.problems).toEqual([]);
  });

  it('accepts a good build and reports the radiator position', async () => {
    const res = await check({
      case: 'case-lian-li-lancool-216',
      mobo: 'mobo-msi-mag-b650-tomahawk-wifi',
      cpu: 'cpu-amd-ryzen-7-7800x3d',
      cool: 'cool-arctic-liquid-freezer-iii-360',
      gpu: 'gpu-sapphire-pulse-radeon-rx-9070-xt',
    });
    expect(json(res)).toMatchObject({ problems: [], radiatorPosition: 'top' });
  });

  it('rejects unknown parts and parts in the wrong slot', async () => {
    expect((await check({ case: 'case-nope' })).statusCode).toBe(400);
    expect((await check({ case: 'cpu-amd-ryzen-7-7800x3d' })).statusCode).toBe(400);
  });
});

describe('accounts and saved builds', () => {
  const build = (extra: object = {}) => ({
    name: 'My build',
    data: {
      parts: { case: 'case-lian-li-lancool-216', mobo: 'mobo-msi-mag-b650-tomahawk-wifi' },
      radPos: null,
      fans: { front: { size: 120, dir: 'in', slots: [{ on: true, color: 'Black', rgb: 'none', glow: '#00e5ff' }] } },
      ...extra,
    },
  });

  it('registers, reads the session, logs out and logs back in', async () => {
    const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('Alice@Example.com', 'correct horse') });
    expect(reg.statusCode).toBe(201);
    const cookie = sessionCookie(reg);
    const me = await app.inject({ url: '/api/auth/me', headers: { cookie } });
    expect(json(me).user).toMatchObject({ email: 'alice@example.com' });

    expect((await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('alice@example.com', 'another one') })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'alice@example.com', password: 'wrong password' } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'alice@example.com', password: 'correct horse' } })).statusCode).toBe(200);
    expect(json(await app.inject('/api/auth/me')).user).toBeNull();
  });

  it('rejects weak passwords', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('bob@example.com', 'short') });
    expect(res.statusCode).toBe(400);
  });

  it('saves a build anonymously and serves it by link', async () => {
    const saved = await app.inject({ method: 'POST', url: '/api/builds', payload: build() });
    expect(saved.statusCode).toBe(201);
    const { slug } = json(saved);
    const got = json(await app.inject(`/api/builds/${slug}`));
    expect(got).toMatchObject({ name: 'My build', owned: false });
    expect(got.data.parts.case).toBe('case-lian-li-lancool-216');
  });

  it('saves extra drives and rejects ones that are not drives', async () => {
    const withDrives = build({ extraStor: ['stor-samsung-870-evo-1tb', 'stor-seagate-barracuda-4tb'] });
    const saved = await app.inject({ method: 'POST', url: '/api/builds', payload: withDrives });
    expect(saved.statusCode).toBe(201);
    expect(json(await app.inject(`/api/builds/${json(saved).slug}`)).data.extraStor).toEqual(['stor-samsung-870-evo-1tb', 'stor-seagate-barracuda-4tb']);
    const notDrive = build({ extraStor: ['gpu-sapphire-pulse-radeon-rx-9070-xt'] });
    expect((await app.inject({ method: 'POST', url: '/api/builds', payload: notDrive })).statusCode).toBe(400);
  });

  it('keeps the 3D fan model chosen for each fan position', async () => {
    const fans = { front: { size: 140, dir: 'in', model: 'fan-noctua-nf-a14x25-g2-pwm', slots: [{ on: true, color: 'Black', rgb: 'none', glow: '#00e5ff' }] } };
    const saved = await app.inject({ method: 'POST', url: '/api/builds', payload: build({ fans }) });
    expect(saved.statusCode).toBe(201);
    expect(json(await app.inject(`/api/builds/${json(saved).slug}`)).data.fans.front.model).toBe('fan-noctua-nf-a14x25-g2-pwm');
    const bad = build({ fans: { front: { ...fans.front, model: '<script>' } } });
    expect((await app.inject({ method: 'POST', url: '/api/builds', payload: bad })).statusCode).toBe(400);
  });

  it('counts extra M.2 drives in the compatibility check', async () => {
    const res = json(await app.inject({ method: 'POST', url: '/api/compat/check', payload: { parts: { mobo: 'mobo-msi-pro-a620m-e', stor: 'stor-samsung-990-pro-2tb' }, extraStor: ['stor-wd-black-sn850x-2tb'] } }));
    expect(res.problems.map((p: any) => p.message)).toContain('The build has 2 M.2 drives but this board has 1 M.2 slot');
  });

  it('rejects builds with unknown parts or malformed fans', async () => {
    const bad = build();
    (bad.data.parts as any).gpu = 'gpu-does-not-exist';
    expect((await app.inject({ method: 'POST', url: '/api/builds', payload: bad })).statusCode).toBe(400);
    const badFans = build({ fans: { front: { size: 120, dir: 'sideways', slots: [] } } });
    expect((await app.inject({ method: 'POST', url: '/api/builds', payload: badFans })).statusCode).toBe(400);
  });

  it('lets only the owner edit, list and delete a build', async () => {
    const a = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'alice@example.com', password: 'correct horse' } });
    const alice = sessionCookie(a);
    const created = await app.inject({ method: 'POST', url: '/api/builds', payload: build(), headers: { cookie: alice } });
    const { slug } = json(created);

    const mine = json(await app.inject({ url: '/api/me/builds', headers: { cookie: alice } }));
    expect(mine.builds.map((b: any) => b.slug)).toContain(slug);

    const updated = await app.inject({ method: 'PUT', url: `/api/builds/${slug}`, payload: { ...build(), name: 'Renamed' }, headers: { cookie: alice } });
    expect(json(updated)).toMatchObject({ name: 'Renamed', owned: true });

    const bobReg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('bob@example.com', 'bobs password') });
    const bob = sessionCookie(bobReg);
    expect((await app.inject({ method: 'PUT', url: `/api/builds/${slug}`, payload: build(), headers: { cookie: bob } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/builds/${slug}`, headers: { cookie: bob } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'PUT', url: `/api/builds/${slug}`, payload: build() })).statusCode).toBe(401);

    expect((await app.inject({ method: 'DELETE', url: `/api/builds/${slug}`, headers: { cookie: alice } })).statusCode).toBe(200);
    expect((await app.inject(`/api/builds/${slug}`)).statusCode).toBe(404);
  });
});

describe('admin price import', () => {
  it('requires the admin key', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/admin/import', payload: { retailer: 'umart', offers: [] } });
    expect(res.statusCode).toBe(401);
    const wrong = await app.inject({ method: 'POST', url: '/api/admin/import', payload: { retailer: 'umart', offers: [] }, headers: { 'x-admin-key': 'nope-nope-nope' } });
    expect(wrong.statusCode).toBe(401);
  });

  it('imports prices, updates the best price and records history', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/import',
      headers: admin,
      payload: {
        retailer: 'umart',
        offers: [
          { partSlug: 'case-lian-li-lancool-216', priceCents: 13900, stock: 'in', shippingCents: 2000, url: 'https://www.umart.com.au/example' },
          { partSlug: 'case-not-a-part', priceCents: 100 },
        ],
      },
    });
    expect(res.statusCode).toBe(200);
    expect(json(res)).toMatchObject({ created: 1, updated: 0, unknownParts: ['case-not-a-part'] });

    const best = json(await app.inject('/api/parts?category=case&q=lancool%20216')).items[0].best;
    expect(best).toMatchObject({ priceCents: 13900, retailer: 'Umart' });

    await app.inject({ method: 'POST', url: '/api/admin/import', headers: admin, payload: { retailer: 'umart', offers: [{ partSlug: 'case-lian-li-lancool-216', priceCents: 14400, stock: 'in' }] } });
    const history = json(await app.inject('/api/parts/case-lian-li-lancool-216/history')).history.filter((h: any) => h.retailerSlug === 'umart');
    expect(history.map((h: any) => h.priceCents)).toEqual([13900, 14400]);
  });

  it('gives a daily lowest price trend for the price history chart, starting from the price before the period', async () => {
    const slug = 'cpu-amd-ryzen-7-9800x3d';
    const [{ id: partId }] = await db.query<{ id: number }>('select id from parts where slug = $1', [slug]);
    const [{ id: storeId }] = await db.query<{ id: number }>("insert into retailers (slug, name) values ('history-test', 'History Test') returning id");
    const add = (cents: number, daysAgo: number) =>
      db.query("insert into price_history (part_id, retailer_id, price_cents, stock, recorded_at) values ($1, $2, $3, 'in', now() - ($4::int * interval '1 day'))", [partId, storeId, cents, daysAgo]);
    await add(50000, 200); // before a 90 day period
    await add(40000, 10);
    const body = json(await app.inject(`/api/parts/${slug}/history?days=90`));
    const mine = body.history.filter((h: any) => h.retailerSlug === 'history-test');
    expect(mine.map((h: any) => h.priceCents)).toEqual([50000, 40000]);
    expect(body.trend.days).toHaveLength(90);
    expect(body.trend.low.cents).toBeLessThanOrEqual(40000);
    expect(body.trend.days.at(-1).lowestCents).toBeLessThanOrEqual(40000);
    expect((await app.inject(`/api/parts/${slug}/history?days=7`)).statusCode).toBe(400);
  });

  it('lists Pgrid price history for the Price history page', async () => {
    const body = json(await app.inject('/api/price-history'));
    expect(body.checked).toBe('2026-12-14');
    expect(body.items.length).toBeGreaterThan(150);
    const cpu = body.items.find((i: any) => i.pgrid === 'cpus/ryzen-7-9800x3d');
    expect(cpu.parts[0]).toMatchObject({ slug: 'cpu-amd-ryzen-7-9800x3d', category: 'cpu' });
    expect(cpu.trend.verdict).toBe('below');
    expect(cpu.pgridUrl).toBe('https://pgrid.app/au/cpus/ryzen-7-9800x3d');
    // Older GPUs the site doesn't sell still show, with no parts.
    expect(body.items.find((i: any) => i.pgrid === 'gpus/geforce-rtx-4060')).toMatchObject({ parts: [], priceCents: 135764 });
  });

  it('ignores a cheaper offer that is out of stock when picking the best price', async () => {
    await app.inject({ method: 'POST', url: '/api/admin/import', headers: admin, payload: { retailer: 'centrecom', offers: [{ partSlug: 'case-lian-li-lancool-216', priceCents: 9900, stock: 'out' }] } });
    const best = json(await app.inject('/api/parts?category=case&q=lancool%20216')).items[0].best;
    expect(best.priceCents).toBeGreaterThan(9900);
  });
});

describe('admin part management', () => {
  const gpu = { category: 'gpu', name: 'Test GPU 12 GB', brand: 'Acme', mpn: 'ACME-GPU-12', samplePriceCents: 79900, specs: { l: 305, tdp: 220, c: '#223' } };

  it('requires the admin key', async () => {
    expect((await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-test', payload: gpu })).statusCode).toBe(401);
  });

  it('adds a part, makes it appear in the catalogue, then updates it', async () => {
    const res = await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-acme-test-12gb', headers: admin, payload: gpu });
    expect(json(res)).toEqual({ ok: true, created: true });
    const found = json(await app.inject('/api/parts?category=gpu&q=acme')).items;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ mpn: 'ACME-GPU-12', samplePriceCents: 79900 });
    const again = await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-acme-test-12gb', headers: admin, payload: { ...gpu, samplePriceCents: 69900 } });
    expect(json(again).created).toBe(false);
  });

  it('rejects specs that would break the compatibility checker', async () => {
    const bad = await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-bad', headers: admin, payload: { ...gpu, specs: { l: 'long' } } });
    expect(bad.statusCode).toBe(400);
    const cooler = await app.inject({ method: 'PUT', url: '/api/admin/parts/cool-bad', headers: admin, payload: { category: 'cool', name: 'X', brand: 'Y', type: 'Air', specs: { h: 160, r: 240, tdp: 200 } } });
    expect(cooler.statusCode).toBe(400);
    const wrongType = await app.inject({ method: 'PUT', url: '/api/admin/parts/cool-notype', headers: admin, payload: { category: 'cool', name: 'X', brand: 'Y', specs: { h: 160, tdp: 200 } } });
    expect(wrongType.statusCode).toBe(400);
  });

  it('stores a picture and maker link, and only accepts safe addresses', async () => {
    const media = { image: '/parts/gpu-acme-test-12gb.jpg', makerUrl: 'https://acme.example/gpu' };
    expect((await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-acme-test-12gb', headers: admin, payload: { ...gpu, ...media } })).statusCode).toBe(200);
    expect(json(await app.inject('/api/parts/gpu-acme-test-12gb')).part).toMatchObject(media);
    for (const bad of [{ image: 'javascript:alert(1)' }, { image: 'http://x.com/a.jpg' }, { image: '/parts/../x.jpg' }, { makerUrl: 'javascript:alert(1)' }]) {
      expect((await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-acme-test-12gb', headers: admin, payload: { ...gpu, ...bad } })).statusCode).toBe(400);
    }
  });

  it('does not let a slug change category', async () => {
    const res = await app.inject({ method: 'PUT', url: '/api/admin/parts/gpu-acme-test-12gb', headers: admin, payload: { category: 'cpu', name: 'X', brand: 'Y', specs: { tdp: 65, sk: 'AM5' } } });
    expect(res.statusCode).toBe(400);
  });

  it('sets an MPN with PATCH', async () => {
    expect((await app.inject({ method: 'PATCH', url: '/api/admin/parts/case-hyte-y60', headers: admin, payload: { mpn: 'CS-Y60-BW' } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'PATCH', url: '/api/admin/parts/nope', headers: admin, payload: { mpn: 'X' } })).statusCode).toBe(404);
    expect(json(await app.inject('/api/parts/case-hyte-y60')).part.mpn).toBe('CS-Y60-BW');
  });

  it('accepts a seeded case spec as valid input (round trip)', async () => {
    const { part } = json(await app.inject('/api/parts/case-fractal-design-north'));
    const res = await app.inject({ method: 'PUT', url: '/api/admin/parts/case-fractal-design-north', headers: admin, payload: { category: 'case', name: part.name, brand: part.brand, type: part.type, specs: part.specs } });
    expect(res.statusCode).toBe(200);
  });
});

describe('sign-up form', () => {
  it('needs a username, matching passwords and both agreements to sign up', async () => {
    // Its own app, so these attempts don't use up the shared sign-up rate limit.
    const { app, db } = await createTestApp();
    const reg = (body: object) => app.inject({ method: 'POST', url: '/api/auth/register', payload: body });
    const err = async (body: object) => { const r = await reg(body); return { status: r.statusCode, msg: json(r).issues?.[0]?.message ?? json(r).error }; };

    expect(await err(signUp('carol@example.com', 'correct horse', { username: undefined }))).toMatchObject({ status: 400 });
    expect(await err(signUp('carol@example.com', 'correct horse', { username: 'no spaces' }))).toMatchObject({ status: 400, msg: expect.stringContaining('Username') });
    expect(await err(signUp('carol@example.com', 'correct horse', { username: 'ab' }))).toMatchObject({ status: 400 });
    expect(await err(signUp('carol@example.com', 'correct horse', { confirmPassword: 'correct horsf' }))).toEqual({ status: 400, msg: 'The passwords do not match' });
    expect(await err(signUp('carol@example.com', 'correct horse', { acceptTerms: false }))).toEqual({ status: 400, msg: 'You need to agree to the Terms of Service' });
    expect(await err(signUp('carol@example.com', 'correct horse', { acceptConduct: undefined }))).toEqual({ status: 400, msg: 'You need to agree to the Code of Conduct' });

    const ok = await reg(signUp('carol@example.com', 'correct horse', { username: 'Carol_PC' }));
    expect(ok.statusCode).toBe(201);
    expect(json(ok)).toMatchObject({ email: 'carol@example.com', username: 'Carol_PC' });
    const me = await app.inject({ url: '/api/auth/me', headers: { cookie: sessionCookie(ok) } });
    expect(json(me).user).toMatchObject({ username: 'Carol_PC' });
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'carol@example.com', password: 'correct horse' } });
    expect(json(login).username).toBe('Carol_PC');

    // Usernames are unique whatever the letter case.
    expect(await err(signUp('dave@example.com', 'correct horse', { username: 'carol_pc' }))).toEqual({ status: 409, msg: 'That username is taken' });
    await app.close();
    await db.close();
  });
});
