import { S, act, closeSheet, newDay, openSheet, render, renderSheet, roomOf, save, sheet, sheetDay, sheetView, toast } from '../app';
import { PLAN_FOODS, wholePieces } from '../data/plan';
import { EDIT_DAYS_BACK } from '../entryedit';
import { logged, refuse, undoable } from '../feedback';
import { factLine, gramsIssue, macroFacts, typedGrams, whereLabel } from '../foodlog';
import { stepAmount } from '../foods';
import { findEntry, forgetFood, peekDay, removeEntry, totals } from '../logic';
import { dishGrams, dishOf, logDish, loggedDish, loggedDishes, menuDish, saveDish, savedDish, serve, servedAs, type MenuDish } from '../menu';
import { flashLater, settle } from '../motion';
import { haptic } from '../native';
import { META, val } from '../nutrients';
import type { Room } from '../room';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { addDays, esc, fmt, minusSvg, plusSvg, tickSvg, today } from '../util';
import { faceOf } from './dishpic';
import { mealTabs, nutriKv, showFood, startLog } from './food';
import { tube } from './things';
import { slotNow } from './today';
import { dayAfter } from './todaybits';

// A dish of the app, opened: large on the wall, then what it gives, how much of it, for which meal, and what goes in. Only the button at the foot adds it.

/** The room of each meal: its dishes stand in it on Meals, in a list and opened. */
export const MEAL_ROOM: Record<Slot, Room> = { b: 'breakfast', l: 'lunch', s: 'snack', d: 'dinner' };

const low = (s: Slot) => SLOT_NAME[s].toLowerCase();
/** Whether food can be logged to a day: today and the days before it, not one that has not come yet. */
const loggable = (date: string) => date <= today() && date >= addDays(today(), -EDIT_DAYS_BACK);

/** A dish's numbers in one line, the same in every list. */
export const dishFacts = (d: MenuDish) => `<b>${fmt(d.kcal)}&nbsp;kcal</b>, ${d.protein}&nbsp;g&nbsp;protein${d.n ? `, ${fmt(dishGrams(d))}&nbsp;g` : ''}`;
/**
 * The + of a dish: one tap adds it to that meal of today, as much of it as its row says. Once it is there it is a tick, and
 * a tap on that opens the dish, where it can be changed, taken back or added again.
 */
export function dishPlus(d: MenuDish, slot: Slot) {
  const name = esc(d.name);
  return loggedDishes(today(), d.name).some((e) => e.slot === slot)
    ? `<button class="radd ok" data-act="mdish" data-k="${name}" data-s="${slot}" aria-label="Added to ${low(slot)}: ${name}">${tickSvg}</button>`
    : `<button class="radd" data-act="dadd" data-k="${name}" data-s="${slot}"${d.n ? ` data-n="${d.n}"` : ''} aria-label="Add to ${low(slot)}: ${name}">${plusSvg}</button>`;
}
export const goSvg = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
/** The meals a dish is made for, in words: "dinner", "lunch or dinner". */
export const sidesOf = (d: MenuDish) => d.slots.map(low).join(' or ');

/** The dishes that are logged already today, by their name. One line above each in the lists. */
export function ofToday(): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of peekDay(today())?.e ?? []) {
    const name = dishOf(e) ?? (e.fid != null ? S.myFoods.find((f) => f.id === e.fid)?.recipe?.dish : undefined);
    if (name) out.set(name, `Added to ${low(e.slot)} today`);
  }
  return out;
}

/** What a meal of a day holds already, in words: so nobody logs two dinners by mistake. Nothing for an empty one. */
export function alreadyThere(date: string, slot: Slot): string {
  const kcal = Math.round(val(totals((peekDay(date)?.e ?? []).filter((e) => e.slot === slot)), 'kcal'));
  return kcal ? `${SLOT_NAME[slot]} ${slot === 's' ? 'have' : 'has'} ${fmt(kcal)}&nbsp;calories already` : '';
}

/** Logs a dish to a meal of a day, once, with an Undo. */
export function logDishTo(date: string, slot: Slot, d: MenuDish) {
  logged(date, () => logDish(date, slot, d), `${d.name} added to ${whereLabel(slot, date, today())}`, { undo: true });
  save();
  render(true);
  flashLater(() => [document.querySelector(`#view [data-slot="${slot}"]`)]);
}

// ---------- the opened dish ----------
/** How much of the dish the row that was tapped is for: what fits today can be less than all of it. */
const partOf = (el?: HTMLElement) => ([0.5, 0.75].includes(Number(el?.dataset?.n)) ? Number(el!.dataset.n) : 1);
/**
 * The dish in the sheet. `n`: how much of it, against the amount it is made for; null while the box is empty. `again`: it is logged already, and
 * another helping is being chosen.
 */
