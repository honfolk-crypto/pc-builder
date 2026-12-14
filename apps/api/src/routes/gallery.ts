import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { priceBuild } from '../buildPrice';
import { HttpError } from '../errors';
import { requireVerifiedEmail } from '../verified';
import { getPartsBySlugs } from '../repo';
import { buildExtrasSql, slugParam, toDto } from './builds';

/** The cover picture: a JPEG, PNG or WebP data URL the browser has already shrunk (well under 1 MB). */
const photoSchema = z.string().max(900_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'The cover picture must be a JPEG, PNG or WebP image');

const shareBody = z.object({
  public: z.boolean(),
  author: z.string().trim().max(40).optional(),
  description: z.string().trim().max(600).optional(),
  /** A new cover picture, null to remove it, or left out to keep the one there is. */
  photo: photoSchema.nullable().optional(),
});

const SORTS = {
  popular: 'likes desc, b.views desc, b.published_at desc',
  new: 'b.published_at desc',
  'price-low': 'b.price_cents asc nulls last, b.published_at desc',
  'price-high': 'b.price_cents desc nulls last, b.published_at desc',
} as const;
type Sort = keyof typeof SORTS;

const galleryQuery = z.object({
  sort: z.enum(Object.keys(SORTS) as [Sort, ...Sort[]]).default('popular'),
  q: z.string().trim().max(80).optional(),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});

/** The parts a gallery card names: the case, the CPU and the graphics card. */
const HIGHLIGHTS = ['case', 'cpu', 'gpu'] as const;

export const galleryRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, sendMail }) => {
  // Shared builds: most liked, newest or by price. Prices are in cents (AUD).
  app.get('/api/gallery', async (req) => {
    const f = galleryQuery.parse(req.query);
    // Only builds that belong to an account: a build whose owner's account is gone drops out of the gallery.
    const where = ['b.is_public', 'b.user_id is not null'];
    const params: unknown[] = [req.userId ?? 0];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replaceAll('?', `$${params.length}`));
    };
    if (f.q) add(`(b.name ilike ? or coalesce(b.description, '') ilike ? or b.data::text ilike ?)`, `%${f.q.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
    if (f.min != null) add('b.price_cents >= ?', f.min);
    if (f.max != null) add('b.price_cents <= ?', f.max);
    const whereSql = where.join(' and ');
    const total = (await db.query<{ n: number }>(`select count(*)::int as n from builds b where ${whereSql} and $1::int is not null`, params))[0]!.n;
    params.push(f.limit, f.offset);
    const rows = await db.query(
      `select b.*, ${buildExtrasSql('$1')} from builds b where ${whereSql}
        order by ${SORTS[f.sort]} limit $${params.length - 1} offset $${params.length}`,
      params,
    );
    const slugs = [...new Set(rows.flatMap((r) => HIGHLIGHTS.map((k) => r.data?.parts?.[k]).filter(Boolean)))] as string[];
    const parts = new Map((await getPartsBySlugs(db, slugs)).map((p) => [p.slug, p]));
    const items = rows.map((r) => {
      const d = toDto(r, req.userId);
      const highlights = Object.fromEntries(
        HIGHLIGHTS.map((k) => {
          const p = parts.get(r.data?.parts?.[k]);
          return [k, p ? { slug: p.slug, name: `${p.brand} ${p.name}`, image: p.image } : null];
        }),
      );
      const partCount = Object.values(r.data?.parts ?? {}).filter(Boolean).length + (r.data?.extraStor?.length ?? 0);
      return { slug: d.slug, name: d.name, updatedAt: d.updatedAt, owned: d.owned, share: d.share, partCount, highlights };
    });
    return { items, total };
  });

  // The owner lists a build in the gallery (or takes it out), with a name to show, a short write-up and a cover picture.
  app.put('/api/builds/:slug/share', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to share builds in the gallery');
    const { slug } = slugParam.parse(req.params);
    const body = shareBody.parse(req.body);
    if (body.public) await requireVerifiedEmail(db, sendMail, req.userId, 'share builds in the gallery');
    const row = (await db.query('select * from builds where slug = $1 and user_id = $2', [slug, req.userId]))[0];
    if (!row) throw new HttpError(404, 'Build not found');
    if (body.public && !Object.values(row.data?.parts ?? {}).some(Boolean)) throw new HttpError(400, 'Add some parts before sharing this build');
    const price = await priceBuild(db, row.data);
    await db.transaction(async (tx) => {
      await tx.query(
        `update builds set is_public = $2, author = $3, description = $4, price_cents = $5,
                published_at = case when $2 then coalesce(published_at, now()) else published_at end
          where id = $1`,
        [row.id, body.public, body.author || null, body.description || null, price],
      );
      if (body.photo === null) {
        await tx.query('delete from build_photos where build_id = $1', [row.id]);
      } else if (body.photo) {
        await tx.query('update builds set updated_at = now() where id = $1', [row.id]); // new picture address for caches
        const [, mime, b64] = /^data:(image\/[a-z]+);base64,(.*)$/.exec(body.photo)!;
        await tx.query(
          'insert into build_photos (build_id, mime, data) values ($1,$2,$3) on conflict (build_id) do update set mime = excluded.mime, data = excluded.data',
          [row.id, mime, Buffer.from(b64!, 'base64')],
        );
      }
    });
    const fresh = (await db.query(`select b.*, ${buildExtrasSql('$2')} from builds b where b.id = $1`, [row.id, req.userId]))[0];
    return toDto(fresh, req.userId);
  });

  // The cover picture of a shared build (or of your own build).
  app.get('/api/builds/:slug/photo', async (req, reply) => {
    const { slug } = slugParam.parse(req.params);
    const row = (
      await db.query('select ph.mime, ph.data, b.is_public, b.user_id from build_photos ph join builds b on b.id = ph.build_id where b.slug = $1', [slug])
    )[0];
    if (!row || (!row.is_public && row.user_id !== req.userId)) throw new HttpError(404, 'No picture');
    const data = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data as Uint8Array);
    return reply.type(row.mime).header('Cache-Control', 'private, max-age=300').send(data);
  });

  const likeTarget = async (slug: string) => {
    const row = (await db.query('select id from builds where slug = $1 and is_public', [slug]))[0];
    if (!row) throw new HttpError(404, 'Build not found');
    return row.id as number;
  };
  const likeCount = async (id: number) => (await db.query<{ n: number }>('select count(*)::int as n from build_likes where build_id = $1', [id]))[0]!.n;

  app.post('/api/builds/:slug/like', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to like builds');
    const id = await likeTarget(slugParam.parse(req.params).slug);
    await db.query('insert into build_likes (build_id, user_id) values ($1,$2) on conflict do nothing', [id, req.userId]);
    return { liked: true, likes: await likeCount(id) };
  });

  app.delete('/api/builds/:slug/like', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to like builds');
    const id = await likeTarget(slugParam.parse(req.params).slug);
    await db.query('delete from build_likes where build_id = $1 and user_id = $2', [id, req.userId]);
    return { liked: false, likes: await likeCount(id) };
  });
};
