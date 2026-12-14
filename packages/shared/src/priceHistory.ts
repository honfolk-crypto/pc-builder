/** One recorded price change for a part at one store (a row of the price_history table). */
export interface PriceHistoryPoint {
  retailerSlug: string;
  priceCents: number;
  stock: string;
  recordedAt: string;
}

export interface DailyPrice {
  /** Day as year-month-day (UTC). */
  date: string;
  /** Lowest price at any store that wasn't out of stock that day, or null if none had it. */
  lowestCents: number | null;
}

export interface PriceTrend {
  days: DailyPrice[];
  /** Lowest, highest and usual (median) daily lowest price over the period, and the day of each low and high. */
  low: { cents: number; date: string } | null;
  high: { cents: number; date: string } | null;
  usualCents: number | null;
  /** Days in the period that have a price. */
  daysWithPrice: number;
}

const DAY = 864e5;
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * Turn price changes into one lowest price per day, like Pgrid's price history. History only records a
 * change, so each store keeps its last price until the next change. Points before the period count as the
 * starting price; days before the first ever price are left out.
 */
export function dailyLowest(points: PriceHistoryPoint[], periodDays: number, now = Date.now()): PriceTrend {
  const sorted = [...points].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const today = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
  const start = today - (periodDays - 1) * DAY;
  const current = new Map<string, { cents: number; out: boolean }>();
  const days: DailyPrice[] = [];
  let i = 0;
  for (let d = start; d <= today; d += DAY) {
    const end = dayKey(d + DAY);
    // Every change up to the end of this day. The day shows the lowest in-stock price any store had during it.
    let dayLow: number | null = null;
    const consider = () => {
      for (const s of current.values()) if (!s.out && (dayLow == null || s.cents < dayLow)) dayLow = s.cents;
    };
    consider();
    while (i < sorted.length && sorted[i]!.recordedAt.slice(0, 10) < end) {
      const p = sorted[i++]!;
      current.set(p.retailerSlug, { cents: p.priceCents, out: p.stock === 'out' });
      if (p.recordedAt.slice(0, 10) === dayKey(d)) consider();
    }
    if (d === start) {
      // Changes before the period only set the starting price.
      dayLow = null;
      consider();
    }
    if (current.size) days.push({ date: dayKey(d), lowestCents: dayLow });
  }
  const priced = days.filter((d) => d.lowestCents != null) as { date: string; lowestCents: number }[];
  let low: PriceTrend['low'] = null;
  let high: PriceTrend['high'] = null;
  for (const d of priced) {
    if (!low || d.lowestCents < low.cents) low = { cents: d.lowestCents, date: d.date };
    if (!high || d.lowestCents > high.cents) high = { cents: d.lowestCents, date: d.date };
  }
  const values = priced.map((d) => d.lowestCents).sort((a, b) => a - b);
  const usualCents = values.length ? values[Math.floor((values.length - 1) / 2)]! : null;
  return { days, low, high, usualCents, daysWithPrice: priced.length };
}
