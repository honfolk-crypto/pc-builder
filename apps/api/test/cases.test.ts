import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyseCasePhotos, parseAnalysis, resetSearchMemo, type AnalyseInput, type CaseAnalysis } from '../src/caseVision';
import type { Db } from '../src/db';
import { ADMIN_KEY, createTestApp, sessionCookie } from './helpers';

const json = (res: { body: string }) => JSON.parse(res.body);
const admin = { 'x-admin-key': ADMIN_KEY };
const PHOTO = { mime: 'image/jpeg' as const, data: 'A'.repeat(200) };

/** What Gemini typically sends back: prose, then the JSON in a code fence. */
const REPLY = `Here is what I found.
\`\`\`json
{
  "identified": { "brand": "Lian Li", "model": "Lancool 216", "confidence": "exact" },
  "summary": "The front has two large fans behind a mesh panel with the Lian Li logo. Figures from the maker's spec page.",
  "estimated": [],
  "facts": {
    "name": "Lancool 216", "brand": "Lian Li", "mpn": "LAN216X",
    "D": 481, "W": 235, "H": 492, "ff": ["EATX", "ATX", "mATX", "ITX"], "gp": 392, "cc": 180,
    "psu": { "t": ["ATX"], "len": 220 }, "layout": "std",
    "mounts": {
      "front": { "fans": { "120": 3, "140": 2, "160": 2 }, "rad": [240, 280, 360] },
      "top": { "fans": { "120": 3, "140": 2 }, "rad": [240, 280, 360] },
      "rear": { "fans": { "120": 1, "140": 1 }, "rad": [] }
    },
    "included": [{ "pos": "front", "count": 2, "size": 160 }, { "pos": "rear", "count": 1, "size": 140 }],
    "notes": ["Up to 6 SSDs"],
    "source": { "label": "Lian Li spec page", "url": "https://lian-li.com/product/lancool-216/" }
  }
}
\`\`\``;

describe('reading the AI answer', () => {
  it('takes the JSON out of a fenced reply', () => {
    const a = parseAnalysis(REPLY, []);
    expect(a.identified).toEqual({ brand: 'Lian Li', model: 'Lancool 216', confidence: 'exact' });
    expect(a.facts.gp).toBe(392);
    expect(a.facts.mounts.front?.fans).toEqual({ '120': 3, '140': 2, '160': 2 });
    expect(a.estimated).toEqual([]);
  });

  it('keeps the good figures when one is nonsense, and marks the replaced one as estimated', () => {
    const a = parseAnalysis(REPLY.replace('"gp": 392', '"gp": "very long"').replace('"confidence": "exact"', '"confidence": "certain"'), []);
    expect(a.facts.gp).toBe(360); // the typical mid-tower figure
    expect(a.facts.H).toBe(492);
    expect(a.estimated).toContain('gp');
    expect(a.identified.confidence).toBe('unsure');
  });

  it('turns numbers sent as text into numbers', () => {
    const a = parseAnalysis(REPLY.replace('"H": 492', '"H": "492"'), []);
    expect(a.facts.H).toBe(492);
  });

  it('says so plainly when there is no JSON', () => {
    expect(() => parseAnalysis('Sorry, I cannot help.', [])).toThrow(/did not return case details/);
  });
});

