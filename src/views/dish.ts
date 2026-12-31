import { act, arm, closeSheet, disarm, drawSheet, forms, isArmed, keepFocus, openSheet, render, renderSheet, save, setCloseGuard, sheet, sheetClosers, sheetView, toast } from '../app';
import { isMade, nameDish } from '../dish';
import { againFrom, applyDraft, clockOf, draftOf, moveMeal, sameClock, scaleDraft, slotClock, type Draft } from '../entryedit';
import { factLine, gramsIssue, kcalIssue, macroFacts, movedLabel, pickedDay, typedGrams } from '../foodlog';
import { entryName, stepAmount } from '../foods';
import { findDish, removeEntry, totals } from '../logic';
import { haptic } from '../native';
import { refuse } from '../feedback';
import { reduced } from '../motion';
import { lower } from '../names';
import { I, val } from '../nutrients';
import { DISH_NAME, SLOT_NAME, type Dish, type Entry, type Slot } from '../state';
import { clock12, dayWord, esc, fmt, minusSvg, plusSvg, sum, today } from '../util';
import { openMealMove } from './mealmove';
import { linePic } from './dishpic';
import { favButton, favTap, swipeLine } from './swipe';
import { whenHtml } from './when';
import { openAsking, saveFoot } from './unsaved';
import { photoImg } from '../photos';
import { isBigText } from '../textscale';
import { thaliHtml } from './thali';

// A meal of several foods in the lists (src/dish.ts): one row with its name that opens to its foods, and the sheet that
// changes the meal as a whole, the way Edit food changes one food.

/** What is open: on Today, and in the sheets (the food log, Macros, Nutrients) until they close. */
const open = { day: new Set<string>(), log: new Set<string>() };
type Place = keyof typeof open;
export function closeDishes() {
  open.day.clear();
  open.log.clear();
}
sheetClosers.push(() => open.log.clear());

const down = '<svg class="dch" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
/** What stands with the name of a dish: how many foods are in it, `more` about it, and the arrow that says it opens. */
export const dishCount = (es: readonly Entry[], more = '') => `${es.length}&nbsp;foods${more}${down}`;

/** A dish in a list: a button of class `cls` with `head` in it, and once it is open its foods, each drawn by `food`. */
export function dishBox(d: Dish, es: readonly Entry[], place: Place, cls: string, head: string, food: (e: Entry) => string): string {
  const pic = linePic(es, d.n);
  const id = esc(d.id),
    on = open[place].has(d.id);
  const foods = on
    ? `<div class="dfoods">${es.map(food).join('')}<button class="ghost sm" data-act="dishedit" data-k="${id}">Edit meal<span class="sr">: ${esc(d.n)}</span></button></div>`
    : '';
  const row = `${pic}<button class="${cls}" data-act="dish" data-k="${id}" aria-expanded="${on}">${head}</button>`;
  return `<div class="dish${pic ? ' haspic' : ''}">${swipeLine(es, row, !!pic)}${foods}</div>`;
}

// ---------- the sheet ----------

/** The dish being changed, its name as typed and as it was, how much of the meal is meant (× the amounts logged; `empty`: no amount in the box), and the sheet to go back to. */
const D = { id: '', name: '', was: '', f: 1, empty: false, back: null as string | null, slot: 'l' as Slot, date: '', time: '', from: { slot: 'l' as Slot, date: '', time: '' }, typed: false };
/** Whether it is to stand in another meal, on another day or at another time. */
const moved = () => D.slot !== D.from.slot || D.date !== D.from.date || D.time !== D.from.time;
const changed = () => !!findDish(D.id) && (D.f !== 1 || D.empty || D.name.trim() !== D.was || moved());
const ids = () => findDish(D.id)?.line.es.map((e) => e.id) ?? [];
/** Another meal or day takes the time that goes with it, until a time was typed. */
function follow() {
  if (D.typed) return;
  const { slot, date, time } = D.from;
  D.time = D.slot !== slot ? slotClock(D.date, D.slot, ids()) : D.date !== date ? sameClock(D.date, time) : time;
}

export function openDish(id: string) {
  const hit = findDish(id);
  // A title made here is only a suggestion: it stands in the box as a hint, not as something to delete first.
  const name = hit && !isMade(hit.line.dish!) ? hit.line.dish!.n : '';
  const from = { slot: hit?.slot ?? 'l', date: hit?.date ?? today(), time: hit ? clockOf(hit.line.es[0].t) : '' };
  Object.assign(D, { id, name, was: name, f: 1, empty: false, back: sheet && sheet !== 'dish' ? sheet : null, ...from, from, typed: false });
  disarm('dishdel');
  openAsking('dish', changed, done);
}
/** Back to the list it was opened from, or to the page. */
function done() {
  setCloseGuard(null);
  if (D.back) openSheet(D.back, true);
  else closeSheet();
  render(true);
}

