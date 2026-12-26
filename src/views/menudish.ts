import { S, act, closeSheet, newDay, openSheet, render, renderSheet, save, sheet, sheetDay, sheetView, toast } from '../app';
import { PLAN_FOODS, wholePieces } from '../data/plan';
import { EDIT_DAYS_BACK } from '../entryedit';
import { logged, refuse, undoable } from '../feedback';
import { gramsIssue, typedGrams, whereLabel } from '../foodlog';
import { stepAmount } from '../foods';
import { dayKcal, findEntry, forgetFood, peekDay, removeEntry, totals } from '../logic';
import { following, loggedFor, plannedDish, setPlanned } from '../mealplan';
import { dishGrams, dishOf, logDish, loggedDish, loggedDishes, menu, menuDish, plannedByDate, saveDish, savedDish, serve, servedAs, sortDishes, type MenuDish } from '../menu';
import { flashLater } from '../motion';
import { haptic } from '../native';
import { META, val } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { DAYS, addDays, dayLabel, dayWord, daysBetween, dowOf, esc, fmt, parseDate, plusSvg, tickSvg, today } from '../util';
import { picOf } from './dishpic';
import { dishRow } from './explore';
import { nutriKv, showFood, startLog } from './food';
import { seg } from './statblock';
import { checkSvg, slotNow } from './today';
import { macroCol, numEms } from './todaybits';

// A dish of the app, opened: what it gives, what goes in, and what can be done with it. The same sheet from Explore and
// from My plan; from the plan it knows its day and its meal. Only "Log" logs. Swapping, adding and removing change that
// one meal of the plan and nothing else, each with an Undo.

const low = (s: Slot) => SLOT_NAME[s].toLowerCase();
/** A planned meal in words: "today’s dinner", "tomorrow’s dinner", "dinner on Sat 26 Dec". */
export const planned = (date: string, slot: Slot) => {
  const w = dayWord(date);
  return /\d/.test(w) ? `${low(slot)} on ${w}` : `${w}’s ${low(slot)}`;
};
/** Whether food can be logged to a day: today and the days before it, not one that has not come yet. */
const loggable = (date: string) => date <= today() && date >= addDays(today(), -EDIT_DAYS_BACK);

/** A dish's numbers in one line, the same in every list. */
export const dishFacts = (d: MenuDish) => `<b>${fmt(d.kcal)}&nbsp;kcal</b>, ${d.protein}&nbsp;g&nbsp;protein${d.n ? `, ${fmt(dishGrams(d))}&nbsp;g` : ''}`;
/** A dish's name as a row shows it: the dish, then what comes with it. */
export const dishName = (d: MenuDish) => `<b>${esc(d.title)}</b>${d.rest ? `<span class="with">${esc(d.rest)}</span>` : ''}`;
/**
 * The + of a dish: one tap logs it to that meal of today, as much of it as its row says. Once it is there it is a tick, and
 * a tap on that opens the dish, where it can be changed, taken back or logged again.
 */
export function dishPlus(d: MenuDish, slot: Slot) {
  const name = esc(d.name);
  return loggedDishes(today(), d.name).some((e) => e.slot === slot)
    ? `<button class="radd ok" data-act="mdish" data-k="${name}" data-s="${slot}" aria-label="Logged to ${low(slot)}: ${name}">${tickSvg}</button>`
    : `<button class="radd" data-act="dadd" data-k="${name}" data-s="${slot}"${d.n ? ` data-n="${d.n}"` : ''} aria-label="Log to ${low(slot)}: ${name}">${plusSvg}</button>`;
}
export const goSvg = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
/** The meals a dish is made for, in words: "dinner", "lunch or dinner". */
export const sidesOf = (d: MenuDish) => d.slots.map(low).join(' or ');

/** What a dish has to do with today, by its name: logged already, or in the plan. One line above it in the lists. */
export function ofToday(): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of SLOTS) {
    const d = plannedDish(today(), s);
    if (d) out.set(d.name, `In your plan for ${low(s)} today`);
  }
  for (const e of peekDay(today())?.e ?? []) {
    const name = dishOf(e) ?? (e.fid != null ? S.myFoods.find((f) => f.id === e.fid)?.recipe?.dish : undefined);
    if (name) out.set(name, `Logged to ${low(e.slot)} today`);
  }
  return out;
}

/** What a meal of a day holds already, in words: so nobody logs two dinners by mistake. Nothing for an empty one. */
export function alreadyThere(date: string, slot: Slot): string {
  const kcal = Math.round(val(totals((peekDay(date)?.e ?? []).filter((e) => e.slot === slot)), 'kcal'));
  return kcal ? `${SLOT_NAME[slot]} ${slot === 's' ? 'have' : 'has'} ${fmt(kcal)}&nbsp;calories already` : '';
}

