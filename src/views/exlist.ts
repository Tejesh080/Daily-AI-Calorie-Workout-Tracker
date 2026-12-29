// The exercises with a search, a muscle and the equipment to choose by. One list for every place that needs an exercise: the Exercises
// part of Train, a workout that gets one more or another one, a workout put together from nothing, and the plan (owner, 29 December
// 2026: "why does it feel so hard to find a workout search for a workout and then log it properly").
import { S, act, keepFocus } from '../app';
import { commonExercise, commonOf, knownExercise, saysWorkout, sportOf } from '../data/names';
import { findMoves, howManyMoves, lastTimes, ownMoves, perMuscle, type Filter, type LastTime } from '../exsearch';
import { exThumb } from '../illustrations';
import { boxToTop } from '../keyboard';
import { mainMuscle, musclePic } from '../musclepics';
import { GROUPS, type Group } from '../muscles';
import { haptic } from '../native';
import { exOf, setText } from '../session';
import { onTheWay } from '../setline';
import { moveOf, type SetRow } from '../state';
import { dayLabel, esc, tickSvg } from '../util';
import { sportIcon } from './sporticons';
import { pickPill } from './statblock';

export interface Finder extends Filter {
  id: string;
  /** The whole list was asked for. */
  all: boolean;
}
/** What a place does with the list: how it draws a row, what a name nobody knows can be used for, and the exercises it puts first. */
export interface Place {
  f: Finder;
  row: (k: string, small: string) => string;
  own?: { act: string; says: (name: string) => string };
  first?: () => { title: string; ks: string[] };
  skip?: () => ReadonlySet<string>;
  /** What stands over the list for the words that were typed. */
  top?: (q: string) => string;
  /** Whether a line of sets can be logged from here: then one on the way is told what is missing. */
  lines?: () => boolean;
  /** A plan has no walks and no sport in it: there a search for "running" finds none. */
  noSport?: true;
}
const places: Record<string, Place> = {};
/** Makes a place known by its id, so that typing in its box finds it. */
export const place = (id: string, p: Omit<Place, 'f'>): Place => (places[id] = { f: { id, q: '', g: '', gear: '', all: false }, ...p });
/** Draws again what a place shows, if it is on the screen. */
export const drawPlace = (id: string) => void (places[id] && drawFound(places[id]));
/** Puts a list back to how it begins. */
export const freshPlace = (id: string) => void (places[id] && freshList(places[id]));
export const freshList = (p: Place) => void Object.assign(p.f, { q: '', g: '', gear: '', all: false });

const GEARS: [Filter['gear'], string][] = [['', 'Any equipment'], ['none', 'No equipment'], ['dumbbells', 'Dumbbells'], ['barbell', 'Barbell'], ['cable', 'Cable'], ['machine', 'Machine'], ['bar', 'Pull-up bar'], ['band', 'Band'], ['kettlebell', 'Kettlebell'], ['chair', 'Chair']];
export const searchSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>';
export const goSvg = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

const best = (sets: SetRow[]) => sets.reduce((a, b) => ((+b.kg || 0) > (+a.kg || 0) || ((+b.kg || 0) === (+a.kg || 0) && +b.r > +a.r) ? b : a));
/** The line under a name: when it was done last and the best set of that day, or the muscles it works. */
const under = (k: string, last?: LastTime) => (last ? `${dayLabel(last.date)}, ${setText(best(last.sets), last.timed).replace(/ /g, '\u00a0')}` : exOf(k).m);

/** One row of the list. `on`: it is taken already, in a list where several can be taken. */
export function moveRow(k: string, doing: string, small: string, o: { on?: boolean; armed?: string } = {}): string {
  const n = exOf(k).n;
  return `<button class="ri to expic${o.on ? ' on' : ''}" data-act="${doing}" data-k="${esc(k)}"${o.on == null ? '' : ` aria-pressed="${o.on}"`}>${exThumb(k, n)}<b>${esc(n)}</b><small${o.armed ? ' class="armed"' : ''}>${o.armed ?? esc(small)}</small>${o.on == null ? goSvg : `<span class="exin${o.on ? '' : ' off'}">${o.on ? tickSvg : ''}</span>`}</button>`;
}

