import { act, closeSheet, forms, openSheet, render, renderSheet, save, sheetView, tab, toast } from '../app';
import { EDIT_DAYS_BACK, clockOf, copyMeal, moveMeal, sameClock, slotClock } from '../entryedit';
import { dayChoice, movedLabel, pickedDay, whereLabel } from '../foodlog';
import { peekDay } from '../logic';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { addDays, esc, fmt, timeLabel, today } from '../util';
import { haptic } from '../native';
import { showDay, viewDay } from './today';
import { refuse } from '../feedback';

// One sheet to move or copy a whole meal: every food in it goes to another meal, day or time together, instead of
// opening each food in turn. Copy leaves the meal where it is and adds the same foods at the chosen place.

/** only: the foods it is about, when that is one dish of the meal (src/dish.ts). from: the meal's own time. typed: the Time box was typed in, so changing the meal keeps that time. */
const M = { date: '', slot: 'l' as Slot, only: undefined as ReadonlySet<string> | undefined, toDate: '', toSlot: 'l' as Slot, time: '', from: '', typed: false, copy: false };
const entries = () => (peekDay(M.date)?.e ?? []).filter((e) => e.slot === M.slot && (!M.only || M.only.has(e.id)));

/** Moves or copies a whole meal, or only the foods of `ids`. */
export function openMealMove(date: string, slot: Slot, ids?: readonly string[], copy = false) {
  Object.assign(M, { date, slot, only: ids && new Set(ids), toDate: date, toSlot: slot, typed: false, copy });
  const es = entries();
  if (!es.length) return;
  M.time = M.from = clockOf(Math.min(...es.map((e) => e.t)));
  openSheet('mealmove');
}

/** The meal's time where it is going: the time of the meal it joins on that day, or its own when it stays the same meal. */
const mealTime = () => (M.toSlot !== M.slot ? slotClock(M.toDate, M.toSlot, entries().map((e) => e.id)) : M.toDate === M.date ? M.from : sameClock(M.toDate, M.from));

/** Change the day. The time shown follows, until one is typed. */
function toDay(date: string) {
  M.toDate = date;
  if (!M.typed) M.time = mealTime();
}
/** A day the meal can go to: any in the last year, or the one it is on, however long ago. */
const goodDay = (v: string) => (v === M.date ? v : pickedDay(v, today()));

/** What is typed in the sheet (the time and the date), kept when a chip redraws it. */
function keepTyped(el: HTMLElement) {
  const f = el.closest('form');
  const time = f?.querySelector<HTMLInputElement>('input[name=time]')?.value;
  if (time && time !== M.time) Object.assign(M, { time, typed: true });
  const date = goodDay(f?.querySelector<HTMLInputElement>('input[name=date]')?.value ?? '');
  if (date && date !== M.toDate) toDay(date);
}

sheetView('mealmove', () => {
  const t = today(),
    n = entries().length,
    c = dayChoice(M.toDate, t),
    back = addDays(t, -EDIT_DAYS_BACK);
  const meal = M.only ? 'meal' : SLOT_NAME[M.slot].toLowerCase();
  const foods = `${fmt(n)} food${n === 1 ? '' : 's'}`;
  return {
    title: `${M.copy ? 'Copy' : 'Move'} ${meal}`,
    sub: M.copy ? `Copies ${foods}. The meal stays where it is.` : `${foods} ${n === 1 ? 'in this meal' : 'move together'}`,
    body: `<form data-form="mealmove" class="form" novalidate>
    <div class="seg full" role="group" aria-label="Move or copy"><button type="button" data-act="mmcopy" data-k="0" aria-pressed="${!M.copy}">Move</button><button type="button" data-act="mmcopy" data-k="1" aria-pressed="${M.copy}">Copy</button></div>
    <div class="chips wrapc full" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" class="chip" data-act="mmslot" data-k="${s}" aria-pressed="${s === M.toSlot}">${SLOT_NAME[s]}</button>`).join('')}</div>
    <div class="chips wrapc full" role="group" aria-label="Day"><button type="button" class="chip" data-act="mmday" data-k="${t}" aria-pressed="${c === 'today'}">Today</button><button type="button" class="chip" data-act="mmday" data-k="${addDays(t, -1)}" aria-pressed="${c === 'yesterday'}">Yesterday</button></div>
    <div class="ewhen full"><label>Date<input name="date" type="date" value="${esc(M.toDate)}" min="${M.date < back ? M.date : back}" max="${t}" required></label><label>Time<input name="time" type="time" value="${esc(M.time)}" required></label></div>
    <button class="btn wide full">${M.copy ? 'Copy' : 'Save'}</button></form>`,
  };
});

act({
  mmcopy(k, el) {
    keepTyped(el);
    M.copy = k === '1';
    haptic('tap');
    renderSheet();
  },
  mmslot(k, el) {
    keepTyped(el);
    M.toSlot = k as Slot;
    haptic('tap');
    // The meal takes the time of the meal it goes to, or its own again when it goes back, until a time is typed.
    if (!M.typed) M.time = mealTime();
    renderSheet();
  },
  mmday(k, el) {
    keepTyped(el);
    toDay(k);
    haptic('tap');
    renderSheet();
  },
});

// A date picked in the Date box moves the time with it as the day chips do, without redrawing the box.
if (typeof document !== 'undefined')
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name !== 'date' || !t.closest?.('form[data-form=mealmove]')) return;
    keepTyped(t);
    const box = t.form?.querySelector<HTMLInputElement>('input[name=time]');
    if (box && box.value !== M.time) box.value = M.time;
  });

forms({
  mealmove(f) {
    const d = new FormData(f);
    const t = today();
    const date = goodDay(String(d.get('date') || ''));
    if (!date) return refuse('Pick a day in the last year, up to today', '[name="date"]');
    // Every food takes the time in the box only when it was typed or the meal is another one now. Otherwise the box shows
    // when the meal started, and each food keeps its own time.
    const shown = String(d.get('time') || '');
    if (!shown) return refuse('Type a time', '[name="time"]');
    const time = M.typed || shown !== M.time || M.toSlot !== M.slot ? shown : undefined,
      same = date === M.date && M.toSlot === M.slot;
    if (M.copy) {
      const n = copyMeal({ date: M.date, slot: M.slot }, { date, slot: M.toSlot, time }, t, Date.now(), M.only);
      if (typeof n === 'string') return refuse(n, '[name="time"]');
      const doubled = same && (!time || time === M.from);
      closeSheet();
      if (tab === 'today' && viewDay() !== date) showDay(date);
      save();
      render(true);
      haptic('success');
      const foods = `${fmt(n)} food${n === 1 ? '' : 's'}`;
      toast(doubled ? `Copied ${foods} into the same ${SLOT_NAME[M.slot].toLowerCase()}, so it’s there twice` : `Copied ${foods} to ${whereLabel(M.toSlot, date, t)}`);
      return;
    }
    if (same && !time) {
      closeSheet();
      toast('Nothing changed');
      return;
    }
    const moved = moveMeal({ date: M.date, slot: M.slot }, { date, slot: M.toSlot, time }, t, Date.now(), M.only);
    if (typeof moved === 'string') return refuse(moved, '[name="time"]');
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast(same ? `${SLOT_NAME[M.slot]} ${M.slot === 's' ? 'are' : 'is'} now at ${timeLabel(shown)}` : `Moved ${fmt(moved)} food${moved === 1 ? '' : 's'} to ${movedLabel(M.toSlot, date, M.date, t)}`);
  },
});
