import { S, act, drawn, go, openSheet, render, sheetView, showMore, view } from '../app';
import { boxToTop } from '../keyboard';
import { findDishes, foodWith, leftOut, menu, ofTheDay, quarter, searchDishes, sortDishes, varied, type DishSort, type MenuDish } from '../menu';
import { haptic } from '../native';
import { DIETS, dietOf } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, backSvg, esc, fmt, today } from '../util';
import { fillPlates, plateOf } from './dishpic';
import { searchFoods } from './food';
import { dishFacts, goSvg, ofToday, sidesOf } from './menudish';
import { healthNote } from './myplan';
import { seg } from './statblock';
import { slotNow } from './today';

// Explore, the first part of Meals: finding a dish. One meal at a time, the one of this hour first: a few dishes to look
// at, others every day, then those with the most protein or the fewest calories. "All" opens the whole list, and the box
// at the top searches by dish or ingredient. Every list is in the order it says, by the numbers on its rows.

/** `meal`: the one chosen (none yet: the meal of this time of day). `q`: what is typed. `n`: how many are shown. */
const E = { meal: null as Slot | null, by: 'protein' as DishSort, q: '', n: 20 };
/** The list that is open (`#dishes`): all dishes, those with the most protein or the fewest calories, of one meal or of any. */
const L = { of: 'all' as 'all' | DishSort, meal: '' as Slot | '', sort: 'protein' as DishSort, n: 20 };
const PAGE = 20;
/** How far the plates were swiped, and which row that was: drawn again, a row begins at its first plate. */
let swiped = 0,
  rowOf = '';
drawn.push(() => {
  const row = swiped ? $('.xshelf') : null;
  if (row) row.scrollLeft = swiped;
});
export function resetExplore() {
  swiped = 0;
  Object.assign(E, { meal: null, by: 'protein', q: '', n: PAGE });
  Object.assign(L, { of: 'all', meal: '', sort: 'protein', n: PAGE });
}
/** Whether a search is on the screen: Back empties it before it leaves Meals. */
export const searching = () => !!E.q.trim();

const LIST = { all: 'All dishes', protein: 'High protein', kcal: 'Lighter' };
const ORDER: Record<DishSort, string> = { protein: 'Most protein first', kcal: 'Fewest calories first' };
const MANY: Record<Slot, string> = { b: 'breakfasts', l: 'lunches', s: 'snacks', d: 'dinners' };
const of = (s: Slot) => menu().filter((d) => d.slots.includes(s));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What every dish of a list has: "36 g protein or more", "436 kcal or less". */
const bound = (by: DishSort, ds: readonly MenuDish[]) => (by === 'protein' ? `${Math.min(...ds.map((d) => d.protein))}&nbsp;g protein or more` : `${fmt(Math.max(...ds.map((d) => d.kcal)))}&nbsp;kcal or less`);

const dietLabel = () => DIETS.find((d) => d.v === dietOf(S.profile ?? {}))!.label;
const dietWord = () => (dietLabel() === 'Jain' ? 'Jain' : dietLabel().toLowerCase());
const downSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

// ---------- a dish as it is shown ----------
const meal = (s?: Slot) => (s ? ` data-s="${s}"` : '');
/** A dish to swipe to: its plate, its name, what comes with it, and its numbers, as in every other list. */
const card = (d: MenuDish, s: Slot) =>
  `<button class="xcard" data-act="mdish" data-k="${esc(d.name)}"${meal(s)}>${plateOf(d)}<b>${esc(d.title)}</b>${d.rest ? `<small>${esc(d.rest)}</small>` : ''}<small class="num">${dishFacts(d)}</small></button>`;

/** What was typed, in ink, where it stands in a name. */
function marked(text: string, q: string): string {
  const ws = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!ws.length) return esc(text);
  return text
    .split(new RegExp(`(${ws.join('|')})`, 'gi'))
    .map((x, i) => (i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)))
    .join('');
}
interface RowOpts { act?: string; slot?: Slot; q?: string; mixed?: boolean; over?: string }
/**
 * A dish in a list. The number the list goes by stands large in a column of its own, so its order can be seen; the other
 * one is under the name, with the meal it is made for where a list mixes them.
 */
export function dishRow(d: MenuDish, by: DishSort, o: RowOpts = {}) {
  const p = by === 'protein',
    q = o.q ?? '',
    why = q && foodWith(d, q);
  return `<li><button class="xrow" data-act="${o.act ?? 'mdish'}" data-k="${esc(d.name)}"${meal(o.slot)}>${plateOf(d, 'xpr')}<span class="xrt"><span class="xrn">${o.over ? `<small class="xov">${o.over}</small>` : ''}<b>${marked(d.title, q)}</b>${d.rest ? `<small>${marked(d.rest, q)}</small>` : ''}${why ? `<small>Made with ${marked(why, q)}</small>` : ''}<small class="num"><b>${p ? `${fmt(d.kcal)}&nbsp;kcal` : `${d.protein}&nbsp;g protein`}</b>${o.mixed ? `, ${sidesOf(d)}` : ''}</small></span><span class="xrk num"><b>${p ? `${d.protein}<small>g</small>` : fmt(d.kcal)}</b><small>${p ? 'protein' : 'kcal'}</small></span></span></button></li>`;
}
function rows(ds: readonly MenuDish[], by: DishSort, o: RowOpts = {}) {
  const t = ofToday();
  return `<ul class="xlist">${ds.map((d) => dishRow(d, by, { ...o, over: t.get(d.name) })).join('')}</ul>`;
}

