// A workout in progress: one exercise and one set of it at a time, as large as it can be read from the floor (Molten Sun, 31 December 2026, after the
// prototype the owner said yes to: “Yes this looks good”). The coach does it on the wall, the weight has a wheel, one button logs the set and the next
// one stands there. The boxes are the same as in the list of a workout that is over (exCard() in ./train), so what is typed, carried on and asked about
// is the same as well.
import { S, act, drawn, render } from '../app';
import { burst } from '../effects';
import { exThumb } from '../illustrations';
import { lastSets, planChanged, sessionName } from '../logic';
import { flash } from '../motion';
import { haptic } from '../native';
import { isBarbell } from '../plates';
import { afterTick, canLoad, exOf, exCount, greyReps, isBodyweight, nextStep, nextWeight, ownWeight, pairedNext, pairedPrev, planOf, restText, rirOf, sessionProgress, setText, showsKg, MAX_MIN } from '../session';
import { isTimed, topOfRange, type Prescription } from '../data/workouts';
import type { Session, SetRow } from '../state';
import { isTight } from '../textscale';
import { $, backSvg, esc, nice, num, plusSvg, tickSvg, today, withUnits } from '../util';
import { barPic, sideOfBar } from './barpic';
import { bodyMap, doneSets, litBy } from './bodymap';
import { setMeter } from './emblems';
import { goSvg } from './exlist';
import { manStage } from './moveman';
import { numEms } from './todaybits';
import { ON_BAR, asked, elapsed, exDomId, firstTime, gripKg, hasLoad, lineRow, onBar, plateLine, proposed, restHtml, rirAsk, setsLine, setsReps, uphill, warmLine } from './train';
import { onTurn, turnRow } from './wheel';

/** What is on show: an exercise, and a set of it. Without one it is the set to do next. Kept in memory only. */
const V = { s: '', ex: '', i: -1 };
/** Puts an exercise or a set on show. Without one, whatever comes next. */
export const lookAt = (s: Session, ex = '', i = -1) => void Object.assign(V, { s: s.id, ex, i });

/** The exercise and the set on show, or null once every set is done and nobody looks at one. */
export function onShow(s: Session): [k: string, i: number] | null {
  const plan = planOf(s),
    mine = V.s === s.id && plan.some((x) => x[0] === V.ex),
    q = asked(s),
    k = mine ? V.ex : q?.wait ? q.ex : (sessionProgress(s, plan).current ?? q?.ex); // the question about the last set of all
  if (!k) return null;
  const rows = s.ex[k] ?? [],
    next = rows.findIndex((x) => !x.ok);
  return [k, mine && V.i >= 0 && V.i < rows.length ? V.i : next >= 0 ? next : q?.ex === k ? q.i : rows.length - 1];
}

/** The header of the workout: the exercise, and what to do in it. What comes after a set of a pair stands there too, where the rest would. */
export function stageHead(s: Session) {
  const extra = `<button class="x back" data-act="traway">${backSvg}<span class="sr">Back to Train</span></button>`,
    on = onShow(s),
    from = s.date === today() ? '' : `${nice(s.date)}. `; // one left open from an earlier day says which
  if (!on) return { title: sessionName(s), sub: `${from}Every set is done`, extra, lead: true };
  const plan = planOf(s),
    [k, n, range, rest] = plan.find((x) => x[0] === on[0])!,
    nx = pairedNext(plan, k),
    pv = pairedPrev(plan, k),
    // How long the rest is takes a second line where there is little room, and the clock says it anyway.
    then = nx ? `, then straight to ${exOf(nx).n}` : `${rest > 0 && !isTight() ? `, rest ${restText(rest)}` : ''}${pv ? `, then back to ${exOf(pv).n}` : ''}`;
  return { title: exOf(k).n, sub: from + plain(setsReps(n, range, true)) + then, extra, lead: true };
}
const plain = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');

const say = (word: string, k: string) => `<span class="sr"> ${word} ${esc(exOf(k).n)}</span>`;

