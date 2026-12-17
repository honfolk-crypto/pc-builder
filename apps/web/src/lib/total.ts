import { CATEGORIES, type PartDto } from '@pcbuilder/shared';
import { priceOf, sourceOf, type PricedSource } from '../format';
import type { BuilderState } from '../store';
import { pricedFanBill } from './fanCatalog';

export interface BuildTotal {
  cents: number;
  count: number;
  /** Parts with a retailer price (store or Pgrid). */
  live: number;
  unpriced: number;
  /** How many priced items in the total use each kind of price. Plain fans with no product picked count as sample. */
  sources: Record<PricedSource, number>;
}

/**
 * The estimated parts total in cents, plus how many parts have a live, sample or no price. Fans are priced from the
 * fan layout: each fan product as many boxes as its installed fans need (a 3-pack covers three), plus plain fans.
 */
export function buildTotal(state: Pick<BuilderState, 'parts' | 'extra' | 'fans' | 'radPos'>, fanCatalog: Map<string, PartDto> = new Map()): BuildTotal {
  const p = state.parts;
  const all = [...CATEGORIES.filter(({ key }) => p[key]).map(({ key }) => p[key]!), ...state.extra];
  const bill = pricedFanBill(state, fanCatalog);
  const priced = all.filter((part) => part !== p.fan);
  const cents = priced.reduce((t, part) => t + (priceOf(part)?.cents ?? 0), 0) + bill.cents;
  const sources: Record<PricedSource, number> = { store: 0, pgrid: 0, sample: 0 };
  const add = (part: PartDto | null | undefined) => {
    const s = part ? sourceOf(part) : 'none';
    if (s !== 'none') sources[s]++;
  };
  priced.forEach(add);
  for (const l of bill.lines) if (l.packs) add(l.slug === p.fan?.slug ? p.fan : fanCatalog.get(l.slug));
  if (bill.plain.cents > 0) sources.sample++;
  return {
    cents,
    count: all.length,
    live: all.filter((part) => part.best).length,
    unpriced: all.filter((part) => !priceOf(part)).length,
    sources,
  };
}

const SHORT: Record<PricedSource, string> = { store: 'store', pgrid: 'Pgrid', sample: 'sample' };
const ONLY: Record<PricedSource, string> = { store: 'store prices', pgrid: 'Pgrid lowest prices', sample: 'sample prices' };

/** A short label for the kinds of price in a total, e.g. "store prices" or "1 store · 4 Pgrid · 4 sample". */
export function totalSourceShort(s: Record<PricedSource, number>): string {
  const used = (Object.keys(SHORT) as PricedSource[]).filter((k) => s[k] > 0);
  if (!used.length) return '';
  if (used.length === 1) return ONLY[used[0]!];
  return used.map((k) => `${s[k]} ${SHORT[k]}`).join(' · ');
}

/** The shortest label, for narrow screens: "sample prices" or "mixed prices". */
export function totalSourceTiny(s: Record<PricedSource, number>): string {
  const used = (Object.keys(SHORT) as PricedSource[]).filter((k) => s[k] > 0);
  return !used.length ? '' : used.length === 1 ? ONLY[used[0]!] : 'mixed prices';
}

/** One sentence saying what a total adds up, for under the total on the builder, summary and build pages. */
export function totalNote(t: Pick<BuildTotal, 'sources' | 'unpriced'>): string {
  const names: Record<PricedSource, [string, string]> = {
    store: ['store price', 'store prices'],
    pgrid: ['Pgrid lowest price (lowest at Australian stores)', 'Pgrid lowest prices (lowest at Australian stores)'],
    sample: ['sample price (a typical price, not live)', 'sample prices (typical prices, not live)'],
  };
  const parts = (Object.keys(names) as PricedSource[]).filter((k) => t.sources[k] > 0).map((k) => `${t.sources[k]} ${names[k][t.sources[k] === 1 ? 0 : 1]}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const head = list ? `Adds up ${list}.` : 'No prices yet.';
  const tail = t.unpriced > 0 ? ` ${t.unpriced} part${t.unpriced > 1 ? 's have' : ' has'} no price yet and ${t.unpriced > 1 ? 'are' : 'is'} not counted.` : '';
  return head + tail;
}
