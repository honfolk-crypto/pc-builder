import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { resendMailer, type Mail } from '../src/mail';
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
const post = (url: string, payload: object, cookie?: string) => app.inject({ method: 'POST', url, payload, headers: cookie ? { cookie } : {} });
/** The token from the last email's link to this path. */
const linkToken = (to: string, path: string) => {
  const mail = [...sent].reverse().find((m) => m.to === to && m.text.includes(path));
  const m = mail?.text.match(new RegExp(`${path}\\?token=([\\w-]+)`));
  if (!m) throw new Error(`no ${path} email to ${to}`);
  return m[1]!;
};

describe('email verification', () => {
  let cookie: string;

  it('sends a confirmation link at sign-up and reports the address unconfirmed', async () => {
    const reg = await post('/api/auth/register', signUp('dana@example.com', 'correct horse'));
    expect(reg.statusCode).toBe(201);
    expect(json(reg)).toMatchObject({ emailVerified: false, verificationSent: true });
    cookie = sessionCookie(reg);
    const mail = sent.at(-1)!;
    expect(mail.to).toBe('dana@example.com');
    expect(mail.subject).toMatch(/confirm/i);
    expect(mail.text).toContain("G'day dana,");
    expect(mail.html).toContain('/verify-email?token=');
    const me = json(await app.inject({ url: '/api/auth/me', headers: { cookie } }));
    expect(me).toMatchObject({ user: { email: 'dana@example.com', emailVerified: false }, emailEnabled: true });
  });

  it('stores only a hash of the token', async () => {
    const token = linkToken('dana@example.com', '/verify-email');
    const rows = await db.query<{ token_hash: string }>('select token_hash from email_tokens');
    expect(rows.some((r) => r.token_hash === token)).toBe(false);
  });

  it('keeps unconfirmed accounts from reviewing parts or sharing to the gallery, but not from saving builds', async () => {
    const review = await app.inject({ method: 'PUT', url: '/api/parts/case-lian-li-lancool-216/review', payload: { rating: 5 }, headers: { cookie } });
    expect(review.statusCode).toBe(403);
    expect(json(review).error).toMatch(/confirm your email/i);
    const save = await post('/api/builds', { name: 'Mine', data: { parts: { case: 'case-lian-li-lancool-216' }, radPos: null, fans: {} } }, cookie);
    expect(save.statusCode).toBeLessThan(300);
    const share = await app.inject({ method: 'PUT', url: `/api/builds/${json(save).slug}/share`, payload: { public: true }, headers: { cookie } });
    expect(share.statusCode).toBe(403);
  });

  it('will not send a second link straight away', async () => {
    const again = await post('/api/auth/resend-verification', {}, cookie);
    expect(again.statusCode).toBe(429);
  });

  it('confirms the address from the emailed link, once', async () => {
    const token = linkToken('dana@example.com', '/verify-email');
    const res = await post('/api/auth/verify-email', { token });
    expect(res.statusCode).toBe(200);
    expect(json(res)).toMatchObject({ email: 'dana@example.com', emailVerified: true });
    expect(res.cookies.some((c) => c.name === 'session')).toBe(true);
    expect((await post('/api/auth/verify-email', { token })).statusCode).toBe(400);
    expect((await post('/api/auth/verify-email', { token: 'x'.repeat(43) })).statusCode).toBe(400);
    const review = await app.inject({ method: 'PUT', url: '/api/parts/case-lian-li-lancool-216/review', payload: { rating: 5 }, headers: { cookie } });
    expect(review.statusCode).toBe(200);
  });

  it('refuses an expired link', async () => {
    const reg = await post('/api/auth/register', signUp('erin@example.com', 'correct horse'));
    const token = linkToken('erin@example.com', '/verify-email');
    await db.query(`update email_tokens set expires_at = now() - interval '1 minute' where user_id = $1`, [json(reg).id]);
    expect((await post('/api/auth/verify-email', { token })).statusCode).toBe(400);
  });
});