/** The exercises of the workout as small pictures: the glass lies on the one on show, a tick on what is done. */
function tiles(s: Session, plan: readonly Prescription[], on: string) {
  const one = ([k]: Prescription, i: number) => {
    const rows = s.ex[k] ?? [],
      fin = rows.length > 0 && rows.every((x) => x.ok);
    return `<button class="${fin ? 'fin' : ''}" data-act="exat" data-k="${esc(k)}" aria-pressed="${k === on}">${exThumb(k, exOf(k).n)}${fin ? `<i class="tldone">${tickSvg}</i>` : ''}<span class="sr">${i + 1} of ${plan.length}: ${esc(exOf(k).n)}${fin ? ', done' : ''}</span></button>`;
  };
  return `<div class="xstrip tlstrip"><div class="xpick tls" role="group" aria-label="Exercises of this workout">${plan.map(one).join('')}<button class="tladd" data-act="exadd">${plusSvg}<span class="sr">Add an exercise</span></button></div></div>`;
}

/** The sets of the exercise: what is done says what it was. The last one adds a set. */
function setTabs(s: Session, k: string, at: number, timed: boolean) {
  const rows = s.ex[k] ?? [],
    said = (t: string) => withUnits(esc(t)),
    // The weight and the reps each in a part of their own: where the row is short of room, one stands over the other (fitTabs()).
    was = (x: SetRow) => {
      if (`${x.r}` === '') return said(setText(x, timed));
      const reps = said(`${+x.kg > 0 ? '× ' : ''}${x.r}${timed ? ' s' : ''}`);
      return +x.kg > 0 ? `<span>${said(`${x.kg}`)} </span><span>${reps}</span>` : reps;
    },
    one = (x: SetRow, i: number) =>
      `<button data-act="setat" data-k="${esc(k)}|${i}" aria-pressed="${i === at}"${x.ok ? ' class="ok"' : ''}><b>${x.ok ? tickSvg : ''}Set ${i + 1}</b>${x.ok ? `<small class="num">${was(x)}</small>` : ''}</button>`;
  return `<div class="stabs"><div class="seg" role="group" aria-label="Sets of ${esc(exOf(k).n)}">${rows.map(one).join('')}</div><button class="x" data-act="addset" data-k="${esc(k)}">${plusSvg}<span class="sr">Add set${say('to', k)}</span></button></div>`;
}

/** What to try, what a done set was, or the question after one: one thing at a time, always in the same place. */
function sayLine(s: Session, k: string, i: number, last: SetRow[] | null, p: Prescription) {
  const [, n, range] = p,
    ek = esc(k),
    rows = s.ex[k] ?? [],
    x = rows[i],
    sec = isTimed(range),
    q = asked(s);
  // A set ticked by mistake goes back with one tap, from its question as well as afterwards.
  const undo = (j: number) => `<button class="chip" data-act="tickset" data-k="${ek}|${j}">Not done</button>`;
  // Not under another set that is done: it read as a question about that one, and the answer went to the set just ticked.
  if (q?.ex === k && rows[q.i] && (q.i === i || !x?.ok)) return rirAsk(ek, q.i, rows[q.i], undo(q.i));
  if (x?.ok) {
    const r = sec ? null : rirOf(x);
    return `<div class="hint sdid"><span>Set ${i + 1} is done.${r == null ? '' : ` You could do ${r === 3 ? '3 or more' : r || 'no'} more.`}</span><span class="row">${sec ? '' : `<button class="chip" data-act="rirask" data-k="${ek}|${i}">${r == null ? 'How many more?' : 'Change'}</button>`}${undo(i)}</span></div>`;
  }
  if (!last) return `<div class="hint">${firstTime(range, sec, isBodyweight(k))}</div>`;
  const top = topOfRange(range),
    aim = nextStep(last, n, top, sec, ownWeight(k, last)),
    kg = nextWeight(last, n, top, sec),
    // When the advice is to add weight, one tap puts it in every set still to do.
    use = kg != null && rows.some((y) => !y.ok && (+y.kg || 0) < kg) ? `<button class="chip" data-act="usekg" data-k="${ek}|${kg}">Use ${kg}&nbsp;kg<span class="sr"> for ${rows.some((y) => y.ok) ? 'the sets left' : 'all sets'}</span></button>` : '';
  return `<div class="hint lastt"><span><span class="lastl num">Last time: ${setsLine(last, sec)}</span>${aim ? `<span class="aim">${aim}</span>` : ''}</span>${use}</div>`;
}

