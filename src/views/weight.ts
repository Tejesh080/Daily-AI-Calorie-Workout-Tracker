import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, render, save, sheetDay, sheetView, toast } from '../app';
import type { State } from '../state';
import { flashLater } from '../motion';
import { haptic } from '../native';
import { $, clamp, dayWord, esc, num, today } from '../util';
import { refuse } from '../feedback';
import { KG_BOX, MAX_KG, MIN_KG, kgIssue } from '../trend';
import { lcdOf, scaleOf } from './things';
import { numEms } from './todaybits';
import { onTurn, turnRow } from './wheel';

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

/** The sheet: the scale with the number on it, the number as a box to type in, the wheel that turns it, and the day where it is asked for. */
export function weightBody(d: string, ask = false) {
  // With a day to choose the box starts empty: the weight of today is not the one of the day that is picked.
  const v = ask ? undefined : S.weights[d],
    grey = hint(d).toFixed(1);
  return `<form id="wform" data-form="wsheet" class="wlog" novalidate><div class="wscale${v == null ? ' hinted' : ''}">${scaleOf(v ?? hint(d))}</div>
    <div class="wnum"><label class="sbox" style="--w:${numEms(v == null ? grey : String(v))}"><input name="kg" ${KG_BOX} required aria-label="Weight in kg" autocomplete="off" value="${v ?? ''}" placeholder="${grey}" autofocus><span>kg</span></label></div>
    ${turnRow('weigh:kg', 'Less weight', 'More weight')}
    ${ask ? `<label class="wdate"><span>Date</span><input name="date" type="date" value="${d}" max="${today()}" required></label>` : ''}</form>
    ${v == null ? '' : `<div class="row del"><button class="ghost danger" data-act="wsdel">${isArmed('wsdel') ? 'Tap again to delete' : 'Delete this weigh-in'}</button></div>`}`;
}

/** The sheet for a day: logging a new weigh-in, or changing the one already there. */
export function weightSheet(d: string, ask = false) {
  return {
    title: !ask && d in S.weights ? 'Change weigh-in' : 'Log weight',
    sub: ask || d === today() ? 'Weigh in the morning, before eating' : `For ${esc(dayWord(d))}`,
    body: weightBody(d, ask),
    foot: '<div class="fput"><button class="btn wide" form="wform">Save</button></div>',
  };
}

/** The box, the display and the width of the box follow the number, typed or turned. An empty box shows where the wheel starts. */
function follow(box: HTMLInputElement) {
  const typed = num(box.value),
    kg = typed ?? num(box.placeholder) ?? 0,
    lcd = $('#sheet .wscale .lcd');
  box.closest<HTMLElement>('.sbox')?.style.setProperty('--w', String(numEms(box.value || box.placeholder)));
  $('#sheet .wscale')?.classList.toggle('hinted', typed == null);
  if (lcd) lcd.innerHTML = lcdOf(clamp(kg, 0, 999.9));
}
const kgBox = () => $<HTMLInputElement>('#sheet [name="kg"]');
/** One step of the wheel is 0.1 kg, from the number in the box, or from the grey one while there is none. */
onTurn('weigh', (_key, dir) => {
  const box = kgBox();
  if (!box) return false;
  const was = num(box.value) ?? num(box.placeholder) ?? MIN_KG,
    now = clamp(Math.round((was + dir * 0.1) * 10) / 10, MIN_KG, MAX_KG);
  if (box.value && now === was) return false;
  box.value = String(now);
  follow(box);
  box.dispatchEvent?.(new Event('input', { bubbles: true }));
  return true;
});
if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t?.name === 'kg' && t.closest?.('form[data-form=wsheet]')) follow(t);
  });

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
