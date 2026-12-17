import { formatPrice, type Category, type PartDto } from '@pcbuilder/shared';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FanTags } from './components/FanTags';
import { PartDetails } from './components/PartDetails';
import { PartImage } from './components/PartImage';
import { SiteHeader } from './components/SiteHeader';
import { FACETS, SORTS, brandInName, compareBySpec, facetOrder, partName, priceOf, priceSource, priceText, sourceOf, specLine, type PricedSource } from './format';
import { getCategory } from './lib/catalog';
import { builderPath } from './lib/draft';
import { PRODUCT_CATS, productCatByPath, type ProductCat } from './lib/productCats';

const dollars = (cents: number) => formatPrice(Math.round(cents / 100) * 100).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

interface Summary { count: number; from: { cents: number; source: PricedSource } | null; pics: Pick<PartDto, 'category' | 'name' | 'image'>[] }

/** What a tile's "from" price is, so a sample price is never shown as a real one. */
const FROM_LABEL: Record<PricedSource, string> = { store: 'store price', pgrid: 'Pgrid lowest', sample: 'sample price' };

/** Count, lowest price and a few pictures for a category tile. */
function summarise(items: PartDto[]): Summary {
  // The cheapest priced part, with where its price comes from.
  let from: Summary['from'] = null;
  for (const p of items) {
    const cents = priceOf(p)?.cents;
    const source = sourceOf(p);
    if (cents == null || cents <= 0 || source === 'none') continue;
    if (!from || cents < from.cents) from = { cents, source };
  }
  // Show a spread of pictures (cheap to dear) rather than three of the same range.
  const withPic = items.filter((p) => p.image).sort((a, b) => (priceOf(a)?.cents ?? 0) - (priceOf(b)?.cents ?? 0));
  const pics = withPic.length <= 3 ? withPic : [0.15, 0.5, 0.85].map((f) => withPic[Math.floor(f * (withPic.length - 1))]!);
  return { count: items.length, from, pics };
}

/** /products: every category as a tile, with how many parts it has and the lowest price. */
export function Products() {
  const [sums, setSums] = useState<Partial<Record<Category, Summary>>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    for (const c of PRODUCT_CATS) {
      getCategory(c.key).then(
        (items) => live && setSums((s) => ({ ...s, [c.key]: summarise(items) })),
        (e) => live && setError(e instanceof Error ? e.message : 'Could not load the catalogue'),
      );
    }
    return () => { live = false; };
  }, []);

  const total = Object.values(sums).reduce((n, s) => n + (s?.count ?? 0), 0);
  const group = (g: ProductCat['group']) => PRODUCT_CATS.filter((c) => c.group === g);

  return (
    <>
      <SiteHeader />
      <main className="page products">
        <section className="gallery-head">
          <p className="hero-tag">PRODUCTS</p>
          <h2 className="hero-title">Browse <span className="glow">every part</span> we list.</h2>
          <p className="hero-sub">
            {total ? `${total.toLocaleString('en-AU')} parts` : 'Every part'} across {PRODUCT_CATS.length} categories, with specs and Australian prices. Pick a category to see the
            lot, then add any part straight to your build.
          </p>
        </section>
        {error && <div className="chk bad">{error}</div>}
        <h2 className="prod-group">Core components</h2>
        <div className="cat-grid">{group('core').map((c) => <CatTile key={c.key} c={c} s={sums[c.key]} />)}</div>
        <h2 className="prod-group">Fans, displays and software</h2>
        <div className="cat-grid">{group('more').map((c) => <CatTile key={c.key} c={c} s={sums[c.key]} />)}</div>
      </main>
    </>
  );
}

function CatTile({ c, s }: { c: ProductCat; s: Summary | undefined }) {
  return (
    <Link className="cat-tile" to={`/products/${c.path}`}>
      <div className="cat-pics" aria-hidden="true">
        {s && s.pics.length ? s.pics.map((p, i) => <PartImage key={i} part={p} size={i === 1 ? 84 : 64} />) : <PartImage part={{ category: c.key, name: c.label, image: null }} size={72} />}
      </div>
      <div className="cat-body">
        <b className="cat-name">{c.label}</b>
        <span className="hint small">{c.blurb}</span>
        <span className="cat-meta">
          {s ? <><span>{s.count} part{s.count === 1 ? '' : 's'}</span>{s.from != null && <span className="hint">from {s.from.source === 'sample' ? '~' : ''}{dollars(s.from.cents)} <span className={`pc-tag ${s.from.source}`}>{FROM_LABEL[s.from.source]}</span></span>}</> : <span className="hint">Loading…</span>}
        </span>
      </div>
    </Link>
  );
}

