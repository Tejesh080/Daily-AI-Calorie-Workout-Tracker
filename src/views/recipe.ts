import { S, act, arm, closeSheet, drawSheet, isArmed, openSheet, render, renderSheet, replaced, save, sheetView, toast } from '../app';
import { SRC_LABEL, dbReady, defaultGrams, foodsCame, forGrams, loadDB, findFoods, findIngredients, type Food } from '../foods';
import { shownName } from '../names';
import { val } from '../nutrients';
import { MOST_POT, buildRecipe, recipeIssue, recipeServing, type RecipeItem } from '../recipe';
import { $, esc, fmt, grams, num, uid, withUnits } from '../util';
import { haptic } from '../native';
import { backToSearch, foodTotal, loadingNote, logServing, selectedFood, showFood } from './food';
import { updateOwnFood } from '../logic';
import { refuse } from '../feedback';
import { boxToTop } from '../keyboard';

// The home recipe builder: ingredients by raw weight, servings, and an optional cooked weight.
// What is being written stays in memory until it's saved, so closing the sheet by mistake loses nothing: the new
// recipe, and the changes to each saved one, are kept apart, and the sheet says when it shows something not saved.

interface Writing {
  name: string;
  items: RecipeItem[];
  servings: number;
  cooked: number | null;
  q: string;
  /** The saved recipe being changed, or null for a new one. */
  editId: Food['id'] | null;
  /** The saved recipe as it was when this began. Without a change since, what another phone made of it is shown. */
  from?: string;
  /** Opened again with something in it that was never saved. */
  kept?: boolean;
}
const blank = (): Writing => ({ name: '', items: [], servings: 4, cooked: null, q: '', editId: null });
let R = blank();
/** Begun on Saved: it is written down there, and not logged on the way. From the log sheet it goes on to one serving. */
let fromSaved = false;
const writing = new Map<Food['id'] | null, Writing>();
replaced.push(() => writing.clear());
/** A recipe as it was saved, ready to be changed; a blank one for a new recipe, or when the saved one is gone. */
function asSaved(id: Food['id'] | null): Writing {
  const f = id == null ? undefined : S.myFoods.find((m) => m.id === id);
  return f?.recipe ? { name: f.name, items: f.recipe.items.map((i) => ({ ...i })), servings: f.recipe.servings, cooked: f.recipe.cooked, q: '', editId: f.id } : blank();
}
const text = (w: Writing) => JSON.stringify([w.name.trim(), w.items.map((i) => [i.f.id, i.g]), w.servings, w.cooked]);
/** Puts a recipe in the sheet: what was being written the last time, or the saved one. */
function write(id: Food['id'] | null) {
  const was = writing.get(id),
    now = asSaved(id),
    saved = text(now),
    kept = !!was && text(was) !== was.from && text(was) !== saved;
  R = kept ? { ...was, q: '', kept } : { ...now, from: saved };
  writing.set(id, R);
  openSheet('recipe');
  noFoods = false;
  if (!dbReady())
    loadDB()
      .catch(() => (noFoods = true))
      .then(showFound);
}
let found: Food[] = [];
/** The food database could not be read. */
let noFoods = false;
const xSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const line = (f: Food, g: number) => {
  const v = forGrams(f, g);
  return withUnits(`${fmt(val(v, 'kcal'))} kcal, ${fmt(val(v, 'protein'))} g protein`);
};
function itemsHtml() {
  if (!R.items.length) return '<p class="empty" style="margin:6px 0 10px">Add your first ingredient</p>';
  return `<div class="rlist">${R.items
    .map(
      (it, i) => `<div class="ritem"><span><b>${esc(shownName(it.f))}</b><small id="rl-${i}">${line(it.f, it.g)}</small></span>
    <label class="rg"><input type="number" inputmode="decimal" min="0" step="any" data-ri="${i}" value="${it.g}" aria-label="Grams of ${esc(shownName(it.f))}"><small>g</small></label>
    <button class="x" data-act="rdel" data-k="${i}" data-f="${esc(String(it.f.id))}" aria-label="Remove ${esc(shownName(it.f))}">${xSvg}</button></div>`,
    )
    .join('')}</div>`;
}
function foundHtml() {
  if (!R.q.trim()) return '';
  // A dish of the app that was kept is weighed as it is eaten; everything else goes into the pot raw.
  found = (ofDish() ? findFoods : findIngredients)(R.q, S.myFoods, S.recent.map((r) => r.id)).slice(0, 6);
  if (!found.length) return `<p class="empty">${dbReady() ? 'No match. Try fewer words.' : loadingNote(noFoods)}</p>`;
  return `<div class="res">${found.map((f, i) => `<button class="ri" data-act="radd" data-k="${i}"><b>${esc(shownName(f))}</b><small><span class="tag">${SRC_LABEL[f.src]}</span>${line(f, 100)} per 100 g</small><span class="num">+</span></button>`).join('')}</div>`;
}
function showFound() {
  const el = $('#rres');
  if (el) el.innerHTML = foundHtml();
}
foodsCame.push(showFound);
function totHtml() {
  if (!R.items.length) return '';
  const draft = buildRecipe('draft', R.name || 'Recipe', R.items.filter((i) => i.g > 0), Math.max(1, R.servings || 1), R.cooked);
  const known = R.items.some((i) => i.g > 0); // not while the only amount is being typed again
  return foodTotal(recipeServing(draft), `One serving${known ? `, about ${grams(draft.portions[0][1])}` : ''}`);
}
const refreshTotals = () => {
  const el = $('#rtot');
  if (el) el.innerHTML = totHtml();
};