/** Changes one meal of the plan, saves, draws, and says what happened, with an Undo for that one meal. */
function changeMeal(date: string, slot: Slot, name: string | null, msg: string) {
  const back = setPlanned(date, slot, name);
  haptic('success');
  save();
  render(true);
  toast(msg, {
    undo() {
      back();
      haptic('tap');
      save();
      render(true);
    },
  });
}

/** Logs a dish to a meal of a day, once, with an Undo. */
export function logDishTo(date: string, slot: Slot, d: MenuDish) {
  logged(date, () => logDish(date, slot, d), `${d.name} logged to ${whereLabel(slot, date, today())}`, { undo: true });
  save();
  render(true);
  flashLater(() => [document.querySelector(`#view [data-slot="${slot}"]`)]);
}

// ---------- the opened dish ----------
/** How much of the dish the row that was tapped is for: what fits today can be less than all of it. */
const partOf = (el?: HTMLElement) => ([0.5, 0.75].includes(Number(el?.dataset?.n)) ? Number(el!.dataset.n) : 1);
/** The dish in the sheet. `plan`: it was opened from the plan, as the dish of that day and meal. `n`: how much of it, against the amount it is made for; null while the box is empty. */
const D = { name: '', date: '', slot: 'd' as Slot, plan: false, n: 1 as number | null };
/** Opens a dish: for today and the meal of this time of day (or the one whose list it was in), or as the plan's of a day. */
export function openDish(name: string, slot = slotNow(), plan?: string, n = 1) {
  const d = menuDish(name);
  if (!d) return;
  Object.assign(D, { name: d.name, date: plan ?? today(), slot, plan: !!plan, n });
  const e = eaten();
  if (e) D.n = servedAs(d, e);
  openSheet('menudish');
}
newDay.push((was, left) => (D.date = sheetDay(D.date, was, left)));
/** The food in the log that is the dish in the sheet. */
const eaten = () => (!loggable(D.date) ? undefined : D.plan ? loggedFor(D.date, D.slot) : loggedDish(D.date, D.name));

const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.7 12 20 12 20Z"/></svg>';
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
/** How much of it, in grams, and what goes in. */
function goesIn(d: MenuDish) {
  const by = (k: string, label: string, sign: string) => `<button type="button" data-act="dserv" data-k="${k}" aria-label="${label}">${sign}</button>`;
  return `<label class="eamt" for="dg">Amount (g)</label><div class="estep">${by('-1', 'Less', '−')}<input id="dg" type="number" inputmode="decimal" min="1" step="any" value="${D.n == null ? '' : dishGrams(d)}">${by('1', 'More', '+')}</div>
  <h3 class="eh">What goes in</h3><ul class="goes">${foodsOf(d)}</ul>`;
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
      };
    put('.dgives', givesIn(d, loggable(D.date) && !eaten()));
    put('.goes', foodsOf(d));
    put('.dnut', nutriKv(d.meal.v));
  });
/** What a dish gives of the day's targets, on the calorie card of Today, and what it would leave of today. */
function givesIn(d: MenuDish, open: boolean) {
  const T = S.targets,
    v = d.meal.v,
    n = fmt(d.kcal),
    left = T.kcal - dayKcal(D.date) - d.kcal,
    after = !open ? `of ${fmt(T.kcal)} a day` : `${left < 0 ? '' : 'Leaves '}${fmt(Math.abs(left))}&nbsp;kcal ${left < 0 ? 'over ' : ''}${D.date === today() ? 'today' : dayWord(D.date)}`;
  return `<p class="dkcal"><span class="hnum num"><span class="big" style="--w:${numEms(n)}">${n}</span><small> kcal</small></span> <small class="num">${after}</small></p><div class="nmac">${macroCol('Protein', 'protein', val(v, 'protein'), T.protein, 'var(--pro)')}${macroCol('Carbs', 'carbs', val(v, 'carbs'), T.carbs, 'var(--carb)')}${macroCol('Fat', 'fat', val(v, 'fat'), T.fat, 'var(--fat)')}</div>`;
}
const gives = (d: MenuDish, open: boolean) => `${picOf(d, 'pbig')}<div class="card hero dgives">${givesIn(d, open)}</div>`;
const mealChips = (a: string, on: Slot) =>
  `<div class="chips wrapc dslots" role="group" aria-label="Meal">${SLOTS.map((s) => `<button class="chip" data-act="${a}" data-k="${s}" aria-pressed="${s === on}">${SLOT_NAME[s]}</button>`).join('')}</div>`;

