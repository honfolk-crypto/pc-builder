import { formatPrice } from '@pcbuilder/shared';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, buildPhotoUrl, type GalleryItem, type GallerySort } from './api';
import { PartImage } from './components/PartImage';
import { SiteHeader } from './components/SiteHeader';

const SORTS: { id: GallerySort; label: string }[] = [
  { id: 'popular', label: 'Most liked' },
  { id: 'new', label: 'Newest' },
  { id: 'price-low', label: 'Price: low to high' },
  { id: 'price-high', label: 'Price: high to low' },
];

/** Price bands in dollars, as [min, max). */
const BANDS: { id: string; label: string; min?: number; max?: number }[] = [
  { id: '', label: 'Any price' },
  { id: 'u1500', label: 'Under $1,500', max: 1500 },
  { id: '1500-2500', label: '$1,500 to $2,500', min: 1500, max: 2500 },
  { id: '2500-4000', label: '$2,500 to $4,000', min: 2500, max: 4000 },
  { id: '4000', label: '$4,000 and up', min: 4000 },
];

const dollars = (cents: number) => formatPrice(Math.round(cents / 100) * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Shared builds, as cards with a cover picture, the headline parts and the price. Filters live in the address. */
export function Gallery() {
  const [search, setSearch] = useSearchParams();
  const sort = (SORTS.find((s) => s.id === search.get('sort'))?.id ?? 'popular') as GallerySort;
  const band = BANDS.find((b) => b.id === (search.get('price') ?? '')) ?? BANDS[0]!;
  const q = search.get('q') ?? '';
  const [typed, setTyped] = useState(q);
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);

  const set = (key: string, value: string) =>
    setSearch((s) => {
      const n = new URLSearchParams(s);
      if (value) n.set(key, value);
      else n.delete(key);
      return n;
    }, { replace: true });

  const filter = { sort, q: q || undefined, min: band.min != null ? band.min * 100 : undefined, max: band.max != null ? band.max * 100 - 1 : undefined };

  useEffect(() => {
    let live = true;
    setItems(null);
    setError(null);
    api.gallery(filter).then(
      (r) => live && (setItems(r.items), setTotal(r.total)),
      (e) => live && setError(e instanceof Error ? e.message : 'Could not load the gallery'),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, q, band.id]);

  // Search as you type, after a short pause.
  useEffect(() => {
    if (typed === q) return;
    const t = setTimeout(() => set('q', typed.trim()), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  const loadMore = async () => {
    if (!items) return;
    setMore(true);
    try {
      const r = await api.gallery({ ...filter, offset: items.length });
      setItems([...items, ...r.items]);
      setTotal(r.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load more builds');
    } finally {
      setMore(false);
    }
  };

  return (
    <>
      <SiteHeader />
      <main className="page gallery">
        <section className="gallery-head">
          <p className="hero-tag">BUILD GALLERY</p>
          <h2 className="hero-title">Builds by <span className="glow">real people</span>, ready to copy.</h2>
          <p className="hero-sub">Browse PCs other people have planned, see what they cost today in Australia, and open any of them in the builder to make it your own.</p>
        </section>
        <div className="gallery-bar card">
          <input type="search" aria-label="Search builds" placeholder="Search builds or parts, like 9800X3D or white" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <select aria-label="Sort by" value={sort} onChange={(e) => set('sort', e.target.value === 'popular' ? '' : e.target.value)}>
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <div className="row bands" role="group" aria-label="Price">
            {BANDS.map((b) => (
              <button key={b.id} className={b.id === band.id ? 'on' : ''} aria-pressed={b.id === band.id} onClick={() => set('price', b.id)}>{b.label}</button>
            ))}
          </div>
        </div>
        {error && <div className="chk bad">{error}</div>}
        {!items && !error ? (
          <div className="gallery-grid" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className="gcard skeleton" />)}</div>
        ) : items && items.length === 0 ? (
          <div className="card empty">
            <b>{q || band.id ? 'No shared builds match that.' : 'No builds have been shared yet.'}</b>
            <p className="hint">Save a build while logged in, then choose <i>Share in the gallery</i> from the build menu to put it here.</p>
            <Link className="btn pri" to="/">Start a build</Link>
          </div>
        ) : items ? (
          <>
            <p className="hint count">{total} build{total === 1 ? '' : 's'}</p>
            <div className="gallery-grid">
              {items.map((b) => <BuildCard key={b.slug} b={b} />)}
            </div>
            {items.length < total && (
              <div style={{ textAlign: 'center', marginTop: 18 }}>
                <button onClick={loadMore} disabled={more}>{more ? 'Loading…' : 'Show more builds'}</button>
              </div>
            )}
          </>
        ) : null}
      </main>
    </>
  );
}

function BuildCard({ b }: { b: GalleryItem }) {
  const h = b.highlights;
  return (
    <Link className="gcard" to={`/builds/${b.slug}`}>
      <div className="gcover">
        {b.share.hasPhoto ? (
          <img src={buildPhotoUrl(b.slug, b.updatedAt)} alt={`Cover picture of ${b.name}`} loading="lazy" />
        ) : h.case ? (
          <PartImage part={{ category: 'case', name: h.case.name, image: h.case.image }} size={150} />
        ) : null}
        {b.share.priceCents != null && <span className="gprice">{dollars(b.share.priceCents)}</span>}
      </div>
      <div className="gbody">
        <b className="gname">{b.name}</b>
        <span className="hint small">by {b.share.author || 'Anonymous builder'} · {b.partCount} parts</span>
        <ul className="gparts">
          {h.cpu && <li><span>CPU</span>{h.cpu.name}</li>}
          {h.gpu && <li><span>GPU</span>{h.gpu.name}</li>}
          {h.case && <li><span>Case</span>{h.case.name}</li>}
        </ul>
        <div className="gstats hint small">
          <span title="Likes">♥ {b.share.likes}</span>
          <span title="Views">👁 {b.share.views}</span>
          {b.share.publishedAt && <span>{new Date(b.share.publishedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</span>}
        </div>
      </div>
    </Link>
  );
}
