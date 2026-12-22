import { addDays, daysBetween, fmt, sum, today } from './util';

export type WEntry = [string, number];
export const wEntries = (w: Record<string, number>): WEntry[] =>
  Object.entries(w)
    .filter((e) => Number.isFinite(e[1]))
    .sort((a, b) => a[0].localeCompare(b[0]));

export function avg7(es: WEntry[], date: string): number | null {
  const lo = addDays(date, -6);
  const v = es.filter((e) => e[0] >= lo && e[0] <= date).map((e) => e[1]);
  return v.length ? sum(v, (x) => x) / v.length : null;
}

/** Least-squares slope over the last 4 weeks, in kg per week. Needs 5+ weigh-ins over 10+ days. */
export function weeklyRate(es: WEntry[]): number | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  const span = es.filter((e) => e[0] >= addDays(last, -27));
  if (span.length < 5 || daysBetween(span[0][0], last) < 10) return null;
  const xs = span.map((e) => daysBetween(span[0][0], e[0]));
  const ys = span.map((e) => e[1]);
  const mx = sum(xs, (x) => x) / xs.length;
  const my = sum(ys, (y) => y) / ys.length;
  const den = sum(xs, (x) => (x - mx) ** 2);
  if (!den) return null;
  return (sum(xs.map((x, i) => (x - mx) * (ys[i] - my)), (v) => v) / den) * 7;
}

/** At the goal or under it, going by the weight as it is shown. */
export const atGoal = (kg: number, goalKg: number) => +kg.toFixed(1) <= goalKg;

export type GoalDate = { kind: 'wait' } | { kind: 'flat' } | { kind: 'reached' } | { kind: 'date'; date: string };
/** Furthest date worth promising; slower than this reads as not moving. */
const MAX_GOAL_DAYS = 730;

/**
 * When the 7-day average reaches the goal at the last 4 weeks' rate. `wait` until there are enough weigh-ins for a
 * rate, `flat` when the weight is not going down (or so slowly the date is over two years away).
 */
export function goalDate(es: WEntry[], goalKg: number): GoalDate {
  if (!es.length) return { kind: 'wait' };
  const last = es[es.length - 1][0],
    cur = avg7(es, last)!;
  if (atGoal(cur, goalKg)) return { kind: 'reached' };
  const rate = weeklyRate(es);
  if (rate == null) return { kind: 'wait' };
  if (rate >= -0.05) return { kind: 'flat' };
  const days = Math.ceil((cur - goalKg) / (-rate / 7));
  return days > MAX_GOAL_DAYS ? { kind: 'flat' } : { kind: 'date', date: addDays(last, days) };
}

/** True when the 7-day average moved less than 0.2 kg over the last 3 weeks. */
export function stalled(es: WEntry[]): { from: number; to: number } | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  if (es[0][0] > addDays(last, -21)) return null;
  const to = avg7(es, last);
  const from = avg7(es, addDays(last, -21));
  if (to == null || from == null) return null;
  return to > from - 0.2 ? { from, to } : null;
}


// ---------- Trends chart ----------
/** Weight, calories, protein, steps or water (h for hydration). */
export type Metric = 'w' | 'k' | 'p' | 's' | 'h';
/** What the chart needs from a day besides weight. Steps are null when no count was typed or read. */
export interface DayVals {
  kcal: number;
  protein: number;
  steps?: number | null;
  water?: number;
}
/** One day on the Trends chart: the day's value (weigh-in, kcal or protein; null when nothing was logged) and, for weight, the 7-day average. */
export interface TrendPt {
  d: string;
  v: number | null;
  a: number | null;
}

/**
 * The last `n` days ending `end`, oldest first. For weight, `a` is the 7-day average wherever there is a weigh-in in
 * the 7 days up to that day. For calories and protein, days with nothing eaten are null rather than zero; for steps
 * and water, days with none are null too.
 */
export function trendSeries(m: Metric, n: number, end: string, weights: Record<string, number>, eaten: (d: string) => DayVals): TrendPt[] {
  const es = m === 'w' ? wEntries(weights) : [];
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(end, i - n + 1);
    if (m === 'w') return { d, v: Number.isFinite(weights[d]) ? weights[d] : null, a: avg7(es, d) };
    const t = eaten(d);
    if (m === 's') return { d, v: t.steps != null && t.steps > 0 ? t.steps : null, a: null };
    if (m === 'h') return { d, v: t.water != null && t.water > 0 ? t.water : null, a: null };
    const v = m === 'k' ? t.kcal : t.protein;
    return { d, v: t.kcal > 0 ? v : null, a: null };
  });
}