sheetView('menudish', () => {
  const one = menuDish(D.name);
  // How someone eats can change on their other phone while a dish is open here.
  if (!one) return { title: 'Dish', body: '<p class="empty">This dish isn’t among yours any more.</p>' };
  const d = onScreen(one),
    can = loggable(D.date),
    e = eaten(),
    there = can && !e ? alreadyThere(D.date, D.slot) : '',
    own = savedDish(d.name),
    where = whereLabel(D.slot, D.date, today());
  const quiet = (a: string, label: string, k = '') => `<button class="ghost" data-act="${a}"${k ? ` data-k="${k}"` : ''}>${label}</button>`;
  // A copy they have changed is a recipe of their own: this button opens it and never takes it away.
  const keep = own && !own.recipe?.dish ? quiet('dsave', 'In your meals') : `<button class="ghost keep" data-act="dsave" aria-pressed="${!!own}">${heart}${own ? 'Saved' : 'Save'}</button>`;
  const main = e
    ? `<p class="islog"><span>${checkSvg}Logged to ${whereLabel(e.slot, D.date, today())}</span></p><div class="row two">${quiet('entry', 'Edit', esc(e.id))}${quiet('dunlog', `Remove from ${low(e.slot)}`, esc(e.id))}</div>`
    : can
      ? `<button class="btn wide" data-act="dlog">Log to ${where}</button>`
      : '<button class="btn wide" data-act="dswap">Swap</button>';
  // The plan is changed before the meal is eaten, not after: another dish in its place would be logged on top of this one.
  const other = e ? '' : D.plan ? (can ? quiet('dswap', 'Swap') : '') : following() ? quiet('dplan', 'Add to my plan') : '';
  const less = [
    e ? `<button class="link" data-act="dagain">Log again to ${where}</button>` : D.plan ? '<button class="link" data-act="dremove">Remove from the plan</button>' : '',
    own?.recipe?.dish && !e ? '<button class="link" data-act="dmine">Amount and recipe</button>' : '',
  ].join('');
  const gaps = d.meal.x?.length ? `<p class="note">Some of its foods have no data for ${d.meal.x.map((k) => META[k].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())).join(', ')}, so there may be more than shown.</p>` : '';
  return {
    title: esc(d.title),
    sub: [esc(d.rest), D.plan ? `${SLOT_NAME[D.slot]}, ${dayWord(D.date)}` : ''].filter(Boolean).join('<br>'),
    body: `${gives(d, can && !e)}${goesIn(d)}${D.plan || e ? '' : mealChips('dslot', D.slot)}${there ? `<p class="note there">${there}</p>` : ''}
  <div class="dfoot">${main}</div><div class="row two">${other}${keep}</div>${less ? `<div class="row dless">${less}</div>` : ''}
  <h3 class="eh">More nutrients</h3><div class="dnut">${nutriKv(d.meal.v)}</div>${gaps}`,
  };
});

