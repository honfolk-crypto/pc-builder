import { CATEGORIES, type PartDto } from '@pcbuilder/shared';
import { priceOf } from '../format';
import type { BuilderState } from '../store';
import { pricedFanBill } from './fanCatalog';

/**
 * The estimated parts total in cents, plus how many parts have a live, sample or no price. Fans are priced from the
 * fan layout: each fan product as many boxes as its installed fans need (a 3-pack covers three), plus plain fans.
 */
export function buildTotal(state: Pick<BuilderState, 'parts' | 'extra' | 'fans' | 'radPos'>, fanCatalog: Map<string, PartDto> = new Map()) {
  const p = state.parts;
  const all = [...CATEGORIES.filter(({ key }) => p[key]).map(({ key }) => p[key]!), ...state.extra];
  const fans = pricedFanBill(state, fanCatalog).cents;
  const cents = all.filter((part) => part !== p.fan).reduce((t, part) => t + (priceOf(part)?.cents ?? 0), 0) + fans;
  return {
    cents,
    count: all.length,
    live: all.filter((part) => part.best).length,
    unpriced: all.filter((part) => !priceOf(part)).length,
  };
}
