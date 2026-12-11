import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';

/**
 * AI photo of the 3D model. The browser sends a small picture of the current view and a description of the parts; the
 * picture is passed to an image model as a reference so the photo keeps the same angle and layout.
 *
 * Uses Cloudflare Workers AI (FLUX.2 [klein] 4B), which has a free daily allowance. The key stays on the server and is
 * read from the environment; without it the route answers 503 and the rest of the site works as before.
 */
export const RENDER_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';

const body = z.object({
  image: z
    .string()
    .max(900_000)
    .regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/, 'image must be a JPEG or PNG data URL'),
  description: z.string().min(10).max(1600),
  aspect: z.number().min(0.5).max(2).default(1.18),
});

/** Output size in pixels: up to 1024 on the long side, in multiples of 16. */
export function outputSize(aspect: number): { width: number; height: number } {
  const r16 = (n: number) => Math.max(256, Math.round(n / 16) * 16);
  return aspect >= 1 ? { width: 1024, height: r16(1024 / aspect) } : { width: r16(1024 * aspect), height: 1024 };
}

export function renderPrompt(description: string): string {
  return (
    'Image 0 is a 3D model of a custom-built desktop gaming PC. Turn it into a realistic studio product photograph from exactly the same camera angle. ' +
    'Keep every part in the same place and size, keep the same number of fans, and keep the case shape. ' +
    'Realistic tempered glass reflections, brushed metal, soft studio lighting, RGB lighting glow where the model shows it, dark seamless background. ' +
    `The build: ${description} ` +
    (/LCD screen/.test(description)
      ? 'Keep the AIO pump screen exactly as the model shows it: the same shape, size and picture, glowing like a real display. No other text or labels, no people, no extra parts.'
      : 'No text, no labels, no people, no extra parts.')
  );
}

export const renderRoutes: FastifyPluginAsync<AppDeps> = async (app, { env }) => {
  app.post(
    '/api/render',
    { config: { rateLimit: { max: 4, timeWindow: '1 minute' } } },
    async (req) => {
      const { image, description, aspect } = body.parse(req.body);
      if (!env.CF_ACCOUNT_ID || !env.CF_AI_TOKEN) throw new HttpError(503, 'ai_not_configured');
      const [, type, b64] = image.match(/^data:image\/(jpeg|png);base64,(.*)$/)!;
      const { width, height } = outputSize(aspect);
      const form = new FormData();
      form.append('prompt', renderPrompt(description));
      form.append('input_image_0', new Blob([Buffer.from(b64!, 'base64')], { type: `image/${type}` }), `view.${type === 'png' ? 'png' : 'jpg'}`);
      form.append('width', String(width));
      form.append('height', String(height));
      const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/ai/run/${RENDER_MODEL}`;
      let res: Response;
      try {
        res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${env.CF_AI_TOKEN}` }, body: form, signal: AbortSignal.timeout(90_000) });
      } catch (e) {
        req.log.warn({ err: e }, 'AI render request failed');
        throw new HttpError(502, 'ai_unavailable');
      }
      const ct = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        req.log.warn({ status: res.status, body: (await res.text()).slice(0, 500) }, 'AI render refused');
        // 429 means the free daily allowance or the provider's rate limit is used up.
        throw new HttpError(res.status === 429 ? 429 : 502, res.status === 429 ? 'ai_busy' : 'ai_unavailable');
      }
      if (ct.startsWith('image/')) {
        const buf = Buffer.from(await res.arrayBuffer());
        return { image: `data:${ct.split(';')[0]};base64,${buf.toString('base64')}` };
      }
      const data = (await res.json()) as { result?: { image?: string } };
      const out = data.result?.image;
      if (!out) throw new HttpError(502, 'ai_unavailable');
      return { image: out.startsWith('data:') ? out : `data:image/jpeg;base64,${out}` };
    },
  );
};