act({
  mdish: (k, el) => openDish(k, SLOTS.find((s) => s === el?.dataset?.s), undefined, partOf(el)),
  /** The + on a dish: logged once, with an Undo. A finger that bounced finds the tick, and nothing is logged twice. */
  dadd(k, el) {
    const d = menuDish(k),
      slot = SLOTS.find((s) => s === el?.dataset?.s) ?? slotNow();
    if (!d || loggedDishes(today(), d.name).some((e) => e.slot === slot)) return;
    logDishTo(today(), slot, serve(d, partOf(el)));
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
  /** A second helping: only for a dish that is logged already, on a button of its own. */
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
  dswap() {
    if (D.plan && following() && !eaten()) openPick(D.date, D.slot);
  },
  dremove() {
    if (!D.plan || !following() || eaten()) return;
    closeSheet();
    changeMeal(D.date, D.slot, null, `Removed from ${planned(D.date, D.slot)}`);
  },
  dplan() {
    if (!following()) return;
    // The meal it is made for: a plan is for a day to come more often than for this hour.
    const made = menuDish(D.name)?.slots ?? [];
    Object.assign(P, { name: D.name, date: today(), slot: made.includes(D.slot) ? D.slot : (made[0] ?? D.slot) });
    openSheet('toplan');
  },
});

// ---------- another dish for a planned meal ----------
type PickSort = 'near' | 'protein' | 'kcal';
const PAGE = 20;
const C = { date: today(), slot: 'd' as Slot, sort: 'near' as PickSort, n: PAGE };
/** The dishes to choose from for a meal of a day: to swap the one that is planned, or to fill an empty meal. */
export function openPick(date: string, slot: Slot) {
  Object.assign(C, { date, slot, sort: plannedDish(date, slot) ? 'near' : 'protein', n: PAGE });
  openSheet('pickdish');
}
newDay.push((was, left) => (C.date = sheetDay(C.date, was, left)));
/** The dish the app's plan has for this meal, once the person has another one there: the way back to it. */
const fromPlan = () => (S.mealplan?.own || plannedDish(C.date, C.slot)?.name === plannedByDate(C.date, C.slot)?.name ? null : plannedByDate(C.date, C.slot));
function choices(): MenuDish[] {
  const now = plannedDish(C.date, C.slot),
    first = fromPlan(),
    list = menu().filter((d) => d.slots.includes(C.slot) && d.name !== now?.name && d.name !== first?.name);
  if (C.sort !== 'near' || !now) return sortDishes(list, C.sort === 'kcal' ? 'kcal' : 'protein');
  const off = (d: MenuDish) => Math.abs(d.kcal - now.kcal);
  return sortDishes(list, 'protein').sort((a, b) => off(a) - off(b));
}
sheetView('pickdish', () => {
  const now = plannedDish(C.date, C.slot),
    first = fromPlan(),
    list = choices(),
    by = C.sort === 'protein' ? 'protein' : 'kcal',
    sorts: [string, string][] = [['protein', 'Most protein'], ['kcal', 'Fewest calories']];
  return {
    title: now ? `Swap ${low(C.slot)}` : C.slot === 's' ? 'Add snacks' : `Add a ${low(C.slot)}`,
    sub: `${now ? `${esc(now.title)}, ${dishFacts(now)}` : dayLabel(C.date)}<br>Only the plan changes, nothing is logged`,
    body: `${first ? `<ul class="xlist pick1">${dishRow(first, by, { act: 'ppick', over: 'From the plan' })}</ul>` : ''}${seg('psort', now ? [['near', 'Similar calories'], ...sorts] : sorts, C.sort, 'Order')}<ul class="xlist">${list
      .slice(0, C.n)
      .map((d) => dishRow(d, by, { act: 'ppick' }))
      .join('')}</ul>${list.length > C.n ? `<button class="ghost wide" data-act="pmore">Show ${Math.min(PAGE, list.length - C.n)} more</button>` : ''}`,
  };
});
act({
  psort(k) {
    C.sort = k === 'kcal' || k === 'protein' ? k : 'near';
    haptic('tap');
    renderSheet();
  },
  pmore() {
    C.n += PAGE;
    renderSheet();
  },
  ppick(k) {
    const d = menuDish(k);
    if (!d || !following()) return;
    closeSheet();
    changeMeal(C.date, C.slot, d.name, `${d.title} is now ${planned(C.date, C.slot)}`);
  },
});

// ---------- from Explore into the plan ----------
const P = { name: '', date: today(), slot: 'd' as Slot };
/** Seven days as one row of buttons, the chosen one marked: the days of the plan, and where a dish from Explore can go. */
export const dayStrip = (from: string, on: string, a: string) =>
  Array.from({ length: 7 }, (_, i) => addDays(from, i))
    .map((d) => `<button class="${d === on ? 'now' : ''}${d === today() ? ' tdy' : ''}" data-act="${a}" data-k="${d}" aria-pressed="${d === on}" aria-label="${parseDate(d).getDate()}, ${dayLabel(d)}"><span class="wl" data-l="${DAYS[dowOf(d)][0]}"></span><span class="r">${parseDate(d).getDate()}</span></button>`)
    .join('');
sheetView('toplan', () => {
  const d = menuDish(P.name);
  if (!d || !following()) return { title: 'Add to my plan', body: `<p class="empty">${d ? 'You have no meal plan at the moment.' : 'This dish isn’t among yours any more.'}</p>` };
  const there = plannedDish(P.date, P.slot);
  return {
    title: 'Add to my plan',
    sub: esc(d.title),
    body: `<div class="wk plan7" role="group" aria-label="Day">${dayStrip(today(), P.date, 'tpday')}</div>
  ${mealChips('tpslot', P.slot)}
  ${there && there.name !== d.name ? `<p class="note there">In place of ${esc(there.title)}</p>` : ''}
  <button class="btn wide" data-act="tpsave">Add to ${planned(P.date, P.slot)}</button>`,
  };
});
newDay.push(() => (P.date = P.date < today() ? today() : P.date));
act({
  tpday(k) {
    if (daysBetween(today(), k) < 0 || daysBetween(today(), k) > 6) return;
    P.date = k;
    haptic('tap');
    renderSheet();
  },
  tpslot(k) {
    if (!SLOTS.includes(k as Slot)) return;
    P.slot = k as Slot;
    haptic('tap');
    renderSheet();
  },
  tpsave() {
    const d = menuDish(P.name),
      was = plannedDish(P.date, P.slot);
    if (!d || !following()) return;
    closeSheet();
    changeMeal(P.date, P.slot, d.name, `${d.title} is now ${planned(P.date, P.slot)}${was && was.name !== d.name ? `, in place of ${was.title}` : ''}`);
  },
});
