import { emptyState } from '../illustrations';
import { rollDigits } from '../motion';
import { S, act, sheetClosers, arm, closeSheet, disarm, drawSheet, drawTab, forms, go, isArmed, openSheet, partOf, render, renderSheet, save, sheetView, showMore, toast, view } from '../app';
import { avg7, dayTotals, deleteSession, firstDay, inProgress, isGymSession, reopenSession, sessionName, sessions, updateActivity, wEntries, weeklyRate } from '../logic';
import { EDIT_DAYS_BACK } from '../entryedit';
import { pickedDay } from '../foodlog';
import { MAX_LIFTS, moveOf, type Session } from '../state';
import { exOf, planOf, sessionSummary, timedIn, tookMinutes } from '../session';
import { stepGoal, stepsShown } from '../steps';
import { waterGoal, waterOf } from '../water';
import { KG_BOX, atGoal, axisLeft, axisNum, datesFit, goalDate, kgIssue, niceStep, peakOf, smoothPath, trendSeries, trendSummary, weeksOf, type Metric, type TrendPt, type WEntry } from '../trend';
import { haptic } from '../native';
import { val } from '../nutrients';
import { $, DAYS, addDays, dayLabel, dayWord, daysBetween, dowOf, esc, fmt, nice, num, onDay, parseDate, signedKg, today } from '../util';
import { LIB, MAIN_LIFTS, e1rm, isTimed, liftScore } from '../data/workouts';
import { checkIn, checkinCard } from './checkin';
import { mealsCard, trained30, weekdayCard } from './patterns';
import { sparkRow } from './sparkrow';
import { rangeSeg, seg, statBlock, statGrid } from './statblock';
import { tapeCard } from './tape';
import { numEms } from './todaybits';
import { showDay } from './today';
import { setsLine } from './train';
import { switchRow } from './remind';
import { openWeight } from './weight';
import { openSteps } from './steps';
import { refuse } from '../feedback';

// Progress in four parts, each with one question: Overview (is it working?), Body (is my weight moving?), Food (how do I
// eat?) and Activity (what did I do?). See docs/superpowers/specs/2026-12-25-progress-design.md.
const PARTS = [['over', 'Overview'], ['body', 'Body'], ['food', 'Food'], ['activity', 'Activity']] as const;
export type ProgressPart = (typeof PARTS)[number][0];
let part: ProgressPart = 'over';
/** The part a chart stands in. */
const PART_OF: Record<Metric, ProgressPart> = { w: 'body', k: 'food', p: 'food', h: 'food', s: 'activity' };
/** What the chart of the food part shows. The other two have one chart each. */
let foodMetric: Metric = 'k';
/** Puts a part on show, with its own chart. */
export function showPart(p: ProgressPart) {
  part = p;
  metric = p === 'body' ? 'w' : p === 'activity' ? 's' : foodMetric;
  sel = -1;
}
export const partOnShow = () => part;
/** Opens Progress at a part, from another screen. */
export function openProgress(p: ProgressPart) {
  showPart(p);
  go('progress');
  render(true);
}

/** "0.4 kg", and "0.07 kg" for less than a tenth, never "0.0 kg". */
const kgWords = (x: number) => `${x.toFixed(x < 0.1 ? 2 : 1)}&nbsp;kg`;

/** The pace of the last 4 weeks and when it reaches the goal, as a sentence. Before there is a pace, what it waits for. */
export function paceWords(es: WEntry[], goalKg: number, t = today()): string {
  const last = es[es.length - 1][0],
    rate = weeklyRate(es),
    g = goalDate(es, goalKg, t),
    goal = `${goalKg}&nbsp;kg`;
  if (g.kind === 'reached') return 'You’re at your goal weight.';
  if (g.kind === 'wait' || rate == null)
    return daysBetween(es[0][0], last) < 14 ? 'Weigh in each morning. Weight goes up and down from day to day, so your pace shows after about 2 weeks.' : 'A few more weigh-ins, and this shows your pace.';
  if (g.kind === 'old') return `Your last weigh-in was ${onDay(last, t)}. Log a new one to see your pace.`;
  if (g.kind === 'flat') return rate <= 0.05 ? 'Steady over the last 4 weeks.' : `Gaining about ${kgWords(rate)} a week over the last 4 weeks.`;
  const pace = `Losing about ${kgWords(-rate)} a week. At this pace`;
  return g.kind === 'far' ? `${pace} ${goal} is more than 2 years away.` : `${pace} you reach ${goal} around ${nice(g.date, g.date.slice(0, 4) !== t.slice(0, 4))}.`;
}

/** The weigh-ins: what changed, how fast, and a box to log one. The advice is in the weekly check-in. */
export function weightCard() {
  const es = wEntries(S.weights, today()),
    p = S.profile!;
  let stats = '';
  if (es.length) {
    const cur = avg7(es, es[es.length - 1][0])!;
    stats = `${statGrid([statBlock(signedKg(cur - p.startKg), 'kg', `since start (${p.startKg}&nbsp;kg)`), statBlock(Math.max(0, cur - p.goalKg).toFixed(1), 'kg', `to goal (${p.goalKg}&nbsp;kg)`)])}<p class="wpace num">${paceWords(es, p.goalKg)}</p>`;
  }
  return `<div class="card"><h2>Weigh-ins</h2>
  <form data-form="weigh" class="wform" novalidate><label>Date<input name="date" type="date" value="${today()}" max="${today()}" required></label><label>Weight (kg)<input name="kg" ${KG_BOX} required placeholder="${es.length ? es[es.length - 1][1].toFixed(1) : p.startKg}"></label><button class="btn">Log</button></form>
  ${es.length ? stats : emptyState('weight', 'No weigh-ins yet. Log one above to start your trend.')}
  ${weighList()}</div>`;
}

