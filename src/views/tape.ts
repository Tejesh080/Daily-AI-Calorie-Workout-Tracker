import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, render, renderSheet, save, sheetDay, sheetView, showMore, toast } from '../app';
import { refuse } from '../feedback';
import { pickedDay } from '../foodlog';
import { emptyState } from '../illustrations';
import { haptic } from '../native';
import { TAPE, fromCm, tapeIssue, tapeOf, tapeUnit, toCm, type Tape, type TapePart, type TapeUnit } from '../tape';
import { dayLabel, dayWord, esc, nice, num, signedKg, today } from '../util';
import { sparkRow } from './sparkrow';
import { seg } from './statblock';

// Body size, under the weigh-ins on Progress: a card with what changed since the first one, and a sheet to log them.
// Any of the five can be left empty.

const chev = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const unitWord = (u: TapeUnit) => (u === 'in' ? 'in' : 'cm');
const STEP = 6;
let shown = STEP,
  open = false;

export function tapeCard() {
  const days = Object.keys(S.tape ?? {}).sort().reverse(),
    u = tapeUnit(S.prefs);
  const add = '<button class="ghost wide" data-act="tapeopen" data-k="">Log body size</button>';
  if (!days.length) return `<div class="card"><h2>Body size</h2>${emptyState('weight', 'Waist, hips, chest, arm and thigh. A tape can show a change that the scale does not.', { label: 'Log body size', act: 'tapeopen' })}</div>`;
  const rows = TAPE.map((p) => {
    const all = tapeOf(S.tape, p.k);
    if (!all.length) return '';
    const vs = all.map((x) => fromCm(x.cm, u)),
      now = vs[vs.length - 1],
      by = now - vs[0];
    const note = all.length < 2 ? `Measured ${dayWord(all[0].d)}` : Math.abs(by) < 0.05 ? `The same as on ${nice(all[0].d)}` : `${signedKg(by)}&nbsp;${unitWord(u)} since ${nice(all[0].d)}`;
    return sparkRow({ name: p.label, num: now.toFixed(1), unit: unitWord(u), vs, note });
  }).join('');
  const list = days
    .slice(0, shown)
    .map((d) => `<li><button class="row sb pastw" data-act="tapeopen" data-k="${esc(d)}"><span>${dayLabel(d)}</span><span><b>${TAPE.filter((p) => S.tape![d][p.k] != null).length} measured</b>${chev}<span class="sr">. Change or delete</span></span></button></li>`)
    .join('');
  const more = days.length > shown ? `<button class="ghost wide dmore" data-act="tapemore">Show older (${days.length - shown} more)</button>` : '';
  return `<div class="card"><h2>Body size</h2><div class="tprows">${rows}</div>${add}<details${open ? ' open' : ''}><summary>All days (${days.length})</summary><ul class="list">${list}</ul>${more}</details></div>`;
}

/** The sheet: the day it is for ('' for one that is picked in it), and what is typed while the unit is changed. */
const T = { day: '', typed: null as Record<string, string> | null };
newDay.push((was, left) => T.day && (T.day = sheetDay(T.day, was, left)));
const boxes = () => document.querySelector<HTMLFormElement>('form[data-form=tape]');

sheetView('tape', () => {
  const u = tapeUnit(S.prefs),
    has = T.day ? S.tape?.[T.day] : undefined;
  const box = (p: (typeof TAPE)[number]) => {
    const last = tapeOf(S.tape, p.k).pop(),
      v = T.typed?.[p.k] ?? (has?.[p.k] != null ? String(fromCm(has[p.k]!, u)) : '');
    return `<label>${p.label} (${unitWord(u)})<input name="${p.k}" type="number" inputmode="decimal" step="any" min="${Math.ceil(fromCm(p.lo, u))}" max="${Math.floor(fromCm(p.hi, u))}" value="${esc(v)}"${last ? ` placeholder="${fromCm(last.cm, u)}"` : ''}></label>`;
  };
  return {
    title: has ? 'Change body size' : 'Log body size',
    sub: has ? `For ${esc(dayWord(T.day))}` : 'Every 2 to 4 weeks is enough',
    body: `${seg('tapeunit', [['cm', 'Centimetres'], ['in', 'Inches']], u, 'Unit')}
  <form data-form="tape" class="form" novalidate>${has ? '' : `<label class="full">Date<input name="date" type="date" value="${esc(T.typed?.date ?? today())}" max="${today()}" required></label>`}${TAPE.map(box).join('')}
  <p class="note full">Fill in the ones you want. Waist at the belly button, hips and chest at the widest point, arm and thigh halfway along. Hold the tape flat, not tight.</p><button class="btn wide full">Save</button></form>
  ${has ? `<div class="row del"><button class="ghost danger" data-act="tapedel">${isArmed('tapedel') ? 'Tap again to delete' : 'Delete this day’s sizes'}</button></div>` : ''}`,
  };
});

/** Puts a day's measurements in place, or takes them out. */
function setDay(d: string, t: Tape | null) {
  const { [d]: _was, ...rest } = S.tape ?? {};
  const all = t ? { ...rest, [d]: t } : rest;
  if (Object.keys(all).length) S.tape = all;
  else delete S.tape;
}

act({
  tapeopen(k) {
    T.day = k && S.tape?.[k] ? k : '';
    T.typed = null;
    if (T.day) open = true;
    disarm('tapedel');
    openSheet('tape');
  },
  tapemore() {
    open = true;
    shown += STEP * 2;
    showMore('[data-act="tapeopen"]', () => render(true));
  },
  /** Another unit: what is typed already is turned into it. */
  tapeunit(k) {
    const was = tapeUnit(S.prefs),
      to: TapeUnit = k === 'in' ? 'in' : 'cm',
      f = boxes();
    if (f && was !== to) {
      T.typed = {};
      for (const el of Array.from(f.elements) as HTMLInputElement[]) {
        const n = el.name && el.name !== 'date' ? num(el.value) : null;
        if (el.name) T.typed[el.name] = n == null ? (el.name === 'date' ? el.value : '') : String(fromCm(toCm(n, was), to));
      }
    }
    S.prefs.tape = to;
    haptic('tap');
    save();
    renderSheet();
    render(true);
  },
  tapedel() {
    if (!T.day || !arm('tapedel', drawSheet('tape', '[data-act="tapedel"]'))) return;
    setDay(T.day, null);
    save();
    closeSheet();
    render(true);
    toast('Sizes deleted');
  },
});

forms({
  tape(f) {
    const d = new FormData(f),
      u = tapeUnit(S.prefs),
      date = T.day || pickedDay(String(d.get('date') || ''), today());
    if (!date) return refuse('Pick a day in the last year, up to today');
    const t: Tape = {};
    for (const p of TAPE) {
      const n = num(d.get(p.k));
      if (n == null) continue;
      const cm = toCm(n, u),
        issue = tapeIssue(p.k as TapePart, cm, u);
      if (issue) return refuse(issue);
      t[p.k] = cm;
    }
    if (!Object.keys(t).length) return refuse(T.day ? 'Enter at least one, or delete them below' : 'Enter at least one size');
    // A second look on the same day adds to the first.
    setDay(date, T.day ? t : { ...S.tape?.[date], ...t });
    save();
    closeSheet();
    render(true);
    haptic('success');
    toast('Body size saved');
  },
});
