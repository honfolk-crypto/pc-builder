import { formatPrice, type Category, type PgridTrend, type PriceVerdict } from '@pcbuilder/shared';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type PriceHistoryItem } from './api';
import { PartImage } from './components/PartImage';
import { SiteHeader } from './components/SiteHeader';
import { partName } from './format';
import { productCatByKey } from './lib/productCats';

/** Pgrid's own groups, by the first part of its address. */
const KINDS = [
  { id: '', label: 'All parts' },
  { id: 'cpus', label: 'CPUs' },
  { id: 'gpus', label: 'Graphics cards' },
  { id: 'rams', label: 'Memory' },
  { id: 'ssds', label: 'SSDs' },
  { id: 'hdds', label: 'Hard drives' },
];

const SORTS = [
  { id: 'drop', label: 'Biggest drop from usual' },
  { id: 'rise', label: 'Biggest rise from usual' },
  { id: 'price-low', label: 'Price: low to high' },
  { id: 'price-high', label: 'Price: high to low' },
  { id: 'name', label: 'Name' },
];

const VERDICT: Record<PriceVerdict, { label: string; cls: string }> = {
  lowest: { label: 'Lowest in 90 days', cls: 'good' },
  below: { label: 'Below usual', cls: 'good' },
  usual: { label: 'Usual price', cls: '' },
  above: { label: 'Above usual', cls: 'warn' },
  new: { label: 'Not enough history', cls: '' },
};