const WSTEP = 14;
let wShown = WSTEP;
/** Set once a row or Show older was used, so the list stays open after a change and the person keeps their place. */
let wOpen = false;
const wchev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
/** Every weigh-in, newest first, a page at a time. A row opens the weigh-in sheet, where it can be changed or deleted. */
export function weighList(open = wOpen) {
  const es = wEntries(S.weights).reverse();
  if (!es.length) return '';
  const rows = es.slice(0, wShown).map((e) => `<li><button class="row sb pastw" data-act="wedit" data-k="${esc(e[0])}"><span>${dayLabel(e[0])}</span><span><b>${e[1].toFixed(1)} kg</b>${wchev}<span class="sr">. Change or delete</span></span></button></li>`).join('');
  const more = es.length > wShown ? `<button class="ghost wide" data-act="wmore" style="margin-top:10px">Show older weigh-ins (${es.length - wShown} more)</button>` : '';
  return `<details${open ? ' open' : ''}><summary>All weigh-ins (${es.length})</summary><ul class="list">${rows}</ul>${more}</details>`;
}

// ---------- the chart: weight, calories, protein, water or steps ----------
let metric: Metric = 'w';
let range = 30;
let sel = -1;
const METRIC: Record<Metric, string> = { w: 'Weight', k: 'Calories', p: 'Protein', s: 'Steps', h: 'Water' };
const eaten = (d: string) => {
  const t = dayTotals(d);
  const L = S.days[d];
  return { kcal: val(t, 'kcal'), protein: val(t, 'protein'), steps: stepsShown(L, stepGoal(S.prefs)), water: waterOf(L) };
};
/** Past three months a bar is a week. The line of the weight stays by the day. */
const DAILY_MAX = 90;
const weekly = () => metric !== 'w' && range > DAILY_MAX;
const series = () => {
  const pts = trendSeries(metric, range, today(), S.weights, eaten);
  return weekly() ? weeksOf(pts) : pts;
};
/** What the chart on the screen shows, so that a finger dragged over a year of days does not add them all up at every step. */
let drawnPts: TrendPt[] = [];
/** Whether there is more than three months to look back on: until then half a year would be an empty chart. */
const farBack = () => daysBetween(firstDay(today()), today()) > DAILY_MAX;
/** A range in words, for "in 30 days" and "last 30 days". */
const spanWords = () => (range === 182 ? '6 months' : range === 364 ? '12 months' : `${range} days`);
/** A day counts as over its calorie target from 5% above it, as everywhere in the app. */
const OVER = 1.05;
const UNIT: Record<Metric, string> = { w: 'kg', k: 'kcal', p: 'g', s: 'steps', h: 'ml' };
const unit = () => UNIT[metric];
const target = (m = metric) => (m === 'k' ? S.targets.kcal : m === 'p' ? S.targets.protein : m === 's' ? stepGoal(S.prefs) : m === 'h' ? waterGoal(S.prefs) : null);
/** Steps and water have a goal; calories and protein have a target. */
const goalWord = (m = metric) => (m === 's' || m === 'h' ? 'Goal' : 'Target');
const goalLine = (T: number) => `${goalWord()} ${fmt(T)}&nbsp;${unit()}`;
const EMPTY: Record<Metric, string> = { w: 'Log a weigh-in to start your trend.', k: 'Log food to see it here.', p: 'Log food to see it here.', s: 'Log steps to see them here.', h: 'Log water to see it here.' };

