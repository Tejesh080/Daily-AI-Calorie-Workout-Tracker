import { S, act, render, save, showMore } from '../app';
import { mealName } from '../dish';
import { haptic } from '../native';
import { logged, undoable } from '../feedback';
import { whereLabel } from '../foodlog';
import { forGrams, portionCount, type Food } from '../foods';
import { emptyState } from '../illustrations';
import { copyEntries, dayNow, logFood, peekDay, totals } from '../logic';
import { dishOf, menuDish, savedDish, splitName } from '../menu';
import { val } from '../nutrients';
import { severalOf } from '../portions';
import { SLOTS, SLOT_NAME, type Entry, type Slot } from '../state';
import { lastGrams, missingFrom, usualMeals } from '../usage';
import { esc, grams, plusSvg, tickSvg, today } from '../util';
import { favList, logFav } from '../favs';
import { faceOf, mealPic } from './dishpic';
import { MANY, chosen, mealsTop } from './explore';
import { facts, favRow } from './favrow';
import { starSvg } from './swipe';
import { showFood, startLog } from './food';
import { openDish } from './menudish';
import { newRecipe } from './recipe';

// Saved, behind the button in the header of Meals: the person's favourites, their own recipes and meals, the dishes they kept a copy of, and what they
// often have at the meal that is chosen. Each has the round + of every dish, which adds it to that meal of today.

const OWN_PAGE = 10;
let ownAll = false;
/** The order of their meals, settled when Saved comes on the screen: one that is logged must not jump under the finger. */
let order: string[] | null = null;
/** As when Saved is opened: one page of the person's meals, the most used first. */
export function resetSaved() {
  ownAll = false;
  order = null;
}

/** The person's saved meals and home recipes (not single custom foods): the most used first, then the newest. */
export function ownMeals() {
  const all = S.myFoods
    .map((f, i) => [f, i] as const)
    .filter(([f]) => f.recipe)
    .sort((a, b) => (S.used[String(b[0].id)]?.[0] ?? 0) - (S.used[String(a[0].id)]?.[0] ?? 0) || a[1] - b[1])
    .map(([f]) => f);
  const settled = (order ??= all.map((f) => String(f.id)));
  // One that was made since stands first.
  return all.sort((a, b) => settled.indexOf(String(a.id)) - settled.indexOf(String(b.id)));
}
/** The dish of the app that one of their meals is a copy of, as long as they have not changed it. */
const kept = (f: Food) => (f.recipe?.dish ? menuDish(f.recipe.dish) : undefined);
/** The round button at the end of a row: it adds what the row is to the chosen meal. Once it is there it is a tick, which opens it where there is something to open. */
const end = (act: string, k: string, name: string, on: boolean, open = '') => {
  const to = SLOT_NAME[chosen()].toLowerCase(),
    said = `${on ? 'Added' : 'Add'} to ${to}: ${esc(name)}`;
  return on && !open ? `<span class="radd ok" role="img" tabindex="-1" data-k="${esc(k)}" aria-label="${said}">${tickSvg}</span>` : `<button class="radd${on ? ' ok' : ''}" data-act="${on ? open : act}" data-k="${esc(k)}" aria-label="${said}">${on ? tickSvg : plusSvg}</button>`;
};

/** Whether one of their meals is in the chosen meal of today, as itself or as the dish it is a copy of. */
const inIt = (f: Food) => (peekDay(today())?.e ?? []).some((e) => e.slot === chosen() && (e.fid === f.id || (!!f.recipe?.dish && dishOf(e) === f.recipe.dish)));

function ownRow(f: Food) {
  const g = lastGrams(S.used, f),
    v = forGrams(f, g),
    k = String(f.id),
    [title, rest] = f.recipe!.dish ? splitName(f.name) : [f.name, ''];
  // The amount they had last time, when that is not one serving.
  const n = portionCount(f, g),
    amount = Math.abs(g - (f.portions[0]?.[1] ?? g)) < 0.5 ? '' : `${esc(n ? severalOf(n.n, n.label) : grams(g))}, `;
  const d = kept(f);
  return `<li><button class="xrow" data-act="ownopen" data-k="${esc(k)}">${d ? faceOf(d, 'psm') : mealPic(title)}<span class="xrt"><span class="xrn"><b>${esc(title)}</b>${rest ? `<small>${esc(rest)}</small>` : ''}<small class="num">${amount}${facts(val(v, 'kcal'), val(v, 'protein'))}</small></span></span></button>${end('ownlog', k, f.name, inIt(f), 'ownopen')}</li>`;
}

/** What was eaten at a meal on two days or more in the last four weeks, the most often first; not what stands above by itself. `slot`: of the chosen meal, for the page. */
function often() {
  const own = new Set(S.myFoods.filter((f) => f.recipe).map((f) => String(f.id)));
  const above = (e: Entry) => own.has(String(e.fid)) || !!savedDish(dishOf(e) ?? '');
  return SLOTS.flatMap((slot) => usualMeals(S.days, today(), slot).map((m) => ({ ...m, slot })))
    .filter((m) => m.es.length > 1 || !above(m.es[0]))
    .sort((a, b) => b.n - a.n);
}
type Usual = ReturnType<typeof often>[number];
/** Of a usual meal, what is not in that meal of today yet. */
const left = (m: Usual) => missingFrom(m.es, peekDay(today())?.e ?? []);
function oftenRow(m: Usual) {
  const t = totals(m.es),
    name = mealName(m.es);
  return `<li><span class="xrow">${mealPic(name)}<span class="xrt"><span class="xrn"><b>${esc(name)}</b><small>${m.n} times in 4 weeks</small><small class="num">${facts(val(t, 'kcal'), val(t, 'protein'))}</small></span></span></span>${end('uslog', `${m.date} ${m.slot}`, name, !left(m).length)}</li>`;
}

