import { PriceHistory } from './PriceHistory';
import { amazonUrl, CATEGORIES, checkCompat, formatPrice, type CaseSpecs, type GpuMountKind, type Offer, type Part, type PartDto } from '@pcbuilder/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { COMPARE, brandInName, daysAgo, isPgrid, partName, specLine } from '../format';
import { CAD_MODELS, IN_3D, hasCadModel } from '../lib/cadList';
import { hasPumpLook } from '../lib/pumpLookList';
import { gpuLookFor } from '../lib/gpuLookList';
import { useDialog } from '../lib/useDialog';
import { toResolved, type Parts } from '../store';
import { CaseFanPositions } from './CaseFanPositions';
import { FanTags } from './FanTags';
import { PartImage } from './PartImage';
import { PartReviews, Stars, useReviews } from './PartReviews';

interface Props {
  slug: string;
  /** The build it is being looked at from, to say whether it fits. */
  build?: { parts: Parts; extra: PartDto[]; radPos: string | null; gpuMount: GpuMountKind | null };
  onPick?: (p: PartDto) => void;
  onClose: () => void;
}

/** Where a part's picture came from, for the credit line under it. */
export function pictureCredit(part: Pick<Part, 'image' | 'brand'>): string | null {
  if (!part.image) return null;
  if (part.image.startsWith('/parts/icecat/')) return `Picture: ${part.brand}, via Open Icecat`;
  if (part.image.startsWith('/parts/maker/')) return `Picture: ${part.brand}'s website`;
  return null;
}

interface CommonsCredit { file: string; author: string; licence: string; page: string; shows: string }
let commonsCredits: Promise<Record<string, CommonsCredit>> | null = null;
/** Credits for free-licence photos from Wikimedia Commons, loaded once when a part page needs one. */
function useCommonsCredit(image: string | null | undefined): CommonsCredit | null {
  const [credit, setCredit] = useState<CommonsCredit | null>(null);
  const name = image?.startsWith('/parts/commons/') ? image.slice('/parts/commons/'.length) : null;
  useEffect(() => {
    if (!name) return setCredit(null);
    commonsCredits ??= fetch('/parts/commons/credits.json').then((r) => (r.ok ? r.json() : {}), () => ({}));
    let alive = true;
    commonsCredits.then((c) => alive && setCredit(c[name] ?? null));
    return () => { alive = false; };
  }, [name]);
  return credit;
}

