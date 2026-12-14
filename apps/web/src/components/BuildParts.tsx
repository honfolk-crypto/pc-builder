import { CATEGORIES, formatPrice, type PartDto } from '@pcbuilder/shared';
import { Link } from 'react-router-dom';
import { brandInName, partName, priceOf, priceSource } from '../format';
import type { PricedFanBill } from '../lib/fanCatalog';
import type { BuilderState } from '../store';
import { PartImage } from './PartImage';

export const dollars = (cents: number) => formatPrice(Math.round(cents / 100) * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

interface Props {
  state: Pick<BuilderState, 'parts' | 'extra'>;
  fanBill: PricedFanBill | null;
  totalCents: number;
  /** Where a part's name links to, such as its details page over the builder. */
  partLink: (p: PartDto) => string;
}

/** Every part in a build with a picture and today's price, the fans priced by the box, and the total. */
export function BuildParts({ state, fanBill, totalCents, partLink }: Props) {
  const rows = CATEGORIES.flatMap(({ key, label }) => {
    const p = state.parts[key];
    const list: { label: string; part: PartDto }[] = p ? [{ label, part: p }] : [];
    if (key === 'stor') state.extra.forEach((d) => list.push({ label: 'Storage', part: d }));
    return list;
  });
  return (
    <table className="bp-parts">
      <tbody>
        {rows.map(({ label, part }, i) => {
          const fanPrice = part.category === 'fan' && fanBill ? fanBill.lines.find((l) => l.slug === part.slug) : null;
          const each = priceOf(part);
          const cents = fanPrice && each ? each.cents * fanPrice.packs : each?.cents;
          return (
            <tr key={`${part.slug}-${i}`}>
              <th scope="row">{label}</th>
              <td className="bp-img"><PartImage part={part} size={44} /></td>
              <td>
                <Link to={partLink(part)}>{brandInName(part) ? partName(part) : `${part.brand} ${partName(part)}`}</Link>
                {fanPrice && fanPrice.packs > 1 && <div className="hint small">{fanPrice.packs} boxes</div>}
              </td>
              <td className="num">{cents != null ? <>{each && !each.live ? '~' : ''}{dollars(cents)}{each?.retailer && <div className="hint small">{priceSource({ retailer: each.retailer })}</div>}</> : <span className="hint">No price</span>}</td>
            </tr>
          );
        })}
        {fanBill && fanBill.plain.fans > 0 && (
          <tr>
            <th scope="row">Other fans</th>
            <td className="bp-img" />
            <td>{fanBill.plain.fans} standard fan{fanBill.plain.fans > 1 ? 's' : ''}</td>
            <td className="num">~{dollars(fanBill.plain.cents)}</td>
          </tr>
        )}
      </tbody>
      <tfoot>
        <tr><th scope="row" colSpan={3}>Total</th><td className="num"><b>{dollars(totalCents)}</b></td></tr>
      </tfoot>
    </table>
  );
}