/** A heading over its rows, with one button beside it. */
const part = (title: string, beside: string, rows: string) => `<section class="xsec"><div class="sec"><h2>${title}</h2>${beside}</div><ul class="xlist xsv">${rows}</ul></section>`;
export function savedHtml() {
  const all = ownMeals(),
    fav = favList(),
    usual = often().filter((m) => m.slot === chosen()),
    shown = ownAll ? all : all.slice(0, OWN_PAGE),
    mine = shown.filter((f) => !f.recipe!.dish),
    dishes = shown.filter((f) => f.recipe!.dish);
  const add = '<button class="link" data-act="newrecipe">New recipe</button>';
  const empty = `<div class="card savnone"><h2 class="sr">Nothing saved yet</h2>${emptyState('food', 'Recipes you write and dishes you save show here.', { label: 'See dishes', act: 'msec', k: 'explore' })}<div class="row savadd">${add}</div></div>`;
  const more = shown.length < all.length ? `<button class="ghost wide" data-act="ownall">Show all (${all.length - shown.length} more)</button>` : '';
  // The one list the person made by hand comes first.
  const favourites = fav.length ? `<section class="xsec"><div class="sec"><h2>Favourites</h2></div><div class="xlist xsv">${fav.map((f) => favRow(f, 'favnow', 'Add', () => `<button class="favx on" data-act="favdrop" data-k="${esc(f.id)}" aria-label="Remove ${esc(f.name)} from favourites">${starSvg}</button>${end('favnow', f.id, f.name, false)}`)).join('')}</div></section>` : '';
  // Favourites alone have no heading of recipes to stand beside.
  return `${mealsTop()}${all.length || fav.length ? '' : empty}${favourites}${fav.length && !all.length ? `<div class="row savadd">${add}</div>` : ''}${mine.length ? part('Your recipes and meals', add, mine.map(ownRow).join('')) : ''}${dishes.length ? part('Dishes you saved', mine.length ? '' : add, dishes.map(ownRow).join('')) : ''}${more}${usual.length ? part(`Your usual ${MANY[chosen()]}`, '', usual.map(oftenRow).join('')) : ''}`;
}

/** Draws the page again after the + of a row. It is a tick now, which is another element: a keyboard or a screen reader stays on it and does not fall to the top. */
function ticked(k: string, el?: HTMLElement) {
  const held = typeof document !== 'undefined' && !!el && document.activeElement === el;
  render(true);
  if (held) document.querySelector<HTMLElement>(`#view .xsv .radd.ok[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}

act({
  newrecipe: () => newRecipe('saved'),
  /** Adds a favourite to the chosen meal of today. */
  favnow(k) {
    const f = S.favs?.find((x) => x.id === k),
      date = dayNow(),
      slot = chosen();
    if (!f) return;
    logged(date, () => void logFav(k, date, slot), `${f.name} added to ${whereLabel(slot, date, today())}`, { undo: true });
    save();
    render(true);
  },
  ownall() {
    ownAll = true;
    showMore('[data-act="ownopen"]', () => render(true));
  },
  /**
   * Opens one of their meals as the log sheet shows it: what it gives, what goes in, the amount, and Edit recipe. A dish
   * they saved has the face it has everywhere, for as long as the copy says what the app would say now.
   */
  ownopen(k) {
    const f = S.myFoods.find((m) => String(m.id) === k);
    if (!f) return;
    const d = kept(f),
      v = forGrams(f, lastGrams(S.used, f));
    if (d && Math.round(val(v, 'kcal')) === d.kcal && Math.round(val(v, 'protein')) === d.protein) return openDish(d.name, chosen());
    startLog(chosen());
    showFood(f);
  },
  ownlog(k, el) {
    const f = S.myFoods.find((m) => String(m.id) === k),
      date = today(),
      slot = chosen();
    // A second tap on the same spot counts for the filter against bouncing fingers (src/bounce.ts), but not for a meal.
    if (!f || inIt(f)) return;
    logged(date, () => logFood(date, slot, f, lastGrams(S.used, f)), `${f.name} added to ${whereLabel(slot, date, date)}`, { undo: true });
    save();
    ticked(k, el);
  },
  uslog(k, el) {
    const [from, slot] = k.split(' ') as [string, Slot],
      m = often().find((x) => x.date === from && x.slot === slot),
      es = m ? left(m) : [];
    if (!es.length) return;
    const date = today();
    undoable(date, () => copyEntries(from, date, slot, Date.now(), new Set(es.map((e) => e.id))), `${mealName(es)} added to ${SLOT_NAME[slot].toLowerCase()}`);
    haptic('success');
    save();
    ticked(k, el);
  },
});