const CHART: Record<ProgressPart, string> = { over: '', body: 'Weight', food: 'Trends', activity: 'Steps' };
/** Nothing of this kind was ever logged: what starts the trend, and the button for it. */
const FIRST: Record<Metric, [say: string, label: string, act: string]> = {
  w: ['Your trend starts with your first weigh-in.', 'Log weight', 'qweight'],
  k: ['Your trend starts with the first food you log.', 'Log food', 'qsearch'],
  p: ['Your trend starts with the first food you log.', 'Log food', 'qsearch'],
  s: ['Your trend starts with the first day of steps you log.', 'Log steps', 'qsteps'],
  h: ['Your trend starts with the first glass you log.', 'Log water', 'qwater'],
};
function trendCard() {
  const far = farBack();
  if (!far && range > DAILY_MAX) range = DAILY_MAX;
  const pts = (drawnPts = series()),
    // The average is of whole days: the last 7, 30 or 90 before today, as in the food log and the check-in.
    sum0 = trendSummary(metric, metric === 'w' ? pts : trendSeries(metric, range, addDays(today(), -1), S.weights, eaten)),
    T = target(),
    // Today by itself: in a chart of weeks the last point is a week.
    now = weekly() ? trendSeries(metric, 1, today(), S.weights, eaten)[0] : pts[pts.length - 1];
  const pick = part === 'food' ? seg('tmetric', (['k', 'p', 'h'] as Metric[]).map((m) => [m, METRIC[m]]), metric, 'What to show') : '';
  // A new phone had a dash, "nothing logged" twice and a choice of ranges over a blank card (26 December 2026).
  if (sum0.now == null && now.v == null && !trendSeries(metric, 364, today(), S.weights, eaten).some((p) => p.v != null)) {
    const [say, label, act] = FIRST[metric];
    return `<section class="card hero trend"><h2>${CHART[part]}</h2>${pick}${emptyState('trend', say, { label, act })}</section>`;
  }
  let head: string;
  if (sum0.now == null && now.v != null)
    // The first day: there is no average yet, but there is a bar.
    head = `<small>Today so far</small><b class="tbig num"><span aria-hidden="true">${rollDigits('pga', fmt(now.v))}</span><span class="sr">${fmt(now.v)}</span><span class="tu">${unit()}</span></b><small class="num">${goalLine(T!)}. Your average starts tomorrow.</small>`;
  else if (sum0.now == null) head = `<small>${metric === 'w' ? 'No weigh-ins in this range yet' : 'Nothing logged in this range yet'}</small><b class="tbig num">–</b>`;
  else if (metric === 'w')
    head = `<small>${sum0.to === now.d ? 'Average of the last 7 days' : `Average of the 7 days to ${esc(dayWord(sum0.to!))}`}</small><b class="tbig num"><span aria-hidden="true">${rollDigits('pgw', sum0.now.toFixed(1))}</span><span class="sr">${sum0.now.toFixed(1)}</span><span class="tu">kg</span></b><small>${sum0.change == null ? `<span class="num">${sum0.days}</span> weigh-in${sum0.days === 1 ? '' : 's'}` : `<span class="num">${signedKg(sum0.change)}</span> kg ${sum0.from! > pts[0].d || sum0.to! < now.d ? `since ${esc(nice(sum0.from!))}` : `in ${spanWords()}`}`}</small>`;
  else {
    head = `<small>Daily average</small><b class="tbig num"><span aria-hidden="true">${rollDigits('pga', fmt(sum0.now))}</span><span class="sr">${fmt(sum0.now)}</span><span class="tu">${unit()}</span></b><small class="num">${goalLine(T!)}, logged ${sum0.days} of ${range} days</small>${now.v != null ? '<small>Today is not counted yet.</small>' : ''}`;
  }
  const firstOnly = metric === 'w' && wEntries(S.weights, now.d).length === 1;
  return `<section class="card hero trend"><h2>${CHART[part]}</h2>
  ${pick}
  <div class="thead">${head}</div>
  ${rangeSeg('trange', range, far)}
  ${firstOnly ? `<div class="tfirst">${emptyState('trend', 'Your trend starts with your second weigh-in.')}</div>` : `<div class="fig tfig" id="tfig" role="slider" tabindex="0" aria-label="${METRIC[metric]}, last ${spanWords()}" aria-valuemin="0" aria-valuemax="${pts.length - 1}" aria-valuenow="${sel < 0 ? pts.length - 1 : sel}" aria-valuetext="${esc(spoken(pts))}"><svg id="tchart" aria-hidden="true"></svg></div>
  ${chartKey(pts)}
  <p id="tday" class="tday num">${pts.some((p) => p.v != null || p.a != null) ? dayLine(pts) : ''}</p>`}</section>`;
}

/** The small button at the end of the picked day's line: opens that day where its numbers can be seen or changed. Nothing for a day with nothing logged, or for a week. */
export function dayButton(m: Metric, p: TrendPt) {
  if (p.v == null || p.n != null) return '';
  const say = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(parseDate(p.d));
  const [act, text, what] = m === 'w' ? ['tdweight', 'Change', ' the weigh-in of'] : m === 's' ? ['tdsteps', 'Change', ' the steps of'] : ['tdday', 'Open day', ':'];
  return ` <button class="link" data-act="${act}" data-k="${esc(p.d)}">${text}<span class="sr">${what} ${say}</span></button>`;
}

/** The day with a ring in the chart (peakOf() in src/trend.ts), named: "Lowest average: 82.4 kg today". */
function ringed(pts: TrendPt[]) {
  const p = pts[peakOf(metric, pts)];
  if (p?.n != null) return `Best week: ${fmt(p.v!)}&nbsp;${unit()} a day, from ${nice(p.d)}`;
  return p ? `${metric === 'w' ? 'Lowest average' : 'Best day'}: ${metric === 'w' ? p.a!.toFixed(1) : fmt(p.v!)}&nbsp;${unit()} ${onDay(p.d)}` : '';
}

/** What the marks in the chart mean, each beside the mark itself. Only the marks that are in it. */
function chartKey(pts: TrendPt[]) {
  const has = (f: (p: TrendPt) => boolean) => pts.some(f),
    line = (c: string) => `<path class="${c}" d="M1.5 6h15"/>`,
    marks: [string, string][] = [];
  if (metric === 'w') {
    if (pts.length <= DOTS_MAX && has((p) => p.v != null)) marks.push(['<circle class="tdot" cx="9" cy="6" r="3.4"/>', 'Weigh-in']);
    if (pts.filter((p) => p.a != null).length > 1) marks.push([line('tline'), '7-day average']);
  } else if (has((p) => p.v != null)) {
    marks.push([line('ttarget'), goalWord()]);
    if (metric === 'k' && has((p) => (p.v ?? 0) > target()! * OVER)) marks.push(['<rect class="tbar over" x="5" y="1" width="8" height="10" rx="2.5"/>', 'Over target']);
  }
  const ring = ringed(pts);
  if (ring) marks.push([`<g class="tpkg${metric === 'h' ? ' wt' : ''}"><circle class="tpk" cx="9" cy="6" r="4"/></g>`, ring]);
  // The words are said by the chart itself (spoken()); this list is about how the marks look.
  return marks.length ? `<ul class="tkey num" aria-hidden="true">${marks.map(([m, w]) => `<li><svg viewBox="0 0 18 12">${m}</svg><span>${w}</span></li>`).join('')}</ul>` : '';
}

