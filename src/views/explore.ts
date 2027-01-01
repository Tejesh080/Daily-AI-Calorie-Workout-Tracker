import { S, act, go, openSheet, render, renderSheet, roomOf, save, sheetView, showMore, tab, view } from '../app';
import { putDown } from '../effects';
import { fitting, room, type Fits } from '../fits';
import { boxToTop } from '../keyboard';
import { KINDS, bestOf, canLeaveOut, dishGrams, findDishes, foodWith, leftOut, menu, ofKind, ofTheDay, quarter, searchDishes, sortDishes, theyLeftOut, type DishSort, type MenuDish } from '../menu';
import { joinNames } from '../names';
import { haptic } from '../native';
import { DIETS, dietOf } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, backSvg, esc, fmt, today, xSvg } from '../util';
import { faceOf } from './dishpic';
import { resetStage, stageHtml } from './dishstage';
import { searchSvg } from './exlist';
import { mealTabs, searchFoods } from './food';
import { MEAL_ROOM, dishPlus, goSvg, ofToday, sidesOf } from './menudish';
import { pickPill, seg } from './statblock';
import { slotNow } from './today';

// Meals: finding a dish. One meal at a time, the one of this hour first: a few dishes that fit what is left of today, one large and the others as tiles
// (src/views/dishstage.ts), others every day; then those with the most protein or the fewest calories, then kinds of dish. "All" opens the whole list, and
// the round button at the top searches by dish or ingredient. Every list is in the order it says, by the numbers on its rows, and the + on a dish adds it to
// the meal that was chosen.

/** `meal`: the one chosen (none yet: the meal of this time of day). `find`: the search is open. `q`: what is typed. `n`: how many are shown. */
const E = { meal: null as Slot | null, by: 'protein' as DishSort, find: false, q: '', n: 20 };
/** The list that is open (`#dishes`): all dishes, those that fit today, with the most protein or the fewest calories, or of a kind ("k:paneer"), of one meal or of any. `fits`: what fitted when the list was opened, so that a dish logged from it leaves the rest where it is. */
type Of = 'all' | 'fit' | DishSort | `k:${string}`;
const L = { fits: null as Fits | null, of: 'all' as Of, meal: '' as Slot | '', sort: 'protein' as DishSort, n: 20, eats: '' };
const PAGE = 20;
/** What the dishes on show were worked out for: another meal, another way of eating or a new day has other dishes. */
let rowOf = '',
  /** The dishes that fit when they were first drawn. They stay while they are looked through: one that was added must not swap the others under the finger. */
  fits: Fits | null = null;
/** Back on Meals, what fits is worked out anew. */
export const refit = () => (rowOf = '');
export function resetExplore() {
  resetStage();
  rowOf = '';
  Object.assign(E, { meal: null, by: 'protein', find: false, q: '', n: PAGE });
  Object.assign(L, { fits: null, of: 'all', meal: '', sort: 'protein', n: PAGE });
}
/** Whether what was typed is searched for. */
export const searching = () => !!E.q.trim();
/** Whether the search is open, with words in it or not: Back closes it before it leaves Meals. */
export const finding = () => E.find || searching();
export function closeSearch() {
  E.find = false;
  E.q = '';
}

const LIST = { all: 'All dishes', fit: 'Fits today', protein: 'High protein', kcal: 'Lighter' };
const kindOf = (of: Of) => KINDS.find((x) => `k:${x.k}` === of);
const listName = (of: Of) => kindOf(of)?.label ?? LIST[of as keyof typeof LIST];
const ORDER: Record<DishSort, string> = { protein: 'Most protein first', kcal: 'Fewest calories first' };
/** The meal that was chosen, or the one of this time of day: where every + of Meals adds to. */
export const chosen = () => E.meal ?? slotNow();
roomOf.meals = () => MEAL_ROOM[chosen()];
roomOf.dishes = () => MEAL_ROOM[L.meal || chosen()];
roomOf.eats = () => (tab === 'dishes' ? roomOf.dishes() : roomOf.meals());
export const MANY: Record<Slot, string> = { b: 'breakfasts', l: 'lunches', s: 'snacks', d: 'dinners' };
const ONE: Record<Slot, string> = { b: 'breakfast', l: 'lunch', s: 'snack', d: 'dinner' };
const of = (s: Slot) => menu().filter((d) => d.slots.includes(s));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What every dish of a list has: "36 g protein or more", "436 kcal or less". */
const bound = (by: DishSort, ds: readonly MenuDish[]) => (by === 'protein' ? `${Math.min(...ds.map((d) => d.protein))}&nbsp;g protein or more` : `${fmt(Math.max(...ds.map((d) => d.kcal)))}&nbsp;kcal or less`);

