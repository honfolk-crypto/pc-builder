import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { loadEnv } from '../src/env';
import { outputSize, RENDER_MODEL, renderPrompt } from '../src/routes/render';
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
    expect(JSON.parse(res.body)).toEqual({ image: 'data:image/jpeg;base64,QUJD' });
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
});