/** The foods as they are on screen: the amounts logged, times what was chosen. */
const drafts = (date: string, es: readonly Entry[], f = D.f): Draft[] =>
  es.map((e) => {
    const d = draftOf(date, e);
    if (f !== 1) scaleDraft(d, f);
    return d;
  });
/** What is wrong with one of these foods, or '': the most of a food is the same here as when it is logged by itself. */
const tooMuch = (ds: readonly Draft[]) =>
  ds.map((d) => (d.g && !d.items && gramsIssue(d.g, lower(d.name))) || (d.v[I.kcal] != null && kcalIssue(d.v[I.kcal], lower(d.name))) || '').find(Boolean) ?? '';

/** What the foods of the meal that have a weight come to, as logged. */
const logged = (es: readonly Entry[]) => sum(es, (e) => e.g ?? 0);
/** What the meal comes to with the amount on screen. */
function sumHtml(date: string, es: readonly Entry[]) {
  const v = totals(drafts(date, es));
  return `<p class="hnum num"><span class="big">${fmt(val(v, 'kcal'))}</span><small> kcal</small></p><p class="akmacl num">${factLine(macroFacts(v))}</p>`;
}

/** What the meal looked like: the person's photo of it, or its foods on a thali. With large text a thali has no room. */
const plate = (es: readonly Entry[]) =>
  photoImg(es, 'aipic') || (isBigText() ? '' : thaliHtml(es.map((e) => ({ k: e.id, fav: { id: e.id, name: entryName(e), t: e.t, es: [e] }, n: 1 })), ''));

sheetView('dish', () => {
  const hit = findDish(D.id);
  if (!hit) return { title: 'Edit meal', body: '<p class="empty">This meal no longer exists.</p>' };
  const { date, slot, line } = hit,
    g = logged(line.es),
    dish = line.dish!;
  return {
    title: 'Edit meal',
    sub: `${SLOT_NAME[slot]}, ${dayWord(date, today())}, ${clock12(line.es[0].t)}`,
    side: favButton(line.es, 'dishfav', true),
    foot: saveFoot('dform', 'meal'),
    body: `${plate(line.es)}<form id="dform" data-form="dishsave" class="ef" novalidate>
  <div class="aisum dsum">${sumHtml(date, line.es)}</div>
  <label>Name<input id="dname" maxlength="${DISH_NAME}" autocomplete="off" value="${esc(D.name)}" placeholder="${esc(isMade(dish) ? dish.n : 'e.g. Rajma chawal')}"></label>
  ${g ? `<label class="eamt" for="dall">Amount of everything (g)</label><div class="estep"><button type="button" data-act="dishscale" data-k="-1" aria-label="Less">${minusSvg}</button><input id="dall" type="number" inputmode="decimal" min="1" step="any" value="${D.empty ? '' : Math.round(g * D.f)}"><button type="button" data-act="dishscale" data-k="1" aria-label="More">${plusSvg}</button></div>` : ''}
  <h3 class="eh">Meal</h3>
  ${whenHtml('dishslot', D.slot, D.date, D.time, D.from.date)}
  <div class="row eacts"><button type="button" class="ghost" data-act="dishagain">Log again today</button><button type="button" class="ghost" data-act="dishmove">Copy meal</button></div>
  <div class="row del"><button type="button" class="ghost danger" data-act="dishdel">${isArmed('dishdel') ? 'Tap again to delete' : 'Delete'}</button></div>
  </form>`,
  };
});

if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'dname') D.name = t.value;
    if (t.id === 'dall' && sheet === 'dish') {
      const hit = findDish(D.id),
        g = typedGrams(t.value);
      if (!hit) return;
      D.empty = !g;
      if (g) D.f = g === Math.round(logged(hit.line.es)) ? 1 : g / logged(hit.line.es);
      const box = document.querySelector('.dsum');
      if (box) box.innerHTML = sumHtml(hit.date, hit.line.es);
      return;
    }
    if (sheet !== 'dish' || !t.value) return;
    if (t.name === 'date') {
      D.date = t.value;
      follow();
      const box = document.querySelector<HTMLInputElement>('.ef input[name="time"]');
      if (box && box.value !== D.time) box.value = D.time;
    } else if (t.name === 'time') Object.assign(D, { time: t.value, typed: true });
  });