/** More weigh-ins than this are a grey band, not dots: the line alone says more. */
const DOTS_MAX = 120;
/** One day of the chart in words: "Tue 8 Dec, 83.0 kg, average 83.3 kg". */
export function dayText(m: Metric, p: TrendPt) {
  if (p.n != null) {
    const live = addDays(p.d, 6) >= today(); // the week today is in, which is counted without today
    return `<b>Week of ${nice(p.d)},</b> ${p.v == null ? `nothing logged${live ? ' before today' : ''}` : `${fmt(p.v)}&nbsp;${UNIT[m]} a day, logged ${p.n} of ${live ? '6 days before today' : '7 days'}`}`;
  }
  const day = `<b>${DAYS[dowOf(p.d)]} ${nice(p.d)},</b>`;
  if (m === 'w') return `${day} ${p.v != null ? `${p.v.toFixed(1)}&nbsp;kg` : 'no weigh-in'}${p.a != null ? `, average ${p.a.toFixed(1)}&nbsp;kg` : ''}`;
  if (p.v == null) return `${day} nothing logged`;
  return `${day} ${fmt(p.v)}&nbsp;${UNIT[m]}, ${Math.round((p.v / target(m)!) * 100)}% of ${goalWord(m).toLowerCase()}`;
}

/** What a screen reader says for the chart: the picked day, or else the day with the ring. */
const spoken = (pts: TrendPt[]) => (pts[sel] ? dayText(metric, pts[sel]) : ringed(pts) || 'No day picked').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');

/** The line under the chart. It keeps its height and its button keeps its place, so nothing moves under a finger that drags. */
export const dayLine = (pts: TrendPt[]) => (pts[sel] ? `<span>${dayText(metric, pts[sel])}</span>${dayButton(metric, pts[sel])}` : `Drag across the chart to see a ${weekly() ? 'week' : 'day'}.`);

export { niceStep };

/** Left margin of the chart as last drawn, so a touch is mapped to the same day the eye sees. */
let chartL = 36;

function drawTrend(s: SVGSVGElement) {
  const W = s.clientWidth,
    H = s.clientHeight;
  if (!W || !H) return;
  const pts = drawnPts.length ? drawnPts : series(),
    T = target(),
    n = pts.length;
  const R = 8,
    Tp = 12,
    B = 22;
  const vals = pts.flatMap((p) => [p.v, p.a]).filter((v): v is number => v != null);
  if (!vals.length) {
    s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="axis" style="font-size:var(--fs-note)">${EMPTY[metric]}</text>`;
    return;
  }
  const top = metric === 'w' ? Math.max(...vals) + 0.3 : Math.max(T! * 1.15, ...vals),
    bot = metric === 'w' ? Math.min(...vals) - 0.3 : 0;
  const step = niceStep((top - bot) / 3);
  const lo = Math.floor(bot / step) * step,
    hi = Math.max(lo + step * 2, Math.ceil(top / step) * step);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v);
  const labels = ticks.map((v) => axisNum(v, step, hi));
  const ts = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1;
  const L = axisLeft(labels, ts),
    cw = W - L - R,
    ch = H - Tp - B;
  chartL = L;
  const bw = cw / n;
  const x = (i: number) => (metric === 'w' ? L + (n === 1 ? cw / 2 : (i / (n - 1)) * cw) : L + i * bw + bw / 2);
  const y = (v: number) => Tp + ((hi - v) / (hi - lo)) * ch;
  // grid: 4 lines with labels
  let g = '';
  ticks.forEach((v, i) => {
    g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="axis" x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${labels[i]}</text>`;
  });
  const lab = (i: number, anchor: string) => `<text class="axis" x="${x(i).toFixed(1)}" y="${H - 5}" text-anchor="${anchor}">${esc(nice(pts[i].d))}</text>`;
  const mid = Math.floor((n - 1) / 2);
  const xl = lab(0, 'start') + (datesFit([0, mid, n - 1].map((i) => nice(pts[i].d)), cw, ts) ? lab(mid, 'middle') : '') + lab(n - 1, 'end');
  // A bar is brightest at its top, the part that says how much, and fades towards the ground.
  const fades = metric === 'w' ? '' : `<defs>${['', 'over', 'pro', 'wt'].map((c) => `<linearGradient id="tb${c}" gradientUnits="userSpaceOnUse" x1="0" y1="${Tp}" x2="0" y2="${Tp + ch}"><stop offset="0" class="tf ${c}"/><stop offset="1" class="tf ${c} lo"/></linearGradient>`).join('')}</defs>`;
  let body = fades;
  if (metric === 'w') {
    const av = pts.map((p, i) => (p.a != null ? [x(i), y(p.a)] : null)).filter((q): q is number[] => q != null);
    if (av.length > 1) {
      // a smooth line with a soft glow under it, fading to nothing at the bottom
      const d = smoothPath(av),
        base = (Tp + ch).toFixed(1);
      body += `<defs><linearGradient id="tglowfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="tg0"/><stop offset="1" class="tg1"/></linearGradient></defs>`;
      body += `<path class="tarea" d="${d}L${av[av.length - 1][0].toFixed(1)},${base}L${av[0][0].toFixed(1)},${base}Z" fill="url(#tglowfill)"/><path class="tglow" d="${d}"/><path class="tline" d="${d}" pathLength="1"/>`;
    }
    if (n <= DOTS_MAX) body += pts.map((p, i) => (p.v != null ? `<circle class="tdot" cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="${n > 40 ? 2.4 : 3.4}"/>` : '')).join('');
  } else {
    const w = Math.max(2, Math.min(18, bw * 0.62));
    body += pts
      .map((p, i) => {
        if (p.v == null) return `<rect class="tmiss" x="${(x(i) - w / 2).toFixed(1)}" y="${(Tp + ch - 3).toFixed(1)}" width="${w.toFixed(1)}" height="3" rx="1.5"/>`;
        const top = y(p.v),
          cls = metric === 'k' ? (p.v > T! * OVER ? 'tbar over' : 'tbar') : metric === 'p' ? 'tbar pro' : metric === 's' ? 'tbar st' : 'tbar wt';
        return `<rect class="${cls}" x="${(x(i) - w / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, Tp + ch - top).toFixed(1)}" rx="${Math.min(4, w / 2).toFixed(1)}"/>`;
      })
      .join('');
    body += `<line class="ttarget" x1="${L}" x2="${W - R}" y1="${y(T!).toFixed(1)}" y2="${y(T!).toFixed(1)}"/>`;
  }
  const pk = peakOf(metric, pts);
  if (pk >= 0) {
    const v = metric === 'w' ? pts[pk].a! : pts[pk].v!,
      cx = x(pk).toFixed(1),
      cy = y(v).toFixed(1),
      tone = metric === 'h' ? ' wt' : '';
    body += `<g class="tpkg${tone}"><circle class="tpkr" cx="${cx}" cy="${cy}" r="6"/><circle class="tpkh" cx="${cx}" cy="${cy}" r="9"/><circle class="tpk" cx="${cx}" cy="${cy}" r="4.5"/></g>`;
  }
  let cur = '';
  if (sel >= 0 && sel < n) {
    const p = pts[sel],
      cx = x(sel).toFixed(1);
    cur = `<line class="tguide" x1="${cx}" x2="${cx}" y1="${Tp}" y2="${Tp + ch}"/>`;
    const v = metric === 'w' ? (p.a ?? p.v) : p.v;
    if (v != null) cur += `<circle class="tsel" cx="${cx}" cy="${y(v).toFixed(1)}" r="5.5"/>`;
  }
  // Drawn once for each new chart, with the line drawing in and the bars growing; a drag or a resize redraws it still.
  const key = `${W}x${H}${metric}${range}${sel}`; // the days themselves only change with a new drawing of the card
  if (s.dataset.k === key) return;
  s.classList.toggle('draw', !s.dataset.k);
  s.dataset.k = key;
  s.innerHTML = g + body + xl + cur;
}