describe('forgot password', () => {
  it('answers the same for unknown addresses and sends nothing', async () => {
    const before = sent.length;
    const res = await post('/api/auth/forgot-password', { email: 'nobody@example.com' });
    expect(res.statusCode).toBe(200);
    expect(json(res)).toEqual({ ok: true });
    expect(sent.length).toBe(before);
  });

  it('emails a one-time link that sets a new password and logs in', async () => {
    await post('/api/auth/register', signUp('finn@example.com', 'old password'));
    const res = await post('/api/auth/forgot-password', { email: 'Finn@Example.com' });
    expect(res.statusCode).toBe(200);
    await new Promise((r) => setTimeout(r, 20)); // the email is sent without waiting
    const token = linkToken('finn@example.com', '/reset-password');
    expect(sent.at(-1)!.subject).toMatch(/reset/i);

    expect((await post('/api/auth/reset-password', { token, password: 'new password', confirmPassword: 'different' })).statusCode).toBe(400);
    expect((await post('/api/auth/reset-password', { token, password: 'short', confirmPassword: 'short' })).statusCode).toBe(400);
    const reset = await post('/api/auth/reset-password', { token, password: 'new password', confirmPassword: 'new password' });
    expect(reset.statusCode).toBe(200);
    // Following an emailed link proves the address too.
    expect(json(reset)).toMatchObject({ email: 'finn@example.com', emailVerified: true });
    expect(reset.cookies.some((c) => c.name === 'session')).toBe(true);

    expect((await post('/api/auth/reset-password', { token, password: 'third password', confirmPassword: 'third password' })).statusCode).toBe(400);
    expect((await post('/api/auth/login', { email: 'finn@example.com', password: 'old password' })).statusCode).toBe(401);
    expect((await post('/api/auth/login', { email: 'finn@example.com', password: 'new password' })).statusCode).toBe(200);
  });
});

describe('without email set up', () => {
  let plain: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    plain = await createTestApp();
  }, 60_000);
  afterAll(async () => {
    await plain.app.close();
    await plain.db.close();
  });

  it('lets new accounts post right away, and says resets are not available', async () => {
    const reg = await plain.app.inject({ method: 'POST', url: '/api/auth/register', payload: signUp('gus@example.com', 'correct horse') });
    expect(json(reg)).toMatchObject({ verificationSent: false });
    const review = await plain.app.inject({ method: 'PUT', url: '/api/parts/case-lian-li-lancool-216/review', payload: { rating: 4 }, headers: { cookie: sessionCookie(reg) } });
    expect(review.statusCode).toBe(200);
    expect(json(await plain.app.inject('/api/auth/config'))).toEqual({ emailEnabled: false });
    const forgot = await plain.app.inject({ method: 'POST', url: '/api/auth/forgot-password', payload: { email: 'gus@example.com' } });
    expect(forgot.statusCode).toBe(503);
  });
});

describe('Resend mailer', () => {
  it('is off without a key', () => {
    expect(resendMailer({ RESEND_API_KEY: undefined, MAIL_FROM: 'a@b.c' })).toBeNull();
  });

  it('posts the email to Resend with the key', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response('{"id":"1"}', { status: 200 });
    }) as unknown as typeof fetch;
    const mailer = resendMailer({ RESEND_API_KEY: 're_test', MAIL_FROM: 'Pick Me Mate <hi@example.com>' }, fake)!;
    await mailer({ to: 'x@example.com', subject: 'S', text: 'T', html: '<p>H</p>' });
    expect(calls[0]!.url).toBe('https://api.resend.com/emails');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ from: 'Pick Me Mate <hi@example.com>', to: ['x@example.com'], subject: 'S' });
  });

  it('reports a refused email as an error', async () => {
    const fake = (async () => new Response('{"message":"domain not verified"}', { status: 403 })) as unknown as typeof fetch;
    const mailer = resendMailer({ RESEND_API_KEY: 're_test', MAIL_FROM: 'a@example.com' }, fake)!;
    await expect(mailer({ to: 'x@example.com', subject: 'S', text: 'T', html: 'H' })).rejects.toThrow(/403.*domain not verified/);
  });
});
