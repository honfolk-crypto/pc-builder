import { randomBytes } from 'node:crypto';
import { buildCaseTemplate, caseTypeFor } from '@pcbuilder/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { caseFactsSchema } from '../caseFacts';
import { analyseCasePhotos, VisionError, type CaseAnalysis } from '../caseVision';
import { HttpError } from '../errors';
import { rowToPart } from '../repo';
import { specSchemas } from './admin';

/** Photos are shrunk in the browser first; about 1.5 MB of base64 is a generous cap for one. */
const photo = z.object({
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  data: z.string().min(100).max(1_500_000).regex(/^[A-Za-z0-9+/]+=*$/, 'photo must be base64'),
});
const photos = z.array(photo).min(1).max(4);

const analyseBody = z.object({
  photos,
  hint: z.string().trim().max(160).optional(),
  heightMm: z.number().min(150).max(900).optional(),
});

const aiSummary = z
  .object({
    identified: z.object({ brand: z.string().max(60).nullable(), model: z.string().max(100).nullable(), confidence: z.enum(['exact', 'likely', 'unsure']) }),
    summary: z.string().max(600),
    estimated: z.array(z.string().max(20)).max(20),
    sources: z.array(z.object({ title: z.string().max(120), url: z.string().max(2000) })).max(6),
  })
  .nullable()
  .optional();

const saveBody = z.object({
  facts: caseFactsSchema,
  /** Saved for the review. Optional: someone can type a case in without photos. */
  photos: z.array(photo).max(4).optional(),
  ai: aiSummary,
});

/** How many unreviewed cases one account can have at a time. */
const MAX_PENDING = 10;

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

const needLogin = (userId: number | null): number => {
  if (!userId) throw new HttpError(401, 'Log in to add a case');
  return userId;
};

/**
 * Adding a case that isn't in the catalogue, from photos.
 *  - GET  /api/cases/ai          whether photo reading is set up on this server
 *  - POST /api/cases/analyse     photos in, suggested case details out (nothing is saved)
 *  - POST /api/cases             save the checked details as a case waiting for review
 *  - GET  /api/me/cases          the cases you added and whether they've been approved
 */
export const caseRoutes: FastifyPluginAsync<AppDeps> = async (app, { db, env, analyseCase }) => {
  const analyse =
    analyseCase ?? (env.GEMINI_API_KEY ? (input: z.infer<typeof analyseBody>) => analyseCasePhotos(input, { apiKey: env.GEMINI_API_KEY!, model: env.GEMINI_MODEL, search: env.GEMINI_SEARCH }) : null);

  app.get('/api/cases/ai', async () => ({ available: !!analyse }));

  app.post(
    '/api/cases/analyse',
    { bodyLimit: 8 * 1024 * 1024, config: { rateLimit: { max: 10, timeWindow: '1 hour' } } },
    async (req): Promise<CaseAnalysis> => {
      needLogin(req.userId);
      if (!analyse) throw new HttpError(503, 'Photo reading is not set up on this site yet. Fill in the details yourself.');
      const input = analyseBody.parse(req.body);
      try {
        return await analyse(input);
      } catch (err) {
        if (err instanceof VisionError) throw new HttpError(err.status, err.message);
        req.log.error(err);
        throw new HttpError(502, 'Reading the photos failed. Try again, or fill in the details yourself.');
      }
    },
  );

  app.post('/api/cases', { bodyLimit: 8 * 1024 * 1024, config: { rateLimit: { max: 20, timeWindow: '1 hour' } } }, async (req, reply) => {
    const userId = needLogin(req.userId);
    const b = saveBody.parse(req.body);
    const pending = (await db.query<{ n: number }>(`select count(*)::int as n from parts where submitted_by = $1 and status = 'pending'`, [userId]))[0]!.n;
    if (pending >= MAX_PENDING) throw new HttpError(429, `You have ${pending} cases waiting for review. Please wait until some are checked.`);
    const facts = b.facts;
    // The template must pass the same checks as a case an admin adds, since the checker and preview rely on it.
    const specs = specSchemas.case.parse(buildCaseTemplate(facts));
    const slug = `user-case-${slugify(`${facts.brand} ${facts.name}`) || 'case'}-${randomBytes(3).toString('hex')}`;
    const makerUrl = facts.source?.url ?? null;
    const row = await db.transaction(async (tx) => {
      const r = (
        await tx.query(
          `insert into parts (category, slug, name, brand, type, mpn, specs, sample_price_cents, maker_url, status, submitted_by)
           values ('case', $1, $2, $3, $4, $5, $6, null, $7, 'pending', $8) returning *`,
          [slug, facts.name, facts.brand, caseTypeFor(facts), facts.mpn ?? null, JSON.stringify(specs), makerUrl, userId],
        )
      )[0]!;
      await tx.query('insert into case_submissions (part_id, user_id, photos, ai) values ($1, $2, $3, $4)', [r.id, userId, JSON.stringify(b.photos ?? []), JSON.stringify(b.ai ?? null)]);
      return r;
    });
    return reply.status(201).send({ ...rowToPart(row), best: null, offerCount: 0 });
  });

  app.get('/api/me/cases', async (req) => {
    const userId = needLogin(req.userId);
    const rows = await db.query(
      `select p.*, s.review_note, s.created_at as submitted_at from parts p join case_submissions s on s.part_id = p.id
        where p.submitted_by = $1 order by s.created_at desc limit 100`,
      [userId],
    );
    return { cases: rows.map((r) => ({ ...rowToPart(r), status: r.status, reviewNote: r.review_note, submittedAt: new Date(r.submitted_at).toISOString() })) };
  });
};
