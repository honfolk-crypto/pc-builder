import { CATEGORIES, type BuildData, type PartDto } from '@pcbuilder/shared';
import { api } from '../api';
import type { Parts } from '../store';
import { getCategory } from './catalog';

/** A part that isn't in the lists, such as a case someone added from photos that hasn't been checked yet. */
const unlisted = (slug: string): Promise<PartDto | null> => api.part(slug).then((r) => ({ ...r.part, best: null, offerCount: 0 }), () => null);

/** Turn a saved build's part slugs into the catalogue parts (with prices), ready for the builder's 'load' action. */
export async function loadBuildParts(data: Pick<BuildData, 'parts' | 'extraStor'>): Promise<{ parts: Parts; extra: PartDto[] }> {
  const parts: Parts = {};
  await Promise.all(
    CATEGORIES.map(async ({ key }) => {
      const want = data.parts[key];
      parts[key] = want ? ((await getCategory(key)).find((p) => p.slug === want) ?? (await unlisted(want))) : null;
    }),
  );
  const drives = data.extraStor?.length ? await getCategory('stor') : [];
  const extra = (data.extraStor ?? []).map((s) => drives.find((p) => p.slug === s)).filter((p): p is PartDto => !!p);
  return { parts, extra };
}