const dietLabel = () => DIETS.find((d) => d.v === dietOf(S.profile ?? {}))!.label;
const dietWord = () => (dietLabel() === 'Jain' ? 'Jain' : dietLabel().toLowerCase());
/** Two sliders: how someone eats is set there, and which foods they leave out. */
const tuneSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8H11M17 8h3.5M3.5 16H7M13 16h7.5"/><circle cx="14" cy="8" r="3"/><circle cx="10" cy="16" r="3"/></svg>';

// ---------- a dish as it is shown ----------
/** How much of a dish that fits only in part: "215 g". */
const amountOf = (d: MenuDish) => `${fmt(dishGrams(d))}&nbsp;g`;
const meal = (s?: Slot) => (s ? ` data-s="${s}"` : '');
const part = (d: MenuDish) => (d.n ? ` data-n="${d.n}"` : '');
/** What was typed, in ink, where it stands in a name. */
function marked(text: string, q: string): string {
  const ws = q.split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!ws.length) return esc(text);
  return text
    .split(new RegExp(`(${ws.join('|')})`, 'gi'))
    .map((x, i) => (i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)))
    .join('');
}
interface RowOpts { act?: string; slot?: Slot; q?: string; mixed?: boolean; over?: string; plus?: Slot }
/**
 * A dish in a list. The number the list goes by stands large in a column of its own, so its order can be seen; the other
 * one is under the name, with the meal it is made for where a list mixes them. `plus`: the meal its + adds to.
 */
export function dishRow(d: MenuDish, by: DishSort, o: RowOpts = {}) {
  const p = by === 'protein',
    q = o.q ?? '',
    why = q && foodWith(d, q);
  return `<li><button class="xrow" data-act="${o.act ?? 'mdish'}" data-k="${esc(d.name)}"${meal(o.slot)}${part(d)}>${faceOf(d, 'psm')}<span class="xrt"><span class="xrn">${o.over ? `<small class="xov">${o.over}</small>` : ''}<b>${marked(d.title, q)}</b>${d.rest ? `<small>${marked(d.rest, q)}</small>` : ''}${why ? `<small>Made with ${marked(why, q)}</small>` : ''}<small class="num"><b>${p ? `${fmt(d.kcal)}&nbsp;kcal` : `${d.protein}&nbsp;g protein`}</b>${d.n ? `, ${amountOf(d)}` : ''}${o.mixed ? `, ${sidesOf(d)}` : ''}</small></span><span class="xrk num"><b>${p ? `${d.protein}<small>g</small>` : fmt(d.kcal)}</b><small>${p ? 'protein' : 'kcal'}</small></span></span></button>${o.plus ? dishPlus(d, o.plus) : ''}</li>`;
}
function rows(ds: readonly MenuDish[], by: DishSort, o: RowOpts = {}) {
  const t = ofToday();
  return `<ul class="xlist">${ds.map((d) => dishRow(d, by, { plus: o.slot ?? chosen(), ...o, over: t.get(d.name) })).join('')}</ul>`;
}

