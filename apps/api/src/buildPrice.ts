import { fanBill, type BuildData, type CaseSpecs, type CoolSpecs, type FanProduct, type Part, type PartDto } from '@pcbuilder/shared';
import type { Db } from './db';
import { getPricedPartsBySlugs } from './repo';

const cents = (p: PartDto | undefined) => p?.best?.priceCents ?? p?.samplePriceCents ?? 0;

/**
 * A build's parts total in cents, worked out the same way as the builder's total (apps/web/src/lib/total.ts):
 * each part's cheapest in-stock offer, else its sample price, and fans priced from the fan layout by the box.
 * Stored with shared builds so the gallery can sort and filter by price.
 */
export async function priceBuild(db: Db, data: Pick<BuildData, 'parts' | 'extraStor' | 'fans' | 'radPos'>): Promise<number> {
  const models = Object.values(data.fans ?? {}).map((z) => z.model).filter((s): s is string => !!s);
  const chosen = Object.values(data.parts).filter((s): s is string => !!s);
  const parts = await getPricedPartsBySlugs(db, [...new Set([...chosen, ...(data.extraStor ?? []), ...models])]);
  const by = new Map(parts.map((p) => [p.slug, p]));
  const pick = (slug: string | null | undefined) => (slug ? by.get(slug) : undefined);

  let total = 0;
  for (const [cat, slug] of Object.entries(data.parts)) if (slug && cat !== 'fan') total += cents(pick(slug));
  for (const slug of data.extraStor ?? []) total += cents(pick(slug));

  const caseFan = pick(data.parts.fan);
  const bill = fanBill(data.fans ?? {}, {
    c: (pick(data.parts.case)?.specs as CaseSpecs | undefined) ?? null,
    cooler: (pick(data.parts.cool) as Part<CoolSpecs> | undefined) ?? null,
    radPos: data.radPos,
    caseFan: (caseFan as unknown as FanProduct | undefined) ?? null,
    lookup: (slug) => by.get(slug) as unknown as FanProduct | undefined,
  });
  total += bill.plain.cents;
  for (const l of bill.lines) total += cents(by.get(l.slug)) * l.packs;
  return total;
}
