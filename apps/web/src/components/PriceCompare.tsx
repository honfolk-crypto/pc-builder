import { CATEGORIES, formatPrice, type Offer } from '@pcbuilder/shared';
import { useEffect, useState } from 'react';
import { api, type RetailerInfo } from '../api';
import { daysAgo } from '../format';
import type { Parts } from '../store';

type OfferMap = Record<string, Offer[] | 'error'>;

export function PriceCompare({ parts }: { parts: Parts }) {
  const [offers, setOffers] = useState<OfferMap>({});
  const [retailers, setRetailers] = useState<RetailerInfo[]>([]);
  const slugs = CATEGORIES.map(({ key }) => parts[key]?.slug).filter(Boolean) as string[];
  const key = slugs.join(',');

  useEffect(() => {
    api.retailers().then((r) => setRetailers(r.retailers), () => {});
  }, []);
  useEffect(() => {
    let alive = true;
    for (const slug of slugs) {
      api.part(slug).then(
        (r) => alive && setOffers((o) => ({ ...o, [slug]: r.offers })),
        () => alive && setOffers((o) => ({ ...o, [slug]: 'error' })),
      );
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const chosen = CATEGORIES.filter(({ key: k }) => parts[k]);
  const withData = chosen.filter(({ key: k }) => {
    const o = offers[parts[k]!.slug];
    return Array.isArray(o) && o.length > 0;
  });
  const without = chosen.filter(({ key: k }) => !parts[k]!.best && !(Array.isArray(offers[parts[k]!.slug]) && (offers[parts[k]!.slug] as Offer[]).length));
  const live = retailers.filter((r) => r.offerCount > 0).map((r) => r.name);

  return (
    <div className="card">
      <h2>Price comparison</h2>
      {withData.length === 0 && <div className="hint">{chosen.length ? 'No retailer prices loaded for your selected parts yet, so the total uses sample prices.' : 'Choose parts to compare prices from Australian retailers.'}</div>}
      {withData.map(({ key: k, label }) => {
        const p = parts[k]!;
        const list = offers[p.slug] as Offer[];
        const lowest = list.find((o) => o.stock !== 'out');
        const newest = list.reduce((m, o) => (o.checkedAt > m ? o.checkedAt : m), '');
        const age = daysAgo(newest);
        return (
          <div key={k}>
            <h2 style={{ marginTop: 12 }}>{label}: {p.name}</h2>
            <div className="tw" tabIndex={0} role="region" aria-label={`${label} prices`}><table className="zt">
              <thead><tr><th>Retailer</th><th>Price (AUD)</th><th>Stock</th><th>Delivery</th></tr></thead>
              <tbody>
                {list.map((o) => (
                  <tr key={o.retailerSlug ?? o.retailer}>
                    <td>{o.url ? <a href={o.url} target="_blank" rel="noopener noreferrer">{o.retailer}</a> : o.retailer}</td>
                    <td className="pr">{o === lowest ? <b style={{ color: 'var(--ok)' }}>{formatPrice(o.priceCents)} · lowest</b> : formatPrice(o.priceCents)}</td>
                    <td>{o.stock === 'out' ? 'Out of stock' : o.stock === 'in' ? 'In stock' : 'Not stated'}{o.note ? ` · ${o.note}` : ''}</td>
                    <td>{o.shippingCents != null ? formatPrice(o.shippingCents) : 'not stated'}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div className="hint">
              Last checked {new Date(newest).toLocaleDateString('en-AU')} ({age} day{age === 1 ? '' : 's'} ago)
              {age > 3 && <> · <span className="chk bad inline">may be out of date</span></>}
            </div>
          </div>
        );
      })}
      {without.length > 0 && withData.length > 0 && <div className="hint" style={{ marginTop: 10 }}>No retailer prices yet for: {without.map((o) => o.label).join(', ')}. These use sample prices.</div>}
      <div className="hint" style={{ marginTop: 6 }}>
        {live.length ? `Retailers with prices so far: ${live.join(', ')}.` : 'No retailer has price data yet.'} Prices are in AUD and may have changed since they were checked; always confirm at the retailer.
      </div>
    </div>
  );
}