const D = { name: '', date: '', slot: 'd' as Slot, n: 1 as number | null, again: false, room: 'dinner' as Room };
roomOf.menudish = () => D.room;
/** Opens a dish for today and the meal of this time of day, or the one whose list it was in. */
export function openDish(name: string, slot = slotNow(), n = 1) {
  const d = menuDish(name);
  if (!d) return;
  // The wall is that of the meal it was opened for, and it stays while another one is chosen.
  Object.assign(D, { name: d.name, date: today(), slot, n, again: false, room: MEAL_ROOM[slot] });
  const e = eaten();
  if (e) D.n = servedAs(d, e);
  openSheet('menudish');
}
newDay.push((was, left) => (D.date = sheetDay(D.date, was, left)));
/** The food in the log that is the dish in the sheet. */
const eaten = () => (loggable(D.date) ? loggedDish(D.date, D.name) : undefined);

export const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.7 12 20 12 20Z"/></svg>';
/** What goes into a dish, each food with its grams, and how many that is where it is whole ones. */
const foodsOf = (d: MenuDish) =>
  d.meal.items
    .map(([id, g]) => {
      const { l, u, s } = PLAN_FOODS[String(id)],
        n = wholePieces(id, g),
        name = u && n > 1 ? u[2] : l;
      return `<li><span>${esc(name.charAt(0).toUpperCase() + name.slice(1))}${s ? '<small>salt to taste</small>' : ''}</span><span class="num">${n ? `${n} <small>(${fmt(g)}&nbsp;g)</small>` : `${fmt(g)}&nbsp;g`}</span></li>`;
    })
    .join('');
/** How much of it, in grams. */
function howMuch(d: MenuDish) {
  const by = (k: string, label: string, sign: string) => `<button type="button" data-act="dserv" data-k="${k}" aria-label="${label}">${sign}</button>`;
  return `<div class="damt"><label for="dg">Amount (g)</label><div class="estep">${by('-1', 'Less', minusSvg)}<input id="dg" type="number" inputmode="decimal" min="1" step="any" value="${D.n == null ? '' : dishGrams(d)}">${by('1', 'More', plusSvg)}</div></div>`;
}
/** The dish as much of it as is on screen; with the box empty, the amount it is made for. */
const onScreen = (one: MenuDish) => serve(one, D.n ?? 1);
/** Why what stands in the box cannot be logged, said under it. */
function wrongAmount(d: MenuDish): boolean {
  const why = gramsIssue(D.n == null ? null : dishGrams(onScreen(d)));
  if (why) refuse(why, '#dg');
  return !!why;
}
if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement,
      one = t.id === 'dg' && sheet === 'menudish' ? menuDish(D.name) : undefined;
    if (!one) return;
    const g = typedGrams(t.value);
    D.n = g ? g / dishGrams(one) : null;
    // The box being typed in stays as it is; what depends on it is drawn again.
    const d = onScreen(one),
      put = (q: string, html: string) => {
        const el = document.querySelector(`#sheet ${q}`);
        if (el) el.innerHTML = html;
        if (el) settle(el);
      };
    put('.dgives', givesIn(d, loggable(D.date)));
    put('.goes', foodsOf(d));
    put('.dnut', nutriKv(d.meal.v));
  });
/**
 * What a dish gives, written as a food is everywhere: its calories large, protein, carbs and fat in one line, and the tube of the day with the dish in it
 * (owner, 27 December 2026: "Let the image be first on top clearly and then the data at the bottom ... should look simpler"). `open`: it can still be added.
 */
function givesIn(d: MenuDish, open: boolean) {
  const none = D.n == null,
    day = dayAfter(none ? 0 : d.kcal, D.date);
  return `<p class="hnum num"><span class="big">${none ? '–' : fmt(d.kcal)}</span><small> kcal</small></p>
  <p class="akmacl num">${none ? 'Type the amount to see what is in it' : factLine(macroFacts(d.meal.v))}</p>
  ${open ? `${tube('dday', day.part, 'eat', day)}<small class="num akafter${day.over ? ' over' : ''}">${day.text}</small>` : ''}`;
}

