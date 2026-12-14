import { CATEGORY_KEYS, dailyLowest } from '@pcbuilder/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { getOffers, getPartBySlug, getPriceHistory, listParts, listRetailers } from '../repo';

export const categorySchema = z.enum(CATEGORY_KEYS);

const listQuery = z.object({
  category: categorySchema.optional(),
  q: z.string().trim().max(100).optional(),
  brand: z.string().trim().max(100).optional(),
  type: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});
/** Periods the price history chart offers, in days. */
const historyQuery = z.object({ days: z.coerce.number().pipe(z.union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)])).default(90) });
const slugParam = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,120}$/) });

export const partRoutes: FastifyPluginAsync<AppDeps> = async (app, { db }) => {
  app.get('/api/parts', async (req) => listParts(db, { ...listQuery.parse(req.query), viewerId: req.userId }));

  app.get('/api/parts/:slug', async (req) => {
    const { slug } = slugParam.parse(req.params);
    const part = await getPartBySlug(db, slug);
    if (!part) throw new HttpError(404, 'Part not found');
    return { part, offers: await getOffers(db, part.id!) };
  });

  app.get('/api/parts/:slug/history', async (req) => {
    const { slug } = slugParam.parse(req.params);
    const part = await getPartBySlug(db, slug);
    if (!part) throw new HttpError(404, 'Part not found');
    const { days } = historyQuery.parse(req.query);
    const history = await getPriceHistory(db, part.id!, days);
    // `trend` is one lowest in-stock price per day, for the price history chart.
    return { history, trend: dailyLowest(history, days) };
  });

  app.get('/api/retailers', async () => ({ retailers: await listRetailers(db) }));
};