/** Whether this is a dish of the app that was kept (src/menu.ts): its foods are weighed cooked, "Boiled rice 120 g". */
const ofDish = () => String(R.editId).startsWith('d-');

/** What "Start again" says: it throws away what was typed, so it takes a second tap. */
const rresetText = () => (R.editId != null ? (isArmed('rreset') ? 'Tap again to lose your changes' : 'Go back to the saved one') : isArmed('rreset') ? 'Tap again to empty it' : 'Start again');

sheetView('recipe', () => ({
  title: R.editId != null ? 'Edit recipe' : 'Home recipe',
  sub: R.editId != null ? 'Meals you already logged keep their values' : fromSaved ? 'Add what goes in the pot' : 'Add what goes in the pot, then log a serving',
  body: `${R.kept ? `<div class="card rkept"><span>Not saved yet. This is where you left it.</span><button class="link" data-act="rreset">${rresetText()}</button></div>` : ''}<label>Recipe name<input id="rname" maxlength="100" autocomplete="off" placeholder="e.g. Mum’s dal tadka" value="${esc(R.name)}"></label>
  <div class="sec2"><h3>Ingredients</h3><small>${ofDish() ? 'weighed as eaten' : 'weighed before cooking'}</small></div>
  <div id="ritems">${itemsHtml()}</div>
  <input id="rq" type="search" enterkeyhint="search" autocomplete="off" placeholder="Search ingredients" aria-label="Search ingredients" value="${esc(R.q)}">
  <div id="rres">${foundHtml()}</div>
  <div class="rgrid"><label>Servings<input id="rserv" type="number" inputmode="decimal" min="1" max="50" step="any" value="${R.servings || ''}"></label><label>Cooked weight&nbsp;(g)<input id="rcook" type="number" inputmode="decimal" min="1" step="any" placeholder="Optional" value="${R.cooked ?? ''}"></label></div>
  <p class="note" style="margin-top:10px">For exact servings, weigh the cooked food without the pot.</p>
  <div id="rtot">${totHtml()}</div>
  <button class="btn wide" data-act="rsave" style="margin-top:4px">${R.editId != null ? 'Save changes' : fromSaved ? 'Save recipe' : 'Save and log a serving'}</button>
  ${fromSaved ? '' : '<div class="row" style="justify-content:center;margin-top:4px"><button class="link" data-act="rback">Back to search</button></div>'}`,
}));

let qTimer: number | undefined;
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'rq') {
      R.q = t.value;
      clearTimeout(qTimer);
      qTimer = window.setTimeout(() => {
        showFound();
        if (R.q.trim()) boxToTop(t);
      }, 120);
    } else if (t.id === 'rname') R.name = t.value;
    else if (t.id === 'rserv') {
      R.servings = num(t.value) ?? 0;
      refreshTotals();
    } else if (t.id === 'rcook') {
      const c = num(t.value);
      R.cooked = c != null && c > 0 ? c : null;
      refreshTotals();
    } else if (t.dataset?.ri != null) {
      const i = +t.dataset.ri,
        it = R.items[i];
      if (!it) return;
      it.g = num(t.value) ?? 0;
      const l = $(`#rl-${i}`);
      if (l) l.textContent = line(it.f, it.g);
      refreshTotals();
    }
  });
}

/** Opens one of the person's own recipes or saved meals in the recipe editor. */
export function openRecipe(id: Food['id']) {
  fromSaved = false;
  if (S.myFoods.find((m) => m.id === id)?.recipe) write(id);
}
/** A new recipe, begun in the log sheet or on Saved. */
export function newRecipe(from: 'log' | 'saved') {
  fromSaved = from === 'saved';
  write(null);
}

act({
  recipe: () => newRecipe('log'),
  rreset() {
    if (!arm('rreset', drawSheet('recipe', '[data-act="rreset"]'))) return;
    writing.delete(R.editId);
    write(R.editId);
  },
  rback() {
    backToSearch();
  },
  radd(k) {
    const f = found[+k];
    if (!f) return;
    R.items.push({ f, g: defaultGrams(f) });
    R.q = '';
    haptic('tap');
    renderSheet();
  },
  rdel(k) {
    R.items.splice(+k, 1);
    haptic('tap');
    renderSheet();
  },
  redit() {
    const sel = selectedFood();
    if (sel) openRecipe(sel.id);
  },
  rsave() {
    const issue = recipeIssue(R.name, R.items, R.servings, R.cooked);
    if (issue) return refuse(issue, /^Give/.test(issue) ? '#rname' : /^Add/.test(issue) ? '#rq' : /^Servings/.test(issue) ? '#rserv' : /^Cooked/.test(issue) ? '#rcook' : `[data-ri="${R.items.findIndex((i) => !(i.g > 0) || i.g > MOST_POT)}"]`);
    const editing = R.editId;
    const food = buildRecipe(editing != null ? String(editing) : 'u-' + uid(), R.name, R.items, R.servings, R.cooked);
    if (editing != null) {
      food.id = editing;
      updateOwnFood(food);
    } else S.myFoods.unshift(food);
    save();
    writing.delete(editing);
    R = blank();
    // The button says that it logs one: it only saved, and the serving still had to be added (27 December 2026).
    if (editing == null && !fromSaved) return logServing(food, 'Recipe saved, 1 serving added');
    haptic('success');
    toast(editing != null ? 'Recipe updated' : 'Recipe saved to your meals');
    if (!fromSaved) return showFood(food);
    closeSheet();
    render(true);
  },
});