/** A walk or a sport that was looked for among the exercises: it is logged in minutes, from here (“running” found nothing until 29 December 2026). */
const sportRow = (name: string) => `<div class="res exsport"><button class="ri to expic" data-act="actfor" data-k="${esc(name)}">${sportIcon(name)}<b>${esc(name)}</b><small>${saysWorkout(name) ? 'Logged in minutes' : 'Walk or sport, logged in minutes'}</small>${goSvg}</button></div>`;

const howMany = (n: number) => `${n} ${n === 1 ? 'exercise' : 'exercises'}`;
/** The exercises that were done last: most of what is logged is one of them. */
export const lately = () => ({ title: 'Done lately', ks: [...lastTimes().keys()] });
/** A list nobody typed a word for: every muscle under its name, and for one muscle what has a how-to first. */
function browse(f: Finder, ks: string[], rows: (ks: string[]) => string): string {
  const part = (title: string, x: string[]) => (x.length ? `<h3 class="exh3">${title}</h3>${rows(x)}` : ''),
    main = (k: string) => mainMuscle(exOf(k).m);
  if (!f.g) return `${GROUPS.map((g) => part(g, ks.filter((k) => main(k) === g))).join('')}${part('Forearms and shins', ks.filter((k) => !main(k)))}`;
  const bare = ks.filter((k) => commonOf(k));
  return `${rows(ks.filter((k) => !commonOf(k)))}${part('More, without a how-to', bare)}`;
}
/** What the list shows now: what was found, or before anything was asked the exercises done last and the muscles to choose from. */
function results(p: Place): string {
  const { f } = p,
    when = lastTimes(),
    skip = p.skip?.() ?? new Set<string>(),
    rows = (ks: string[]) => `<div class="res">${ks.map((k) => p.row(k, under(k, when.get(k)))).join('')}</div>`,
    q = f.q.trim(),
    home = moveOf(S.prefs) === 'home';
  if (q || f.g || f.gear || f.all) {
    const look = (words: string) => findMoves({ ...f, q: words }, q ? when : new Map(), home).filter((k) => !skip.has(k)),
      whole = look(f.q),
      // “bench 40” or “bench 40 3x8”: no name has the numbers in it, so the exercise is looked for without them.
      way = q && !whole.length ? onTheWay(q) : null,
      ks = way ? look(way.name) : whole,
      sport = q && !p.noSport && !f.g && !f.gear ? sportOf(q) : null,
      // A name of three letters and more that the app does not know can be used as it is.
      own = p.own && q.length > 2 && !way && !sport && !knownExercise(q) && !commonExercise(q) && !ownMoves().some((k) => exOf(k).n.toLowerCase() === q.toLowerCase()) ? `<button class="ghost wide exownb" data-act="${p.own.act}" data-k="${esc(q)}">${p.own.says(esc(q))}</button>` : '';
    const none = sport ? '' : `<p class="empty">${q ? `No exercise with “${esc(q)}”${f.g || f.gear ? ' for what you chose' : ''}.` : 'No exercise for both. Choose another muscle or other equipment.'}</p>`,
      found = `${ks.length ? `<p class="note exn">${howMany(ks.length)}</p>${q ? rows(ks) : browse(f, ks, rows)}` : none}`,
      go = sport ? sportRow(sport.name) : '';
    const top = q ? (p.top?.(q) ?? '') : '';
    // A line that was understood, or a workout by its name, needs no word that no exercise is called that.
    const line = top.includes('wline'),
      hint = way?.says && p.lines?.() ? `<p class="note exhint">${way.says}</p>` : '';
    return `${top}${hint}${line || (top && !ks.length) ? go : sport?.whole ? go + found : found + go}${line ? '' : own}`;
  }
  const first = (p.first ?? lately)(),
    lead = first.ks.filter((k) => !skip.has(k)).slice(0, 5);
  return `${lead.length ? `<h3 class="exh3">${first.title}</h3>${rows(lead)}` : ''}
  <h3 class="exh3">By muscle</h3><div class="exmus">${perMuscle().map((x) => `<button class="exm" data-act="exmus" data-k="${f.id}|${x.g}"><span><b>${x.g}</b><small class="num">${x.n}<span class="sr"> exercises</span></small></span><img src="${musclePic(x.g)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
  <button class="ghost wide" data-act="exall" data-k="${f.id}">See all ${howManyMoves()} exercises</button>`;
}

/** The search box, the two choices and the list under them. */
export function finderHtml(p: Place): string {
  const { f } = p,
    line = p.lines?.(),
    muscles: [string, string][] = [['', 'Any muscle'], ...GROUPS.map((g): [string, string] => [g, g])];
  return `<div class="exf" role="search" data-finder="${f.id}"><label class="exq">${searchSvg}<input type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" maxlength="40" placeholder="${line ? 'e.g. bench, or bench 40 3x8' : 'Search exercises'}" aria-label="Search exercises${f.id === 'lib' ? ' and workouts' : ''}${line ? ', or type what you did' : ''}" data-exq="${f.id}" value="${esc(f.q)}"></label>
  <div class="xpicks">${pickPill(`exg-${f.id}`, 'Muscle', muscles, f.g)}${pickPill(`exe-${f.id}`, 'Equipment', GEARS, f.gear)}${f.g || f.gear || f.all ? `<button class="chip" data-act="exclear" data-k="${f.id}">Clear<span class="sr"> the choices</span></button>` : ''}</div>
  <p class="sr" role="status"></p><div class="exres">${results(p)}</div></div>`;
}
const home = (id: string) => (typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(`[data-finder="${id}"]`));
/** Draws only what is under the box: the box keeps its cursor, and a screen reader hears how many there are. */
export function drawFound(p: Place) {
  const el = home(p.f.id),
    list = el?.querySelector('.exres');
  if (!el || !list) return;
  keepFocus(() => (list.innerHTML = results(p)));
  const said = el.querySelector('[role=status]');
  if (said) said.textContent = p.f.q.trim() ? foundSays(list) : '';
}
/** What a screen reader hears of the list: the line that was understood or what is missing in it, a sport, and how many workouts and exercises there are. */
export function foundSays(list: Element): string {
  const says = (q: string) => list.querySelector(q)?.textContent?.trim() ?? '',
    sport = says('.exsport b'),
    works = list.querySelector('.wlist')?.childElementCount;
  return [[says('.wline b'), says('.wline small')].filter(Boolean).join(', '), says('.exhint'), sport && `${sport}, logged in minutes`, works && `${works} ${works === 1 ? 'workout' : 'workouts'}`, says('.exn')].filter(Boolean).join('. ') || 'No exercise found';
}
/** Draws the box and the choices too. The button that was tapped is gone then: whoever goes by keys or a screen reader is put at the list. */
function drawFinder(p: Place) {
  const el = home(p.f.id),
    held = !!el?.contains(document.activeElement);
  if (el) el.outerHTML = finderHtml(p);
  if (held) home(p.f.id)?.querySelector<HTMLElement>('.exres button')?.focus({ preventScroll: true });
}

act({
  exmus(k) {
    const [id, g] = k.split('|'),
      p = places[id];
    if (!p || !GROUPS.includes(g as Group)) return;
    p.f.g = g as Group;
    haptic('tap');
    drawFinder(p);
    home(id)?.scrollIntoView?.({ block: 'start' });
  },
  exall(id) {
    const p = places[id];
    if (!p) return;
    p.f.all = true;
    drawFinder(p);
  },
  exclear(id) {
    const p = places[id];
    if (!p) return;
    freshList(p);
    drawFinder(p);
  },
});
if (typeof document !== 'undefined') {
  let wait: number | undefined;
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement,
      p = places[t.dataset?.exq ?? ''];
    if (!p) return;
    p.f.q = t.value;
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      drawFound(p);
      if (t.value.trim()) boxToTop(t);
    }, 90);
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement,
      [, what, id] = /^ex([ge])-(\w+)$/.exec(t.id ?? '') ?? [],
      p = places[id ?? ''];
    if (!p || t.tagName !== 'SELECT') return;
    if (what === 'g') p.f.g = GROUPS.includes(t.value as Group) ? (t.value as Group) : '';
    else p.f.gear = (GEARS.find(([k]) => k === t.value)?.[0] ?? '') as Filter['gear'];
    haptic('tap');
    drawFinder(p);
    document.getElementById(t.id)?.focus({ preventScroll: true });
  });
  // The keyboard's search key puts the keyboard away, so the list can be seen.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLInputElement;
    if (e.key === 'Enter' && t.dataset?.exq) t.blur();
  });
}
