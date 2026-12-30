import { S, act, render, save, showMore } from '../app';
import { mealName } from '../dish';
import { haptic } from '../native';
import { logged, undoable } from '../feedback';
import { whereLabel } from '../foodlog';
import { forGrams, portionCount, type Food } from '../foods';
import { emptyState } from '../illustrations';
import { copyEntries, dayNow, logFood, peekDay, totals } from '../logic';
import { countFirstFood } from '../tally';
import { dishOf, menuDish, savedDish, splitName } from '../menu';
import { val } from '../nutrients';
import { severalOf } from '../portions';
import { SLOTS, SLOT_NAME, type Entry, type Slot } from '../state';
import { lastGrams, missingFrom, usualMeals } from '../usage';
import { esc, fmt, grams, today } from '../util';
import { favList, logFav } from '../favs';
import { faceOf, lined, mealPic } from './dishpic';
import { favRow } from './favrow';
import { starSvg } from './swipe';
import { showFood, startLog } from './food';
import { openDish } from './menudish';
import { newRecipe } from './recipe';
import { checkSvg, slotNow } from './today';

// Saved, the third part of Meals: the person's own recipes and meals, the dishes they kept a copy of, and the meals they
// eat often, each one tap from today's log.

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
const facts = (kcal: number, protein: number) => `<b>${fmt(kcal)}&nbsp;kcal</b>, ${Math.round(protein)}&nbsp;g protein`;
/** The dish of the app that one of their meals is a copy of, as long as they have not changed it. */
const kept = (f: Food) => (f.recipe?.dish ? menuDish(f.recipe.dish) : undefined);
const isLogged = `<span class="islog"><span>${checkSvg}Logged</span></span>`;

/** Whether one of their meals is in the meal it would be logged to now, as itself or as the dish it is a copy of. */
const inIt = (f: Food) => (peekDay(today())?.e ?? []).some((e) => e.slot === slotNow() && (e.fid === f.id || (!!f.recipe?.dish && dishOf(e) === f.recipe.dish)));

function ownRow(f: Food) {
  const g = lastGrams(S.used, f),
    v = forGrams(f, g),
    k = esc(String(f.id)),
    [title, rest] = f.recipe!.dish ? splitName(f.name) : [f.name, ''];
  // The amount they had last time, when that is not one serving.
  const n = portionCount(f, g),
    amount = Math.abs(g - (f.portions[0]?.[1] ?? g)) < 0.5 ? '' : `${esc(n ? severalOf(n.n, n.label) : grams(g))}, `;
  const d = kept(f);
  return `<li class="dsh"><button class="dsho" data-act="ownopen" data-k="${k}">${d ? faceOf(d, 'psm') : mealPic(title)}<span class="dsht"><b>${esc(title)}</b>${rest ? `<span class="with">${esc(rest)}</span>` : ''}<small class="num">${amount}${facts(val(v, 'kcal'), val(v, 'protein'))}</small></span></button>${inIt(f) ? isLogged : `<button class="ghost sm" data-act="ownlog" data-k="${k}">Log<span class="sr">: ${esc(f.name)}</span></button>`}</li>`;
}

/** The meals eaten on two days or more in the last four weeks, the most often first; not one that stands above by itself. */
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
    name = esc(mealName(m.es));
  const log = left(m).length ? `<button class="ghost sm" data-act="uslog" data-k="${m.date} ${m.slot}">Log<span class="sr">: ${name}</span></button>` : isLogged;
  return `<li class="dsh">${mealPic(mealName(m.es))}<span class="dsht"><b>${name}</b><small>${SLOT_NAME[m.slot]}, ${m.n} times in 4 weeks</small><small class="num">${facts(val(t, 'kcal'), val(t, 'protein'))}</small></span>${log}</li>`;
}