/** “kg, if any” beside the reps took two lines on a phone: only “kg” is seen, and a screen reader is told the rest. */
const KG_IF_ANY = 'kg<span class="sr">, if any</span>';
/** A number of a set, to turn or to type: large, with its unit after it. */
const numBox = (s: Session, k: string, i: number, f: 'kg' | 'r', unit: string, grey: number | string = '') => {
  const v = String(s.ex[k][i][f] ?? '');
  return `<label class="sbox" style="--w:${numEms(v || `${grey || 0}`)}"><input${proposed(s, k, i, f)} aria-label="Set ${i + 1} ${f === 'kg' ? 'weight' : unit}" type="text" inputmode="${f === 'kg' ? 'decimal' : 'numeric'}" autocomplete="off" maxlength="${f === 'kg' ? 7 : 5}" value="${esc(v)}" data-set="${esc(k)}|${i}|${f}"${grey === '' ? '' : ` placeholder="${grey}"`}><span>${unit}</span></label>`;
};

/** What comes after the set on show, for the button under one that is done already. */
function goOn(s: Session, plan: Prescription[], k: string) {
  const to = afterTick(s, plan, k, false).show;
  if (!to) return `<button class="btn wide sfin" data-act="finish">Finish workout</button>`;
  return `<button class="btn wide" data-act="setat" data-k="${esc(to[0])}|${to[1]}">${to[0] === k ? `Go on to set ${to[1] + 1}` : `Next: ${esc(exOf(to[0]).n)}`}</button>`;
}

const shownMins = (s: Session) => (elapsed(s.t0) <= MAX_MIN ? elapsed(s.t0) : 0);

/** What stands under the stage: how far the workout is, and everything that is not needed for every set. */
function more(s: Session, plan: Prescription[], k: string | null) {
  const g = sessionProgress(s, plan),
    mins = shownMins(s),
    ek = esc(k ?? '');
  return `<div class="smore"><div class="card sprog"><p class="sp1"><b class="num">${g.done}</b><span>of ${g.total} set${g.total === 1 ? '' : 's'}</span><span class="spt num" id="spmin"${mins ? '' : ' hidden'}>${mins} min</span></p>
  <div role="progressbar" aria-label="Sets done" aria-valuemin="0" aria-valuemax="${g.total}" aria-valuenow="${g.done}">${setMeter(plan.map(([x]) => (s.ex[x] ?? []).length), plan.map(([x]) => (s.ex[x] ?? []).filter((y) => y.ok).length), plan.findIndex((x) => x[0] === k))}</div></div>
  ${planChanged(s) ? '<div class="card actcard"><span><b>You changed this workout</b></span><button class="ghost" data-act="keepplan">Keep for next time</button></div>' : ''}
  <div class="card slinks">${k ? `<button data-act="exchg" data-k="${ek}"><span>Change this exercise<small>Another one, or none</small></span>${goSvg}</button>` : ''}<button data-act="exadd"><span>Add an exercise</span>${goSvg}</button></div>
  ${k && g.done < g.total ? '<button class="ghost wide sfin" data-act="finish">Finish workout</button>' : ''}</div>`;
}
const WALK = '<div class="card"><h2>To finish: walk uphill</h2><p class="note">10 to 15&nbsp;min on the treadmill, at 10 to 12% incline and about 5&nbsp;km/h. Go easy enough to talk.</p></div>';

/** Every set is done: what was worked, and the way out. */
function endStage(s: Session, plan: Prescription[]) {
  const n = sessionProgress(s, plan).total,
    mins = shownMins(s);
  return `<div class="setw send">${tiles(s, plan, '')}<div class="sendm">${bodyMap(litBy(doneSets(s)), 'big')}</div><h2>Every set is done</h2><p class="num">${[exCount(plan.length), `${n} set${n === 1 ? '' : 's'}`, mins ? `${mins} min` : ''].filter(Boolean).join(', ')}</p>${uphill(s) ? WALK : ''}<div class="sgo"><button class="btn wide sfin" data-act="finish">Finish workout</button></div></div>`;
}

