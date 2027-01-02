import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, render, save, sheetDay, sheetView, toast } from '../app';
import type { State } from '../state';
import { flashLater } from '../motion';
import { haptic } from '../native';
import { $, clamp, dayWord, esc, minusSvg, num, plusSvg, today } from '../util';
import { refuse } from '../feedback';
import { KG_BOX, MAX_KG, MIN_KG, kgIssue } from '../trend';
import { lcdOf, scaleOf } from './things';
import { numEms } from './todaybits';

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
  setTimeout(() => {
    const box = kgBox();
    box?.focus();
    box?.select?.(); // what is typed takes the place of last time's weight
  }, 80);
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

/** The sheet: the scale with the number on it, the number as a box to type in, − and + under it, and the day where it is asked for. */
export function weightBody(d: string, ask = false) {
  // With a day to choose the box starts empty: the weight of today is not the one of the day that is picked.
  const own = ask ? undefined : S.weights[d],
    last = Object.keys(S.weights).some((x) => x <= d && Number.isFinite(S.weights[x])),
    v = own ?? (ask || !last ? undefined : hint(d)), // what it was last time, until it is changed
    step = (f: 'less' | 'more', says: string, svg: string) => `<button data-act="kgstep" data-f="${f}" aria-label="${says}" type="button">${svg}</button>`;
  return `<form data-form="wsheet" class="wlog" novalidate><div class="wscale${v == null ? ' hinted' : ''}">${scaleOf(v ?? hint(d))}</div>
    <div class="wnum"><label class="sbox" style="--w:${wide(v == null ? `e.g. ${hint(d)}` : `${v}`)}"><input name="kg" ${KG_BOX} required${v != null && own == null ? ' class="sug"' : ''} aria-label="Weight in kg" autocomplete="off" value="${v ?? ''}" placeholder="e.g. ${esc(hint(d))}" autofocus><span>kg</span></label>
    <div class="sstep">${step('less', 'Less weight', minusSvg)}${step('more', 'More weight', plusSvg)}</div></div>
    ${ask ? `<label class="wdate">Date<input name="date" type="date" value="${d}" max="${today()}" required></label>` : ''}<button class="btn wide">Save</button></form>
    ${own == null ? '' : `<div class="row del"><button class="ghost danger" data-act="wsdel">${isArmed('wsdel') ? 'Tap again to delete' : 'Delete this weigh-in'}</button></div>`}`;
}
/** How wide the box is for what stands in it, in ems. The example has letters. */
const wide = (t: string) => +(numEms(t) - (/^e\.g\. /.test(t) ? 0.5 : 0)).toFixed(2);
/** The grey number of an empty box: "e.g. 72.6" is 72.6. */
const example = (box: HTMLInputElement) => num(box.placeholder.replace(/^e\.g\. /, ''));
const kgBox = () => $<HTMLInputElement>('#sheet form[data-form=wsheet] [name="kg"]');

/** The box, its width and the display of the scale follow the number, typed or stepped. An empty box shows where − and + begin. */
function follow(box: HTMLInputElement) {
  const typed = num(box.value),
    lcd = $('#sheet .wscale .lcd');
  box.classList.remove('sug');
  box.closest<HTMLElement>('.sbox')?.style.setProperty('--w', `${wide(box.value || box.placeholder)}`);
  $('#sheet .wscale')?.classList.toggle('hinted', typed == null);
  if (lcd) lcd.innerHTML = lcdOf(clamp(typed ?? example(box) ?? 0, 0, 999.9));
}
if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t?.name === 'kg' && t.closest?.('form[data-form=wsheet]')) follow(t);
  });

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
  /** − and +: 0.1 kg, from the number in the box, or from the example while there is none. */
  kgstep(_k, el) {
    const box = kgBox();
    if (!box) return;
    const was = num(box.value) ?? example(box) ?? MIN_KG,
      now = clamp(Math.round((was + (el?.dataset.f === 'less' ? -0.1 : 0.1)) * 10) / 10, MIN_KG, MAX_KG);
    if (box.value && now === was) return;
    haptic('tap');
    box.value = `${now}`;
    follow(box);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  },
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
