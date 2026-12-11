import { randomBytes } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { extraStorSchema, resolveBuild, selectionSchema } from './compat';

const slot = z.object({
  on: z.boolean(),
  color: z.enum(['Black', 'White', 'Red']),
  rgb: z.enum(['none', 'static', 'rainbow']),
  glow: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
const zoneState = z.object({ size: z.number().int().min(40).max(250), dir: z.enum(['in', 'out']), slots: z.array(slot).max(12), shift: z.number().min(0).max(1).optional(), model: z.string().max(120).regex(/^[a-z0-9-]+$/).optional() });

/** What the AIO pump screen shows. The picture is a small JPEG the browser has already shrunk (about 20 KB). */
const lcdSchema = z.object({
  show: z.enum(['temp', 'image', 'text', 'off']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  image: z.string().max(120_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).optional(),
  text: z.string().max(14).optional(),
});

export const buildDataSchema = z.object({
  parts: selectionSchema,
  extraStor: extraStorSchema.optional(),
  radPos: z.string().max(40).nullable(),
  radTubes: z.enum(['top', 'bottom', 'front', 'rear']).nullable().optional(),
  gpuMount: z.enum(['flat', 'vertical', 'upright']).nullable().optional(),
  fans: z.record(z.string().max(40), zoneState).refine((f) => Object.keys(f).length <= 12, 'Too many fan zones'),
  lcd: lcdSchema.optional(),
});

const slugParam = z.object({ slug: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/) });
const saveBody = z.object({ name: z.string().trim().min(1).max(80).default('Untitled build'), data: buildDataSchema });

const newSlug = () => randomBytes(6).toString('base64url');

function toDto(r: any, userId: number | null) {
  return {
    slug: r.slug as string,
    name: r.name as string,
    data: r.data,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    owned: userId != null && r.user_id === userId,
  };
}

export const buildRoutes: FastifyPluginAsync<AppDeps> = async (app, { db }) => {
  // Anyone can save a build and share the link. Logged-in users also get it listed under their account.
  app.post('/api/builds', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { name, data } = saveBody.parse(req.body);
    await resolveBuild(db, data.parts, null, data.extraStor); // rejects unknown parts or wrong categories
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = newSlug();
      const rows = await db.query('insert into builds (slug, user_id, name, data) values ($1,$2,$3,$4) on conflict (slug) do nothing returning slug', [slug, req.userId, name, JSON.stringify(data)]);
      if (rows.length) return reply.status(201).send({ slug });
    }
    throw new HttpError(500, 'Could not allocate a build link, please retry');
  });

  app.get('/api/builds/:slug', async (req) => {
    const { slug } = slugParam.parse(req.params);
    const row = (await db.query('select * from builds where slug = $1', [slug]))[0];
    if (!row) throw new HttpError(404, 'Build not found');
    return toDto(row, req.userId);
  });

  app.get('/api/me/builds', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to see your builds');
    const rows = await db.query('select * from builds where user_id = $1 order by updated_at desc limit 200', [req.userId]);
    return { builds: rows.map((r) => toDto(r, req.userId)) };
  });

  app.put('/api/builds/:slug', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to edit builds');
    const { slug } = slugParam.parse(req.params);
    const { name, data } = saveBody.parse(req.body);
    await resolveBuild(db, data.parts, null, data.extraStor);
    const rows = await db.query('update builds set name = $3, data = $4, updated_at = now() where slug = $1 and user_id = $2 returning *', [slug, req.userId, name, JSON.stringify(data)]);
    if (!rows.length) throw new HttpError(404, 'Build not found');
    return toDto(rows[0], req.userId);
  });

  app.delete('/api/builds/:slug', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to delete builds');
    const { slug } = slugParam.parse(req.params);
    const rows = await db.query('delete from builds where slug = $1 and user_id = $2 returning slug', [slug, req.userId]);
    if (!rows.length) throw new HttpError(404, 'Build not found');
    return { ok: true };
  });
};
