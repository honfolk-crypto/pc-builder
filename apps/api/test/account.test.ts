import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import type { Mail } from '../src/mail';
import { createTestApp, sessionCookie, signUp } from './helpers';

let app: FastifyInstance;
let db: Db;
const sent: Mail[] = [];
beforeAll(async () => {
  ({ app, db } = await createTestApp({ sendMail: async (m) => { sent.push(m); } }));
}, 60_000);
afterAll(async () => {
  await app.close();
  await db.close();
});

const json = (res: { body: string }) => JSON.parse(res.body);
const send = (method: 'POST' | 'PATCH', url: string, payload: object, cookie?: string) => app.inject({ method, url, payload, headers: cookie ? { cookie } : {} });
const verifyToken = (to: string) => {
  const mail = [...sent].reverse().find((m) => m.to === to && m.text.includes('/verify-email'));
  const m = mail?.text.match(/\/verify-email\?token=([\w-]+)/);
  if (!m) throw new Error(`no confirmation email to ${to}`);
  return m[1]!;
};

describe('account settings', () => {
  let cookie: string;
  beforeAll(async () => {
    cookie = sessionCookie(await send('POST', '/api/auth/register', signUp('sam@example.com', 'first password')));
    await send('POST', '/api/auth/register', signUp('taken@example.com', 'whatever123'));
  });

  it('needs a logged-in user', async () => {
    expect((await send('PATCH', '/api/auth/account', { username: 'nobody' })).statusCode).toBe(401);
    expect((await send('POST', '/api/auth/change-password', { currentPassword: 'x', password: 'abcdefgh', confirmPassword: 'abcdefgh' })).statusCode).toBe(401);
    expect((await send('POST', '/api/auth/change-email', { email: 'a@example.com', currentPassword: 'x' })).statusCode).toBe(401);
  });

  it('changes the username, refusing bad or taken ones', async () => {
    expect((await send('PATCH', '/api/auth/account', { username: 'a b' }, cookie)).statusCode).toBe(400);
    const taken = await send('PATCH', '/api/auth/account', { username: 'TAKEN' }, cookie);
    expect(taken.statusCode).toBe(409);
    const ok = await send('PATCH', '/api/auth/account', { username: 'Sam_B' }, cookie);
    expect(ok.statusCode).toBe(200);
    expect(json(ok)).toMatchObject({ username: 'Sam_B', email: 'sam@example.com' });
    // Changing only the letter case of your own name is fine.
    expect(json(await send('PATCH', '/api/auth/account', { username: 'sam_b' }, cookie)).username).toBe('sam_b');
  });

  it('changes the password only with the current one', async () => {
    const wrong = await send('POST', '/api/auth/change-password', { currentPassword: 'nope', password: 'second password', confirmPassword: 'second password' }, cookie);
    expect(wrong.statusCode).toBe(400);
    expect(json(wrong).error).toMatch(/current password/i);
    const mismatch = await send('POST', '/api/auth/change-password', { currentPassword: 'first password', password: 'second password', confirmPassword: 'other' }, cookie);
    expect(mismatch.statusCode).toBe(400);
    const ok = await send('POST', '/api/auth/change-password', { currentPassword: 'first password', password: 'second password', confirmPassword: 'second password' }, cookie);
    expect(ok.statusCode).toBe(200);
    expect((await send('POST', '/api/auth/login', { email: 'sam@example.com', password: 'first password' })).statusCode).toBe(401);
    expect((await send('POST', '/api/auth/login', { email: 'sam@example.com', password: 'second password' })).statusCode).toBe(200);
  });

  it('changes the email with the current password, and asks to confirm the new address', async () => {
    const oldToken = verifyToken('sam@example.com');
    expect((await send('POST', '/api/auth/change-email', { email: 'new@example.com', currentPassword: 'wrong' }, cookie)).statusCode).toBe(400);
    expect((await send('POST', '/api/auth/change-email', { email: 'taken@example.com', currentPassword: 'second password' }, cookie)).statusCode).toBe(409);
    const ok = await send('POST', '/api/auth/change-email', { email: ' New@Example.com ', currentPassword: 'second password' }, cookie);
    expect(ok.statusCode).toBe(200);
    expect(json(ok)).toMatchObject({ email: 'new@example.com', emailVerified: false, verificationSent: true });
    // The link sent to the old address no longer confirms anything.
    expect((await send('POST', '/api/auth/verify-email', { token: oldToken })).statusCode).toBe(400);
    expect((await send('POST', '/api/auth/verify-email', { token: verifyToken('new@example.com') })).statusCode).toBe(200);
    const me = json(await app.inject({ url: '/api/auth/me', headers: { cookie } }));
    expect(me.user).toMatchObject({ email: 'new@example.com', emailVerified: true });
  });
});