// ---------- the page ----------
/** Kinds of dish, each with a picture: the way to paneer or dosa without typing. */
function kinds() {
  const has = KINDS.map((x) => ({ ...x, ds: ofKind(x.k) })).filter((x) => x.ds.length);
  // Each with a dish of its kind, a plain one: “Paneer curry”, not a chilla that has paneer in it.
  const plain = (ds: readonly MenuDish[]) => ds.reduce((a, b) => (b.title.length < a.title.length ? b : a));
  return has.length
    ? `<section class="xsec"><h2>Kinds of dish</h2><div class="xkinds" role="group" aria-label="Kinds of dish">${has.map((x) => `<button class="fthing" data-act="dishes" data-k="k:${x.k}">${faceOf(plain(x.ds), 'psm')}<b>${x.label}</b></button>`).join('')}</div></section>`
    : '';
}
/** How someone eats and what they leave out, in words, and the way to change it. */
function eatsRow() {
  const out = canLeaveOut().filter((o) => S.prefs.out?.includes(o.k)).map((o) => o.label.replace(/^\w/, (c) => c.toLowerCase())),
    without = out.length > 3 ? `${out.length} foods` : joinNames(out);
  return `<button type="button" class="xeats" data-act="exeats" aria-haspopup="dialog"><span><b>How you eat</b><small>${dietLabel()}${without ? `, without ${without}` : ''}</small></span>${goSvg}</button>`;
}
function landing() {
  const on = chosen(),
    all = of(on),
    row = `${on} ${dietLabel()} ${S.prefs.out ?? ''} ${today()}`;
  // Another meal, another way of eating or a new day has other dishes, and they are seen from the first one on.
  if (row !== rowOf) {
    resetStage();
    fits = fitting(on);
  } else if (room(on).left > fits!.left + 0.5) fits = fitting(on); // a food was taken out of the day, so more fits
  rowOf = row;
  // Once something was added from here fewer fit, and the last tile leads to all of them.
  const shelf = fits!.list.length ? fits!.list : all,
    fit = shelf !== all && room(on).left >= fits!.left,
    of5 = (by: DishSort) => bestOf(by, on, shelf === all ? undefined : shelf),
    best = of5(E.by),
    // No dish twice on the screen: what stands in the list below, whichever of the two is open, is not among those to look through.
    below = new Set([...of5('protein'), ...of5('kcal')].map((d) => d.name)),
    others = shelf.filter((d) => !below.has(d.name));
  // Leaving out milk, curd, nuts and a few more takes every breakfast or snack there is.
  if (!all.length) return `<div class="xnone"><p>Every ${ONE[on]} here has a food you leave out.</p><div class="row"><button class="ghost" data-act="exeats">Change what you leave out</button></div></div>${kinds()}${healthNote}`;
  return `${stageHtml(ofTheDay(others.length < 4 ? shelf : others, today(), 8), on, `${cap(MANY[on])} to look at`, fit ? { k: `fit ${on}`, n: fits!.list.length, of: `${MANY[on]} that fit today` } : { k: `all ${on}`, n: all.length, of: MANY[on] })}
  <section class="xsec"><h2 class="sr">${LIST[E.by]}</h2>${seg('exby', [['protein', LIST.protein], ['kcal', LIST.kcal]], E.by, 'By what they give')}
  <div class="xsub"><small>${cap(bound(E.by, best))}</small><button class="xmore" data-act="dishes" data-k="all ${on} ${E.by}"><span>All ${MANY[on]}</span>${goSvg}</button></div>
  ${rows(best, E.by, { slot: on })}</section>
  ${kinds()}${eatsRow()}${healthNote}`;
}
/** Under every page of dishes the app proposes. */
export const healthNote = '<p class="note endnote">General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.</p>';
/** What a search finds, or what to do when it finds nothing. */
function results() {
  const q = E.q.trim(),
    said = esc(q.length > 30 ? `${q.slice(0, 30)}…` : q),
    none = (text: string, more = '') => `<div class="xnone"><h2 class="sr">No dish found</h2><p>${text}</p><div class="row">${more}<button class="ghost" data-act="exfoods">Search all foods</button></div></div>`;
  // "Egg" for someone who eats veg: that is why there is none, and not eggplant either.
  if (leftOut(q)) return none(`Dishes with ${said} are left out, because you eat ${dietWord()}.`, '<button class="ghost" data-act="exeats">Change how you eat</button>');
  if (theyLeftOut(q)) return none(`You left out dishes with ${said}.`, '<button class="ghost" data-act="exeats">Change what you leave out</button>');
  const found = searchDishes(q),
    n = found.named.length + found.more.length,
    // What is called that, then what only comes with it.
    [first, then] = [found.named.slice(0, E.n), found.more.slice(0, Math.max(0, E.n - found.named.length))].map((ds) => (ds.length ? rows(ds, 'protein', { q, mixed: true, slot: chosen() }) : ''));
  if (!n) return none(`No dish with “${said}”. It may be among all foods, to log by itself.`);
  return `<section class="xsec"><h2>${counted(n)} with ${said}</h2><p class="xsaid">${ORDER.protein}</p>${first}${first && then ? `<h3 class="xthen">More with ${said}</h3>` : ''}${then}${more(n, E.n, 'exmore')}</section>`;
}
const counted = (n: number) => `${n} ${n === 1 ? 'dish' : 'dishes'}`;
const more = (total: number, n: number, a: string) => (total > n ? `<button class="ghost wide dmore" data-act="${a}">Show ${Math.min(PAGE, total - n)} more</button>` : '');

