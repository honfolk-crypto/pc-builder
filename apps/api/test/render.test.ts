import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { loadEnv } from '../src/env';
import { aiSetupProblem, classifyCloudflareError, estimateNeurons, imageSize, outputSize, RENDER_MODEL, RENDER_MODELS, renderPrompt } from '../src/routes/render';
import { createTestDb } from './helpers';

const IMG = 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg').toString('base64');
const DESC = 'black Lian Li Lancool 216 PC case with a tempered glass side panel.';
const baseEnv = { NODE_ENV: 'test', DATABASE_URL: 'memory', JWT_SECRET: 'x'.repeat(40), ADMIN_API_KEY: 'test-admin-key' };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(async () => {
  await db.close();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const appWith = (extra: Record<string, string>) => buildApp({ db, env: loadEnv({ ...baseEnv, ...extra } as NodeJS.ProcessEnv) });

describe('AI photo of the 3D view', () => {
  it('asks to keep the pump screen when the cooler has one, and no text otherwise', () => {
    const lcd = renderPrompt(`${DESC} Parts: NZXT Kraken Elite 360 liquid cooler, its pump facing the glass has a 2.72 inch (69 mm) round LCD screen showing a CPU temperature readout.`);
    expect(lcd).toContain('Keep the AIO pump screen exactly as the model shows it');
    expect(lcd).not.toContain('No text, no labels');
    expect(renderPrompt(DESC)).toContain('No text, no labels');
  });

  it('says it is not set up when there is no key', async () => {
    const app = await appWith({ CF_ACCOUNT_ID: '', CF_AI_TOKEN: '' });
    const res = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, aspect: 1.2 } });
    expect(res.statusCode).toBe(503);
    expect(JSON.parse(res.body)).toEqual({ error: 'ai_not_configured' });
    await app.close();
  });

  it('rejects something that is not a picture', async () => {
    const app = await appWith({});
    const res = await app.inject({ method: 'POST', url: '/api/render', payload: { image: 'https://example.com/x.png', description: DESC } });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it('sends the view and description to the model and returns the photo', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ success: true, result: { image: 'QUJD' } }), { headers: { 'content-type': 'application/json' } });
    });
    const app = await appWith({ CF_ACCOUNT_ID: 'a'.repeat(32), CF_AI_TOKEN: 't'.repeat(40) });
    const res = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, aspect: 1.2 } });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ image: 'data:image/jpeg;base64,QUJD', quality: 'fast' });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`https://api.cloudflare.com/client/v4/accounts/${'a'.repeat(32)}/ai/run/${RENDER_MODEL}`);
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${'t'.repeat(40)}`);
    const form = calls[0]!.init.body as FormData;
    expect(form.get('prompt')).toContain(DESC);
    expect(form.get('input_image_0')).toBeInstanceOf(Blob);
    expect(form.get('width')).toBe('1024');
    expect(form.get('height')).toBe('848');
    await app.close();
  });

  it('passes on "busy" when the free allowance is used up', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"errors":[{"message":"limit"}]}', { status: 429 }));
    const app = await appWith({ CF_ACCOUNT_ID: 'a'.repeat(32), CF_AI_TOKEN: 't'.repeat(40) });
    const res = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC } });
    expect(res.statusCode).toBe(429);
    await app.close();
  });

  it('picks an output size in multiples of 16', () => {
    expect(outputSize(1)).toEqual({ width: 1024, height: 1024 });
    expect(outputSize(0.75)).toEqual({ width: 768, height: 1024 });
  });

  const KEYS = { CF_ACCOUNT_ID: 'a'.repeat(32), CF_AI_TOKEN: 't'.repeat(40) };
  const okFetch = (calls: { url: string; init: RequestInit }[] = []) =>
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ success: true, result: { image: 'QUJD' } }), { headers: { 'content-type': 'application/json' } });
    });

  it('tidies pasted keys and never stops the site from starting over a bad one', async () => {
    const env = loadEnv({ ...baseEnv, CF_ACCOUNT_ID: ` "${'b'.repeat(32)}"\n`, CF_AI_TOKEN: ` Bearer ${'k'.repeat(40)} ` } as NodeJS.ProcessEnv);
    expect(env.CF_ACCOUNT_ID).toBe('b'.repeat(32));
    expect(env.CF_AI_TOKEN).toBe('k'.repeat(40));
    expect(aiSetupProblem(env)).toBeNull();
    const bad = loadEnv({ ...baseEnv, CF_ACCOUNT_ID: 'my account', CF_AI_TOKEN: 'short' } as NodeJS.ProcessEnv);
    expect(aiSetupProblem(bad)).toBe('ai_bad_account_id');
    expect(aiSetupProblem({ CF_ACCOUNT_ID: 'c'.repeat(32), CF_AI_TOKEN: 'short' })).toBe('ai_bad_token');
    expect(aiSetupProblem({ CF_ACCOUNT_ID: 'c'.repeat(32), CF_AI_TOKEN: undefined })).toBe('ai_bad_token');
    expect(aiSetupProblem({ CF_ACCOUNT_ID: undefined, CF_AI_TOKEN: undefined })).toBe('ai_not_configured');
  });

  it('reports whether AI photos are ready and how many are left today', async () => {
    const off = await appWith({});
    expect(JSON.parse((await off.inject({ method: 'GET', url: '/api/render/status' })).body)).toMatchObject({ ready: false, problem: 'ai_not_configured' });
    await off.close();
    const badId = await appWith({ CF_ACCOUNT_ID: 'not-an-id', CF_AI_TOKEN: 't'.repeat(40) });
    expect(JSON.parse((await badId.inject({ method: 'GET', url: '/api/render/status' })).body).problem).toBe('ai_bad_account_id');
    const r = await badId.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC } });
    expect(r.statusCode).toBe(503);
    expect(JSON.parse(r.body)).toEqual({ error: 'ai_bad_account_id' });
    await badId.close();
    const on = await appWith(KEYS);
    const st = JSON.parse((await on.inject({ method: 'GET', url: '/api/render/status' })).body);
    expect(st).toMatchObject({ ready: true, problem: null });
    expect(st.left.fast).toBeGreaterThan(70);
    expect(st.left.best).toBeGreaterThanOrEqual(5);
    expect(st.left.best).toBeLessThan(10);
    await on.close();
  });

  it('uses the better model when asked and sends a seed', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', okFetch(calls));
    const app = await appWith(KEYS);
    const res = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, quality: 'best', seed: 42 } });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ quality: 'best', downgraded: false });
    expect(calls[0]!.url).toContain(RENDER_MODELS.best);
    expect((calls[0]!.init.body as FormData).get('seed')).toBe('42');
    await app.close();
  });

  it('does not spend the allowance twice on the same view', async () => {
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    const app = await appWith(KEYS);
    const payload = { image: IMG, description: DESC, aspect: 1.2, seed: 7 };
    await app.inject({ method: 'POST', url: '/api/render', payload });
    const again = JSON.parse((await app.inject({ method: 'POST', url: '/api/render', payload })).body);
    expect(again.cached).toBe(true);
    expect(f).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('stops before the free daily allowance runs out, falling back to standard detail first', async () => {
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    // Room for one best photo (about 1,410 neurons) and then a few standard ones.
    const app = await appWith({ ...KEYS, AI_DAILY_NEURONS: '1700' });
    const post = (quality: string, seed: number) => app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, quality, seed } });
    expect(JSON.parse((await post('best', 1)).body)).toMatchObject({ quality: 'best' });
    const second = JSON.parse((await post('best', 2)).body);
    expect(second).toMatchObject({ quality: 'fast', downgraded: true });
    let last = await post('fast', 3);
    for (let i = 4; last.statusCode === 200 && i < 20; i++) last = await post('fast', i);
    expect(last.statusCode).toBe(429);
    expect(JSON.parse(last.body)).toEqual({ error: 'ai_daily_limit' });
    const calls = f.mock.calls.length;
    expect(calls).toBeLessThan(6);
    expect(JSON.parse((await app.inject({ method: 'GET', url: '/api/render/status' })).body).left).toEqual({ fast: 0, best: 0 });
    await app.close();
  });

  it("stops asking Cloudflare once it says the day's free allowance is used up", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ success: false, errors: [{ code: 4006, message: 'you have used up your daily free allocation of 10,000 neurons' }] }), { status: 429 }));
    vi.stubGlobal('fetch', f);
    const app = await appWith(KEYS);
    const r1 = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, seed: 1 } });
    expect(JSON.parse(r1.body)).toEqual({ error: 'ai_daily_limit' });
    const r2 = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC, seed: 2 } });
    expect(r2.statusCode).toBe(429);
    expect(f).toHaveBeenCalledTimes(1);
    await app.close();
  });

  it('tells a rejected token apart from other failures', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] }), { status: 401 }));
    const app = await appWith(KEYS);
    const r = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC } });
    expect(r.statusCode).toBe(502);
    expect(JSON.parse(r.body)).toEqual({ error: 'ai_key_rejected' });
    await app.close();
    expect(classifyCloudflareError(500, 'oops').error).toBe('ai_unavailable');
    expect(classifyCloudflareError(400, JSON.stringify({ errors: [{ code: 3030, message: 'flagged' }] })).error).toBe('ai_refused');
  });

  it('treats a 200 answer without a picture as a failure', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ success: false, errors: [{ code: 5000, message: 'internal' }] }), { headers: { 'content-type': 'application/json' } }));
    const app = await appWith(KEYS);
    const r = await app.inject({ method: 'POST', url: '/api/render', payload: { image: IMG, description: DESC } });
    expect(r.statusCode).toBe(502);
    await app.close();
  });

  it('refuses a reference picture the model would reject (512 px or more)', async () => {
    const png = Buffer.alloc(40);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(600, 16);
    png.writeUInt32BE(400, 20);
    expect(imageSize(png)).toEqual({ width: 600, height: 400 });
    const app = await appWith(KEYS);
    const r = await app.inject({ method: 'POST', url: '/api/render', payload: { image: 'data:image/png;base64,' + png.toString('base64'), description: DESC } });
    expect(r.statusCode).toBe(400);
    expect(JSON.parse(r.body)).toEqual({ error: 'image_too_big' });
    await app.close();
  });

  it('reads the size of a JPEG', () => {
    // SOI, then an SOF0 segment: length 17, precision 8, height 425, width 504.
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0xa9, 0x01, 0xf8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(jpg)).toEqual({ width: 504, height: 425 });
  });

  it('costs about 110 neurons for a standard photo and about 1,400 for a best one', () => {
    const out = outputSize(1.18);
    expect(estimateNeurons('fast', out, { width: 504, height: 427 })).toBeGreaterThan(100);
    expect(estimateNeurons('fast', out, { width: 504, height: 427 })).toBeLessThan(120);
    expect(estimateNeurons('best', out, { width: 504, height: 427 })).toBeGreaterThan(1350);
    expect(estimateNeurons('best', out, { width: 504, height: 427 })).toBeLessThan(1600);
  });

  it('asks for a faithful studio photo and only allows RGB glow when the build has it', () => {
    const p = renderPrompt(DESC);
    expect(p).toContain('same camera angle');
    expect(p).toContain('No RGB lighting');
    expect(renderPrompt(`${DESC} Fans: 3 front 120 mm white blue glowing RGB fans.`)).toContain('glow brightly and evenly in the colours image 0 shows');
  });

  it('stages the white and dark studio looks as product shots, and keeps the old backdrop for the free angle', () => {
    const white = renderPrompt(DESC, 'studio-light');
    expect(white).toContain('pure white studio backdrop');
    expect(white).toContain('posed for a product photo');
    expect(renderPrompt(DESC, 'studio-dark')).toContain('glossy black surface');
    expect(renderPrompt(DESC, 'view')).toContain('dark charcoal studio backdrop');
    expect(renderPrompt(DESC, 'view')).not.toContain('pure white');
  });
});