type LiftPt = { date: string; v: number };

/** One row of the Strength card: the lift, its estimated one-rep max, how much it changed and a small trend line. */
export function liftRow(name: string, pts: LiftPt[], k = ''): string {
  const a = pts[0].v,
    b = pts[pts.length - 1].v,
    diff = b - a,
    flat = Math.abs(diff) < 0.05,
    weeks = Math.max(1, Math.round((parseDate(pts[pts.length - 1].date).getTime() - parseDate(pts[0].date).getTime()) / 6048e5));
  const change = flat || pts.length < 2 ? 'steady' : `${signedKg(diff)} kg in ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`;
  return sparkRow({
    name,
    num: b.toFixed(0),
    unit: 'kg',
    vs: pts.map((p) => p.v),
    note: change,
    tone: flat || pts.length < 2 ? 'flat' : diff > 0 ? 'up' : 'down',
    ...(k && { act: 'lifthist', k, more: 'See history' }),
  });
}

/** One finished workout of a lift: its best set (by estimated 1-rep max), that estimate, and whether it is the best ever. */
export type LiftDay = { id: string; date: string; best: { kg: number; r: number }; e1: number; pb: boolean };

/** The done sets of an exercise with a weight and reps, in a finished workout. None for a hold: its reps are seconds. */
const liftSets = (s: Session, k: string) => (s.done && !timedIn(s, k) ? (s.ex[k] ?? []).filter((x) => x.ok && +x.kg > 0 && +x.r > 0) : []);

/** Every finished workout with this lift, newest first. Reads only what is already saved. */
export function liftHistory(k: string): LiftDay[] {
  const days: LiftDay[] = [];
  for (const s of sessions()) {
    let top: { kg: number; r: number } | null = null;
    for (const x of liftSets(s, k)) if (!top || liftScore(+x.kg, +x.r) > liftScore(top.kg, top.r)) top = { kg: +x.kg, r: +x.r };
    if (top) days.push({ id: s.id, date: s.date, best: top, e1: e1rm(top.kg, top.r), pb: false });
  }
  let pb = -1;
  for (let i = days.length - 1; i >= 0; i--) if (pb < 0 || liftScore(days[i].best.kg, days[i].best.r) > liftScore(days[pb].best.kg, days[pb].best.r)) pb = i;
  if (pb >= 0) days[pb].pb = true;
  return days;
}

let liftK = '';
const LIFT_STEP = 20;
let liftShown = LIFT_STEP;

/** The sheet behind a Strength row: each day the lift was done, newest first. */
export function liftSheet(k: string) {
  const days = liftHistory(k);
  const rows = days
    .slice(0, liftShown)
    .map(
      (d) =>
        `<li><button class="row sb pastw lh" data-act="pastw" data-k="${esc(d.id)}"><span class="lhd">${dayLabel(d.date)}${d.pb ? ' <small class="best">Best</small>' : ''}</span><span class="lhe"><span class="lhs num">${d.best.kg}&nbsp;kg&nbsp;×&nbsp;${d.best.r}</span><b class="num">${d.e1.toFixed(0)}&nbsp;kg</b>${wchev}<span class="sr">. Open workout</span></span></button></li>`,
    )
    .join('');
  const more = days.length > liftShown ? `<button class="ghost wide" data-act="lifthmore" style="margin-top:10px">Show older (${days.length - liftShown} more)</button>` : '';
  return {
    title: esc(LIB[k] || k.startsWith('u:') ? exOf(k).n : 'Lift'),
    sub: 'Heaviest you could lift once',
    body: days.length ? `<div class="card"><ul class="list">${rows}</ul>${more}</div>` : emptyState('rack', 'Finish a workout with this lift to see its history here.'),
  };
}