// ---------- Explore ----------
/** A heading that is a choice: words of one size, the chosen one in ink, so nothing moves when another one is tapped. */
const head = (a: string, items: [string, string][], on: string, name: string) =>
  `<div class="xhead${items.length > 2 ? ' all' : ''}" role="group" aria-label="${name}">${items.map(([k, l]) => `<button data-act="${a}" data-k="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
/** The line under it: what is shown and in which order, and the way to all of them. */
const sub = (says: string, k: string, n: number, name: string) => `<div class="xsub"><small>${says}</small><button class="xall" data-act="dishes" data-k="${k}"><span>All ${n}<span class="sr"> ${name}</span></span>${goSvg}</button></div>`;

function landing() {
  const on = E.meal ?? slotNow(),
    all = of(on),
    best = quarter(E.by, [on]),
    row = `${on} ${dietLabel()} ${today()}`;
  // Another meal, another way of eating or a new day is another row, and it is seen from its beginning.
  if (row !== rowOf) swiped = 0;
  rowOf = row;
  return `<section class="xsec"><h2 class="sr">${SLOT_NAME[on]}</h2>${head('exmeal', SLOTS.map((s): [string, string] => [s, SLOT_NAME[s]]), on, 'Meal')}
  ${sub('A few to look at, others every day', `all ${on}`, all.length, MANY[on])}
  <div class="xshelf" role="group" aria-label="${cap(MANY[on])} to look at">${ofTheDay(all, today(), 8).map((d) => card(d, on)).join('')}<button class="xcard more" data-act="dishes" data-k="all ${on}">${plateOf(null)}<span><b class="num">${all.length}</b><span>See them all</span></span></button></div></section>
  <section class="xsec"><h2 class="sr">${LIST[E.by]}</h2>${head('exby', [['protein', LIST.protein], ['kcal', LIST.kcal]], E.by, 'By what they give')}
  ${sub(`${cap(MANY[on])} with ${bound(E.by, best)}, ${E.by === 'protein' ? 'most' : 'fewest'} first`, `${E.by} ${on}`, best.length, MANY[on])}
  ${rows(varied(best, 5), E.by, { slot: on })}</section>${healthNote}`;
}
/** What a search finds, or what to do when it finds nothing. */
function results() {
  const q = E.q.trim(),
    said = esc(q.length > 30 ? `${q.slice(0, 30)}…` : q),
    none = (text: string, more = '') => `<div class="xnone"><h2 class="sr">No dish found</h2><p>${text}</p><div class="row">${more}<button class="ghost" data-act="exfoods">Search all foods</button></div></div>`;
  // "Egg" for someone who eats veg: that is why there is none, and not eggplant either.
  if (leftOut(q)) return none(`Dishes with ${said} are left out, because you eat ${dietWord()}.`, '<button class="ghost" data-act="exeats">Change how you eat</button>');
  const found = searchDishes(q),
    n = found.named.length + found.more.length,
    // What is called that, then what only comes with it.
    [first, then] = [found.named.slice(0, E.n), found.more.slice(0, Math.max(0, E.n - found.named.length))].map((ds) => (ds.length ? rows(ds, 'protein', { q, mixed: true }) : ''));
  if (!n) return none(`No dish with “${said}”. It may be among all foods, to log by itself.`);
  return `<section class="xsec"><div class="sec"><h2>${counted(n)} with ${said}</h2></div><p class="xsaid">${ORDER.protein}</p>${first}${first && then ? `<h3 class="xthen">More with ${said}</h3>` : ''}${then}${more(n, E.n, 'exmore')}</section>`;
}
const counted = (n: number) => `${n} ${n === 1 ? 'dish' : 'dishes'}`;
const more = (total: number, n: number, a: string) => (total > n ? `<button class="ghost wide dmore" data-act="${a}">Show ${Math.min(PAGE, total - n)} more</button>` : '');

export const exploreHtml = () =>
  `<div class="xfind" role="search"><input id="exq" type="search" enterkeyhint="search" autocomplete="off" maxlength="60" placeholder="Dish or ingredient" aria-label="Search dishes and ingredients" value="${esc(E.q)}"><button class="chip xdiet" data-act="exeats" aria-haspopup="dialog"><span class="sr">How you eat: </span><span>${dietLabel()}</span>${downSvg}</button></div><p class="sr" role="status" id="exsaid"></p><div id="exres">${searching() ? results() : landing()}</div>`;