const money = (c: number) => formatPrice(Math.round(c)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const day = (d: string, year = false) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** "geforce-rtx-5070-ti" → "GeForce RTX 5070 Ti", for graphics chips that many of our cards share. */
function chipName(path: string) {
  const words: Record<string, string> = { geforce: 'GeForce', rtx: 'RTX', radeon: 'Radeon', rx: 'RX', xt: 'XT', ti: 'Ti', arc: 'Intel Arc', gb: 'GB' };
  return path.split('/')[1]!.replace(/-(\d+)-gb$/, '-$1gb').split('-')
    .map((w) => words[w] ?? (/^\d+gb$/.test(w) ? w.toUpperCase() : w.toUpperCase())).join(' ');
}

const itemName = (i: PriceHistoryItem) => (!i.parts.length || (i.parts.length > 1 && i.pgrid.startsWith('gpus/')) ? chipName(i.pgrid) : partName(i.parts[0]!));
const KIND_CATEGORY: Record<string, Category> = { cpus: 'cpu', gpus: 'gpu', rams: 'ram', ssds: 'stor', hdds: 'stor' };

/** A Pgrid-style "where is today's price" bar: the 90-day range, the usual price as a tick and today as a dot. */
function RangeBar({ t, today, usual }: { t: PgridTrend; today: number | null; usual: number | null }) {
  if (t.rangeLow == null || t.rangeHigh == null) return <span className="hint small">No history yet</span>;
  const span = t.rangeHigh - t.rangeLow || 1;
  const at = (c: number) => `${4 + ((c - t.rangeLow!) / span) * 92}%`;
  return (
    <div className="ph-range" role="img" aria-label={`90-day range ${money(t.rangeLow)} to ${money(t.rangeHigh)}${today != null ? `, today ${money(today)}` : ''}`}>
      <div className="ph-track" />
      {usual != null && <div className="ph-usual" style={{ left: at(usual) }} title={`Usual ${money(usual)}`} />}
      {today != null && <div className={`ph-today ${t.verdict}`} style={{ left: at(today) }} title={`Today ${money(today)}`} />}
      <span className="ph-end lo">{money(t.rangeLow)}</span>
      <span className="ph-end hi">{money(t.rangeHigh)}</span>
    </div>
  );
}

/** Pgrid's dated prices on a 90-day timeline, with the usual price as a dashed line. */
function Timeline({ item }: { item: PriceHistoryItem }) {
  const { trend: t, usualCents: usual, checked } = item;
  if (!t.points.length || t.rangeLow == null || t.rangeHigh == null) return null;
  const W = 640, H = 170, L = 56, R = 16, T = 14, B = 26;
  const end = Date.parse(`${checked}T00:00:00Z`);
  const start = end - 89 * 864e5;
  const pad = Math.max((t.rangeHigh - t.rangeLow) * 0.15, 500);
  const lo = t.rangeLow - pad, hi = t.rangeHigh + pad;
  const x = (d: string) => L + ((Date.parse(`${d}T00:00:00Z`) - start) / (end - start)) * (W - L - R);
  const y = (c: number) => T + (1 - (c - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 30, 60, 89].map((n) => new Date(start + n * 864e5).toISOString().slice(0, 10));
  const yTicks = [t.rangeLow, t.rangeHigh];
  return (
    <svg className="ph-timeline" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pgrid's dated prices over the last 90 days">
      {yTicks.map((v) => (
        <g key={v}>
          <line className="phist-grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
          <text className="phist-axis" x={L - 8} y={y(v)} dy="0.32em" textAnchor="end">{money(v)}</text>
        </g>
      ))}
      {ticks.map((d, i) => <text key={d} className="phist-axis" x={x(d)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>{day(d)}</text>)}
      {usual != null && (
        <g>
          <line className="ph-usual-line" x1={L} x2={W - R} y1={y(usual)} y2={y(usual)} />
          <text className="phist-axis" x={L + 6} y={y(usual) - 5}>usual {money(usual)}</text>
        </g>
      )}
      {t.points.length > 1 && (
        <>
          <path className="ph-area" d={`M${x(t.points[0]!.date)},${H - B} ${t.points.map((p) => `L${x(p.date)},${y(p.cents)}`).join(' ')} L${x(t.points[t.points.length - 1]!.date)},${H - B}Z`} />
          <polyline className="ph-line" points={t.points.map((p) => `${x(p.date)},${y(p.cents)}`).join(' ')} />
        </>
      )}
      {t.points.map((p, i) => {
        // Put the label on the side away from the line: below a dip, above a peak.
        const near = [t.points[i - 1], t.points[i + 1]].filter((n) => n != null);
        const below = near.length ? near.reduce((a, n) => a + n.cents, 0) / near.length > p.cents : p.cents === t.rangeLow;
        // The site's own daily record: a small dot with no price label, so a full 90 days stays readable.
        if (p.label === 'Daily price') {
          return <circle key={p.date + p.cents} className="ph-dot daily" cx={x(p.date)} cy={y(p.cents)} r={2}><title>{`${p.label}: ${money(p.cents)} on ${day(p.date, true)}`}</title></circle>;
        }
        // Two labelled dots with the same price close together would print the price twice on top of each other.
        const repeat = t.points.some((n, k) => k > i && n.label !== 'Daily price' && n.cents === p.cents && x(n.date) - x(p.date) < 70);
        return (
        <g key={p.date + p.cents}>
          <circle className={`ph-dot ${p.label === 'Today' ? 'today' : ''}`} cx={x(p.date)} cy={y(p.cents)} r={6}><title>{`${p.label}: ${money(p.cents)} on ${day(p.date, true)}`}</title></circle>
          {!repeat && <text className="ph-dot-label" x={Math.min(W - R - 4, Math.max(L + 4, x(p.date)))} y={y(p.cents) + (below ? 20 : -11)} textAnchor="middle">{money(p.cents)}</text>}
        </g>
        );
      })}
    </svg>
  );
}

function Detail({ item }: { item: PriceHistoryItem }) {
  const t = item.trend;
  const ok = (p: { cents: number; date: string } | null) => (p && !t.suspect.some((x) => x.cents === p.cents && x.date === p.date) ? p : null);
  const low = ok(item.low90), high = ok(item.high90);
  return (
    <div className="ph-detail">
      <div className="phist-stats">
        <div><span className="hint">Today</span><b>{item.priceCents != null ? money(item.priceCents) : 'No price'}</b><span className="hint small">{item.stores} store{item.stores === 1 ? '' : 's'}{item.coupon ? ', with a coupon' : ''}</span></div>
        <div><span className="hint">Usual (90 days)</span><b>{item.usualCents != null ? money(item.usualCents) : '–'}</b><span className="hint small">{item.days} days recorded</span></div>
        <div><span className="hint">Lowest (90 days)</span><b>{low ? money(low.cents) : '–'}</b><span className="hint small">{low ? day(low.date) : ''}</span></div>
        <div><span className="hint">Highest (90 days)</span><b>{high ? money(high.cents) : '–'}</b><span className="hint small">{high ? day(high.date) : ''}</span></div>
      </div>
      <h4>Pgrid's 90 days</h4>
      <Timeline item={item} />
      <p className="hint small">
        {t.points.some((p) => p.label === 'Daily price')
          ? 'The line is the lowest price at any Australian store each day, from Pgrid, updated every day. The labelled dots are the lowest and highest in 90 days and today.'
          : "Pgrid shares the lowest and highest prices with their dates, the usual price and today's price. The line joins those known prices; the daily prices fill in after the next daily update."}
        {t.suspect.length > 0 && ` Left out as a listing mistake: ${t.suspect.map((s) => `${money(s.cents)} on ${day(s.date)}`).join(', ')}.`}
        {' '}Each part's page also keeps its own day-by-day graph from the prices this site records.
        {' '}<a href={item.pgridUrl} target="_blank" rel="noopener noreferrer">Compare stores on Pgrid ↗</a>
      </p>
      {item.parts.length > 0 && (
        <>
          <h4>{item.parts.length > 1 ? `${item.parts.length} parts on this site use this price` : 'On this site'}</h4>
          <ul className="ph-parts">
            {item.parts.map((p) => (
              <li key={p.slug}><Link to={`/products/${productCatByKey(p.category).path}?part=${p.slug}`}>{partName(p)}</Link></li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Every part Pgrid prices, with where today's price sits in its last 90 days. */
export function PriceHistoryPage() {
  const [search, setSearch] = useSearchParams();
  const kind = KINDS.find((k) => k.id === (search.get('type') ?? ''))?.id ?? '';
  const sort = SORTS.find((s) => s.id === search.get('sort'))?.id ?? 'drop';
  const deals = search.get('deals') === '1';
  const open = search.get('open');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ checked: string | null; items: PriceHistoryItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.priceHistoryAll().then(setData, (e) => setError(e instanceof Error ? e.message : 'Could not load price history'));
  }, []);

  const set = (key: string, value: string) =>
    setSearch((s) => {
      const n = new URLSearchParams(s);
      if (value) n.set(key, value);
      else n.delete(key);
      return n;
    }, { replace: true });

  const items = useMemo(() => {
    if (!data) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = data.items.filter((i) => (!kind || i.pgrid.startsWith(kind + '/'))
      && (!deals || i.trend.verdict === 'lowest' || i.trend.verdict === 'below')
      && words.every((w) => (itemName(i) + ' ' + i.parts.map((p) => p.brand + ' ' + p.name).join(' ')).toLowerCase().includes(w)));
    const pct = (i: PriceHistoryItem) => i.trend.vsUsualPct ?? 0;
    const price = (i: PriceHistoryItem) => i.priceCents ?? Infinity;
    const by: Record<string, (a: PriceHistoryItem, b: PriceHistoryItem) => number> = {
      drop: (a, b) => pct(a) - pct(b),
      rise: (a, b) => pct(b) - pct(a),
      'price-low': (a, b) => price(a) - price(b),
      'price-high': (a, b) => (b.priceCents ?? -1) - (a.priceCents ?? -1),
      name: (a, b) => itemName(a).localeCompare(itemName(b)),
    };
    return [...list].sort((a, b) => by[sort]!(a, b) || itemName(a).localeCompare(itemName(b)));
  }, [data, kind, sort, deals, q]);

  const counts = useMemo(() => {
    const all = data?.items ?? [];
    return {
      lowest: all.filter((i) => i.trend.verdict === 'lowest').length,
      below: all.filter((i) => i.trend.verdict === 'below').length,
      above: all.filter((i) => i.trend.verdict === 'above').length,
    };
  }, [data]);

  return (
    <>
      <SiteHeader />
      <main className="page gallery phpage">
        <section className="gallery-head">
          <p className="hero-tag">PRICE HISTORY</p>
          <h2 className="hero-title">Is now a good time to <span className="glow">buy</span>?</h2>
          <p className="hero-sub">
            The lowest Australian price for {data ? data.items.length : 'each'} parts over the last 90 days, from <a href="https://pgrid.app/au" target="_blank" rel="noopener noreferrer">Pgrid</a>.
            {data?.checked && <> Checked {day(data.checked, true)}, updated daily.</>} Open any part to see its graph.
          </p>
        </section>

        {data && (
          <div className="ph-tiles">
            <button className={`ph-tile ${deals ? 'on' : ''}`} onClick={() => set('deals', deals ? '' : '1')} aria-pressed={deals}>
              <b>{counts.lowest}</b><span>at their lowest in 90 days</span>
            </button>
            <button className={`ph-tile ${deals ? 'on' : ''}`} onClick={() => set('deals', deals ? '' : '1')} aria-pressed={deals}>
              <b>{counts.below}</b><span>below their usual price</span>
            </button>
            <div className="ph-tile"><b>{counts.above}</b><span>above their usual price</span></div>
          </div>
        )}

        <div className="gallery-bar card">
          <input type="search" aria-label="Search parts" placeholder="Search, like 9800X3D, RTX 5070 or 990 Pro" value={q} onChange={(e) => setQ(e.target.value)} />
          <select aria-label="Sort by" value={sort} onChange={(e) => set('sort', e.target.value === 'drop' ? '' : e.target.value)}>
            {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <label className="ph-check"><input type="checkbox" checked={deals} onChange={(e) => set('deals', e.target.checked ? '1' : '')} /> Only cheaper than usual</label>
          <div className="row bands" role="group" aria-label="Kind of part">
            {KINDS.map((k) => <button key={k.id} className={k.id === kind ? 'on' : ''} aria-pressed={k.id === kind} onClick={() => set('type', k.id)}>{k.label}</button>)}
          </div>
        </div>

        {error && <div className="chk bad">{error}</div>}
        {!data && !error && <div className="hint">Loading…</div>}
        {data && (
          <>
            <p className="hint count">{items.length} part{items.length === 1 ? '' : 's'}</p>
            <div className="card ph-list">
              <div className="ph-row ph-headrow hint small" aria-hidden="true">
                <span /><span>Part</span><span>Today</span><span>vs usual</span><span>90-day range</span><span />
              </div>
              {items.map((i) => {
                const isOpen = open === i.pgrid;
                const v = VERDICT[i.trend.verdict];
                return (
                  <div key={i.pgrid} className={`ph-item ${isOpen ? 'open' : ''}`}>
                    <button className="ph-row" aria-expanded={isOpen} onClick={() => set('open', isOpen ? '' : i.pgrid)}>
                      <PartImage part={i.parts[0] ?? { category: KIND_CATEGORY[i.pgrid.split('/')[0]!] ?? 'gpu', name: itemName(i), image: null }} size={44} />
                      <span className="ph-name">
                        <b>{itemName(i)}</b>
                        <span className="hint small">{!i.parts.length ? 'cheapest of any card' : i.parts.length > 1 && i.pgrid.startsWith('gpus/') ? `cheapest of any card, ${i.parts.length} on this site` : i.parts[0]!.brand}{i.priceCents != null && i.stores === 1 && ' · only 1 store has it'}</span>
                      </span>
                      <span className="ph-price">{i.priceCents != null ? money(i.priceCents) : '–'}</span>
                      <span className="ph-delta">
                        {i.trend.vsUsualCents != null && i.trend.vsUsualCents !== 0 ? (
                          <span className={i.trend.vsUsualCents < 0 ? 'down' : 'up'}>{i.trend.vsUsualCents < 0 ? '▼' : '▲'} {Math.abs(i.trend.vsUsualPct!)}%</span>
                        ) : null}
                        <span className={`ph-badge ${v.cls}`}>{v.label}</span>
                      </span>
                      <RangeBar t={i.trend} today={i.priceCents} usual={i.usualCents} />
                      <span className="ph-chev" aria-hidden="true">{isOpen ? '▴' : '▾'}</span>
                    </button>
                    {isOpen && <Detail item={i} />}
                  </div>
                );
              })}
              {!items.length && <div className="hint" style={{ padding: 16 }}>No parts match.</div>}
            </div>
          </>
        )}
      </main>
    </>
  );
}
