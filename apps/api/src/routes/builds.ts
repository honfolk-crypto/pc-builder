import { randomBytes } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { priceBuild } from '../buildPrice';
import type { Db } from '../db';
import { HttpError } from '../errors';
import { extraStorSchema, resolveBuild, selectionSchema } from './compat';

const slot = z.object({
  on: z.boolean(),
  color: z.enum(['Black', 'White', 'Red', 'Grey']),
  rgb: z.enum(['none', 'static', 'rainbow']),
  glow: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
const zoneState = z.object({ size: z.number().int().min(40).max(250), dir: z.enum(['in', 'out']), slots: z.array(slot).max(12), shift: z.number().min(0).max(1).optional(), model: z.string().max(120).regex(/^[a-z0-9-]+$/).optional() });

/** What the AIO pump screen shows. The picture is a small JPEG the browser has already shrunk (about 20 KB). */
const lcdSchema = z.object({
  show: z.enum(['stock', 'temp', 'image', 'text', 'off']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  image: z.string().max(120_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).optional(),
  text: z.string().max(14).optional(),
  finish: z.number().int().min(0).max(5).optional(),
});

export const buildDataSchema = z.object({
  parts: selectionSchema,
  extraStor: extraStorSchema.optional(),
  radPos: z.string().max(40).nullable(),
  radTubes: z.enum(['top', 'bottom', 'front', 'rear']).nullable().optional(),
  gpuMount: z.enum(['flat', 'vertical', 'upright']).nullable().optional(),
  fans: z.record(z.string().max(40), zoneState).refine((f) => Object.keys(f).length <= 12, 'Too many fan zones'),
  lcd: lcdSchema.optional(),
  v: z.number().int().min(1).max(9).optional(),
});

export const slugParam = z.object({ slug: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/) });
const saveBody = z.object({ name: z.string().trim().min(1).max(80).default('Untitled build'), data: buildDataSchema });

const newSlug = () => randomBytes(6).toString('base64url');

/** Extra columns for a single build: likes, whether this viewer liked it, and whether it has a cover picture. */
export const buildExtrasSql = (viewer: string) => `
  (select count(*)::int from build_likes l where l.build_id = b.id) as likes,
  exists(select 1 from build_likes l where l.build_id = b.id and l.user_id = ${viewer}) as liked,
  exists(select 1 from build_photos ph where ph.build_id = b.id) as has_photo`;

const isoOrNull = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export function toDto(r: any, userId: number | null) {
  return {
    slug: r.slug as string,
    name: r.name as string,
    data: r.data,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
    owned: userId != null && r.user_id === userId,
    share: {
      public: !!r.is_public,
      author: (r.author as string | null) ?? null,
      description: (r.description as string | null) ?? null,
      publishedAt: isoOrNull(r.published_at),
      priceCents: (r.price_cents as number | null) ?? null,
      views: (r.views as number | undefined) ?? 0,
      likes: (r.likes as number | undefined) ?? 0,
      liked: !!r.liked,
      hasPhoto: !!r.has_photo,
    },
  };
}

async function getOne(db: Db, slug: string, userId: number | null) {
  return (await db.query(`select b.*, ${buildExtrasSql('$2')} from builds b where b.slug = $1`, [slug, userId ?? 0]))[0];
}

export const buildRoutes: FastifyPluginAsync<AppDeps> = async (app, { db }) => {
  // Anyone can save a build and share the link. Logged-in users also get it listed under their account.
  app.post('/api/builds', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { name, data } = saveBody.parse(req.body);
    await resolveBuild(db, data.parts, null, data.extraStor); // rejects unknown parts or wrong categories
    const price = await priceBuild(db, data);
    for (let attempt = 0; attempt < 5; attempt++) {
      const slug = newSlug();
      const rows = await db.query('insert into builds (slug, user_id, name, data, price_cents) values ($1,$2,$3,$4,$5) on conflict (slug) do nothing returning slug', [slug, req.userId, name, JSON.stringify(data), price]);
      if (rows.length) return reply.status(201).send({ slug });
    }
    throw new HttpError(500, 'Could not allocate a build link, please retry');
  });

  app.get('/api/builds/:slug', async (req) => {
    const { slug } = slugParam.parse(req.params);
    const row = await getOne(db, slug, req.userId);
    if (!row) throw new HttpError(404, 'Build not found');
    // Count gallery views from people other than the owner.
    if (row.is_public && row.user_id !== req.userId) {
      await db.query('update builds set views = views + 1 where id = $1', [row.id]);
      row.views += 1;
    }
    return toDto(row, req.userId);
  });

  app.get('/api/me/builds', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to see your builds');
    const rows = await db.query(`select b.*, ${buildExtrasSql('$1')} from builds b where b.user_id = $1 order by b.updated_at desc limit 200`, [req.userId]);
    return { builds: rows.map((r) => toDto(r, req.userId)) };
  });

  app.put('/api/builds/:slug', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to edit builds');
    const { slug } = slugParam.parse(req.params);
    const { name, data } = saveBody.parse(req.body);
    await resolveBuild(db, data.parts, null, data.extraStor);
    const price = await priceBuild(db, data);
    const rows = await db.query('update builds set name = $3, data = $4, price_cents = $5, updated_at = now() where slug = $1 and user_id = $2 returning slug', [slug, req.userId, name, JSON.stringify(data), price]);
    if (!rows.length) throw new HttpError(404, 'Build not found');
    return toDto(await getOne(db, slug, req.userId), req.userId);
  });

  app.delete('/api/builds/:slug', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to delete builds');
    const { slug } = slugParam.parse(req.params);
    const rows = await db.query('delete from builds where slug = $1 and user_id = $2 returning slug', [slug, req.userId]);
    if (!rows.length) throw new HttpError(404, 'Build not found');
    return { ok: true };
  });
};
