import { formatPrice, type PriceTrend } from '@pcbuilder/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';

const PERIODS = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
] as const;

const H = 180;
const PAD = { top: 12, right: 12, bottom: 24, left: 52 };
const dateLabel = (d: string, withYear = false) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** Round price steps for the y axis grid: $1, $2, $5, $10, $20, $50 ... in cents. */
function niceStep(range: number) {
  const raw = Math.max(range / 3, 100);
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
}

/** The lowest Australian price of a part each day, as a line chart, like Pgrid's price history. */
export function PriceHistory({ slug }: { slug: string }) {
  const [days, setDays] = useState<number>(90);
  const [trend, setTrend] = useState<PriceTrend | null>(null);
  const [error, setError] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(600);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    setError(false);
    api.priceHistory(slug, days).then((r) => alive && setTrend(r.trend), () => alive && setError(true));
    return () => { alive = false; };
  }, [slug, days]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [trend]);

  const chart = useMemo(() => {
    if (!trend || !trend.low || !trend.high) return null;
    const pts = trend.days;
    const step = niceStep(trend.high.cents - trend.low.cents);
    const yMin = Math.max(0, Math.floor(trend.low.cents / step) * step - (trend.high.cents === trend.low.cents ? step : 0));
    const yMax = Math.ceil(trend.high.cents / step) * step + (trend.high.cents === trend.low.cents ? step : 0);
    const plotW = width - PAD.left - PAD.right;
    const n = Math.max(pts.length - 1, 1);
    const x = (i: number) => PAD.left + (pts.length === 1 ? plotW / 2 : (i / n) * plotW);
    const y = (c: number) => PAD.top + (1 - (c - yMin) / (yMax - yMin || 1)) * (H - PAD.top - PAD.bottom);
    // Step line: a price holds until the next day's price. Days with no store in stock break the line.
    let line = '';
    let prev: number | null = null;
    pts.forEach((p, i) => {
      if (p.lowestCents == null) { prev = null; return; }
      line += prev == null ? `M${x(i)},${y(p.lowestCents)}` : `H${x(i)}V${y(p.lowestCents)}`;
      prev = p.lowestCents;
    });
    const last = [...pts].reverse().find((p) => p.lowestCents != null);
    if (pts.length === 1 && last) line += `M${x(0) - 4},${y(last.lowestCents!)}h8`;
    const grid: number[] = [];
    for (let v = yMin; v <= yMax; v += step) grid.push(v);
    const ticks = pts.length < 2 ? [0] : [0, Math.round(n / 3), Math.round((2 * n) / 3), n];
    return { pts, x, y, line, grid, ticks, plotW };
  }, [trend, width]);

  const today = trend?.days.at(-1)?.lowestCents ?? null;
  const vsUsual = today != null && trend?.usualCents ? today - trend.usualCents : null;
  const hp = chart && hover != null ? chart.pts[hover] : null;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!chart) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    const i = Math.round(((px - PAD.left) / chart.plotW) * Math.max(chart.pts.length - 1, 1));
    setHover(Math.min(chart.pts.length - 1, Math.max(0, i)));
  };

  return (
    <section className="phist">
      <div className="phist-head">
        <h3>Price history</h3>
        <div className="seg" role="group" aria-label="Price history period">
          {PERIODS.map((p) => (
            <button key={p.days} className={days === p.days ? 'on' : ''} onClick={() => setDays(p.days)}>{p.label}</button>
          ))}
        </div>
      </div>
      {error ? (
        <div className="hint">Could not load the price history.</div>
      ) : !trend ? (
        <div className="hint">Loading…</div>
      ) : !chart ? (
        <div className="hint">No price history for this part yet. It starts with the first store price we record.</div>
      ) : (
        <>
          <div className="phist-stats">
            <div><span className="hint">Lowest</span><b>{formatPrice(trend.low!.cents)}</b><span className="hint small">{dateLabel(trend.low!.date)}</span></div>
            <div><span className="hint">Highest</span><b>{formatPrice(trend.high!.cents)}</b><span className="hint small">{dateLabel(trend.high!.date)}</span></div>
            <div><span className="hint">Usual</span><b>{formatPrice(trend.usualCents!)}</b><span className="hint small">middle price</span></div>
            {vsUsual != null && (
              <div className={vsUsual < 0 ? 'good' : ''}>
                <span className="hint">Today</span><b>{formatPrice(today!)}</b>
                <span className="hint small">{vsUsual < 0 ? `▼ ${formatPrice(-vsUsual)} below usual` : vsUsual > 0 ? `▲ ${formatPrice(vsUsual)} above usual` : 'the usual price'}</span>
              </div>
            )}
          </div>
          <div ref={boxRef} className="phist-chart">
            <svg width="100%" height={H} viewBox={`0 0 ${width} ${H}`} role="img"
              aria-label={`Lowest price each day over the last ${days} days, from ${formatPrice(trend.low!.cents)} to ${formatPrice(trend.high!.cents)}`}
              onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
              {chart.grid.map((v) => (
                <g key={v}>
                  <line className="phist-grid" x1={PAD.left} x2={width - PAD.right} y1={chart.y(v)} y2={chart.y(v)} />
                  <text className="phist-axis" x={PAD.left - 8} y={chart.y(v)} dy="0.32em" textAnchor="end">{formatPrice(v)}</text>
                </g>
              ))}
              {chart.ticks.map((i, k) => chart.pts[i] && (
                <text key={k} className="phist-axis" x={chart.x(i)} y={H - 6}
                  textAnchor={chart.ticks.length === 1 ? 'middle' : k === 0 ? 'start' : k === chart.ticks.length - 1 ? 'end' : 'middle'}>
                  {dateLabel(chart.pts[i]!.date)}
                </text>
              ))}
              <path className="phist-line" d={chart.line} />
              {hp && (
                <g>
                  <line className="phist-cross" x1={chart.x(hover!)} x2={chart.x(hover!)} y1={PAD.top} y2={H - PAD.bottom} />
                  {hp.lowestCents != null && <circle className="phist-dot" cx={chart.x(hover!)} cy={chart.y(hp.lowestCents)} r={5} />}
                </g>
              )}
            </svg>
            {hp && (
              <div className="phist-tip" style={{ left: Math.min(width - 60, Math.max(60, chart.x(hover!))) }}>
                <span className="hint small">{dateLabel(hp.date, true)}</span>
                <b>{hp.lowestCents != null ? formatPrice(hp.lowestCents) : 'Out of stock'}</b>
              </div>
            )}
          </div>
          <div className="hint small">
            Lowest in-stock price across Australian stores each day, including Pgrid's daily lowest price.
            {trend.daysWithPrice < days && ` We have ${trend.daysWithPrice} day${trend.daysWithPrice === 1 ? '' : 's'} of prices so far; the line grows each time prices are checked.`}
          </div>
          <details className="phist-table">
            <summary className="hint small">Show as a table</summary>
            <div className="tw"><table className="zt">
              <thead><tr><th>Date</th><th>Lowest price</th></tr></thead>
              <tbody>
                {trend.days.filter((d, i, a) => i === 0 || d.lowestCents !== a[i - 1]!.lowestCents).reverse().map((d) => (
                  <tr key={d.date}><td>{dateLabel(d.date, true)}</td><td className="pr">{d.lowestCents != null ? formatPrice(d.lowestCents) : 'Out of stock'}</td></tr>
                ))}
              </tbody>
            </table></div>
          </details>
        </>
      )}
    </section>
  );
}