/** The meal on screen with the name it is to have, or null after saying what is missing. */
function ready() {
  const hit = findDish(D.id);
  if (!hit) return closeSheet(), null;
  const name = D.name.trim();
  // Nothing typed for a meal that never had a name: it keeps the title made for it.
  if (!name && !isMade(hit.line.dish!)) return refuse('Give the meal a name', '#dname'), null;
  const wrong = D.empty ? gramsIssue(null) : tooMuch(drafts(hit.date, hit.line.es));
  if (D.f !== 1 || D.empty ? wrong : '') return refuse(wrong, '#dall'), null;
  return { ...hit, name };
}

act({
  dish(k) {
    const set = open[sheet ? 'log' : 'day'],
      on = !set.delete(k);
    if (on) set.add(k);
    if (sheet) keepFocus(() => renderSheet());
    else render(true);
    if (!on || reduced()) return;
    const row = document.querySelector(`${sheet ? '#sheet' : '#view'} [data-act="dish"][data-k="${CSS.escape(k)}"]`);
    row?.closest('.dish')?.querySelector('.dfoods')?.classList.add('opened');
  },
  dishedit: (k) => openDish(k),
  dishslot(k) {
    D.slot = k as Slot;
    follow();
    haptic('tap');
    keepFocus(() => renderSheet());
  },
  dishfav() {
    const hit = findDish(D.id);
    if (changed()) return refuse('Save your changes first');
    if (hit) favTap(hit.line.es, hit.line.dish!.n);
  },
  dishscale(k) {
    const hit = findDish(D.id),
      all = hit ? logged(hit.line.es) : 0;
    if (!hit || !all) return;
    const f = stepAmount({ portions: [] }, Math.round(all * D.f), +k) / all,
      wrong = f > D.f && tooMuch(drafts(hit.date, hit.line.es, f));
    if (wrong) return refuse(wrong, '#dall');
    Object.assign(D, { f: Math.abs(f - 1) * all < 0.5 ? 1 : f, empty: false });
    disarm('dishdel');
    haptic('tap');
    keepFocus(() => renderSheet());
  },
  dishmove() {
    const hit = findDish(D.id);
    if (changed()) return refuse('Save your changes first');
    if (hit) openMealMove(hit.date, hit.slot, ids(), true);
  },
  dishagain() {
    const m = ready();
    if (!m) return;
    const t = today(),
      ds = drafts(m.date, m.line.es),
      wrong = tooMuch(ds);
    if (wrong) return refuse(wrong);
    const es = ds.map((d) => againFrom(d, t)).filter((e): e is Entry => !!e);
    // A copy is a meal of its own, under the name on screen.
    nameDish(es, m.name || m.line.dish!.n);
    haptic('success');
    save();
    done();
    toast('Logged again today');
  },
  dishdel() {
    const hit = findDish(D.id);
    if (!hit || !arm('dishdel', drawSheet('dish', '[data-act="dishdel"]'))) return;
    hit.line.es.forEach((e) => removeEntry(e.id));
    save();
    done();
    toast('Deleted');
  },
});

forms({
  dishsave() {
    const m = ready();
    if (!m) return;
    // Before anything is changed: a meal that cannot go there stays as it was. Its foods are told by their ids from here on,
    // because a first name gives the meal another id.
    if (D.date !== D.from.date && !pickedDay(D.date, today())) return refuse('Pick a day in the last year, up to today', '[name="date"]');
    const foods = new Set(ids());
    if (D.f !== 1)
      for (const d of drafts(m.date, m.line.es)) {
        const err = applyDraft(d, today());
        if (err) return refuse(err);
      }
    if (m.name) {
      const es = m.line.es;
      nameDish(es, m.name);
      // A meal that gets its first name gets an id of its own with it, and stays open where it was.
      const id = es[0].dish!.id;
      for (const set of Object.values(open)) if (set.has(D.id)) set.add(id);
    }
    const to = moved() && { date: D.date, slot: D.slot, ...(D.time !== D.from.time && { time: D.time }) };
    if (to) {
      const n = moveMeal({ date: m.date, slot: m.slot }, to, today(), Date.now(), foods);
      if (typeof n === 'string') return refuse(n, '[name="date"]');
    }
    const elsewhere = D.slot !== D.from.slot || D.date !== D.from.date;
    haptic('success');
    save();
    done();
    toast(elsewhere ? `Moved to ${movedLabel(D.slot, D.date, D.from.date, today())}` : 'Saved');
  },
});
