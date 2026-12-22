import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, render, save, sheetDay, sheetView, toast } from '../app';
import type { State } from '../state';
import { haptic } from '../native';
import { dayLabel, esc, num, today } from '../util';
import { refuse } from '../feedback';

// The weigh-in sheet, opened from the + button, the Weight tile on Today and reminders.

let date = '';
newDay.push((was, left) => (date = sheetDay(date, was, left)));

/** Opens the weigh-in sheet for a day (today unless another day is being looked at). */
export function openWeight(d = today()) {
  date = d;
  disarm('wsdel');
  openSheet('weight');
  setTimeout(() => document.querySelector<HTMLInputElement>('form[data-form=wsheet] input')?.focus(), 80);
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

export function weightBody(d: string) {
  const v = S.weights[d];
  return `<form data-form="wsheet" class="form"><label class="full">Weight (kg)<input name="kg" type="number" inputmode="decimal" step="any" min="30" max="300" value="${v ?? ''}" placeholder="e.g. ${esc(hint(d))}" autofocus></label><button class="btn wide full">${v ? 'Update' : 'Save'}</button></form>
    ${v == null ? '' : `<button class="ghost danger wide full" data-act="wsdel" style="margin-top:10px">${isArmed('wsdel') ? 'Tap again to remove' : 'Remove this weigh-in'}</button>`}`;
}

/** The sheet for a day: logging a new weigh-in, or changing the one already there. */
export function weightSheet(d: string) {
  return {
    title: d in S.weights ? 'Change weigh-in' : 'Log weight',
    sub: d === today() ? 'Weigh in the morning, before eating' : `For ${dayLabel(d) === 'Yesterday' ? 'yesterday' : esc(dayLabel(d))}`,
    body: weightBody(d),
  };
}

sheetView('weight', () => weightSheet(date || today()));

act({
  wsdel() {
    if (!arm('wsdel', drawSheet('weight', '[data-act="wsdel"]'))) return;
    if (!clearWeight(S, date || today())) return;
    save();
    closeSheet();
    render(true);
    haptic('warning');
    toast('Weigh-in removed');
  },
});

forms({
  wsheet(f) {
    const v = num(new FormData(f).get('kg'));
    if (v == null || v < 30 || v > 300) return refuse('Enter a weight between 30 and 300 kg');
    S.weights[date || today()] = Math.round(v * 10) / 10;
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast('Weigh-in saved');
  },
});