/** 'spec:N' sorts by SORTS[cat][N]. */
type Sort = 'price' | 'priceDesc' | 'name' | `spec:${number}`;
const PAGE = 60;

/** /products/:cat: every part in one category, with search, filters and sorting kept in the address. */
export function ProductCategory() {
  const { cat: path } = useParams();
  const c = productCatByPath(path);
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const [items, setItems] = useState<PartDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState(search.get('q') ?? '');
  const [shown, setShown] = useState(PAGE);
  const q = useDeferredValue(typed);

  useEffect(() => {
    if (!c) return;
    let live = true;
    setItems(null);
    setError(null);
    getCategory(c.key).then((r) => live && setItems(r), (e) => live && setError(e instanceof Error ? e.message : 'Could not load parts'));
    return () => { live = false; };
  }, [c?.key]);

  const set = (key: string, value: string) =>
    setSearch((s) => {
      const n = new URLSearchParams(s);
      if (value) n.set(key, value);
      else n.delete(key);
      return n;
    }, { replace: true });

  // Keep the search words in the address after a short pause, so the list can be linked to.
  useEffect(() => {
    if (typed === (search.get('q') ?? '')) return;
    const t = setTimeout(() => set('q', typed.trim()), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  const cat = c?.key ?? 'cpu';
  const brand = search.get('brand') ?? '';
  const anyPriced = useMemo(() => (items ?? []).some((p) => priceOf(p)), [items]);
  const sortParam = search.get('sort') as Sort | null;
  const sortBy: Sort = sortParam ?? (cat !== 'case' && anyPriced ? 'price' : 'name');
  const specSort = sortBy.startsWith('spec:') ? SORTS[cat][Number(sortBy.slice(5))] ?? null : null;

  const brands = useMemo(() => [...new Set((items ?? []).map((p) => p.brand))].sort(), [items]);
  const facets = useMemo(
    () =>
      FACETS[cat]
        .map((f) => ({ ...f, values: [...new Set((items ?? []).map(f.get).filter(Boolean) as string[])].sort(facetOrder) }))
        .filter((f) => f.values.length > 1),
    [items, cat],
  );
  const picked = (label: string) => search.get(`f.${label.toLowerCase()}`) ?? '';

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = (items ?? []).filter(
      (p) =>
        (!needle || needle.split(/\s+/).every((w) => `${p.name} ${p.brand} ${specLine(p)}`.toLowerCase().includes(w))) &&
        (!brand || p.brand === brand) &&
        FACETS[cat].every((f) => !picked(f.label) || f.get(p) === picked(f.label)),
    );
    const price = (p: PartDto, none: number) => priceOf(p)?.cents ?? none;
    return out.sort((a, b) =>
      specSort ? compareBySpec(specSort, a, b) : sortBy === 'name' ? `${a.brand}${a.name}`.localeCompare(`${b.brand}${b.name}`) : sortBy === 'priceDesc' ? price(b, 0) - price(a, 0) : price(a, 1e12) - price(b, 1e12),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, q, brand, search, sortBy, specSort, cat]);

  useEffect(() => setShown(PAGE), [q, brand, search, c?.key]);

  if (!c) {
    return (
      <>
        <SiteHeader />
        <main className="page">
          <div className="card empty">
            <b>We don't have that category.</b>
            <Link className="btn pri" to="/products">See all products</Link>
          </div>
        </main>
      </>
    );
  }

  const activeFilters = (brand ? 1 : 0) + facets.filter((f) => picked(f.label)).length + (q.trim() ? 1 : 0);
  const clear = () => { setTyped(''); setSearch(new URLSearchParams(sortParam ? { sort: sortParam } : {}), { replace: true }); };

  // A part page opens over the list as ?part=<slug>, the same as in the builder.
  const detail = /^[a-z0-9-]{1,120}$/.test(search.get('part') ?? '') ? search.get('part') : null;
  const openDetails = (p: PartDto) => setSearch((s) => { const n = new URLSearchParams(s); n.set('part', p.slug); return n; });
  const closeDetails = () => setSearch((s) => { const n = new URLSearchParams(s); n.delete('part'); return n; }, { replace: true });
  const addToBuild = (p: PartDto) => navigate(`${builderPath()}?add=${encodeURIComponent(p.slug)}`);

  return (
    <>
      <SiteHeader />
      <main className="page products">
        <nav className="crumbs hint" aria-label="Breadcrumb">
          <Link to="/products">Products</Link> <span aria-hidden="true">›</span> <span aria-current="page">{c.label}</span>
        </nav>
        <div className="cat-head">
          <div>
            <h2 className="prod-title">{c.label}</h2>
            <p className="hint">{c.blurb}. Prices are in AUD; a ~ means a typical price, not a live retailer price.</p>
          </div>
          <nav className="cat-switch" aria-label="Other categories">
            <select aria-label="Category" value={c.path} onChange={(e) => navigate(`/products/${e.target.value}`)}>
              {PRODUCT_CATS.map((x) => <option key={x.key} value={x.path}>{x.label}</option>)}
            </select>
          </nav>
        </div>
        <div className="prod-layout">
          <aside className="prod-filters card" aria-label="Filters">
            <div className="fld wide">
              <label htmlFor="pq">Search</label>
              <input id="pq" type="search" placeholder={`Search ${c.label.toLowerCase()}…`} value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
            <div className="fld">
              <label htmlFor="psort">Sort by</label>
              <select id="psort" value={sortBy} onChange={(e) => set('sort', e.target.value)}>
                <option value="name">Name</option>
                {anyPriced && <option value="price">Price: low to high</option>}
                {anyPriced && <option value="priceDesc">Price: high to low</option>}
                {SORTS[cat].map((s, i) => <option key={s.label} value={`spec:${i}`}>{s.label}</option>)}
              </select>
            </div>
            {brands.length > 1 && (
              <div className="fld">
                <label htmlFor="pbrand">Brand</label>
                <select id="pbrand" value={brand} onChange={(e) => set('brand', e.target.value)}>
                  <option value="">All brands</option>
                  {brands.map((b) => <option key={b}>{b}</option>)}
                </select>
              </div>
            )}
            {facets.map((f) => (
              <div className="fld" key={f.label}>
                <label htmlFor={`pf-${f.label}`}>{f.label}</label>
                <select id={`pf-${f.label}`} value={picked(f.label)} onChange={(e) => set(`f.${f.label.toLowerCase()}`, e.target.value)}>
                  <option value="">Any</option>
                  {f.values.map((v) => <option key={v}>{v}</option>)}
                </select>
              </div>
            ))}
            {activeFilters > 0 && <button className="link clear" onClick={clear}>Clear filters</button>}
          </aside>
          <section className="prod-list card" aria-label={`${c.label} list`}>
            {error ? (
              <div className="chk bad">{error}</div>
            ) : !items ? (
              <div className="hint" aria-busy="true">Loading…</div>
            ) : (
              <>
                <p className="hint count">{rows.length === items.length ? `${items.length} parts` : `${rows.length} of ${items.length} parts`}</p>
                <table className="plist prod-table">
                  <thead>
                    <tr><th className="im"><span className="sr-only">Picture</span></th><th>Part</th><th className="pr">Price</th><th className="ac"><span className="sr-only">Actions</span></th></tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, shown).map((p) => (
                      <tr key={p.slug}>
                        <td className="im"><button className="pic-btn" onClick={() => openDetails(p)} aria-label={`Details for ${p.name}`} title="See details"><PartImage part={p} size={56} /></button></td>
                        <td className="info">
                          <button className="name-btn" onClick={() => openDetails(p)} title="See picture, specs and prices">{partName(p)}</button> {!brandInName(p) && <span className="hint">{p.brand}</span>}
                          <FanTags part={p} />
                          <div className="hint">{specLine(p)}</div>
                        </td>
                        <td className="pr">
                          {priceText(p) || <span className="hint">No price yet</span>}
                          {p.best && <div className="hint">{priceSource(p.best)}</div>}
                        </td>
                        <td className="ac"><button className="pri" onClick={() => addToBuild(p)} title="Put this part in your build">Add to build</button></td>
                      </tr>
                    ))}
                    {rows.length === 0 && <tr><td colSpan={4} className="hint">No parts match. <button className="link" onClick={clear}>Clear the filters</button></td></tr>}
                  </tbody>
                </table>
                {rows.length > shown && (
                  <div style={{ textAlign: 'center', marginTop: 14 }}>
                    <button onClick={() => setShown((n) => n + PAGE)}>Show more ({rows.length - shown} left)</button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>
      {detail && <PartDetails key={detail} slug={detail} onPick={addToBuild} onClose={closeDetails} />}
    </>
  );
}

