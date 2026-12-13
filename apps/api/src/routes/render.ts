import { createHash, randomInt } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import type { Env } from '../env';
import { HttpError } from '../errors';

/**
 * AI photo of the 3D model. The browser sends a small picture of the current view and a description of the parts; the
 * picture is passed to an image model as a reference so the photo keeps the same angle and layout.
 *
 * Uses Cloudflare Workers AI (FLUX.2 [klein]), which has a free daily allowance of 10,000 "neurons". The key stays on
 * the server and is read from the environment; without it the route answers 503 and the rest of the site works as
 * before. The server keeps its own count of the day's neurons so the button stops before the free allowance runs out
 * instead of running into Cloudflare's limit (or, on a paid plan, a bill).
 */
export const RENDER_MODELS = {
  /** FLUX.2 [klein] 4B: about 110 neurons a photo, so roughly 85 a day for free. */
  fast: '@cf/black-forest-labs/flux-2-klein-4b',
  /** FLUX.2 [klein] 9B: more detail and better materials, about 1,400 neurons a photo, so roughly 6 a day for free. */
  best: '@cf/black-forest-labs/flux-2-klein-9b',
} as const;
export type RenderQuality = keyof typeof RENDER_MODELS;
export const RENDER_MODEL = RENDER_MODELS.fast;

const body = z.object({
  image: z
    .string()
    .max(900_000)
    .regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/, 'image must be a JPEG or PNG data URL'),
  description: z.string().min(10).max(2000),
  aspect: z.number().min(0.5).max(2).default(1.18),
  quality: z.enum(['fast', 'best']).default('fast'),
  /** Same seed, same picture; the "another version" button sends a new one. */
  seed: z.number().int().min(0).max(2_147_483_647).optional(),
  /** Studio looks use a fixed product-shot pose drawn by the browser; "view" keeps the angle the user turned to. */
  look: z.enum(['studio-light', 'studio-dark', 'view']).default('view'),
});
export type PhotoLook = z.infer<typeof body>['look'];

/** Output size in pixels: up to 1024 on the long side, in multiples of 16. */
export function outputSize(aspect: number): { width: number; height: number } {
  const r16 = (n: number) => Math.max(256, Math.round(n / 16) * 16);
  return aspect >= 1 ? { width: 1024, height: r16(1024 / aspect) } : { width: r16(1024 * aspect), height: 1024 };
}

/**
 * Neurons a photo costs, from Cloudflare's published prices (developers.cloudflare.com/workers-ai/platform/pricing):
 * klein 4B is 5.37 per 512 × 512 input tile and 26.05 per output tile; klein 9B is 1,363.64 for the first output
 * megapixel, 181.82 for each further one and 181.82 per input megapixel. Rounded up, so the count errs on the safe side.
 */
export function estimateNeurons(quality: RenderQuality, out: { width: number; height: number }, input = { width: 512, height: 512 }): number {
  const tiles = (w: number, h: number) => Math.ceil(w / 512) * Math.ceil(h / 512);
  if (quality === 'fast') return Math.ceil(tiles(input.width, input.height) * 5.37 + tiles(out.width, out.height) * 26.05);
  const mp = (out.width * out.height) / 1_000_000;
  return Math.ceil(1363.64 + Math.max(0, Math.ceil(mp) - 1) * 181.82 + Math.ceil((input.width * input.height) / 1_000_000) * 181.82);
}

/** Width and height of a PNG or JPEG, or null when the bytes don't say. */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const marker = buf[i + 1]!;
      const len = buf.readUInt16BE(i + 2);
      // Start-of-frame markers carry the size (C0–CF except C4, C8 and CC).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      i += 2 + len;
    }
  }
  return null;
}