/** The workout in progress. `del` is the row with Delete workout, the last thing on the page. */
export function setStage(s: Session, del: string): string {
  const plan = planOf(s),
    on = onShow(s);
  if (!on) return `${endStage(s, plan)}${more(s, plan, null)}${del}`;
  const [k, i] = on,
    p = plan.find((x) => x[0] === k)!,
    rows = s.ex[k] ?? [],
    ek = esc(k),
    e = exOf(k),
    x = rows[i],
    last = lastSets(k, s),
    sec = isTimed(p[2]),
    kg = showsKg(k, rows, last) || hasLoad(s, k),
    unit = sec ? 'seconds' : 'reps',
    bar = kg && !sec && isBarbell(k, e.n),
    man = manStage(k, e.n),
    line = sayLine(s, k, i, last, p),
    grey = x ? (greyReps(rows, i, last, p[2]) ?? '') : '',
    key = (f: string) => `set:${k}|${i}|${f}`,
    lessR = sec ? '5 seconds less' : 'One rep less',
    moreR = sec ? '5 seconds more' : 'One rep more';
  return `<div class="setw${kg ? '' : ' one'}${man ? '' : ' noman'}${fits.ex === fitsNow(exDomId(k)) ? wayOf(fits.way) : ''}" id="${exDomId(k)}" role="group" aria-label="${esc(e.n)}">${tiles(s, plan, k)}
  <div class="exstage">${man}<button class="ghost show" data-act="exshow" data-k="${ek}">${e.c.length ? `How to${say('do', k)}` : `History${say('of', k)}`}</button><div class="srest" id="srest">${restHtml()}</div></div>
  <div class="ssay">${line}</div>
  ${!x ? '' : kg ? `<div class="snum">${numBox(s, k, i, 'kg', sec || isBodyweight(k) ? KG_IF_ANY : 'kg')}${turnRow(key('r'), lessR, moreR, numBox(s, k, i, 'r', unit, grey), ' sreps')}</div>${turnRow(key('kg'), 'Less weight', 'More weight')}${bar ? `<div class="barrow">${lineRow('', plateLine(k, rows), ON_BAR, 'Each side', true)}${barPic(sideOfBar(k, onBar(rows)))}</div>` : ''}` : `<div class="snum">${numBox(s, k, i, 'r', unit, grey)}</div>${turnRow(key('r'), lessR, moreR)}`}
  ${setTabs(s, k, i, sec)}
  <div class="sgo">${!x ? `<button class="btn wide" data-act="addset" data-k="${ek}">Add a set</button>` : x.ok ? goOn(s, plan, k) : `<button class="btn wide" data-act="tickset" data-k="${ek}|${i}">Set ${i + 1} done</button>`}</div>
  ${bar ? lineRow('warm', warmLine(k, rows), 'Warm up: ', 'Warm up') : ''}${!kg && canLoad(k) ? `<button class="link wload" data-act="addkg" data-k="${ek}">Add a weight${say('to', k)}</button>` : ''}</div>${more(s, plan, k)}${del}`;
}

const cur = () => (S?.active ? S.lifts[S.active] : null);
/** After a set was ticked: the tick is drawn on its tab, wherever the page went on to. */
export function tickTab(k: string) {
  const tab = document.querySelector(`#view .stabs [data-act="setat"][data-k="${CSS.escape(k)}"]`);
  flash(tab);
  burst(tab?.querySelector('svg'));
}
/** A number of a set that was done is another one now: its tab says so. */
export function paintTabs(s: Session, k: string) {
  const el = $('#view .stabs'),
    on = el && onShow(s);
  if (!on || on[0] !== k) return;
  el.outerHTML = setTabs(s, k, on[1], isTimed(planOf(s).find((x) => x[0] === k)?.[2] ?? ''));
  fitTabs();
  showTab();
}

/**
 * The tabs of the sets: no number is cut at an edge, where 102.5 read as 02.5. Where the row does not fit, the weight of a done set stands over its
 * reps, and what is still too many goes by whole tabs (`--tw`).
 */
export function fitTabs(seg = $('#view .stabs .seg')) {
  if (!seg?.clientWidth) return;
  const spills = () => seg.scrollWidth > seg.clientWidth;
  seg.classList.remove('two');
  seg.style.removeProperty('--tw');
  if (!spills()) return;
  seg.classList.add('two');
  if (!spills()) return;
  const least = Math.max(...[...seg.querySelectorAll<HTMLElement>('button')].map((b) => b.offsetWidth));
  seg.style.setProperty('--tw', `${seg.clientWidth / Math.max(1, Math.floor(seg.clientWidth / least))}px`);
}
/** The least the coach is shown with (px): the clock of a rest, its bar and its two buttons stand beside him. */
const LEAST = 106;
const MOST = 440;
/** Less than this beside the coach, and the clock is smaller (px). */
const CLOCK = 139;
/** The line of words: as high as it is without need of more, in the smaller rows, and as high as the question after a set (px). */
const LINE = 52;
const LINE_LOWER = 46;
const ASKED = 69;
/** At least so much between the sets and the button (px), and so much that the first line under the button is seen over the tab bar. */
const NEAR = 4;
const PEEK = 37;
/** The plates of a bar (px). They count for every exercise, or the small pictures would change their size from one to the next. */
const PLATES = 36;

