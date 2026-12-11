import { CATEGORIES, fanTotalCents, type CoolSpecs } from '@pcbuilder/shared';
import { priceOf } from '../format';
import { caseOf, typed, type BuilderState } from '../store';

/** The estimated parts total in cents, plus how many parts have a live, sample or no price. */
export function buildTotal(state: Pick<BuilderState, 'parts' | 'extra' | 'fans' | 'radPos'>) {
  const p = state.parts;
  const all = [...CATEGORIES.filter(({ key }) => p[key]).map(({ key }) => p[key]!), ...state.extra];
  const fans = p.fan ? 0 : fanTotalCents(state.fans, caseOf(state)?.specs, typed<CoolSpecs>(p.cool), state.radPos);
  const cents = all.reduce((t, part) => t + (priceOf(part)?.cents ?? 0), 0) + fans;
  return {
    cents,
    count: all.length,
    live: all.filter((part) => part.best).length,
    unpriced: all.filter((part) => !priceOf(part)).length,
  };
}