sheetView('lifthist', () => liftSheet(liftK));

/** Every exercise with a ticked weighted set in a finished gym workout, with how many workouts it is in, most used first. */
export function liftChoices(): { k: string; n: number }[] {
  const n = new Map<string, number>();
  for (const s of sessions()) {
    if (!isGymSession(s)) continue;
    for (const k of Object.keys(s.ex)) if (liftSets(s, k).length) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n].map(([k, c]) => ({ k, n: c })).sort((a, b) => b.n - a.n || exOf(a.k).n.localeCompare(exOf(b.k).n));
}

/** The lifts chosen for the Strength card (the built-in ones when none were chosen), those with data, in the sheet's order. */
export function chosenLifts(): string[] {
  const have = new Set(liftChoices().map((c) => c.k));
  return S.prefs.lifts ? S.prefs.lifts.filter((k) => have.has(k)) : MAIN_LIFTS.filter((k) => have.has(k));
}

export function shownLifts(): string[] {
  const chosen = new Set(chosenLifts());
  return liftChoices().filter((c) => chosen.has(c.k)).map((c) => c.k);
}

/** Turns a lift on or off for the Strength card. False when it was refused because 8 are already chosen. */
export function toggleLift(k: string): boolean {
  const cur = chosenLifts();
  if (cur.includes(k)) S.prefs.lifts = cur.filter((x) => x !== k);
  else if (cur.length >= MAX_LIFTS) return false;
  else S.prefs.lifts = [...cur, k];
  return true;
}

export function liftPickSheet() {
  const on = new Set(chosenLifts());
  const rows = liftChoices()
    .map((c) => switchRow('liftsw', on.has(c.k), esc(exOf(c.k).n), `${c.n} ${c.n === 1 ? 'workout' : 'workouts'}`, ` data-k="${esc(c.k)}"`))
    .join('');
  return {
    title: 'Choose exercises',
    sub: `Up to ${MAX_LIFTS} show under Strength`,
    body: `<div class="card">${rows}</div><button class="btn wide" data-act="closesheet" style="margin-top:12px">Done</button>`,
  };
}

sheetView('liftpick', liftPickSheet);
// Set when a lift was turned on or off: the Strength rows are drawn again when the sheet closes (the Choose exercises button stays, so focus returns to it).
let liftsChanged = false;
sheetClosers.push(() => {
  if (!liftsChanged) return;
  liftsChanged = false;
  drawTab('progress', '#liftrows')();
});

/** Strength and every workout: the activity part. */
function workouts() {
  const done = sessions().filter((s) => s.done);
  const lifts = shownLifts()
    .map((k) => {
      const pts = liftHistory(k).map((d): LiftPt => ({ date: d.date, v: d.e1 })).reverse();
      return pts.length ? liftRow(exOf(k).n, pts, k) : '';
    })
    .join('');
  const any = liftChoices().length > 0;
  // This card is about weights lifted: people who train at home or walk see it once there is one.
  const none = done.some(isGymSession) ? emptyState('rack', 'Type the kilos you lift in a workout to see them here.') : emptyState('rack', 'Finish a workout to start tracking your main lifts.', { label: 'Go to Train', act: 'goTrain' });
  const strength = any || moveOf(S.prefs) === 'gym'
    ? `<div class="card"><h2>Strength</h2><p class="note" style="margin:0 0 6px">Heaviest you could lift once</p><div id="liftrows">${lifts || (any ? '<p class="note" style="margin:0">No lifts chosen yet.</p>' : none)}</div>${any ? `<button class="ghost wide" data-act="liftpick" style="margin-top:10px">Choose exercises</button>` : ''}</div>`
    : '';
  return `${strength}
  <div class="card"><h2>Workouts</h2>${done.length ? `<ul class="list">${done.slice(0, pastShown).map((s) => {
    const sets = Object.values(s.ex).flat().filter((x) => x.ok).length,
      mins = tookMinutes(s);
    // How long it took says more than a total of kilos, and a bodyweight workout has none.
    const right = isGymSession(s) ? `${sets} set${sets === 1 ? '' : 's'}${mins != null ? `<br><small>${mins} min</small>` : ''}` : `${s.min ?? 0} min<br><small>Activity</small>`;
    return `<li><button class="row sb pastw" data-act="pastw" data-k="${esc(s.id)}"><span><b>${esc(sessionName(s))}</b><br><small>${dayLabel(s.date)}</small></span><span class="pwr"><span>${right}</span>${wchev}</span><span class="sr">. See or fix it</span></button></li>`;
  }).join('')}</ul>${done.length > pastShown ? `<button class="ghost wide" data-act="pastmore" style="margin-top:10px">Show older (${done.length - pastShown} more)</button>` : ''}` : emptyState('workout', 'No workouts yet. Workouts and activities you log show here.', { label: 'Log a walk or sport', act: 'actopen' })}</div>`;
}