/** How much higher than usual the line of words is (px). */
const over = (said: number, lower: boolean) => Math.max(0, said - (lower ? LINE_LOWER : LINE));
/**
 * How high the coach stands where `room` px are left for him beside a line of words `said` px high, or null where that is too little. The question that
 * comes after a set takes its room from him, so he only stands where there is enough for both.
 */
export function coachHeight(room: number, said: number, lower: boolean): number | null {
  const least = LEAST + Math.max(0, ASKED - said);
  return room < least ? null : Math.min(MOST - over(said, lower), Math.max(least, room - PEEK));
}

/** How the page of an exercise fits: as it is, with smaller rows, or without the coach. A page drawn again starts from what fitted the same exercise on
    the same screen, or a slow phone would lay it out three times for every tap. */
const WAYS = ['', 'lower', 'lowest'];
let fits = { ex: '', screen: '', way: '' };
const wayOf = (way: string) => ({ lower: ' lower', lowest: ' lower lowest' })[way] ?? '';
const fitsNow = (id: string) => `${id} ${typeof document === 'undefined' ? '' : document.documentElement?.style?.getPropertyValue?.('--ts')}`;
/** Where the button that logs a set ends on the screen. The keyboard lies over the page only for a while, so it moves nothing. */
let foot = { wide: 0, y: 0 };

/**
 * The page of a set fits on the phone: the button that logs it covers none of the sets, and stands in the same place whatever was asked or answered. The
 * coach gets what is left. Measured, for much takes room: a long name, larger text, and the phone's own bars, which lie over the page. A media
 * query counted those as room, and on a phone 720 px high the button lay on the sets (31 December 2026).
 */
export function fitRoom(el = $('#view .setw:not(.send)')) {
  const part = (s: string) => el?.querySelector<HTMLElement>(s),
    [stage, say, tabs, go] = ['.exstage', '.ssay', '.stabs', '.sgo'].map(part);
  if (!el || !stage || !say || !tabs?.offsetHeight || !go) return;
  // The rest stands on this page, so no bar lies over it. Coming back from another screen the page is measured before drawRest() (./train) says so.
  document.body.classList.remove('resting');
  const typing = document.body.classList.contains('kbd') || document.activeElement?.tagName === 'INPUT';
  if (!typing || foot.wide !== innerWidth) foot = { wide: innerWidth, y: document.documentElement.clientHeight - (parseFloat(getComputedStyle(go).bottom) || 0) };
  const set = (at: HTMLElement, k: string, px: number) => at.style.setProperty(k, `${Math.round(px)}px`),
    // A screen that is still coming in is drawn up to 12 px lower than it will stand (body.enter), and a rect says where it is drawn now. Arriving from
    // Settings the coach got that much less, and on a phone with little room the page took smaller rows and kept them.
    low = () => parseFloat(getComputedStyle(el).transform?.split(',')[5] ?? '') || 0,
    left = () => foot.y - go.offsetHeight - NEAR - tabs.getBoundingClientRect().bottom + low() - scrollY + stage.offsetHeight,
    ex = fitsNow(el.id),
    screen = `${foot.wide} ${foot.y}`,
    from = fits.ex === ex && fits.screen === screen ? WAYS.indexOf(fits.way) : 0;
  for (const way of WAYS.slice(from)) {
    for (const x of WAYS.slice(1)) el.classList.toggle(x, wayOf(way).includes(` ${x}`));
    fits = { ex, screen, way };
    const room = left(),
      said = say.offsetHeight,
      lower = !!way;
    // Without him the line of words is as high as the question after a set, where there is that much: so that one moves nothing either.
    if (way === 'lowest') return set(say, '--say', Math.max(LINE_LOWER, Math.min(ASKED, said + room)));
    if (coachHeight(room - (lower || part('.barrow') ? 0 : PLATES), said, lower) == null) continue;
    const high = coachHeight(room, said, lower)!;
    set(stage, '--mh', high);
    set(stage, '--ask', over(said, lower));
    set(say, '--say', ASKED);
    stage.classList.toggle('low', high - Math.max(0, ASKED - said) < CLOCK);
    return;
  }
}
/** The tabs and the page fit, and the set on show is in sight. */
export function fitStage() {
  fitTabs();
  fitRoom();
}

