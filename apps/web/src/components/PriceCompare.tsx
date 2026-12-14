import { amazonUrl, CATEGORIES, formatPrice, type Offer, type PartDto } from '@pcbuilder/shared';
import { useEffect, useState } from 'react';
import { api, type RetailerInfo } from '../api';
import { daysAgo, isPgrid, partName } from '../format';
import type { Parts } from '../store';
import { PartImage } from './PartImage';

type OfferMap = Record<string, Offer[] | 'error'>;

/** Where a part's shown price comes from. */
type Source = 'store' | 'pgrid' | 'sample' | 'none';

interface Line {
  key: string;
  label: string;
  part: PartDto;
  offers: Offer[];
  best: Offer | null;
  source: Source;
  cents: number | null;
  age: number | null;
}

const OLD_AFTER_DAYS = 3;
const stockText = (o: Offer) => (o.stock === 'out' ? 'Out of stock' : o.stock === 'in' ? 'In stock' : 'Stock not stated');
const ageText = (d: number) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`);
const storesIn = (note: string | null) => note?.match(/across (\d+) AU stores?/)?.[1];

function lineFor(key: string, label: string, part: PartDto, got: Offer[] | 'error' | undefined): Line {
  const offers = Array.isArray(got) ? got : [];
  const best = offers.find((o) => o.stock !== 'out') ?? offers[0] ?? null;
  if (best) {
    const newest = offers.reduce((m, o) => (o.checkedAt > m ? o.checkedAt : m), '');
    return { key, label, part, offers, best, source: isPgrid(best) ? 'pgrid' : 'store', cents: best.priceCents, age: daysAgo(newest) };
  }
  if (part.samplePriceCents != null) return { key, label, part, offers, best: null, source: 'sample', cents: part.samplePriceCents, age: null };
  return { key, label, part, offers, best: null, source: 'none', cents: null, age: null };
}

const SOURCE_TAG: Record<Source, string> = { store: 'Store price', pgrid: 'Lowest AU price', sample: 'Sample price', none: 'No price' };
function SourceTag({ source }: { source: Source }) {
  return <span className={`pc-tag ${source}`}>{SOURCE_TAG[source]}</span>;
}

/** The store (or Pgrid) behind a part's best price, with a link when there is one. */
function Where({ line }: { line: Line }) {
  const o = line.best;
  if (!o) return <span className="hint">{line.source === 'sample' ? 'No store prices yet' : 'No price yet'}</span>;
  if (isPgrid(o)) {
    const n = storesIn(o.note);
    const text = n ? `Cheapest of ${n} AU store${n === '1' ? '' : 's'}` : 'Cheapest AU store';
    return <>{text}, via {o.url ? <a href={o.url} target="_blank" rel="noopener noreferrer">Pgrid</a> : 'Pgrid'}</>;
  }
  return <>{o.url ? <a href={o.url} target="_blank" rel="noopener noreferrer sponsored">{o.retailer} ↗</a> : o.retailer}</>;
}

function Checked({ age }: { age: number | null }) {
  if (age == null) return <span className="hint">–</span>;
  return age > OLD_AFTER_DAYS ? <span className="pc-old" title="May be out of date">⚠ {ageText(age)}</span> : <span className="hint">{ageText(age)}</span>;
}

/** Extra words worth reading next to a Pgrid price, such as "this model may cost more" for graphics cards. */
const pgridCaveat = (o: Offer | null) => (o && isPgrid(o) && /may cost more/i.test(o.note ?? '') ? 'Cheapest card with this chip; this model may cost more' : null);

/** Every store's price for one part, cheapest first. */
function StoreList({ line }: { line: Line }) {
  return (
    <ul className="pc-stores">
      {line.offers.map((o) => (
        <li key={o.retailerSlug ?? o.retailer} className={o === line.best ? 'best' : o.stock === 'out' ? 'out' : ''}>
          <span className="st">{isPgrid(o) ? 'Lowest AU price (Pgrid)' : o.url ? <a href={o.url} target="_blank" rel="noopener noreferrer sponsored">{o.retailer}</a> : o.retailer}</span>
          <span className="pr">{formatPrice(o.priceCents)}</span>
          <span className="sub">
            <span className={o.stock === 'out' ? 'bad' : ''}>{stockText(o)}{o.stock === 'out' && o.note ? ` (${o.note})` : ''}</span>
            {' · '}{o.shippingCents != null ? `${formatPrice(o.shippingCents)} delivery` : 'delivery not stated'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One row per part with its best price on the right; a part's other stores fold out underneath. */
function PriceList({ lines }: { lines: Line[] }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <ul className="pc-list">
      {lines.map((l) => {
        const more = l.offers.length - 1;
        const caveat = pgridCaveat(l.best);
        return (
          <li key={l.key} className={`pc-row ${l.source}`}>
            <PartImage part={l.part} size={40} />
            <div className="pc-info">
              <div className="pc-cat">{l.label}</div>
              <div className="pc-name">{partName(l.part)}</div>
              <div className="pc-meta">
                <span><Where line={l} /></span>
                {l.best && <span className={l.best.stock === 'in' ? 'ok' : l.best.stock === 'out' ? 'bad' : ''}>{stockText(l.best)}</span>}
                {l.age != null && <span><Checked age={l.age} /></span>}
              </div>
              {l.source !== 'store' && amazonUrl(l.part) && <a className="pc-buy" href={amazonUrl(l.part)!} target="_blank" rel="noopener noreferrer sponsored">Check price on Amazon ↗</a>}
              {caveat && <div className="pc-note">{caveat}</div>}
              {more > 0 && (
                <button className="link pc-toggle" aria-expanded={!!open[l.key]} onClick={() => setOpen((s) => ({ ...s, [l.key]: !s[l.key] }))}>
                  {open[l.key] ? 'Hide stores' : `Compare ${more + 1} stores`}
                </button>
              )}
            </div>
            <div className="pc-price">
              <b>{l.cents == null ? '–' : l.source === 'sample' ? `~${formatPrice(l.cents)}` : formatPrice(l.cents)}</b>
              <SourceTag source={l.source} />
            </div>
            {open[l.key] && <div className="pc-more"><StoreList line={l} /></div>}
          </li>
        );
      })}
    </ul>
  );
}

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

  const lines = CATEGORIES.filter(({ key: k }) => parts[k]).map(({ key: k, label }) => lineFor(k, label, parts[k]!, offers[parts[k]!.slug]));
  const real = lines.filter((l) => l.source === 'store' || l.source === 'pgrid').length;
  const stale = lines.some((l) => l.age != null && l.age > OLD_AFTER_DAYS);
  const live = retailers.filter((r) => r.offerCount > 0 && !isPgrid({ retailer: r.name, retailerSlug: r.slug })).map((r) => r.name);

  return (
    <div className="card">
      <h2>Price comparison</h2>
      {lines.length === 0 ? (
        <div className="hint">Choose parts to compare prices from Australian retailers.</div>
      ) : (
        <>
          <p className="pc-sum">
            <b>{real} of {lines.length}</b> parts have real prices{lines.length - real > 0 && <>; the other {lines.length - real} use sample prices for now</>}.
            {stale && <> <span className="pc-old">Some prices are over {OLD_AFTER_DAYS} days old and may be out of date.</span></>}
          </p>
          <PriceList lines={lines} />
          <p className="hint pc-key">
            <SourceTag source="store" /> a named store's price. <SourceTag source="pgrid" /> the cheapest price at any Australian store in the last 24 hours. It comes from Pgrid, a price-tracking site that doesn't say which store, so search for the part at your usual store. <SourceTag source="sample" /> a rough guide until a store price comes in.
          </p>
        </>
      )}
      <div className="hint" style={{ marginTop: 6 }}>
        {live.length ? `Stores with prices so far: ${live.join(', ')}.` : 'No store has price data yet.'} Prices are in AUD and may have changed since they were checked; always confirm at the store.
      </div>
    </div>
  );
}