describe('calling Gemini', () => {
  const input: AnalyseInput = { photos: [PHOTO], heightMm: 492, hint: 'Lian Li' };

  it('sends the photos with Google Search turned on and the key in a header, and reads the sources', async () => {
    let sent: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: REPLY }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://lian-li.com/x', title: 'lian-li.com' } }, { web: { uri: 'javascript:alert(1)' } }] } }],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const a = await analyseCasePhotos(input, { apiKey: 'k-123', model: 'gemini-2.5-flash', fetchImpl: fake });
    expect(sent!.url).toContain('/models/gemini-2.5-flash:generateContent');
    expect(sent!.url).not.toContain('k-123');
    expect((sent!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('k-123');
    const body = JSON.parse(String(sent!.init.body));
    expect(body.tools).toEqual([{ google_search: {} }]);
    expect(body.contents[0].parts[1]).toEqual({ inline_data: { mime_type: 'image/jpeg', data: PHOTO.data } });
    expect(body.contents[0].parts[0].text).toContain('492 mm tall');
    expect(a.sources).toEqual([{ title: 'lian-li.com', url: 'https://lian-li.com/x' }]);
  });

  it('explains when the free allowance has run out', async () => {
    const fake = (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch;
    await expect(analyseCasePhotos(input, { apiKey: 'k', model: 'm', search: 'off', fetchImpl: fake })).rejects.toThrow(/allowance/);
    await expect(analyseCasePhotos(input, { apiKey: 'k', model: 'm', search: 'on', fetchImpl: fake })).rejects.toThrow(/allowance/);
  });

  it('carries on without Google Search when the key is refused it, and stops asking for it', async () => {
    resetSearchMemo();
    const bodies: any[] = [];
    const fake = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      if (body.tools) return new Response('{"error":{"code":429}}', { status: 429 });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: REPLY }] } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const cfg = { apiKey: 'k', model: 'm', fetchImpl: fake };
    expect((await analyseCasePhotos(input, cfg)).facts.gp).toBe(392);
    expect(bodies.map((b) => !!b.tools)).toEqual([true, false]);
    expect(bodies[1].generationConfig.responseMimeType).toBe('application/json');
    expect(bodies[1].contents[0].parts[0].text).not.toContain('Google Search');
    await analyseCasePhotos(input, cfg);
    expect(bodies.map((b) => !!b.tools)).toEqual([true, false, false]);
    resetSearchMemo();
  });

  it('names the setting to change when the model is retired', async () => {
    const fake = (async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;
    await expect(analyseCasePhotos(input, { apiKey: 'k', model: 'old', search: 'off', fetchImpl: fake })).rejects.toThrow(/GEMINI_MODEL/);
  });
});