/** The last 30 days in a row each, with the part behind it one tap away. Only what there is something of. */
function monthCard() {
  const t = today(),
    p = S.profile,
    rows: string[] = [];
  const w = trendSeries('w', 30, t, S.weights, eaten).filter((x) => x.a != null);
  if (w.length) {
    const now = w[w.length - 1].a!,
      by = now - w[0].a!,
      still = Math.abs(by) < 0.05;
    const good = !still && !!p && (atGoal(now, p.goalKg) || by < 0 === p.goalKg < w[0].a!);
    rows.push(sparkRow({ name: 'Weight', num: now.toFixed(1), unit: 'kg', vs: w.map((x) => x.a!), note: w.length < 2 ? '7-day average' : still ? 'Steady, as a 7-day average' : `${signedKg(by)}&nbsp;kg, as a 7-day average`, tone: good ? 'up' : 'flat', act: 'pgopen', k: 'w', more: 'See your weight' }));
  }
  const avg = (m: Metric, name: string, more: string) => {
    const vs = trendSeries(m, 30, addDays(t, -1), S.weights, eaten).flatMap((x) => (x.v == null ? [] : [x.v]));
    if (vs.length) rows.push(sparkRow({ name, num: fmt(vs.reduce((a, b) => a + b, 0) / vs.length), unit: UNIT[m] === 'steps' ? '' : UNIT[m], vs, note: `Average a day, ${goalWord(m).toLowerCase()} ${fmt(target(m)!)}`, act: 'pgopen', k: m, more }));
  };
  avg('k', 'Calories', 'See your calories');
  avg('p', 'Protein', 'See your protein');
  avg('s', 'Steps', 'See your steps');
  const tr = trained30(t);
  if (tr.n) rows.push(sparkRow({ name: moveOf(S.prefs) === 'walk' ? 'Walks and sport' : 'Workouts', num: String(tr.n), unit: tr.n === 1 ? 'day' : 'days', vs: tr.weeks, note: 'The line is week by week', act: 'pgopen', k: 'x', more: 'See them' }));
  return rows.length ? `<div class="card"><h2>Last 30 days</h2><div class="lrows">${rows.join('')}</div></div>` : '';
}
function overview() {
  const ck = checkIn();
  return `${ck ? checkinCard(ck) : `<div class="card"><h2>Your week</h2><p class="note">Once you have used the app for a week, this says how it went and what to change, if anything.</p></div>`}
  ${monthCard()}`;
}

export function vProgress() {
  const html = { over: overview, body: () => `${trendCard()}${weightCard()}${tapeCard()}`, food: () => `${trendCard()}${weekdayCard()}${mealsCard()}`, activity: () => `${trendCard()}${workouts()}` }[part]();
  return `<section class="wrap pg">${seg('pgpart', PARTS.map(([k, l]) => [k, l]), part, 'Part of Progress')}${html}</section>`;
}

// ---------- chart events ----------
let ro: ResizeObserver | null = null;
function hookChart() {
  const s = $<SVGSVGElement>('#tchart');
  if (!s) return;
  ro?.disconnect();
  ro = new ResizeObserver(() => drawTrend(s));
  // Its frame, not the picture: in Chrome 80 an empty picture has no size to change, and the chart was never drawn.
  ro.observe($('#tfig')!);
  const pick = (clientX: number) => {
    const r = s.getBoundingClientRect(),
      n = drawnPts.length,
      L = chartL,
      cw = r.width - L - 8;
    const f = (clientX - r.left - L) / cw;
    const i = metric === 'w' ? Math.round(f * (n - 1)) : Math.floor(f * n);
    setSel(Math.max(0, Math.min(n - 1, i)), s);
  };
  let down = false;
  s.addEventListener('pointerdown', (e) => {
    down = true;
    s.setPointerCapture?.(e.pointerId);
    pick(e.clientX);
  });
  s.addEventListener('pointermove', (e) => down && pick(e.clientX));
  s.addEventListener('pointerup', () => (down = false));
  s.addEventListener('pointercancel', () => (down = false));
  // A screen reader's swipe up and down on a slider arrives as these keys too.
  const STEP: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7, Home: -999, End: 999 };
  $('#tfig')?.addEventListener('keydown', (e) => {
    const by = STEP[e.key];
    if (!by) return;
    e.preventDefault();
    const last = drawnPts.length - 1;
    setSel(sel < 0 ? last : Math.max(0, Math.min(last, sel + by)), s);
  });
}
function setSel(i: number, s: SVGSVGElement) {
  if (i === sel) return;
  sel = i;
  drawTrend(s);
  const t = $('#tday'),
    f = $('#tfig'),
    pts = drawnPts;
  if (t) t.innerHTML = dayLine(pts);
  f?.setAttribute('aria-valuenow', String(i));
  f?.setAttribute('aria-valuetext', spoken(pts));
}

act({
  tdday(k) {
    showDay(k);
    go('today');
  },
  tdsteps: (k) => openSteps(k),
  tdweight: (k) => openWeight(k),
  /** Another measure of the food part, or the chart of another part. */
  tmetric(k) {
    const m = k as Metric;
    if (!PART_OF[m]) return;
    if (PART_OF[m] === 'food') foodMetric = m;
    showPart(PART_OF[m]);
    render(true);
  },
  pgpart(k) {
    const p = PARTS.find(([x]) => x === k)?.[0];
    if (!p) return;
    showPart(p);
    render(true);
  },
  /** From a row of the last 30 days to the part behind it, at its top. */
  pgopen(k) {
    if (PART_OF[k as Metric] === 'food') foodMetric = k as Metric;
    showPart(PART_OF[k as Metric] ?? 'activity');
    render(true);
    window.scrollTo?.(0, 0);
  },
  trange(k) {
    range = +k;
    sel = -1;
    render(true);
  },
});

/** "Since 24 Nov": the first day with anything logged, which is as far back as this screen can look. */
export function progressSub(t = today()) {
  const d = firstDay(t);
  return d === t ? 'Starts today' : `Since ${nice(d, d.slice(0, 4) !== t.slice(0, 4))}`;
}
view('progress', vProgress, hookChart, () => ({ title: 'Progress', sub: progressSub() }));
partOf.progress = partOnShow;