/** The favourites in their card. */
const favs = (rows: string) => `<div class="res favs${lined(rows)}">${rows}</div>`;
/** A heading over its rows, with one line or one button beside it. */
const part = (title: string, beside: string, rows: string) => `<section class="xsec"><div class="sec"><h2>${title}</h2>${beside}</div><ul class="dishes${rows.includes('"dpic') ? ' pics' : ''}">${rows}</ul></section>`;
export function savedHtml() {
  const all = ownMeals(),
    fav = favList(),
    usual = often(),
    shown = ownAll ? all : all.slice(0, OWN_PAGE),
    mine = shown.filter((f) => !f.recipe!.dish),
    dishes = shown.filter((f) => f.recipe!.dish);
  const add = '<button class="link" data-act="newrecipe">New recipe</button>';
  const empty = `<div class="card"><h2 class="sr">Nothing saved yet</h2>${emptyState('food', 'Recipes you write and dishes you save show here.', { label: 'See dishes', act: 'msec', k: 'explore' })}<div class="row savadd">${add}</div></div>`;
  const where = `<p class="note where">Log adds to ${SLOT_NAME[slotNow()].toLowerCase()}</p>`;
  const more = shown.length < all.length ? `<button class="ghost wide" data-act="ownall">Show all (${all.length - shown.length} more)</button>` : '';
  // The one list the person made by hand comes first.
  const favourites = fav.length ? `<section class="xsec"><div class="sec"><h2>Favourites</h2></div>${favs(fav.map((f) => favRow(f, 'favnow', () => `<button class="ghost sm" data-act="favnow" data-k="${esc(f.id)}">Log<span class="sr">: ${esc(f.name)}</span></button><button class="favx on" data-act="favdrop" data-k="${esc(f.id)}" aria-label="Remove ${esc(f.name)} from favourites">${starSvg}</button>`, 0, true)).join(''))}</section>` : '';
  return `${all.length || fav.length ? where : empty}${favourites}${mine.length ? part('Your recipes and meals', add, mine.map(ownRow).join('')) : ''}${dishes.length ? part('Dishes you saved', mine.length ? '' : add, dishes.map(ownRow).join('')) : ''}${more}${usual.length ? part('Your usual meals', '', usual.map(oftenRow).join('')) : ''}`;
}

act({
  newrecipe: () => newRecipe('saved'),
  /** Logs a favourite to today's meal of this hour. */
  favnow(k) {
    const f = S.favs?.find((x) => x.id === k),
      date = dayNow(),
      slot = slotNow();
    if (!f) return;
    logged(date, () => void logFav(k, date, slot), `${f.name} logged to ${whereLabel(slot, date, today())}`, { undo: true });
    countFirstFood('saved');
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
    if (d && Math.round(val(v, 'kcal')) === d.kcal && Math.round(val(v, 'protein')) === d.protein) return openDish(d.name, slotNow());
    startLog(slotNow());
    showFood(f);
  },
  ownlog(k) {
    const f = S.myFoods.find((m) => String(m.id) === k),
      date = today(),
      slot = slotNow();
    // A second tap on the same spot counts for the filter against bouncing fingers (src/bounce.ts), but not for a meal.
    if (!f || inIt(f)) return;
    logged(date, () => logFood(date, slot, f, lastGrams(S.used, f)), `${f.name} logged to ${whereLabel(slot, date, date)}`, { undo: true });
    countFirstFood('saved');
    save();
    render(true);
  },
  uslog(k) {
    const [from, slot] = k.split(' ') as [string, Slot],
      m = often().find((x) => x.date === from && x.slot === slot),
      es = m ? left(m) : [];
    if (!es.length) return;
    const date = today();
    undoable(date, () => copyEntries(from, date, slot, Date.now(), new Set(es.map((e) => e.id))), `${mealName(es)} logged to ${SLOT_NAME[slot].toLowerCase()}`);
    countFirstFood('saved');
    haptic('success');
    save();
    render(true);
  },
});
