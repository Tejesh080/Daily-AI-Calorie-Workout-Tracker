import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, render, save, sheetDay, sheetView, toast } from '../app';
import type { State } from '../state';
import { flashLater } from '../motion';
import { haptic } from '../native';
import { dayWord, esc, num, today } from '../util';
import { refuse } from '../feedback';
import { KG_BOX, kgIssue } from '../trend';

// The weigh-in sheet, opened from the + button, the Weight tile on Today, Progress and reminders.

let date = '';
/** From Progress it asks for the day too: that is where a weigh-in of last week is written down. */
let askDay = false;
newDay.push((was, left) => (date = sheetDay(date, was, left)));

/** Opens the weigh-in sheet for a day (today unless another day is being looked at). */
export function openWeight(d = today(), ask = false) {
  date = d;
  askDay = ask;
  disarm('wsdel');
  openSheet('weight');
  setTimeout(() => document.querySelector<HTMLInputElement>('form[data-form=wsheet] input[name=kg]')?.focus(), 80);
}

/** Removes the weigh-in on a day. False when there was none. */
export function clearWeight(st: Pick<State, 'weights'>, d: string) {
  if (!(d in st.weights)) return false;
  delete st.weights[d];
  return true;
}

/** What to show in the box before anything is typed: the latest weigh-in up to that day, else the start weight. */
function hint(d: string) {
  const k = Object.keys(S.weights)
    .filter((x) => x <= d && Number.isFinite(S.weights[x]))
    .sort()
    .pop();
  return k ? S.weights[k] : (S.profile?.startKg ?? 80);
}

export function weightBody(d: string, ask = false) {
  // With a day to choose the box starts empty: the weight of today is not the one of the day that is picked.
  const v = ask ? undefined : S.weights[d];
  return `<form data-form="wsheet" class="form" novalidate>${ask ? `<label class="full">Date<input name="date" type="date" value="${d}" max="${today()}" required></label>` : ''}<label class="full">Weight (kg)<input name="kg" ${KG_BOX} required value="${v ?? ''}" placeholder="e.g. ${esc(hint(d))}" autofocus></label><button class="btn wide full">Save</button></form>
    ${v == null ? '' : `<div class="row del"><button class="ghost danger" data-act="wsdel">${isArmed('wsdel') ? 'Tap again to delete' : 'Delete this weigh-in'}</button></div>`}`;
}

/** The sheet for a day: logging a new weigh-in, or changing the one already there. */
export function weightSheet(d: string, ask = false) {
  return {
    title: !ask && d in S.weights ? 'Change weigh-in' : 'Log weight',
    sub: ask || d === today() ? 'Weigh in the morning, before eating' : `For ${esc(dayWord(d))}`,
    body: weightBody(d, ask),
  };
}

sheetView('weight', () => weightSheet(date || today(), askDay));

act({
  wsdel() {
    if (!arm('wsdel', drawSheet('weight', '[data-act="wsdel"]'))) return;
    if (!clearWeight(S, date || today())) return;
    save();
    closeSheet();
    render(true);
    toast('Weigh-in deleted');
  },
});

forms({
  wsheet(f) {
    const d = new FormData(f),
      v = num(d.get('kg')),
      on = askDay ? String(d.get('date') || '') : date || today();
    if (!on) return refuse('Pick the day you weighed yourself', '[name="date"]');
    if (on > today()) return refuse('That date is in the future', '[name="date"]');
    // "20/12/26" typed into the browser's date box is the year 26.
    if (on < '2000') return refuse('Check the year. It needs all 4 digits, like 2026.', '[name="date"]');
    if (v == null || kgIssue(v)) return refuse(kgIssue(v), '[name="kg"]');
    S.weights[on] = Math.round(v * 10) / 10;
    save();
    closeSheet();
    flashLater(() => [document.querySelector('#view .th-scale')]); // it is stepped on
    render(true);
    haptic('success');
    toast(on === today() ? 'Weigh-in saved' : `Weigh-in saved for ${dayWord(on)}`);
  },
});
