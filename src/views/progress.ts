import { rollDigits } from '../motion';
import { S, act, go, partOf, render, showMore, view } from '../app';
import { avg7, dayTotals, firstDay, wEntries, weeklyRate } from '../logic';
import { moveOf } from '../state';
import { stepGoal, stepsShown } from '../steps';
import { waterGoal, waterOf } from '../water';
import { atGoal, goalDate, peakOf, smoothPath, trendSeries, trendSummary, weeksOf, type Metric, type TrendPt, type WEntry } from '../trend';
import { val } from '../nutrients';
import { $, DAYS, addDays, dayLabel, dayWord, daysBetween, dowOf, esc, fmt, nice, niceBack, onDay, parseDate, signedKg, tickSvg, today } from '../util';
import { checkIn, checkinCard, weekOf } from './checkin';
import { mealsCard, trained30, weekdayCard } from './patterns';
import { letters, pills } from './pills';
import { sparkRow } from './sparkrow';
import { rangeSeg, seg, statBlock, statGrid } from './statblock';
import { tapeCard } from './tape';
import { platePic, scaleOf, shoe, tube, waterPic } from './things';
import { showDay } from './today';
import { openWeight } from './weight';
import { openSteps } from './steps';
import { numEms } from './todaybits';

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

/** The weigh-ins: how far it is from the start to the goal, and the way to log one, which opens a sheet as steps and water do. The advice is in the weekly check-in. */
export function weightCard() {
  const es = wEntries(S.weights, today()),
    p = S.profile!;
  // Before the first one the wall above says so, with the button for it.
  if (!es.length) return '';
  const cur = avg7(es, es[es.length - 1][0])!,
    way = p.startKg - p.goalKg;
  return `<div class="card wway"><h2>Weigh-ins</h2>
  ${way > 0 ? `<div class="wwt">${tube('wway', (p.startKg - cur) / way, 'pro', { thick: true })}<p class="num"><span>Start ${p.startKg}&nbsp;kg</span><span>Goal ${p.goalKg}&nbsp;kg</span></p></div>` : ''}
  ${statGrid([statBlock(signedKg(cur - p.startKg), 'kg', 'since the start'), statBlock(Math.max(0, cur - p.goalKg).toFixed(1), 'kg', 'to your goal')])}
  <button class="btn wide" data-act="wlog">Log weight</button>${weighList()}</div>`;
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

// ---------- the wall: one large number, one line of liquid or a row of pills, one sentence ----------
let metric: Metric = 'w';
let range = 30;
let sel = -1;
const METRIC: Record<Metric, string> = { w: 'Weight', k: 'Calories', p: 'Protein', s: 'Steps', h: 'Water' };
const eaten = (d: string) => {
  const t = dayTotals(d);
  const L = S.days[d];
  return { kcal: val(t, 'kcal'), protein: val(t, 'protein'), steps: stepsShown(L, stepGoal(S.prefs)), water: waterOf(L) };
};
/** Past a month a pill is a week: ninety of them were as thin as threads. The line of the weight stays by the day. */
const DAILY_MAX = 31;
const weekly = () => metric !== 'w' && range > DAILY_MAX;
const series = () => (weekly() ? weeksOf(trendSeries(metric, Math.ceil(range / 7) * 7, today(), S.weights, eaten)) : trendSeries(metric, range, today(), S.weights, eaten));
/** What the chart on the screen shows, so that a finger dragged over a year of days does not add them all up at every step. */
let drawnPts: TrendPt[] = [];
/** Whether there is more than three months to look back on: until then half a year would be an empty chart. */
const farBack = () => daysBetween(firstDay(today()), today()) > 90;
/** A range in words, for "in 30 days" and "last 30 days". */
const spanWords = () => (range === 182 ? '6 months' : range === 364 ? '12 months' : `${range} days`);
/** A day counts as over its calorie target from 5% above it, as everywhere in the app. */
const OVER = 1.05;
const UNIT: Record<Metric, string> = { w: 'kg', k: 'kcal', p: 'g', s: 'steps', h: 'ml' };
const unit = () => UNIT[metric];
/** What stands under the large number. The unit is a part of the words, so the number stands alone. */
const WORDS: Record<Metric, string> = { w: 'kg', k: 'calories', p: 'g of protein', s: 'steps', h: 'ml of water' };
const LIQUID: Record<Metric, string> = { w: 'pro', k: 'eat', p: 'pro', s: 'pro', h: 'wat' };
const target = (m = metric) => (m === 'k' ? S.targets.kcal : m === 'p' ? S.targets.protein : m === 's' ? stepGoal(S.prefs) : m === 'h' ? waterGoal(S.prefs) : null);
/** Steps and water have a goal; calories and protein have a target. */
const goalWord = (m = metric) => (m === 's' || m === 'h' ? 'goal' : 'target');

/** Nothing of this kind was ever logged: what starts the trend, and the button for it. */
const FIRST: Record<Metric, [say: string, label: string, act: string]> = {
  w: ['Your trend starts with your first weigh-in.', 'Log weight', 'wlog'],
  k: ['Your trend starts with the first food you log.', 'Log food', 'qsearch'],
  p: ['Your trend starts with the first food you log.', 'Log food', 'qsearch'],
  s: ['Your trend starts with the first day of steps you log.', 'Log steps', 'qsteps'],
  h: ['Your trend starts with the first glass you log.', 'Log water', 'qwater'],
};
/** What stands on the page before there is anything to draw: the thing itself. */
const thing = () => (metric === 'w' ? scaleOf(0) : metric === 's' ? shoe : metric === 'h' ? waterPic : platePic);
/** The mark of the target as it stands in the chart, in front of its number in the words: so the dots need no legend. */
export const dotted = '<i class="dotl" aria-hidden="true"></i>';
/** The target at the end of those words, over the end of its dots in the chart. `hit`: what was eaten is close to it. */
export const aim = (word: string, n: number, hit = false) => `<span class="sr">,</span> <span class="daim num">${dotted}${word} ${fmt(n)}${hit ? `&nbsp;${tickSvg}` : ''}</span>`;
/** The one large number of a page and what it is, in words under it. Without a number the words stand alone. */
export const bigNum = (id: string, num: string, words: string) =>
  `<p class="pgn">${num && `<span class="big" style="--w:${numEms(num)}"><span aria-hidden="true">${rollDigits(id, num)}</span><span class="sr">${num}</span></span> `}<small>${words}</small></p>`;

/** The number a chart is about: what the weight did, or the average of the days that were logged. */
function headline(sum: ReturnType<typeof trendSummary>, pts: TrendPt[], now: TrendPt): string {
  const T = target();
  if (metric === 'w') {
    if (sum.now == null) return bigNum('pgw', '', 'No weigh-ins in this range yet');
    const last = pts[pts.length - 1].d,
      kg = sum.now.toFixed(1);
    if (sum.change == null) return bigNum('pgw', kg, `kg, the average of ${sum.to === last ? 'the last 7 days' : `the 7 days to ${esc(dayWord(sum.to!))}`}`);
    const since = sum.from! > pts[0].d || sum.to! < last ? `since ${esc(niceBack(sum.from!))}` : `in ${spanWords()}`;
    if (Math.abs(sum.change) < 0.05) return bigNum('pgw', kg, `kg, the same as ${since.startsWith('in') ? `${spanWords()} ago` : `on ${esc(niceBack(sum.from!))}`}`);
    return bigNum('pgw', Math.abs(sum.change).toFixed(1), `kg ${sum.change < 0 ? 'lighter' : 'heavier'} ${since}`);
  }
  const goal = aim(goalWord(), T!);
  // The first day: there is no average yet, but there is a pill.
  if (sum.now == null) return now.v != null ? bigNum('pga', fmt(now.v), `${WORDS[metric]} today${goal}`) : bigNum('pga', '', 'Nothing logged in this range yet');
  return bigNum('pga', fmt(sum.now), `${WORDS[metric]} a day${goal}`);
}
/** The one sentence under a chart, until a day is picked: where the weight is going, or the best day and what the average is made of. */
function noteOf(sum: ReturnType<typeof trendSummary>, pts: TrendPt[], now: TrendPt): string {
  if (metric === 'w') return paceWords(wEntries(S.weights, today()), S.profile!.goalKg);
  if (sum.now == null) return now.v != null ? 'Your average starts tomorrow.' : '';
  const best = bestDay(pts);
  return `${best && `${best}. `}Logged ${sum.days} of the ${range} days before today.`;
}

function trendCard() {
  const far = farBack();
  if (!far && range > 90) range = 90;
  const pts = (drawnPts = series()),
    // The average is of whole days: the last 7, 30 or 90 before today, as in the food log and the check-in.
    sum = trendSummary(metric, metric === 'w' ? pts : trendSeries(metric, range, addDays(today(), -1), S.weights, eaten)),
    // Today by itself: in a chart of weeks the last point is a week.
    now = weekly() ? trendSeries(metric, 1, today(), S.weights, eaten)[0] : pts[pts.length - 1],
    any = (m: Metric) => trendSeries(m, 30, addDays(today(), -1), S.weights, eaten).flatMap((x) => (x.v == null ? [] : [x.v])),
    mean = (m: Metric) => ((vs) => (vs.length ? `${fmt(vs.reduce((a, b) => a + b, 0) / vs.length)}${m === 'k' ? '' : `&nbsp;${UNIT[m]}`}` : '–'))(any(m));
  // What each comes to in a month stands on it, so a tap is not needed to know it.
  const pick = part === 'food' ? `<div class="pgm">${seg('tmetric', (['k', 'p', 'h'] as Metric[]).map((m) => [m, `${METRIC[m]} <small class="num">${mean(m)}</small>`]), metric, 'What to show')}</div>` : '';
  // A new phone had a dash, "nothing logged" twice and a choice of ranges over a blank card (26 December 2026).
  if (sum.now == null && now.v == null && !trendSeries(metric, 364, today(), S.weights, eaten).some((p) => p.v != null)) {
    const [say, label, act] = FIRST[metric];
    return `<section class="pgs"><h2 class="sr">${METRIC[metric]}</h2>${pick}<div class="pgo">${thing()}<p>${say}</p><button class="btn" data-act="${act}">${label}</button></div></section>`;
  }
  const firstOnly = metric === 'w' && wEntries(S.weights, now.d).length === 1,
    at = shown(pts),
    first = firstOnly ? undefined : pts.find((p) => p.a != null);
  const chart = metric === 'w' ? `<svg id="tchart" aria-hidden="true"></svg>${first ? `<p class="tfrom num" aria-hidden="true"><b>${first.a!.toFixed(1)}&nbsp;kg</b>${niceBack(first.d)}</p>` : ''}` : pills(pts.map((p) => p.v), { kind: LIQUID[metric], target: target()!, over: metric === 'k' ? OVER : 0 });
  return `<section class="pgs${metric === 'w' ? '' : ' byday'}${part === 'food' ? ' infood' : ''}"><h2 class="sr">${METRIC[metric]}</h2>
  ${headline(sum, pts, now)}
  <div class="tfig" id="tfig" role="slider" tabindex="0" aria-label="${METRIC[metric]}, last ${spanWords()}" aria-valuemin="0" aria-valuemax="${pts.length - 1}" aria-valuenow="${Math.max(0, at)}" aria-valuetext="${esc(spoken(pts))}">${chart}${at < 0 ? '' : `<i class="tbead"></i><p class="ttag num" aria-hidden="true">${tagOf(pts[at])}</p>`}</div>
  ${metric === 'w' ? '' : dates(pts)}
  <p id="tday" class="tday num">${pts[sel] ? dayLine(pts) : `<span>${firstOnly ? 'Your trend starts with your second weigh-in.' : noteOf(sum, pts, now)}</span>`}</p>
  ${pick}${rangeSeg('trange', range, far)}</section>`;
}
/** Under the pills: the days of a week by their letter, else where they begin and end. */
const dates = (pts: TrendPt[]) => (pts.length === 7 ? letters(pts.map((p) => DAYS[dowOf(p.d)][0])) : `<div class="plax ends num" aria-hidden="true"><span>${niceBack(pts[0].d)}</span><span>Today</span></div>`);

/** The small button at the end of the picked day's line: opens that day where its numbers can be seen or changed. Nothing for a day with nothing logged, or for a week. */
export function dayButton(m: Metric, p: TrendPt) {
  if (p.v == null || p.n != null) return '';
  const say = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' }).format(parseDate(p.d));
  const [act, text, what] = m === 'w' ? ['tdweight', 'Change', ' the weigh-in of'] : m === 's' ? ['tdsteps', 'Change', ' the steps of'] : ['tdday', 'Open day', ':'];
  return ` <button class="chip" data-act="${act}" data-k="${esc(p.d)}">${text}<span class="sr">${what} ${say}</span></button>`;
}

/** The best day of the chart (peakOf() in src/trend.ts), named: "Best day: 10,696 steps on Sun 20 Dec". */
function bestDay(pts: TrendPt[]) {
  const p = pts[peakOf(metric, pts)];
  return !p ? '' : p.n != null ? `Best week: ${fmt(p.v!)}&nbsp;${unit()} a day, from ${niceBack(p.d)}` : `Best day: ${fmt(p.v!)}&nbsp;${unit()} ${onDay(p.d)}`;
}

/** What the chart draws of a day: the 7-day average of the weight, else what was logged. */
const valOf = (p: TrendPt) => (metric === 'w' ? p.a : p.v);
/** Where the glass lies: on the day that was picked, else on the last one there is something of. */
function shown(pts: TrendPt[]) {
  if (pts[sel]) return sel;
  let i = pts.length - 1;
  while (i >= 0 && valOf(pts[i]) == null) i--;
  return i;
}
/** The number over the glass, and its day. */
function tagOf(p: TrendPt) {
  const word = dayWord(p.d),
    day = p.n != null ? (addDays(p.d, 6) >= today() ? 'This week' : `Week of ${niceBack(p.d)}`) : p.d === today() && metric !== 'w' ? 'Today so far' : word[0].toUpperCase() + word.slice(1),
    v = valOf(p);
  if (v == null) return '';
  return metric === 'w' ? `<b>${v.toFixed(1)}&nbsp;kg</b>Average, ${word}` : `<b>${fmt(v)}${metric === 'p' || metric === 'h' ? `&nbsp;${unit()}` : ''}</b>${day}`;
}
/** One day of the chart in words, for a screen reader: "Tue 8 Dec, 83.0 kg, average 83.3 kg". */
export function dayText(m: Metric, p: TrendPt) {
  if (p.n != null) {
    const live = addDays(p.d, 6) >= today(); // the week today is in, which is counted without today
    return `Week of ${niceBack(p.d)}, ${p.v == null ? `nothing logged${live ? ' before today' : ''}` : `${fmt(p.v)}&nbsp;${UNIT[m]} a day, logged ${p.n} of ${live ? '6 days before today' : '7 days'}`}`;
  }
  const day = `${DAYS[dowOf(p.d)]} ${niceBack(p.d)},`;
  if (m === 'w') return `${day} ${p.v != null ? `${p.v.toFixed(1)}&nbsp;kg` : 'no weigh-in'}${p.a != null ? `, average ${p.a.toFixed(1)}&nbsp;kg` : ''}`;
  if (p.v == null) return `${day} nothing logged`;
  return `${day} ${fmt(p.v)}&nbsp;${UNIT[m]}, ${Math.round((p.v / target(m)!) * 100)}% of ${goalWord(m)}`;
}
/** What a screen reader says for the chart: the day the glass lies on. */
const spoken = (pts: TrendPt[]) => (pts[shown(pts)] ? dayText(metric, pts[shown(pts)]).replace(/&nbsp;/g, ' ') : 'Nothing logged');

/** The line under the chart once a day is picked: what the number over the glass does not say, and the way to that day. */
export function dayLine(pts: TrendPt[]) {
  const p = pts[sel];
  if (!p) return '';
  const live = addDays(p.d, 6) >= today(),
    says = p.n != null ? `Logged ${p.n} of ${live ? '6 days before today' : '7 days'}` : metric === 'w' ? (p.v == null ? 'No weigh-in on this day' : `On the scale: ${p.v.toFixed(1)}&nbsp;kg`) : p.v == null ? 'Nothing logged' : `${Math.round((p.v / target()!) * 100)}% of your ${goalWord()}`;
  return `<span>${says}</span>${dayButton(metric, p)}`;
}

/** Where each day stands across the chart as last drawn, in px from its left edge, and how high its line is; null for one with nothing to stand on. */
let spots: ([x: number, y: number] | null)[] = [];
/** The least the height of the chart stands for, in kg: a steady weight has to look steady. */
const LEAST_KG = 1.6;

/** A line of liquid: its shadow on the wall, its colour, a shade along the lower side and two lines of light along the upper one. */
const TUBE: [cls: string, dx: number, dy: number][] = [['s3', 7, 11], ['s2', 7, 11], ['s1', 7, 11], ['lq', 0, 0], ['lo', 0.6, 3.6], ['hi', -0.4, -2.4], ['top', -0.6, -3.6]];
function drawLine(s: SVGSVGElement, W: number, H: number) {
  const pts = drawnPts.length ? drawnPts : series(),
    vals = pts.flatMap((p) => (p.a == null ? [] : [p.a])),
    mid = (Math.max(...vals) + Math.min(...vals)) / 2,
    half = Math.max(LEAST_KG, Math.max(...vals) - Math.min(...vals)) / 2,
    n = pts.length;
  spots = pts.map((p, i) => (p.a == null ? null : [30 + (n === 1 ? 0.5 : i / (n - 1)) * (W - 60), 80 + ((mid + half - p.a) / (2 * half)) * (H - 80 - 40)]));
  const line = spots.filter((q): q is [number, number] => q != null);
  // One weigh-in is a drop.
  if (line.length === 1) line.push([line[0][0] + 0.1, line[0][1]]);
  s.innerHTML = line.length ? TUBE.map(([c, x, y]) => `<path class="tl ${c}" pathLength="1" d="${smoothPath(line.map((q) => [q[0] + x, q[1] + y]))}"/>`).join('') : '';
  // What it weighed at the beginning stands over the beginning, so that the line has a size.
  const from = $<HTMLElement>('.tfrom');
  if (from && line.length) from.style.transform = `translate(${FROM_X}px,${over(FROM_X, from).toFixed(1)}px)`;
}
const FROM_X = 14;
/** How far down some words may stand that begin at `x`, so that the line runs under all of them. */
const over = (x: number, el: HTMLElement) => Math.max(0, Math.min(...spots.flatMap((q) => (q && q[0] > x - 10 && q[0] < x + el.offsetWidth + 10 ? [q[1]] : [])), 999) - el.offsetHeight - 14);
/** Draws the chart for the room it has, and lays the glass on it. */
function drawTrend(fig: HTMLElement) {
  const W = fig.clientWidth,
    H = fig.clientHeight,
    s = $<SVGSVGElement>('#tchart');
  if (!W || !H) return;
  if (fig.dataset.k !== `${W}x${H}`) {
    fig.classList.toggle('draw', !fig.dataset.k); // drawn in once, when it is new
    fig.dataset.k = `${W}x${H}`;
    if (s) drawLine(s, W, H);
    else {
      // By the layout, not by what is on the screen: the pills are still growing.
      spots = [...fig.querySelectorAll<HTMLElement>('.pls>span')].map((el, i) => (drawnPts[i]?.v == null ? null : [el.offsetLeft + el.offsetWidth / 2, H - (el.firstElementChild as HTMLElement).offsetHeight]));
    }
  }
  point(fig, W, H);
}
/** Lays the glass on the day on show: a bead on the line, or a glass around the whole pill. The number stands over it. */
function point(fig: HTMLElement, W: number, H: number) {
  const at = spots[shown(drawnPts)],
    bead = $<HTMLElement>('.tbead'),
    tag = $<HTMLElement>('.ttag');
  if (!at || !bead || !tag) return;
  const [x, y] = at,
    pill = fig.querySelector<HTMLElement>('.pls>span'),
    w = pill ? Math.max(24, Math.min(36, pill.clientWidth) + 14) : 50,
    h = pill ? H - y + 14 : 50;
  bead.style.width = `${w.toFixed(1)}px`;
  bead.style.height = `${h.toFixed(1)}px`;
  bead.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(pill ? y - 7 : y - 25).toFixed(1)}px)`;
  const half = tag.offsetWidth / 2,
    tx = Math.max(0, Math.min(W - half * 2, x - half));
  // Over the pills it stands above the tallest, or its words would lie on the ones beside it.
  tag.style.transform = `translate(${tx.toFixed(1)}px,${(pill ? 0 : Math.max(0, Math.min(over(tx, tag), y - tag.offsetHeight - 30))).toFixed(1)}px)`;
  const from = $<HTMLElement>('.tfrom');
  // The number of the first day makes room for the one over the glass.
  from?.classList.toggle('gone', tx < FROM_X + from.offsetWidth + 14);
}

/** How the days went, in six steps at most: thirty days up and down were a knot in so small a line. */
export const calm = (vs: number[]) => {
  const by = Math.ceil(vs.length / 6);
  return Array.from({ length: Math.ceil(vs.length / by) }, (_, i) => vs.slice(i * by, (i + 1) * by)).map((g) => g.reduce((a, b) => a + b, 0) / g.length);
};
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
    if (vs.length) rows.push(sparkRow({ name, c: LIQUID[m], num: fmt(vs.reduce((a, b) => a + b, 0) / vs.length), unit: UNIT[m] === 'steps' ? '' : UNIT[m], vs: calm(vs), note: `Average a day, ${goalWord(m)} ${fmt(target(m)!)}`, act: 'pgopen', k: m, more }));
  };
  avg('k', 'Calories', 'See your calories');
  avg('p', 'Protein', 'See your protein');
  avg('s', 'Steps', 'See your steps');
  const tr = trained30(t);
  if (tr.n) rows.push(sparkRow({ name: moveOf(S.prefs) === 'walk' ? 'Walks and sport' : 'Workouts', num: String(tr.n), unit: tr.n === 1 ? 'day' : 'days', vs: tr.weeks, note: 'The line is week by week', act: 'trgo', k: 'progress', more: 'See them' }));
  return rows.length ? `<div class="card"><h2>Last 30 days</h2><div class="lrows">${rows.join('')}</div></div>` : '';
}
/** Workouts have their own place, Train: this says where, to someone who looks for them here. */
const toTrain = () =>
  `<h2 class="sr">Workouts</h2><button class="card planc" data-act="trgo" data-k="progress"><span><span class="ct">Workouts and strength</span><small>Every workout, your lifts and your muscles, in Train</small></span><svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>`;
/** Before there is a week to look back on: the days so far, and what comes. */
function firstWeek() {
  const days = trendSeries('k', 7, today(), S.weights, eaten),
    T = S.targets.kcal;
  return `<section class="pgs"><h2 class="sr">Your week</h2>${bigNum('', '', `Your first week${aim('target', T)}`)}
  <div class="wkfig">${pills(days.map((d) => d.v), { kind: 'eat', target: T, over: OVER, room: 0.96 })}</div>${letters(days.map((d) => DAYS[dowOf(d.d)][0]))}
  <p class="ckw">Once you have used the app for a week, this says how it went and what to change, if anything.</p></section>`;
}
function overview() {
  const ck = checkIn();
  return `${ck ? checkinCard(ck) : firstWeek()}
  ${monthCard()}`;
}

export function vProgress() {
  const html = { over: overview, body: () => `${trendCard()}${weightCard()}${tapeCard()}`, food: () => `${trendCard()}${weekdayCard()}${mealsCard()}`, activity: () => `${trendCard()}${toTrain()}` }[part]();
  return `<section class="wrap pg">${seg('pgpart', PARTS.map(([k, l]) => [k, l]), part, 'Part of Progress')}${html}</section>`;
}

// ---------- chart events ----------
let ro: ResizeObserver | null = null;
function hookChart() {
  const fig = $<HTMLElement>('#tfig');
  if (!fig) return;
  ro?.disconnect();
  ro = new ResizeObserver(() => drawTrend(fig));
  ro.observe(fig);
  // The glass goes to the nearest day there is something of: on an empty one it had nothing to lie on.
  const pick = (clientX: number) => {
    const x = clientX - fig.getBoundingClientRect().left;
    let to = -1;
    spots.forEach((q, i) => {
      if (q && (to < 0 || Math.abs(q[0] - x) < Math.abs(spots[to]![0] - x))) to = i;
    });
    if (to >= 0) setSel(to, fig);
  };
  let down = false;
  fig.addEventListener('pointerdown', (e) => {
    down = true;
    fig.setPointerCapture?.(e.pointerId);
    pick(e.clientX);
  });
  fig.addEventListener('pointermove', (e) => down && pick(e.clientX));
  fig.addEventListener('pointerup', () => (down = false));
  fig.addEventListener('pointercancel', () => (down = false));
  // A screen reader's swipe up and down on a slider arrives as these keys too.
  const STEP: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7, Home: -999, End: 999 };
  fig.addEventListener('keydown', (e) => {
    const by = STEP[e.key];
    if (!by) return;
    e.preventDefault();
    const has = drawnPts.flatMap((p, i) => (valOf(p) == null ? [] : [i])),
      at = has.indexOf(shown(drawnPts));
    if (has.length) setSel(has[Math.max(0, Math.min(has.length - 1, at + by))], fig);
  });
}
function setSel(i: number, fig: HTMLElement) {
  if (i === sel) return;
  sel = i;
  const t = $('#tday'),
    tag = $('.ttag');
  fig.classList.add('glide');
  if (tag) tag.innerHTML = tagOf(drawnPts[i]);
  drawTrend(fig);
  if (t) {
    // It keeps its height, so nothing moves under a finger that drags.
    t.style.minHeight ||= `${t.offsetHeight}px`;
    t.innerHTML = dayLine(drawnPts);
  }
  fig.setAttribute('aria-valuenow', String(i));
  fig.setAttribute('aria-valuetext', spoken(drawnPts));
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
view('progress', vProgress, hookChart, () => ({ title: 'Progress', sub: (part === 'over' && weekOf()) || progressSub() }));
partOf.progress = partOnShow;

act({
  wlog: () => openWeight(today(), true),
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