/**
 * The one day worth ringing on the chart, as its index, or -1 (after Framer's PeakChart, with "peak" meaning the day
 * that is a win). Weight: the lowest 7-day average, once it is below where the range began, so a ring never marks a
 * start that was never beaten. Protein, steps and water: the best day, the latest if two tie. Calories: none, since
 * the day with the most eaten is no win.
 */
export function peakOf(m: Metric, pts: TrendPt[]): number {
  if (m === 'k') return -1;
  const key = (p: TrendPt) => (m === 'w' ? p.a : p.v);
  const idx = pts.map((p, i) => (key(p) != null ? i : -1)).filter((i) => i >= 0);
  if (idx.length < (m === 'w' ? 3 : 2)) return -1;
  let best = idx[0];
  for (const i of idx) {
    const v = key(pts[i])!,
      b = key(pts[best])!;
    if (m === 'w' ? v <= b : v >= b) best = i;
  }
  if (m === 'w' && (best === idx[0] || key(pts[best])! > key(pts[idx[0]])! - 0.05)) return -1;
  return best;
}

/**
 * A smooth line through the points, as an SVG path, that never bends past them: between two days it rises or falls
 * only as the days do (monotone cubic, Fritsch and Carlson), so the curve never shows a weight nobody weighed.
 */
export function smoothPath(p: number[][]): string {
  const f = (v: number) => v.toFixed(1);
  const n = p.length;
  if (!n) return '';
  if (n < 3) return `M${f(p[0][0])},${f(p[0][1])}` + p.slice(1).map((q) => `L${f(q[0])},${f(q[1])}`).join('');
  const dx: number[] = [],
    sl: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = p[i + 1][0] - p[i][0] || 1e-6;
    sl[i] = (p[i + 1][1] - p[i][1]) / dx[i];
  }
  const t: number[] = [sl[0]];
  for (let i = 1; i < n - 1; i++) t[i] = sl[i - 1] * sl[i] <= 0 ? 0 : (sl[i - 1] + sl[i]) / 2;
  t[n - 1] = sl[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (sl[i] === 0) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / sl[i],
      b = t[i + 1] / sl[i],
      h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * sl[i];
      t[i + 1] = k * b * sl[i];
    }
  }
  let d = `M${f(p[0][0])},${f(p[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${f(p[i][0] + h)},${f(p[i][1] + t[i] * h)} ${f(p[i + 1][0] - h)},${f(p[i + 1][1] - t[i + 1] * h)} ${f(p[i + 1][0])},${f(p[i + 1][1])}`;
  }
  return d;
}

/**
 * Headline for a series: weight gives the latest average and the change over the range; the rest give the average of
 * logged days, leaving out `todayIso` because that day is still being lived.
 */
export function trendSummary(m: Metric, pts: TrendPt[], todayIso: string = today()): { now: number | null; change: number | null; days: number; from?: string } {
  if (m === 'w') {
    const withAvg = pts.filter((p) => p.a != null),
      av = withAvg.map((p) => p.a!);
    return { now: av.length ? av[av.length - 1] : null, change: av.length > 1 ? av[av.length - 1] - av[0] : null, days: pts.filter((p) => p.v != null).length, from: withAvg[0]?.d };
  }
  const vals = pts.filter((p) => p.v != null && p.d !== todayIso).map((p) => p.v!);
  return { now: vals.length ? sum(vals, (x) => x) / vals.length : null, change: null, days: vals.length };
}

/** An axis label that fits the narrow left margin: 0.5 steps keep a decimal, 10,000 and up become 10k. */
export function axisNum(v: number, step: number, hi: number) {
  if (step < 1) return v.toFixed(1);
  if (hi < 10000) return fmt(v);
  return v === 0 ? '0' : `${Number((v / 1000).toFixed(1))}k`;
}

/** A round axis step at least `raw`: 0.1, 0.2, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100 and so on. Under 1 there is no 0.25, so labels need one decimal at most. */
export function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-6)));
  const ms = p < 1 ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  return ms.map((m) => m * p).find((x) => x >= raw - 1e-9)!;
}

/** Width of the chart's left margin: room for the longest axis label at 11 px and text scale `ts`, never under 30. */
export function axisLeft(labels: string[], ts: number) {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.max(30, Math.ceil(longest * 6.4 * ts) + 8);
}