/** The four meals, and beside them the round button that opens the search and closes it. */
export const mealsTop = (side = '') => `<div class="xtop">${mealTabs('exmeal', chosen())}${side}</div>`;
export function exploreHtml() {
  const open = finding();
  return `${mealsTop(`<button type="button" class="x" data-act="exfind" aria-label="${open ? 'Close the search' : 'Search dishes and ingredients'}">${open ? xSvg : searchSvg}</button>`)}${
    open
      ? `<div class="xfind" role="search"><input id="exq" type="search" enterkeyhint="search" autocomplete="off" maxlength="60" placeholder="Dish or ingredient" aria-label="Search dishes and ingredients" value="${esc(E.q)}"><button class="chip xdiet" data-act="exeats" aria-haspopup="dialog"><span class="sr">How you eat and what you leave out: </span><span>${dietLabel()}</span>${tuneSvg}</button></div>`
      : ''
  }<p class="sr" role="status" id="exsaid"></p><div id="exres">${searching() ? results() : landing()}</div>`;
}

/** Shows what was typed. Only the part under the box is drawn: with the cursor in it, the screen itself waits. */
export function setSearch(q: string) {
  E.q = q;
  E.n = PAGE;
  redraw();
  const said = $('#exsaid');
  // Dishes that are left out are not shown, so they are not counted either: "egg" for someone who eats veg said that 2 were found.
  if (said) said.textContent = !searching() ? '' : leftOut(q) || theyLeftOut(q) ? 'No dish found' : `${counted(findDishes(q).length)} found`;
}
function redraw() {
  const el = $('#exres');
  if (!el) return;
  el.innerHTML = searching() ? results() : landing();
}

// ---------- a list ----------
function openList(of: string, meal: Slot | '', sort: DishSort) {
  const which = (of in LIST || KINDS.some((x) => `k:${x.k}` === of) ? of : 'all') as Of;
  const at = which === 'fit' ? meal || chosen() : meal;
  Object.assign(L, { fits: which === 'fit' ? fitting(at as Slot) : null, of: which, meal: at, sort, n: PAGE, eats: eatsNow() });
}
/** What the dishes that fit were worked out for, besides the log. */
const eatsNow = () => `${dietLabel()} ${S.prefs.out ?? ''} ${S.targets.kcal}`;
function listed(): MenuDish[] {
  // How someone eats can change with the list open, from its last row or from their other phone: a dish they left out stood on in “Fits today”.
  if (L.of === 'fit' && L.eats !== eatsNow()) Object.assign(L, { fits: fitting(L.meal as Slot), eats: eatsNow() });
  const meals = L.meal ? [L.meal] : SLOTS,
    inMeal = (ds: MenuDish[]) => ds.filter((d) => meals.some((s) => d.slots.includes(s)));
  if (L.of === 'fit') return sortDishes(L.fits?.list ?? [], L.sort);
  if (L.of === 'protein' || L.of === 'kcal') return sortDishes(quarter(L.of, meals), L.sort);
  return sortDishes(inMeal(kindOf(L.of) ? ofKind(L.of.slice(2)) : menu()), L.sort);
}
export function vDishes() {
  const ds = listed(),
    lists: [string, string][] = [...Object.entries(LIST), ...KINDS.filter((x) => L.of === `k:${x.k}` || ofKind(x.k).length).map((x): [string, string] => [`k:${x.k}`, x.label])];
  return `<section class="wrap meals"><h2 class="sr">Dishes</h2><div class="xpicks">${pickPill('dxmeal', 'Meal', [['', 'Any meal'], ...SLOTS.map((s): [string, string] => [s, SLOT_NAME[s]])], L.meal)}${pickPill('dxof', 'Which dishes', lists, L.of)}${pickPill('dxsort', 'Order', [['protein', 'Most protein'], ['kcal', 'Fewest calories']], L.sort)}</div>
  ${rows(ds.slice(0, L.n), L.sort, { slot: L.meal || undefined, mixed: !L.meal })}${ds.length ? '' : `<div class="xnone"><p>${L.of === 'fit' ? 'No dish is small enough for what is left of today.' : 'No dish here with what you eat and leave out.'}</p><div class="row"><button class="ghost" data-act="dishes" data-k="${L.of === 'fit' ? `kcal ${L.meal}` : 'all'}">${L.of === 'fit' ? 'See lighter dishes' : 'See all dishes'}</button></div></div>`}${more(ds.length, L.n, 'dxmore')}${eatsRow()}${healthNote}</section>`;
}
/** The list's name and one line that is true of every dish in it, whatever is chosen above it. */
export function dishesHead() {
  const ds = listed(),
    n = ds.length;
  const many = (m: Slot) => (n === 1 ? ONE : MANY)[m];
  const line = !n || L.of === 'all' || (kindOf(L.of) && !L.meal) ? counted(n) : L.of === 'fit' ? `${n} ${many(L.meal || 'd')} up to ${fmt(L.fits!.upTo)}\u00a0kcal` : L.of !== 'protein' && L.of !== 'kcal' ? `${n} ${many(L.meal as Slot)}` : L.meal ? `${n} ${MANY[L.meal]} with ${bound(L.of, ds).replace(/&nbsp;/g, '\u00a0')}` : `${counted(n)}, the ${L.of === 'protein' ? 'top' : 'lightest'} quarter of each meal`;
  return { title: L.of === 'all' && L.meal ? SLOT_NAME[L.meal] : listName(L.of), sub: line, extra: `<a class="pill back" href="#meals">${backSvg}<span class="sr">Back to </span>Meals</a>` };
}
view('dishes', vDishes, undefined, dishesHead);
/** One of the three choices over a list was made. */
export function pickList(id: string, value: string) {
  if (id === 'dxmeal') {
    const to = SLOTS.find((s) => s === value) ?? '';
    openList(!to && L.of === 'fit' ? 'all' : L.of, to, L.sort); // only one meal has a share of the day
  } else if (id === 'dxof') openList(value, L.meal, L.sort);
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
    if (!['dxmeal', 'dxof', 'dxsort'].includes(t.id)) return;
    haptic('tap');
    pickList(t.id, t.value);
    document.getElementById(t.id)?.focus({ preventScroll: true });
  });
}

