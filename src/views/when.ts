import { EDIT_DAYS_BACK } from '../entryedit';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { addDays, esc, today } from '../util';

/**
 * Which meal, what day and what time, all three open to be changed (owner, 26 December 2026: "there should be an option to change
 * the time after logging the food, or after the AI result came"). `from`: the day it stands on, which may be older than a year.
 */
export const whenHtml = (act: string, slot: Slot, date: string, time: string, from = date): string =>
  `<div class="chips wrapc" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" class="chip" data-act="${act}" data-k="${s}" aria-pressed="${s === slot}">${SLOT_NAME[s]}</button>`).join('')}</div>${dayAndTime(date, time, from)}`;
/** The day and the time alone, where the meal is chosen on top of the sheet. */
export function dayAndTime(date: string, time: string, from = date): string {
  const t = today(),
    back = addDays(t, -EDIT_DAYS_BACK);
  return `<div class="ewhen"><label>Date<input name="date" type="date" value="${esc(date)}" min="${from < back ? from : back}" max="${t}" required></label><label>Time<input name="time" type="time" value="${esc(time)}" required></label></div>`;
}
