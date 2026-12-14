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
const CASE = 'case-lian-li-lancool-216';
const write = (cookie: string | undefined, body: object, slug = CASE) =>
  app.inject({ method: 'PUT', url: `/api/parts/${slug}/review`, payload: body, headers: cookie ? { cookie } : {} });
const list = async (cookie?: string) => json(await app.inject({ url: `/api/parts/${CASE}/reviews`, headers: cookie ? { cookie } : {} }));

describe('part reviews', () => {
  it('starts with no reviews', async () => {
    expect(await list()).toEqual({ average: null, count: 0, counts: [0, 0, 0, 0, 0], items: [] });
  });

  it('only lets logged-in users review, and only real parts', async () => {
    expect((await write(undefined, { rating: 5 })).statusCode).toBe(401);
    expect((await write(alice, { rating: 5 }, 'case-not-a-real-case')).statusCode).toBe(404);
    expect((await write(alice, { rating: 6 })).statusCode).toBe(400);
    expect((await write(alice, { rating: 0 })).statusCode).toBe(400);
    expect((await write(alice, { rating: 4, body: 'x'.repeat(1501) })).statusCode).toBe(400);
  });

  it('adds reviews and works out the average', async () => {
    expect((await write(alice, { rating: 5, body: 'Great airflow', author: 'Alice' })).statusCode).toBe(200);
    const r = json(await write(bob, { rating: 2, body: 'Loud fans' }));
    expect(r).toMatchObject({ average: 3.5, count: 2, counts: [0, 1, 0, 0, 1] });
    expect(r.items[0]).toMatchObject({ rating: 2, body: 'Loud fans', author: null, mine: true });
    const anon = await list();
    expect(anon.items.every((i: { mine: boolean }) => !i.mine)).toBe(true);
    expect(JSON.stringify(anon)).not.toContain('example.com');
    const forAlice = await list(alice);
    expect(forAlice.items.find((i: { mine: boolean }) => i.mine)).toMatchObject({ author: 'Alice', rating: 5 });
  });

  it('keeps one review per person: writing again replaces it', async () => {
    const r = json(await write(alice, { rating: 3, body: 'Changed my mind', author: 'Alice' }));
    expect(r).toMatchObject({ count: 2, average: 2.5 });
    expect(r.items.filter((i: { mine: boolean }) => i.mine)).toHaveLength(1);
  });

  it('lets you take your own review down, and only yours', async () => {
    const r = json(await app.inject({ method: 'DELETE', url: `/api/parts/${CASE}/review`, headers: { cookie: bob } }));
    expect(r).toMatchObject({ count: 1, average: 3 });
    expect(r.items[0].body).toBe('Changed my mind');
    expect((await app.inject({ method: 'DELETE', url: `/api/parts/${CASE}/review` })).statusCode).toBe(401);
  });

  it('turns away a session whose account is gone', async () => {
    const carol = sessionCookie(await app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('carol@example.com', 'carols password') }));
    await db.query("delete from users where email = 'carol@example.com'");
    const res = await write(carol, { rating: 5 });
    expect(res.statusCode).toBe(401);
    expect(json(res).error).toBe('Log in to review parts');
  });
});
