import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORY_KEYS, dailyLowest, parsePgridHistory, pgridTrend } from '@pcbuilder/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import { readPgridSnapshots } from '../pgrid';
import { getOffers, getPartBySlug, getPartsBySlugs, getPriceHistory, listParts, listRetailers } from '../repo';

const PGRID_HISTORY_CSV = fileURLToPath(new URL('../../../../packages/shared/data/pgrid-history.csv', import.meta.url));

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

  // Pgrid's 90-day price summary for every product it prices, with our parts that use it (the Price history page).
  const pgrid = parsePgridHistory(readFileSync(PGRID_HISTORY_CSV, 'utf8'));
  // The daily refresh (apps/api/src/pgrid.ts) saves a snapshot each day; the newest one replaces the CSV's numbers.
  app.get('/api/price-history', async () => {
    const parts = new Map((await getPartsBySlugs(db, [...new Set(pgrid.flatMap((r) => r.parts))])).map((p) => [p.slug, p]));
    const { latest, daily } = await readPgridSnapshots(db);
    const rows = pgrid.map((r) => ({ ...r, ...latest.get(r.pgrid), parts: r.parts }));
    const items = rows.map((r) => ({
      ...r,
      pgridUrl: `https://pgrid.app/au/${r.pgrid}`,
      trend: pgridTrend(r, daily.get(r.pgrid)),
      parts: r.parts.flatMap((s) => {
        const p = parts.get(s);
        return p ? [{ slug: p.slug, name: p.name, brand: p.brand, category: p.category, image: p.image ?? null }] : [];
      }),
    })).filter((i, k) => i.parts.length || !pgrid[k]!.parts.length); // rows with no parts are Pgrid-only (older GPUs)
    const checked = rows.reduce<string | null>((a, r) => (r.checked && (!a || r.checked > a) ? r.checked : a), null);
    return { checked, items };
  });

  app.get('/api/retailers', async () => ({ retailers: await listRetailers(db) }));
};
