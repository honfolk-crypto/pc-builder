import { fanBill, type CoolSpecs, type FanBill, type FanProduct, type PartDto } from '@pcbuilder/shared';
import { useEffect, useState } from 'react';
import { priceOf } from '../format';
import { caseOf, typed, type BuilderState } from '../store';
import { getCategory } from './catalog';

/** Every catalogue fan, by slug, once loaded (empty until then). */
export function useFanCatalog(): Map<string, PartDto> {
  const [m, setM] = useState<Map<string, PartDto>>(() => new Map());
  useEffect(() => {
    let live = true;
    getCategory('fan').then((items) => live && setM(new Map(items.map((p) => [p.slug, p]))), () => {});
    return () => {
      live = false;
    };
  }, []);
  return m;
}

export const asFan = (p: PartDto | null | undefined) => (p ?? null) as unknown as FanProduct | null;

export interface PricedFanBill extends FanBill {
  /** Everything the fans cost: the boxes of each product plus plain fans at the sample price. */
  cents: number;
  /** Products in the bill with no price yet. */
  unpriced: number;
}

/** The fan layout's bill, with each product's boxes priced from the catalogue. */
export function pricedFanBill(state: Pick<BuilderState, 'parts' | 'fans' | 'radPos'>, catalog: Map<string, PartDto>): PricedFanBill {
  const caseFan = state.parts.fan ?? null;
  const part = (slug: string) => (slug === caseFan?.slug ? caseFan : catalog.get(slug));
  const bill = fanBill(state.fans, {
    c: caseOf(state)?.specs,
    cooler: typed<CoolSpecs>(state.parts.cool),
    radPos: state.radPos,
    caseFan: asFan(caseFan),
    lookup: (slug) => asFan(catalog.get(slug)) ?? undefined,
  });
  let cents = bill.plain.cents;
  let unpriced = 0;
  for (const l of bill.lines) {
    const p = part(l.slug);
    const price = p ? priceOf(p) : null;
    if (price) cents += price.cents * l.packs;
    else if (l.packs) unpriced++;
  }
  return { ...bill, cents, unpriced };
}
