/**
 * Pgrid's 90-day price history for each product it prices, saved in packages/shared/data/pgrid-history.csv.
 * Pgrid gives a summary, not every day: the lowest price in the last 30 and 90 days (with the day), the highest in
 * 90 days (with the day), the usual price, and today's lowest price.
 */
export interface PgridHistoryRow {
  /** Pgrid page, like "cpus/ryzen-7-9800x3d". */
  pgrid: string;
  /** Our parts that take their price from this Pgrid product. */
  parts: string[];
  /** Today's lowest price across Australian stores, in cents, or null if no store has it. */
  priceCents: number | null;
  stores: number;
  coupon: boolean;
  low30: PricePoint | null;
  low90: PricePoint | null;
  high90: PricePoint | null;
  usualCents: number | null;
  /** Days in the last 90 that Pgrid has a price for. */
  days: number;
  /** When the summary was read from Pgrid. */
  checked: string;
}

export interface PricePoint {
  cents: number;
  date: string;
}

export type PriceVerdict = 'lowest' | 'below' | 'usual' | 'above' | 'new';

export interface PgridTrend {
  /** Today's price against the usual price, in cents (negative is cheaper). */
  vsUsualCents: number | null;
  vsUsualPct: number | null;
  verdict: PriceVerdict;
  /** Lows or highs so far from the usual price that they are almost certainly listing mistakes, left out of the range. */
  suspect: PricePoint[];
  /** The range to draw: the lowest and highest believable prices, including today's. */
  rangeLow: number | null;
  rangeHigh: number | null;
  /** The dated prices Pgrid gives, oldest first, for the timeline chart. */
  points: (PricePoint & { label: string })[];
}

const cents = (s: string | undefined) => (s && s.trim() ? Math.round(Number(s) * 100) : null);

/** Read pgrid-history.csv. Values have no commas, so a plain split is enough. */
export function parsePgridHistory(text: string): PgridHistoryRow[] {
  const [head, ...lines] = text.trim().split(/\r?\n/);
  const cols = head!.split(',');
  return lines.filter((l) => l.trim()).map((line) => {
    const v = Object.fromEntries(line.split(',').map((x, i) => [cols[i], x])) as Record<string, string>;
    const point = (p: string, d: string) => {
      const c = cents(v[p]);
      return c != null && v[d] ? { cents: c, date: v[d]! } : null;
    };
    return {
      pgrid: v.pgrid!,
      parts: (v.parts ?? '').split(' ').filter(Boolean),
      priceCents: cents(v.price),
      stores: Number(v.stores) || 0,
      coupon: v.coupon === '1',
      low30: point('low30', 'low30_date'),
      low90: point('low90', 'low90_date'),
      high90: point('high90', 'high90_date'),
      usualCents: cents(v.usual90),
      days: Number(v.days) || 0,
      checked: v.checked ?? '',
    };
  });
}

/**
 * How today's price compares with Pgrid's last 90 days, and what to draw. `daily` is the site's own record of
 * Pgrid's price, one per day (saved by the daily refresh), drawn between Pgrid's dated lows and highs.
 */
/** A price under 40% or over 250% of the usual one is a listing mistake (Pgrid has recorded $6 for a 16TB drive). */
export function isOddPrice(cents: number, usualCents: number | null): boolean {
  return usualCents != null && (cents < usualCents * 0.4 || cents > usualCents * 2.5);
}

export function pgridTrend(r: PgridHistoryRow, daily: PricePoint[] = []): PgridTrend {
  const usual = r.usualCents;
  const odd = (p: PricePoint | null) => p != null && isOddPrice(p.cents, usual);
  const suspect: PricePoint[] = [];
  const keep = (p: PricePoint | null) => {
    if (!p) return null;
    if (odd(p)) {
      if (!suspect.some((s) => s.cents === p.cents && s.date === p.date)) suspect.push(p);
      return null;
    }
    return p;
  };
  const low30 = keep(r.low30);
  const low90 = keep(r.low90);
  const high90 = keep(r.high90);
  const today = r.priceCents;
  const days = daily.filter((p) => p.date !== r.checked && !odd(p));
  const values = [low30?.cents, low90?.cents, high90?.cents, usual, today, ...days.map((p) => p.cents)].filter((x): x is number => x != null);
  const rangeLow = values.length ? Math.min(...values) : null;
  const rangeHigh = values.length ? Math.max(...values) : null;

  let verdict: PriceVerdict = 'new';
  let vsUsualCents: number | null = null;
  let vsUsualPct: number | null = null;
  if (today != null && usual != null && r.days >= 7) {
    vsUsualCents = today - usual;
    vsUsualPct = Math.round((vsUsualCents / usual) * 100);
    const lowest = Math.min(...[low90?.cents, low30?.cents].filter((x): x is number => x != null), Infinity);
    if (today <= lowest) verdict = 'lowest';
    else if (vsUsualPct <= -2) verdict = 'below';
    else if (vsUsualPct >= 2) verdict = 'above';
    else verdict = 'usual';
  }

  const points: PgridTrend['points'] = [];
  const add = (p: PricePoint | null, label: string) => {
    if (!p) return;
    const same = points.find((x) => x.date === p.date && x.cents === p.cents);
    if (same) same.label += ` and ${label.toLowerCase()}`;
    else points.push({ ...p, label });
  };
  // Pgrid's own day for today can differ from the live price it gives; today's live price wins.
  const notToday = (p: PricePoint | null) => (p && p.date === r.checked && today != null ? null : p);
  add(notToday(low90), 'Lowest in 90 days');
  add(notToday(low30), 'Lowest in 30 days');
  add(notToday(high90), 'Highest in 90 days');
  if (today != null && r.checked) add({ cents: today, date: r.checked }, 'Today');
  for (const p of days) if (!points.some((x) => x.date === p.date)) points.push({ ...p, label: 'Daily price' });
  points.sort((a, b) => a.date.localeCompare(b.date));

  return { vsUsualCents, vsUsualPct, verdict, suspect, rangeLow, rangeHigh, points };
}
