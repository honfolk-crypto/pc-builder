import { formatPrice } from '@pcbuilder/shared';
import { useCountUp } from '../lib/useCountUp';

/** A price rounded to the dollar that counts up or down when it changes. */
export function Money({ cents }: { cents: number }) {
  const shown = useCountUp(Math.round(cents / 100) * 100);
  return <span className="money">{formatPrice(Math.round(shown / 100) * 100)}</span>;
}