describe('adding a case', () => {
  let app: FastifyInstance;
  let db: Db;
  let calls = 0;
  const analyseCase = async (_input: AnalyseInput): Promise<CaseAnalysis> => {
    calls++;
    return parseAnalysis(REPLY, []);
  };
  beforeAll(async () => {
    ({ app, db } = await createTestApp({ analyseCase }));
  }, 60_000);
  afterAll(async () => {
    await app.close();
    await db.close();
  });

  const login = async (email: string) => sessionCookie(await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email, password: 'correct horse' } }));
  const caseSlugs = async (cookie?: string) =>
    json(await app.inject({ url: '/api/parts?category=case&limit=500', headers: cookie ? { cookie } : {} })).items.map((p: any) => p.slug) as string[];

  let cookie: string;
  let slug: string;

  it('needs a login to read photos', async () => {
    expect((await app.inject({ url: '/api/cases/ai' })).json()).toEqual({ available: true });
    const res = await app.inject({ method: 'POST', url: '/api/cases/analyse', payload: { photos: [PHOTO] } });
    expect(res.statusCode).toBe(401);
    expect(calls).toBe(0);
  });

  it('reads photos for a logged-in user', async () => {
    cookie = await login('maker@example.com');
    const res = await app.inject({ method: 'POST', url: '/api/cases/analyse', headers: { cookie }, payload: { photos: [PHOTO], heightMm: 490 } });
    expect(res.statusCode).toBe(200);
    expect(json(res).identified.model).toBe('Lancool 216');
  });

  it('rejects files that are not photos', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/cases/analyse', headers: { cookie }, payload: { photos: [{ mime: 'application/pdf', data: PHOTO.data }] } });
    expect(res.statusCode).toBe(400);
  });

  it('saves the checked details as a case waiting for review', async () => {
    const a = parseAnalysis(REPLY, []);
    const res = await app.inject({
      method: 'POST', url: '/api/cases', headers: { cookie },
      payload: { facts: { ...a.facts, name: 'My Lancool' }, photos: [PHOTO], ai: { identified: a.identified, summary: a.summary, estimated: a.estimated, sources: a.sources } },
    });
    expect(res.statusCode).toBe(201);
    const part = json(res);
    slug = part.slug;
    expect(slug).toMatch(/^user-case-lian-li-my-lancool-[0-9a-f]{6}$/);
    expect(part.status).toBe('pending');
    expect(part.type).toBe('Mid tower');
    expect(part.specs.zones.map((z: any) => z.id)).toEqual(['front', 'top', 'rear']);
    expect(part.specs.stock).toEqual([['front', 2, 160], ['rear', 1, 140]]);
    expect(part.specs.sv).toBe(0);
  });

  it('lists a waiting case only for the person who added it', async () => {
    expect(await caseSlugs(cookie)).toContain(slug);
    expect(await caseSlugs()).not.toContain(slug);
    expect(await caseSlugs(await login('other@example.com'))).not.toContain(slug);
    const mine = json(await app.inject({ url: '/api/me/cases', headers: { cookie } }));
    expect(mine.cases).toHaveLength(1);
    expect(mine.cases[0]).toMatchObject({ slug, status: 'pending' });
  });

  it('still opens for anyone, so a shared build that uses it works', async () => {
    const res = await app.inject(`/api/parts/${slug}`);
    expect(res.statusCode).toBe(200);
    expect(json(res).part.status).toBe('pending');
    const saved = await app.inject({ method: 'POST', url: '/api/builds', payload: { name: 'x', data: { parts: { case: slug }, radPos: null, fans: {} } } });
    expect(saved.statusCode).toBe(201);
  });

  it('refuses a case with an impossible size', async () => {
    const a = parseAnalysis(REPLY, []);
    const res = await app.inject({ method: 'POST', url: '/api/cases', headers: { cookie }, payload: { facts: { ...a.facts, H: 5000 } } });
    expect(res.statusCode).toBe(400);
  });

  it('lets an admin review it, and approval lists it for everyone', async () => {
    expect((await app.inject({ url: '/api/admin/cases' })).statusCode).toBe(401);
    const list = json(await app.inject({ url: '/api/admin/cases', headers: admin }));
    expect(list.cases).toHaveLength(1);
    expect(list.cases[0]).toMatchObject({ slug, submittedBy: 'maker@example.com', photos: [PHOTO] });
    expect(list.cases[0].ai.identified.model).toBe('Lancool 216');

    const ok = await app.inject({ method: 'POST', url: `/api/admin/cases/${slug}/review`, headers: admin, payload: { action: 'approve', name: 'Lancool 216', note: 'Checked against the maker page' } });
    expect(ok.statusCode).toBe(200);
    expect(await caseSlugs()).toContain(slug);
    const p = json(await app.inject(`/api/parts/${slug}`)).part;
    expect(p.name).toBe('Lancool 216');
    expect(p.status).toBeUndefined();
  });

  it('hides a rejected case from lists', async () => {
    const a = parseAnalysis(REPLY, []);
    const s2 = json(await app.inject({ method: 'POST', url: '/api/cases', headers: { cookie }, payload: { facts: a.facts } })).slug;
    await app.inject({ method: 'POST', url: `/api/admin/cases/${s2}/review`, headers: admin, payload: { action: 'reject', note: 'Duplicate' } });
    expect(await caseSlugs(cookie)).not.toContain(s2);
    const mine = json(await app.inject({ url: '/api/me/cases', headers: { cookie } })).cases;
    expect(mine.find((c: any) => c.slug === s2)).toMatchObject({ status: 'rejected', reviewNote: 'Duplicate' });
  });
});

describe('without an AI key', () => {
  it('says photo reading is off, so the form is filled in by hand', async () => {
    const { app, db } = await createTestApp();
    expect((await app.inject({ url: '/api/cases/ai' })).json()).toEqual({ available: false });
    const reg = await app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'a@example.com', password: 'correct horse' } });
    const res = await app.inject({ method: 'POST', url: '/api/cases/analyse', headers: { cookie: sessionCookie(reg) }, payload: { photos: [PHOTO] } });
    expect(res.statusCode).toBe(503);
    await app.close();
    await db.close();
  }, 60_000);
});
