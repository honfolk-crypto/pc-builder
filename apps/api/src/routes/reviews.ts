import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { requireVerifiedEmail } from '../verified';

const slugParam = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,120}$/) });

const reviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(1500).nullish(),
  /** The name to show with the review. Left out, the review shows as "A Pick Me Mate user". */
  author: z.string().trim().max(40).nullish(),
});

export const reviewRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, sendMail }) => {
  const partId = async (slug: string) => {
    const row = (await db.query<{ id: number }>('select id from parts where slug = $1', [slug]))[0];
    if (!row) throw new HttpError(404, 'Part not found');
    return row.id;
  };

  const summary = async (id: number, viewer: number | null) => {
    const rows = await db.query(
      `select id, user_id, rating, body, author, created_at, updated_at from part_reviews
        where part_id = $1 order by updated_at desc limit 200`,
      [id],
    );
    const counts = [0, 0, 0, 0, 0];
    for (const r of rows) counts[r.rating - 1]!++;
    const count = rows.length;
    const average = count ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null;
    const items = rows.map((r) => ({
      id: r.id as number,
      rating: r.rating as number,
      body: (r.body as string | null) ?? '',
      author: (r.author as string | null) || null,
      createdAt: new Date(r.created_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      mine: viewer != null && r.user_id === viewer,
    }));
    return { average, count, counts, items };
  };

  // Every review of a part, newest first, with the average and how many of each star.
  app.get('/api/parts/:slug/reviews', async (req) => {
    const id = await partId(slugParam.parse(req.params).slug);
    return summary(id, req.userId);
  });

  // Write or replace your own review of a part.
  app.put('/api/parts/:slug/review', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to review parts');
    const id = await partId(slugParam.parse(req.params).slug);
    const b = reviewBody.parse(req.body);
    await requireVerifiedEmail(db, sendMail, req.userId, 'review parts');
    await db.query(
      `insert into part_reviews (part_id, user_id, rating, body, author) values ($1,$2,$3,$4,$5)
       on conflict (part_id, user_id) do update set rating = excluded.rating, body = excluded.body, author = excluded.author, updated_at = now()`,
      [id, req.userId, b.rating, b.body || null, b.author || null],
    );
    return summary(id, req.userId);
  });

  // Take your own review down.
  app.delete('/api/parts/:slug/review', async (req) => {
    if (!req.userId) throw new HttpError(401, 'Log in to review parts');
    const id = await partId(slugParam.parse(req.params).slug);
    await db.query('delete from part_reviews where part_id = $1 and user_id = $2', [id, req.userId]);
    return summary(id, req.userId);
  });
};