sheetView('menudish', () => {
  const one = menuDish(D.name);
  // How someone eats can change on their other phone while a dish is open here.
  if (!one) return { title: 'Dish', body: '<p class="empty">This dish isn’t among yours any more.</p>' };
  const d = onScreen(one),
    can = loggable(D.date),
    was = eaten(),
    e = D.again ? undefined : was,
    own = savedDish(d.name),
    where = whereLabel(D.slot, D.date, today());
  const quiet = (a: string, label: string, k = '') => `<button class="ghost" data-act="${a}"${k ? ` data-k="${k}"` : ''}>${label}</button>`;
  // A copy they have changed is a recipe of their own: this button opens it and never takes it away.
  const mine = !!own && !own.recipe?.dish,
    keep = `<button class="x keep" data-act="dsave" ${mine ? 'aria-label="Open it in your meals"' : `aria-pressed="${!!own}" aria-label="Save to your meals"`}>${heart}</button>`;
  const there = can && !e ? alreadyThere(D.date, D.slot) : '';
  const how = e
    ? `<p class="islog"><span>${tickSvg}Added to ${whereLabel(e.slot, D.date, today())}${e.g ? `, ${fmt(e.g)}&nbsp;g` : ''}</span></p><div class="row two">${quiet('entry', 'Edit', esc(e.id))}${quiet('dunlog', `Remove from ${low(e.slot)}`, esc(e.id))}</div>`
    : `${howMuch(d)}${mealTabs('dslot', D.slot, ' in')}${there ? `<p class="note there">${there}</p>` : ''}`;
  const less = [
    e ? `<button class="link" data-act="dmore">Add again</button>` : '',
    own?.recipe?.dish && !was ? '<button class="link" data-act="dmine">Amount and recipe</button>' : '',
  ].join('');
  const gaps = d.meal.x?.length ? `<p class="note">Some of its foods have no data for ${d.meal.x.map((k) => META[k].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())).join(', ')}, so there may be more than shown.</p>` : '';
  return {
    title: esc(d.title),
    sub: esc(d.rest),
    side: keep,
    cover: faceOf(d, 'pcover'),
    foot: e ? '' : `<div class="fput"><button class="btn wide" data-act="${was ? 'dagain' : 'dlog'}">Add ${was ? 'again ' : ''}to ${where}</button></div>`,
    body: `<div class="dgives">${givesIn(d, can && !e)}</div>${how}${less ? `<div class="row dless">${less}</div>` : ''}
  <h3 class="eh">What goes in</h3><ul class="goes">${foodsOf(d)}</ul>
  <h3 class="eh">Micronutrients</h3><div class="dnut">${nutriKv(d.meal.v)}</div>${gaps}`,
  };
});

act({
  mdish: (k, el) => openDish(k, SLOTS.find((s) => s === el?.dataset?.s), partOf(el)),
  /** The + on a dish: added once, with an Undo. A finger that bounced finds the tick, and nothing is added twice. */
  dadd(k, el) {
    const d = menuDish(k),
      slot = SLOTS.find((s) => s === el?.dataset?.s) ?? slotNow();
    if (!d || loggedDishes(today(), d.name).some((e) => e.slot === slot)) return;
    const held = typeof document !== 'undefined' && !!el && document.activeElement === el,
      round = held && el!.classList.contains('radd');
    logDishTo(today(), slot, serve(d, partOf(el)));
    // The button is another one now (it opens the dish), so a keyboard or a screen reader fell to the top of the page.
    if (held) document.querySelector<HTMLElement>(`#view ${round ? '.radd.ok' : '.xdone'}[data-s="${slot}"][data-k="${CSS.escape(d.name)}"]`)?.focus({ preventScroll: true });
  },
  dserv(k) {
    const one = menuDish(D.name);
    if (!one) return;
    const all = dishGrams(one);
    D.n = stepAmount({ portions: [] }, Math.round(all * (D.n ?? 1)), k === '-1' ? -1 : 1) / all;
    haptic('tap');
    renderSheet();
  },
  dslot(k) {
    if (!SLOTS.includes(k as Slot)) return;
    D.slot = k as Slot;
    haptic('tap');
    renderSheet();
  },
  dlog() {
    const d = menuDish(D.name);
    if (!d || !loggable(D.date) || eaten() || wrongAmount(d)) return;
    closeSheet();
    logDishTo(D.date, D.slot, onScreen(d));
  },
  /** Another helping of a dish that is added already: how much and for which meal, and only then the button that adds it. */
  dmore() {
    const d = menuDish(D.name);
    if (!d || !eaten()) return;
    Object.assign(D, { again: true, slot: slotNow(), n: 1 });
    haptic('tap');
    renderSheet();
  },
  dagain() {
    const d = menuDish(D.name);
    if (!d || !eaten() || wrongAmount(d)) return;
    closeSheet();
    logDishTo(D.date, D.slot, onScreen(d));
  },
  dunlog(k) {
    const hit = findEntry(k);
    if (!hit) return;
    closeSheet();
    haptic('tap');
    // One tap, so the message offers Undo: the food may have been changed since it was logged.
    undoable(hit.date, () => removeEntry(k), `Removed from ${whereLabel(hit.e.slot, hit.date, today())}`);
    save();
    render(true);
  },
  dsave() {
    const d = menuDish(D.name),
      was = savedDish(D.name);
    if (!d) return;
    if (was && !was.recipe?.dish) {
      startLog(D.slot);
      return showFood(was);
    }
    if (!was) {
      saveDish(d);
      haptic('success');
      toast('Saved to your meals');
    } else {
      const { myFoods, recent } = S;
      forgetFood(was.id);
      haptic('tap');
      toast('Removed from your meals', {
        undo() {
          const put = <T extends { id: unknown }>(now: T[], before: T[]) => (now.some((f) => f.id === was.id) ? now : before.filter((f) => f.id === was.id || now.includes(f)).concat(now.filter((f) => !before.includes(f))));
          S.myFoods = put(S.myFoods, myFoods);
          S.recent = put(S.recent, recent);
          haptic('tap');
          save();
          render(true);
          if (sheet === 'menudish') renderSheet();
        },
      });
    }
    save();
    render(true);
    renderSheet();
  },
  /** Their copy, to log another amount of it or to change what goes in. */
  dmine() {
    const own = savedDish(D.name);
    if (!own) return;
    startLog(D.slot);
    showFood(own);
  },
});
