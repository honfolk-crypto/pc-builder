import { buildNotes, buildWarnings, checkCompat, effectiveRadPos, type Category, type Part, type ResolvedBuild } from '@pcbuilder/shared';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { HttpError } from '../errors';
import type { Db } from '../db';
import { getPartsBySlugs } from '../repo';
import { categorySchema } from './parts';

const partSlug = z.string().regex(/^[a-z0-9-]{1,120}$/);
export const selectionSchema = z.record(categorySchema, partSlug.nullable());
/** Extra storage drives beyond the main one. */
export const extraStorSchema = z.array(partSlug).max(7);

/** Look up the chosen parts. Throws 400 if a slug does not exist or is in the wrong category. */
export async function resolveBuild(db: Db, selection: Partial<Record<Category, string | null>>, radPos?: string | null, extraStor: string[] = []): Promise<ResolvedBuild> {
  const entries = Object.entries(selection).filter((e): e is [Category, string] => !!e[1]);
  const found = await getPartsBySlugs(db, [...entries.map(([, slug]) => slug), ...extraStor]);
  const bySlug = new Map(found.map((p) => [p.slug, p]));
  const out: Record<string, Part | null> = {};
  for (const [cat, slug] of entries) {
    const part = bySlug.get(slug);
    if (!part) throw new HttpError(400, `Unknown part: ${slug}`);
    if (part.category !== cat) throw new HttpError(400, `${slug} is not a ${cat}`);
    out[cat] = part;
  }
  const extra = extraStor.map((slug) => {
    const part = bySlug.get(slug);
    if (!part) throw new HttpError(400, `Unknown part: ${slug}`);
    if (part.category !== 'stor') throw new HttpError(400, `${slug} is not a stor`);
    return part;
  });
  return { ...out, extraStor: extra, radPos: radPos ?? null } as unknown as ResolvedBuild;
}

const body = z.object({ parts: selectionSchema, radPos: z.string().max(40).nullable().optional(), extraStor: extraStorSchema.optional() });

export const compatRoutes: FastifyPluginAsync<AppDeps> = async (app, { db }) => {
  app.post('/api/compat/check', async (req) => {
    const { parts, radPos, extraStor } = body.parse(req.body);
    const build = await resolveBuild(db, parts, radPos, extraStor);
    return { problems: checkCompat(build), warnings: buildWarnings(build), notes: buildNotes(build), radiatorPosition: effectiveRadPos(build) };
  });
};