// How someone eats, reached from the last line of the page and from the pill beside the search. It changes the dishes on this tab and never the targets.
sheetView('eats', () => ({
  title: 'How you eat',
  sub: 'Changes which dishes you see, not your targets',
  body: `${seg('mpdiet', DIETS.map((d) => [d.v, d.label]), dietOf(S.profile ?? {}), 'How you eat').replace('class="seg"', 'class="seg eats"')}${leaveOutHtml()}`,
}));
/** The foods they can leave out. What the app knows is the name of a dish and of its foods, so it promises no more. */
export function leaveOutHtml() {
  const out = S.prefs.out ?? [];
  return `<h3 class="eh">Leave out</h3><div class="chips wrapc" role="group" aria-label="Foods to leave out">${canLeaveOut().map((o) => `<button class="chip" data-act="exout" data-k="${o.k}" aria-pressed="${out.includes(o.k)}">${o.label}</button>`).join('')}</div>
  <p class="note">For foods you don’t like, not for an allergy: a gravy can hold more than its name says.</p>`;
}

act({
  mpdiet(k) {
    const d = DIETS.find((x) => x.v === k);
    if (!d || !S.profile) return;
    S.profile.diet = d.v;
    haptic('tap');
    save();
    render(true);
    renderSheet();
  },
  exmeal(k) {
    const was = chosen();
    E.meal = SLOTS.find((s) => s === k) ?? null;
    render(true);
    if (chosen() !== was) putDown($('.xdish.on .xpic'));
  },
  /** Opens the search with the cursor in it, in the same tap, or iPhones keep the keyboard shut. Open already, it is emptied and closed. */
  exfind() {
    const open = !finding();
    closeSearch();
    E.find = open;
    E.n = PAGE;
    render(true);
    if (open) $('#exq')?.focus();
  },
  exby(k) {
    E.by = k === 'kcal' ? 'kcal' : 'protein';
    render(true);
  },
  /** Opens a list: "protein d" is High protein, for dinner; "all d kcal" is every dinner, the fewest calories first. */
  dishes(k) {
    const [kind, slot, by = kind] = k.split(' ');
    openList(kind, SLOTS.find((s) => s === slot) ?? '', by === 'kcal' ? 'kcal' : 'protein');
    go('dishes');
    render(true);
  },
  /** Leaves a food out of all dishes, or takes it back in. The log and the targets stay as they are. */
  exout(k) {
    const was = S.prefs.out ?? [],
      out = canLeaveOut().map((o) => o.k).filter((x) => (x === k ? !was.includes(x) : was.includes(x)));
    if (out.length) S.prefs.out = out;
    else delete S.prefs.out;
    haptic('tap');
    save();
    render(true);
    renderSheet();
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