/** Shows what was typed. Only the part under the box is drawn: with the cursor in it, the screen itself waits. */
export function setSearch(q: string) {
  E.q = q;
  E.n = PAGE;
  redraw();
  const said = $('#exsaid');
  if (said) said.textContent = searching() ? `${counted(findDishes(q).length)} found` : '';
}
function redraw() {
  const el = $('#exres');
  if (!el) return;
  el.innerHTML = searching() ? results() : landing();
  fillPlates();
}

// ---------- a list ----------
function listed(): MenuDish[] {
  const meals = L.meal ? [L.meal] : SLOTS;
  return sortDishes(L.of === 'all' ? menu().filter((d) => meals.some((s) => d.slots.includes(s))) : quarter(L.of, meals), L.sort);
}
/** One of the two choices over a list: a pill with the phone's own list of choices behind it. */
function pick(id: string, name: string, items: [string, string][], on: string) {
  return `<span class="chip pickp"><span aria-hidden="true">${items.find(([k]) => k === on)![1]}</span>${downSvg}<select id="${id}" aria-label="${name}">${items.map(([k, l]) => `<option value="${k}"${k === on ? ' selected' : ''}>${l}</option>`).join('')}</select></span>`;
}
export function vDishes() {
  const ds = listed();
  return `<section class="wrap meals"><h2 class="sr">Dishes</h2><div class="xpicks">${pick('dxmeal', 'Meal', [['', 'Any meal'], ...SLOTS.map((s): [string, string] => [s, SLOT_NAME[s]])], L.meal)}${pick('dxsort', 'Order', [['protein', ORDER.protein], ['kcal', ORDER.kcal]], L.sort)}</div>
  ${rows(ds.slice(0, L.n), L.sort, { slot: L.meal || undefined, mixed: !L.meal })}${more(ds.length, L.n, 'dxmore')}${healthNote}</section>`;
}
/** The list's name and one line that is true of every dish in it, whatever is chosen above it. */
export function dishesHead() {
  const ds = listed(),
    n = ds.length;
  const line = L.of === 'all' ? counted(n) : L.meal ? `${n} ${MANY[L.meal]} with ${bound(L.of, ds).replace(/&nbsp;/g, '\u00a0')}` : `${counted(n)}, the ${L.of === 'protein' ? 'top' : 'lightest'} quarter of each meal`;
  return { title: L.of === 'all' && L.meal ? SLOT_NAME[L.meal] : LIST[L.of], sub: line, extra: `<a class="pill glass back" href="#meals">${backSvg}<span class="sr">Back to </span>Meals</a>` };
}
view('dishes', vDishes, undefined, dishesHead);
/** One of the two choices over a list was made. */
export function pickList(id: string, value: string) {
  if (id === 'dxmeal') L.meal = SLOTS.find((s) => s === value) ?? '';
  else if (value === 'protein' || value === 'kcal') L.sort = value;
  L.n = PAGE;
  render(true);
}

if (typeof document !== 'undefined') {
  let wait: number | undefined;
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id !== 'exq') return;
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      setSearch(t.value);
      if (searching()) boxToTop(t);
    }, 120);
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.id !== 'dxmeal' && t.id !== 'dxsort') return;
    haptic('tap');
    pickList(t.id, t.value);
    document.getElementById(t.id)?.focus({ preventScroll: true });
  });
  // Scrolling is not passed on from the row to the page, so it is heard on its way down.
  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target as Element;
      if (t.classList?.contains('xshelf')) swiped = t.scrollLeft;
    },
    { capture: true, passive: true },
  );
}

// How someone eats, reached from the pill beside the search. It changes the dishes on this tab and never the targets.
sheetView('eats', () => ({
  title: 'How you eat',
  sub: 'Changes which dishes you see, not your targets',
  body: seg('mpdiet', DIETS.map((d) => [d.v, d.label]), dietOf(S.profile ?? {}), 'How you eat').replace('class="seg"', 'class="seg eats"'),
}));

act({
  exmeal(k) {
    E.meal = SLOTS.find((s) => s === k) ?? null;
    render(true);
  },
  exby(k) {
    E.by = k === 'kcal' ? 'kcal' : 'protein';
    render(true);
  },
  /** Opens a list: "protein d" is High protein, for dinner. */
  dishes(k) {
    const [kind, slot] = k.split(' ');
    Object.assign(L, { of: kind === 'protein' || kind === 'kcal' ? kind : 'all', meal: SLOTS.find((s) => s === slot) ?? '', sort: kind === 'kcal' ? 'kcal' : 'protein', n: PAGE });
    go('dishes');
  },
  exmore() {
    E.n += PAGE;
    showMore('#exres .xrow', () => render(true));
  },
  dxmore() {
    L.n += PAGE;
    showMore('#view .xrow', () => render(true));
  },
  exeats: () => openSheet('eats'),
  /** The words that no dish has, in the search of all foods: paratha is there, and can be logged by itself. */
  exfoods: () => searchFoods(E.q.trim()),
});