const https = (u: string | null | undefined) => (u && /^https:\/\//.test(u) ? u : null);

/** Everything about one part: picture, full specs, whether it fits the build, 3D model and prices. */
export function PartDetails({ slug, build, onPick, onClose }: Props) {
  const [data, setData] = useState<{ part: PartDto; offers: Offer[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  useDialog(boxRef, onClose);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    api.part(slug).then(
      (r) => {
        if (!alive) return;
        const inStock = r.offers.filter((o) => o.stock !== 'out');
        const low = inStock[0] ?? null;
        const best = low ? { retailer: low.retailer, retailerSlug: low.retailerSlug ?? '', priceCents: low.priceCents, url: low.url, checkedAt: low.checkedAt } : null;
        setData({ part: { ...r.part, best, offerCount: r.offers.length }, offers: r.offers });
      },
      (e) => alive && setError(e instanceof Error ? e.message : 'Could not load this part'),
    );
    return () => { alive = false; };
  }, [slug]);

  const part = data?.part ?? null;
  const label = part ? CATEGORIES.find((c) => c.key === part.category)?.label ?? part.category : '';

  const fit = useMemo(() => {
    if (!part || !build) return null;
    const others = CATEGORIES.some(({ key }) => key !== part.category && build.parts[key]);
    if (!others) return { others: false, problems: [] as string[] };
    const resolved = toResolved({ ...build.parts, [part.category]: part }, build.radPos, build.extra, build.gpuMount);
    const problems = checkCompat(resolved).filter((x) => x.categories.includes(part.category)).map((x) => x.message);
    return { others: true, problems };
  }, [part, build]);

  const specs = part ? COMPARE[part.category].map((r) => ({ label: r.label, value: r.get(part) })).filter((r) => r.value != null && r.value !== '' && r.value !== '-') : [];
  const notes = part ? ((part.specs as { notes?: string[] }).notes ?? []) : [];
  /** A case's own spec fields, for its fan positions and spec source. */
  const cs = part?.category === 'case' ? (part.specs as unknown as CaseSpecs) : null;
  const credit = part ? pictureCredit(part) : null;
  const commons = useCommonsCredit(part?.image);
  const maker = https(part?.makerUrl);
  const offers = data?.offers ?? [];
  const lowest = offers.find((o) => o.stock !== 'out');
  const newest = offers.reduce((m, o) => (o.checkedAt > m ? o.checkedAt : m), '');
  const [reviews, setReviews] = useReviews(slug);

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={boxRef} className="box sheet pdet" role="dialog" aria-modal="true" aria-label={part ? `${part.brand} ${part.name}` : 'Part details'}>
        <div className="mh">
          <h2 style={{ margin: 0 }}>{part ? <>{partName(part)} {!brandInName(part) && <span className="hint">{part.brand}</span>}</> : 'Part details'}</h2>
          <button className="ghost icon" onClick={onClose} aria-label="Close" title="Close (Esc)"><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg></button>
        </div>
        {error ? (
          <div className="chk bad">{error}</div>
        ) : !part ? (
          <div className="hint">Loading…</div>
        ) : (
          <div className="pdet-body">
            <div className="pdet-top">
              <figure className="pdet-pic">
                <PartImage part={part} size={260} />
                <figcaption className="hint">
                  {commons ? (
                    <>Photo of a {commons.shows}, from the same family. By {commons.author || 'unknown'}, <a href={https(commons.page) ?? undefined} target="_blank" rel="noopener noreferrer">{commons.licence}</a>, via Wikimedia Commons, background removed</>
                  ) : (credit ?? 'No picture yet')}
                </figcaption>
              </figure>
              <div className="pdet-sum">
                <div className="hint">{label}{part.type ? ` · ${part.type}` : ''}</div>
                <FanTags part={part} />
                <p className="pdet-line">{specLine(part)}</p>
                {reviews && reviews.count > 0 && (
                  <a className="pdet-rating" href="#pdet-reviews" onClick={(e) => { e.preventDefault(); document.getElementById('pdet-reviews')?.scrollIntoView({ behavior: 'smooth' }); }}>
                    <Stars value={reviews.average!} /> <b>{reviews.average!.toFixed(1)}</b> <span className="hint">({reviews.count} review{reviews.count === 1 ? '' : 's'})</span>
                  </a>
                )}
                <div className="pdet-price">
                  {lowest ? (
                    <><b>{formatPrice(lowest.priceCents)}</b> <span className="hint">{isPgrid(lowest) ? 'lowest price at Australian stores, from Pgrid' : `lowest at ${lowest.retailer}`}</span></>
                  ) : part.samplePriceCents ? (
                    <><b>{formatPrice(part.samplePriceCents)}</b> <span className="hint">sample price, no store prices yet</span></>
                  ) : (
                    <span className="hint">No price yet</span>
                  )}
                </div>
                <div className="row">
                  {onPick && (build?.parts[part.category]?.slug === part.slug ? <button className="on" onClick={onClose}>✓ In your build</button> : <button className="pri" onClick={() => onPick(part)}>{build?.parts[part.category] ? 'Swap into build' : 'Add to build'}</button>)}
                  {lowest && https(lowest.url) && !isPgrid(lowest) && <a className="btn" href={lowest.url!} target="_blank" rel="noopener noreferrer sponsored">Buy at {lowest.retailer} ↗</a>}
                  {amazonUrl(part) && <a className="btn" href={amazonUrl(part)!} target="_blank" rel="noopener noreferrer sponsored">Check price on Amazon ↗</a>}
                  {maker && <a className="btn" href={maker} target="_blank" rel="noopener noreferrer">View product ↗</a>}
                </div>
                {part.mpn && <div className="hint">Maker part number: {part.mpn.split(',').map((s) => s.trim()).join(', ')}</div>}
              </div>
            </div>

            {part.category === 'case' && part.status && (
              <div className="chk bad">
                {part.status === 'rejected'
                  ? 'This case was added from photos and did not pass review, so its figures may be wrong.'
                  : 'Added from photos and not checked yet. The figures may be estimates, so confirm them with the maker before buying.'}
              </div>
            )}

            <section className="pdet-prices">
              <h3>Compare prices</h3>
              {offers.length ? (
                <>
                  <div className="tw"><table className="zt">
                    <thead><tr><th>Retailer</th><th>Price (AUD)</th><th>Stock</th><th>Delivery</th></tr></thead>
                    <tbody>
                      {offers.map((o) => (
                        <tr key={o.retailerSlug ?? o.retailer}>
                          <td>{isPgrid(o) ? <>Lowest AU price <span className="hint small">(from {https(o.url) ? <a href={o.url!} target="_blank" rel="noopener noreferrer">Pgrid</a> : 'Pgrid'}, not a store)</span></> : https(o.url) ? <a href={o.url!} target="_blank" rel="noopener noreferrer sponsored">{o.retailer}</a> : o.retailer}</td>
                          <td className="pr">{o === lowest ? <b style={{ color: 'var(--ok)' }}>{formatPrice(o.priceCents)} · lowest</b> : formatPrice(o.priceCents)}</td>
                          <td>{o.stock === 'out' ? 'Out of stock' : o.stock === 'in' ? 'In stock' : 'Not stated'}</td>
                          <td>{o.shippingCents != null ? formatPrice(o.shippingCents) : 'not stated'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                  {newest && <div className="hint">Last checked {new Date(newest).toLocaleDateString('en-AU')} ({daysAgo(newest)} days ago). Always confirm at the retailer.</div>}
                </>
              ) : (
                <div className="hint">No Australian store prices for this part yet.</div>
              )}
            </section>

            <PriceHistory slug={part.slug} />

            {build && fit && (
              <section>
                <h3>Fit with your build</h3>
                {!fit.others ? (
                  <div className="hint">Choose some other parts and this will check that it fits with them.</div>
                ) : fit.problems.length ? (
                  fit.problems.map((m) => <div key={m} className="chk bad">{m}</div>)
                ) : (
                  <div className="chk ok">Fits with the parts you've chosen</div>
                )}
              </section>
            )}

            {specs.length > 0 && (
              <section>
                <h3>Specs</h3>
                <div className="tw"><table className="zt pdet-specs">
                  <tbody>{specs.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{String(r.value)}</td></tr>)}</tbody>
                </table></div>
              </section>
            )}

            {cs && cs.zones?.length > 0 && (
              <section>
                <h3>Fan and radiator positions</h3>
                <CaseFanPositions specs={cs} />
              </section>
            )}

            {notes.length > 0 && (
              <section>
                <h3>Good to know</h3>
                <ul className="pdet-notes">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
              </section>
            )}

            {cs?.src?.[0] && (
              <div className="hint">
                Specs from: {https(cs.src[1]) ? <a href={cs.src[1]} target="_blank" rel="noopener noreferrer">{cs.src[0]}</a> : cs.src[0]}. Check them against the maker's current page before buying.
              </div>
            )}

            <section id="pdet-reviews">
              <h3>Reviews</h3>
              <PartReviews slug={part.slug} reviews={reviews} onChange={setReviews} />
            </section>

            <section>
              <h3>In the 3D view</h3>
              {!IN_3D.has(part.category) ? (
                <div className="hint">Not shown in the 3D view.</div>
              ) : hasCadModel(part.slug) ? (
                <div><span className="tag model">3D model</span> Shown with the maker's own detailed model ({CAD_MODELS[part.slug]!.name}).</div>
              ) : hasPumpLook(part.slug) ? (
                <div>
                  <span className="tag model">3D look</span> The pump head is drawn in its own look: block, screen and lighting from the maker's specs and photos
                  {(part.specs as { pump?: { est?: 1 } }).pump?.est ? ' (the maker doesn\'t publish the pump size, so it is estimated from photos)' : ''}.
                </div>
              ) : part.category === 'gpu' && gpuLookFor(part) ? (
                <div><span className="tag model">3D look</span> Drawn at its real size in its line's own look: shroud trim, fans, lights, backplate cut-out and power plugs, from reviews and the maker's specs.</div>
              ) : (
                <div><span className="tag nomodel">No model</span> {part.category === 'case' ? 'Drawn to scale from its measurements, without the maker\'s detailed model.' : 'Drawn from simple shapes at its real size. No detailed model yet.'}</div>
              )}
            </section>

          </div>
        )}
      </div>
    </div>
  );
}