act({
  wedit(k) {
    wOpen = true;
    openWeight(k);
  },
  wmore() {
    wOpen = true;
    wShown += WSTEP * 2;
    showMore('[data-act="wedit"]', () => render(true));
  },
});
forms({
  weigh(f) {
    const d = new FormData(f);
    const date = String(d.get('date') || '');
    const v = num(d.get('kg'));
    if (!date) return refuse('Pick the day you weighed yourself', '[name="date"]');
    if (date > today()) return refuse('That date is in the future', '[name="date"]');
    // "20/12/26" typed into the browser's date box is the year 26.
    if (date < '2000') return refuse('Check the year. It needs all 4 digits, like 2026.', '[name="date"]');
    if (v == null || kgIssue(v)) return refuse(kgIssue(v), '[name="kg"]');
    S.weights[date] = Math.round(v * 10) / 10;
    save();
    render(true);
    haptic('success');
    toast('Logged ' + nice(date));
  },
});

// ---------- a past workout: what was done, open it again to fix, or delete it ----------
let past: string | null = null;
/** How many past workouts the list shows; "Show older" adds to it. */
const PAST_STEP = 10;
let pastShown = PAST_STEP;
/** A logged activity can be fixed in place: what it was, for how long and on which day. */
function activityForm(s: Session) {
  const t = today();
  return `<form data-form="actedit" class="form" novalidate><label class="full">What did you do?<input name="name" maxlength="40" required autocomplete="off" value="${esc(s.name ?? '')}"></label>
  <label>Minutes<input name="min" type="text" inputmode="numeric" maxlength="3" required autocomplete="off" value="${s.min ?? ''}"></label>
  <label>Day<input name="date" type="date" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${esc(s.date)}" required></label>
  <button class="btn wide full">Save changes</button></form>`;
}

/** A past gym workout's sets: three stats on top, then each exercise's name and its sets on a line. */
export function pastSets(s: Session) {
  const out = sessionSummary(s, [], planOf(s), s.t1 ?? Date.now()),
    mins = tookMinutes(s);
  const stats = [
    ['sets', String(out.sets), out.sets === 1 ? 'set' : 'sets'],
    ...(mins != null ? [['min', String(mins), mins === 1 ? 'minute' : 'minutes']] : []),
    ...(out.volume > 0 ? [['kg', fmt(out.volume), 'kg in total']] : []),
  ];
  const rows = planOf(s)
    .map(([k, , range]) => {
      const done = (s.ex[k] ?? []).filter((x) => x.ok);
      const timed = isTimed(range);
      return done.length ? `<li class="pwx"><b>${esc(exOf(k).n)}</b><span class="num">${setsLine(done, timed)}</span></li>` : '';
    })
    .join('');
  return `<div class="card dstats" style="--n:${stats.length};--w:${Math.max(...stats.map(([, v]) => numEms(v)))}">${stats.map(([, v, l]) => `<div><b class="num">${v}</b><small>${l}</small></div>`).join('')}</div>
    <div class="card"><ul class="list pwl">${rows || '<li class="empty">No sets were ticked.</li>'}</ul></div>`;
}

sheetView('pastw', () => {
  const s = past ? S.lifts[past] : null;
  if (!s) return { title: 'Workout', body: '<button class="btn wide" data-act="closesheet">Done</button>' };
  const gym = isGymSession(s);
  return {
    title: esc(sessionName(s)),
    sub: `${dayLabel(s.date)}${gym ? '' : `, ${s.min ?? 0}&nbsp;min`}`,
    body: `${gym ? pastSets(s) : activityForm(s)}
    ${gym ? `<button class="btn wide" data-act="pastfix" style="margin-top:14px">Edit workout</button>` : ''}
    ${gym && inProgress() ? '<p class="note" style="margin-top:10px">Finish the workout in progress before opening this one.</p>' : ''}
    <div class="row del"><button class="ghost danger" data-act="pastdel">${isArmed('pastdel') ? 'Tap again to delete' : `Delete this ${gym ? 'workout' : 'activity'}`}</button></div>`,
  };
});

forms({
  actedit(f) {
    if (!past) return closeSheet();
    const d = new FormData(f);
    const date = pickedDay(String(d.get('date') || ''), today());
    if (!date) return refuse('Pick a day in the last year, up to today', '[name="date"]');
    if (!updateActivity(past, String(d.get('name') || ''), Number(String(d.get('min') || '').trim()), date)) return refuse('Give it a name and the minutes, from 1 to 600');
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast('Activity updated');
  },
});

act({
  lifthist(k) {
    liftK = k;
    liftShown = LIFT_STEP;
    openSheet('lifthist');
  },
  liftpick() {
    openSheet('liftpick');
  },
  liftsw(k) {
    if (!toggleLift(k)) return refuse(`Up to ${MAX_LIFTS} lifts`);
    liftsChanged = true;
    save();
    drawSheet('liftpick', `[data-act="liftsw"][data-k="${CSS.escape(k)}"]`)();
  },
  lifthmore() {
    liftShown += LIFT_STEP;
    showMore('.lh', renderSheet);
  },
  pastmore() {
    pastShown += PAST_STEP * 2;
    showMore('#view [data-act="pastw"]', () => render(true));
  },
  pastw(k) {
    past = k;
    disarm('pastdel');
    openSheet('pastw');
  },
  pastfix() {
    if (!past || !reopenSession(past)) return refuse('Finish the workout in progress first');
    save();
    closeSheet();
    go('train');
    window.scrollTo(0, 0);
  },
  pastdel() {
    if (!past || !arm('pastdel', drawSheet('pastw', '[data-act="pastdel"]'))) return;
    deleteSession(past);
    save();
    closeSheet();
    render(true);
    toast('Deleted');
  },
});