/** The set on show is in sight, and the row stops at the edge of a tab. */
function showTab() {
  const seg = $('#view .stabs .seg');
  if (!seg?.clientWidth) return;
  const tabs = [...seg.querySelectorAll<HTMLElement>('button')],
    at = tabs.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  if (at < 0) return;
  const n = Math.max(1, Math.round(seg.clientWidth / (tabs[at].offsetWidth || 1))),
    first = Math.max(0, Math.min(at - ((n - 1) >> 1), tabs.length - n));
  seg.scrollLeft = tabs[first].offsetLeft - tabs[0].offsetLeft;
}

act({
  /** Another exercise of the workout, in any order. */
  exat(k) {
    const s = cur();
    if (!s) return;
    haptic('tap');
    lookAt(s, k);
    render(true);
  },
  /** Another set, to look at or to change, or the next one to do. */
  setat(k) {
    const s = cur(),
      j = k.lastIndexOf('|');
    if (!s) return;
    haptic('tap');
    lookAt(s, k.slice(0, j), +k.slice(j + 1));
    render(true);
  },
});

/** The number a step further: whole reps, five seconds, and kilos in the steps a gym has. An empty bar weighs 20 kg, so that is where a barbell begins. */
export function stepOf(v: number, dir: -1 | 1, f: 'kg' | 'r', timed = false, barbell = false): number {
  if (f === 'kg' && barbell && dir > 0 && v < 20) return 20;
  const step = f === 'r' ? (timed ? 5 : 1) : (dir > 0 ? v < 10 : v <= 10) ? 1 : 2.5,
    to = dir > 0 ? Math.floor(v / step + 1e-6) * step + step : Math.ceil(v / step - 1e-6) * step - step;
  return Math.max(0, Math.min(f === 'kg' ? 1000 : timed ? 3600 : 1000, +to.toFixed(2)));
}
/** The number a finger is turning at this moment. */
let held = '';
const boxOf = (key: string) => document.querySelector<HTMLInputElement>(`#view [data-set="${CSS.escape(key)}"]`);
/** A turn of the wheel or a tap on + is the same as typing the number: the box says so to whoever listens to it. */
onTurn(
  'set',
  (key, dir, end) => {
    const box = boxOf(key),
      s = cur();
    if (!box || !s) return false;
    const [k, , f] = [key.split('|').slice(0, -2).join('|'), '', key.slice(key.lastIndexOf('|') + 1) as 'kg' | 'r'],
      was = num(box.value) ?? num(box.placeholder) ?? 0,
      now = stepOf(was, dir, f, isTimed(planOf(s).find((x) => x[0] === k)?.[2] ?? ''), isBarbell(k, exOf(k).n));
    if (now === was && box.value) return false;
    if (held !== key) gripKg(key); // what it weighed before the finger came
    held = end ? '' : key;
    box.value = String(now);
    box.dispatchEvent(new Event('input', { bubbles: true }));
    if (end) box.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  },
  (key) => {
    held = '';
    boxOf(key)?.dispatchEvent(new Event('change', { bubbles: true }));
  },
);

if (typeof document !== 'undefined') {
  // The box is as wide as its number, so the unit stands right after it.
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.set) t.closest<HTMLElement>('.sbox')?.style.setProperty('--w', String(numEms(t.value || t.placeholder || '0')));
  });
  // The picture of the exercise on show is never out of sight, however many there are.
  drawn.push(() => {
    const on = $('#view .tls [aria-pressed=true]'),
      strip = on?.closest<HTMLElement>('.tlstrip');
    if (on && strip) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    showTab();
  });
  // A phone that was turned, or a window made narrower.
  if (typeof addEventListener === 'function') addEventListener('resize', () => (fitStage(), showTab()));
  // The words are as wide as they are only once their font is there.
  void document.fonts?.ready?.then(() => (fitStage(), showTab()));
}