export function renderPrompt(description: string, look: PhotoLook = 'view'): string {
  const screen = /LCD screen/.test(description);
  const rgb = /RGB|glowing|light strip|rainbow/i.test(description);
  const studio = look !== 'view';
  // Name the glow colours and the case colour outright: left to the picture alone, the model drifts to pink and purple
  // glow and pale insides.
  const glows = [...new Set([...description.matchAll(/(\w+) glowing RGB/g)].map((m) => m[1]!.toLowerCase()))];
  const rainbow = /rainbow RGB/i.test(description);
  const caseColour = description.match(/^(\w+(?: and \w+)?) .*?PC case/)?.[1];
  const stage =
    look === 'studio-light'
      ? 'Commercial e-commerce hero shot: the PC stands on a glossy white surface that shows a soft, faint reflection of its base, against a seamless pure white studio backdrop with a soft grey contact shadow. Bright, even, high-key lighting with all lights out of frame, crisp clean edges, no clutter, like an official product photo on a PC maker\'s website.'
      : look === 'studio-dark'
        ? 'Commercial hero shot: the PC stands on a glossy black surface that reflects its base, against a seamless dark charcoal studio backdrop fading to black. Soft overhead light and thin rim lights trace the edges of the case, like an official product photo in a launch advert. All lights and stands are out of frame.'
        : 'Lighting: large softbox key light from the upper left, gentle rim light, soft contact shadow on the floor. Seamless dark charcoal studio backdrop.';
  return [
    studio
      ? 'Image 0 is a rough 3D model of a real custom-built desktop PC, posed for a product photo. Recreate it as a high-end professional studio product photograph from exactly the same camera angle and framing as image 0.'
      : 'Image 0 is a rough 3D model of a real custom-built desktop PC. Recreate it as a high-end professional product photograph, shot from exactly the same camera angle, distance and framing as image 0.',
    'Keep the composition faithful to image 0: the same case shape and proportions, the same panels, every component in the same place and at the same size, the same number of fans in the same positions, the same colours.',
    'Replace the flat computer-graphics look with real materials: powder-coated steel and aluminium with fine texture, perfectly clean, clear tempered glass with crisp edges and subtle reflections, black PCB and metal heatsink fins on the graphics card and motherboard, a detailed graphics card shroud and backplate, memory sticks with heat spreaders, braided cables neatly routed out of sight, fans with translucent blades.',
    rgb
      ? `The inside of the case is dark, and the RGB lighting is the main light inside it: fan rings and light strips glow brightly and evenly in the colours image 0 shows, with rich, saturated light spill and reflections on the glass and nearby parts.${
          glows.length && !rainbow ? ` All RGB lighting is ${glows.join(' and ')}; no other glow colours, no pink or purple unless named here.` : ''
        }`
      : 'No RGB lighting: the fans and parts are unlit, and soft white light shows the parts inside clearly.',
    caseColour ? `The case is ${caseColour} inside and out, including the inner walls, floor and power supply shroud.` : '',
    stage,
    'Shot on a full-frame camera with a 100 mm lens at f/11, sharp focus from front to back, ultra detailed, photorealistic, natural colour, retouched like an advert.',
    `The build: ${description}`,
    screen
      ? 'Keep the AIO pump screen exactly as the model shows it in image 0: the same shape, size and picture, glowing like a real display. No other text, logos or labels, no people, no extra parts, no cables outside the case.'
      : 'No text, no labels, no logos, no people, no extra parts, no cables outside the case.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** What is wrong with the Cloudflare settings, or null when they look right. */
export function aiSetupProblem(env: Pick<Env, 'CF_ACCOUNT_ID' | 'CF_AI_TOKEN'>): null | 'ai_not_configured' | 'ai_bad_account_id' | 'ai_bad_token' {
  if (!env.CF_ACCOUNT_ID && !env.CF_AI_TOKEN) return 'ai_not_configured';
  if (!env.CF_ACCOUNT_ID || !/^[a-f0-9]{32}$/i.test(env.CF_ACCOUNT_ID)) return 'ai_bad_account_id';
  if (!env.CF_AI_TOKEN || env.CF_AI_TOKEN.length < 20 || /\s/.test(env.CF_AI_TOKEN)) return 'ai_bad_token';
  return null;
}

/** Sort a Cloudflare error into the codes the web app knows. */
export function classifyCloudflareError(status: number, text: string): { status: number; error: string; dayUsedUp?: boolean } {
  let codes: number[] = [];
  let message = text;
  try {
    const j = JSON.parse(text) as { errors?: { code?: number; message?: string }[] };
    codes = (j.errors ?? []).map((e) => Number(e.code)).filter((n) => !Number.isNaN(n));
    message = (j.errors ?? []).map((e) => e.message ?? '').join(' ') || text;
  } catch {
    /* not JSON */
  }
  // 4006: "you have used up your daily free allocation of 10,000 neurons".
  if (codes.includes(4006) || /daily free allocation|neurons/i.test(message)) return { status: 429, error: 'ai_daily_limit', dayUsedUp: true };
  if (status === 401 || status === 403 || codes.includes(10000) || /authentication|unauthori[sz]ed|forbidden/i.test(message)) return { status: 502, error: 'ai_key_rejected' };
  if (status === 429 || codes.includes(3040) || /capacity|rate limit|too many/i.test(message)) return { status: 429, error: 'ai_busy' };
  if (codes.includes(3030) || /nsfw|flagged|safety/i.test(message)) return { status: 422, error: 'ai_refused' };
  return { status: 502, error: 'ai_unavailable' };
}

const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const nextReset = (now = Date.now()) => {
  const d = new Date(now);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
};

export const renderRoutes: FastifyPluginAsync<AppDeps> = async (app, { env }) => {
  // Neurons used today by this server. It restarts at 0 if the server restarts; Cloudflare's own limit is the backstop.
  const usage = { day: utcDay(), used: 0 };
  const today = () => {
    if (usage.day !== utcDay()) Object.assign(usage, { day: utcDay(), used: 0 });
    return usage;
  };
  const limit = env.AI_DAILY_NEURONS;
  const left = (q: RenderQuality) => Math.max(0, Math.floor((limit - today().used) / estimateNeurons(q, outputSize(1.18))));
  // The last few photos, so a double click or a repeat of the same view doesn't spend the allowance twice.
  const cache = new Map<string, string>();

  if (aiSetupProblem(env) === null) app.log.info('AI photos: Cloudflare Workers AI is set up');
  else if (aiSetupProblem(env) !== 'ai_not_configured') app.log.warn(`AI photos: ${aiSetupProblem(env)} (check CF_ACCOUNT_ID and CF_AI_TOKEN)`);

  app.get('/api/render/status', async () => {
    const problem = aiSetupProblem(env);
    return { ready: problem === null, problem, left: { fast: left('fast'), best: left('best') }, resetsAt: nextReset() };
  });

  app.post(
    '/api/render',
    { config: { rateLimit: { max: 4, timeWindow: '1 minute' } } },
    async (req) => {
      const { image, description, aspect, quality: asked, seed, look } = body.parse(req.body);
      const problem = aiSetupProblem(env);
      if (problem) throw new HttpError(503, problem);
      const [, type, b64] = image.match(/^data:image\/(jpeg|png);base64,(.*)$/)!;
      const bytes = Buffer.from(b64!, 'base64');
      const inSize = imageSize(bytes);
      // The model only takes reference pictures under 512 × 512.
      if (inSize && (inSize.width >= 512 || inSize.height >= 512)) throw new HttpError(400, 'image_too_big');
      const out = outputSize(aspect);

      // Use the better model only while today's allowance has room for it; otherwise make a standard photo.
      const room = limit - today().used;
      const quality: RenderQuality = asked === 'best' && room < estimateNeurons('best', out, inSize ?? undefined) ? 'fast' : asked;
      const cost = estimateNeurons(quality, out, inSize ?? undefined);
      if (room < cost) throw new HttpError(429, 'ai_daily_limit');

      const key = createHash('sha256').update(`${quality}|${seed ?? ''}|${aspect}|${look}|${description}|`).update(bytes).digest('hex');
      const hit = cache.get(key);
      if (hit) return { image: hit, quality, cached: true, left: { fast: left('fast'), best: left('best') }, resetsAt: nextReset() };

      const form = new FormData();
      form.append('prompt', renderPrompt(description, look));
      form.append('input_image_0', new Blob([bytes], { type: `image/${type}` }), `view.${type === 'png' ? 'png' : 'jpg'}`);
      form.append('width', String(out.width));
      form.append('height', String(out.height));
      form.append('seed', String(seed ?? randomInt(0, 2_147_483_647)));
      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID!)}/ai/run/${RENDER_MODELS[quality]}`;
      let res: Response;
      try {
        res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${env.CF_AI_TOKEN}` }, body: form, signal: AbortSignal.timeout(90_000) });
      } catch (e) {
        req.log.warn({ err: e }, 'AI render request failed');
        throw new HttpError(502, (e as Error)?.name === 'TimeoutError' ? 'ai_timeout' : 'ai_unavailable');
      }
      const fail = (text: string): never => {
        const c = classifyCloudflareError(res.status, text);
        req.log.warn({ status: res.status, body: text.slice(0, 500), error: c.error }, 'AI render refused');
        if (c.dayUsedUp) today().used = Math.max(today().used, limit);
        throw new HttpError(c.status, c.error);
      };
      if (!res.ok) return fail(await res.text());
      const ct = res.headers.get('content-type') ?? '';
      let photo: string;
      if (ct.startsWith('image/')) {
        photo = `data:${ct.split(';')[0]};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
      } else {
        const text = await res.text();
        let data: { success?: boolean; result?: { image?: string } } = {};
        try {
          data = JSON.parse(text);
        } catch {
          return fail(text);
        }
        const img = data.result?.image;
        if (data.success === false || !img) return fail(text);
        photo = img.startsWith('data:') ? img : `data:image/${img.startsWith('iVBOR') ? 'png' : 'jpeg'};base64,${img}`;
      }
      today().used += cost;
      cache.set(key, photo);
      if (cache.size > 24) cache.delete(cache.keys().next().value!);
      return { image: photo, quality, downgraded: quality !== asked, left: { fast: left('fast'), best: left('best') }, resetsAt: nextReset() };
    },
  );
};
