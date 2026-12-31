import { addDays, daysBetween, sum, today } from './util';

export type WEntry = [string, number];
/** The weigh-ins, oldest first, up to a day where one is given: one dated after today (the phone's date was wrong) is not the latest. */
export const wEntries = (w: Record<string, number>, to = '9999'): WEntry[] =>
  Object.entries(w)
    .filter((e) => Number.isFinite(e[1]) && e[0] <= to)
    .sort((a, b) => a[0].localeCompare(b[0]));

export function avg7(es: WEntry[], date: string): number | null {
  const lo = addDays(date, -6);
  const v = es.filter((e) => e[0] >= lo && e[0] <= date).map((e) => e[1]);
  return v.length ? sum(v, (x) => x) / v.length : null;
}

/** Least-squares slope over the last 4 weeks, in kg per week. Needs 5+ weigh-ins over 10+ days, or one a week: 4 over 20+ days. */
export function weeklyRate(es: WEntry[]): number | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  const span = es.filter((e) => e[0] >= addDays(last, -27));
  if (span.length < 4 || daysBetween(span[0][0], last) < (span.length < 5 ? 20 : 10)) return null;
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

/** The lightest and the heaviest weight the app takes: the same for a weigh-in, the start weight and the goal. */
export const MIN_KG = 30,
  MAX_KG = 300;
/** Why a weight cannot be taken, or ''. */
export const kgIssue = (kg: number | null, what = 'a weight') => (kg == null || kg < MIN_KG || kg > MAX_KG ? `Enter ${what} between ${MIN_KG} and ${MAX_KG} kg` : '');
/** What every box for a weight tells the browser. */
export const KG_BOX = `type="number" inputmode="decimal" step="any" min="${MIN_KG}" max="${MAX_KG}"`;

export type GoalDate = { kind: 'wait' } | { kind: 'old' } | { kind: 'flat' } | { kind: 'far' } | { kind: 'reached' } | { kind: 'date'; date: string };
/** Furthest date worth promising. */
const MAX_GOAL_DAYS = 730;
/** Weigh-ins older than this no longer say where the weight is heading. */
const OLD_DAYS = 14;

/**
 * When the 7-day average reaches the goal at the last 4 weeks' rate, seen from `now`. `wait` until there are enough
 * weigh-ins for a rate, `old` when they stopped over two weeks ago or the date has passed, `flat` when the weight is
 * not going down, `far` when it is, but the date is over two years away.
 */
export function goalDate(es: WEntry[], goalKg: number, now: string): GoalDate {
  if (!es.length) return { kind: 'wait' };
  const last = es[es.length - 1][0],
    cur = avg7(es, last)!;
  if (atGoal(cur, goalKg)) return { kind: 'reached' };
  const rate = weeklyRate(es);
  if (rate == null) return { kind: 'wait' };
  if (daysBetween(last, now) > OLD_DAYS) return { kind: 'old' };
  if (rate >= -0.05) return { kind: 'flat' };
  const days = Math.ceil((cur - goalKg) / (-rate / 7));
  if (days > MAX_GOAL_DAYS) return { kind: 'far' };
  const date = addDays(last, days);
  return date < now ? { kind: 'old' } : { kind: 'date', date };
}

/** The 7-day averages of now and of 3 weeks ago when less than 0.2 kg was lost between them. Exactly 0.2 is a loss (80 less 79.8 comes out a hair under it). */
export function stalled(es: WEntry[]): { from: number; to: number } | null {
  if (!es.length) return null;
  const last = es[es.length - 1][0];
  if (es[0][0] > addDays(last, -21)) return null;
  const to = avg7(es, last);
  const from = avg7(es, addDays(last, -21));
  if (to == null || from == null) return null;
  return from - to < 0.2 - 1e-9 ? { from, to } : null;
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
  /** For a bar that stands for a week: on how many of its days something was logged. */
  n?: number;
}

/**
 * The last `n` days ending `end`, oldest first. For weight, `a` is the 7-day average wherever there is a weigh-in in
 * the 7 days up to that day, as far as the last weigh-in: after it the average would only drift as old days drop out.
 * For calories and protein, days with nothing eaten are null rather than zero; for steps and water, days with none
 * are null too.
 */
export function trendSeries(m: Metric, n: number, end: string, weights: Record<string, number>, eaten: (d: string) => DayVals): TrendPt[] {
  const es = m === 'w' ? wEntries(weights, end) : [],
    last = es.length ? es[es.length - 1][0] : '';
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(end, i - n + 1);
    if (m === 'w') return { d, v: Number.isFinite(weights[d]) ? weights[d] : null, a: d <= last ? avg7(es, d) : null };
    const t = eaten(d);
    if (m === 's') return { d, v: t.steps != null && t.steps > 0 ? t.steps : null, a: null };
    if (m === 'h') return { d, v: t.water != null && t.water > 0 ? t.water : null, a: null };
    const v = m === 'k' ? t.kcal : t.protein;
    return { d, v: t.kcal > 0 ? v : null, a: null };
  });
}

/**
 * Past three months a bar stands for a week, or there would be a hundred too thin to see: the average of its days with
 * something logged, without today, which is still being lived. `d` is the first day of the week.
 */
export function weeksOf(pts: TrendPt[], todayIso: string = today()): TrendPt[] {
  return Array.from({ length: Math.floor(pts.length / 7) }, (_, w) => {
    const week = pts.slice(w * 7, w * 7 + 7),
      has = week.filter((p) => p.v != null && p.d !== todayIso);
    return { d: week[0].d, v: has.length ? sum(has, (p) => p.v!) / has.length : null, a: null, n: has.length };
  });
}

/** The best day of protein, steps or water, as its index, or -1: the latest if two tie, never one of nothing. Calories have none: the day with the most eaten is no win. */
export function peakOf(m: Metric, pts: TrendPt[]): number {
  if (m === 'k' || m === 'w') return -1;
  const idx = pts.map((p, i) => (p.v ? i : -1)).filter((i) => i >= 0);
  return idx.length < 2 ? -1 : idx.reduce((best, i) => (pts[i].v! >= pts[best].v! ? i : best));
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
 * Headline for a series: weight gives the latest average, the change over the range and the days both are from; the
 * rest give the average of logged days, leaving out `todayIso` because that day is still being lived.
 */
export function trendSummary(m: Metric, pts: TrendPt[], todayIso: string = today()): { now: number | null; change: number | null; days: number; from?: string; to?: string } {
  if (m === 'w') {
    const withAvg = pts.filter((p) => p.a != null),
      av = withAvg.map((p) => p.a!);
    return { now: av.length ? av[av.length - 1] : null, change: av.length > 1 ? av[av.length - 1] - av[0] : null, days: pts.filter((p) => p.v != null).length, from: withAvg[0]?.d, to: withAvg[withAvg.length - 1]?.d };
  }
  const vals = pts.filter((p) => p.v != null && p.d !== todayIso).map((p) => p.v!);
  return { now: vals.length ? sum(vals, (x) => x) / vals.length : null, change: null, days: vals.length };
}
