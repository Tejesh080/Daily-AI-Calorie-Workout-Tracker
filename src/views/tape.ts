import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, render, renderSheet, save, sheetDay, sheetView, showMore, toast } from '../app';
import { refuse } from '../feedback';
import { pickedDay } from '../foodlog';
import { haptic } from '../native';
import { TAPE, fromCm, tapeIssue, tapeOf, tapeRange, tapeUnit, toCm, type Tape, type TapePart, type TapeUnit } from '../tape';
import { dayLabel, dayWord, esc, niceBack, num, signedKg, today } from '../util';
import { sparkRow } from './sparkrow';
import { seg } from './statblock';
import { openAsking, unsavedHtml } from './unsaved';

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
  // One line and a button until it is used: with a drawing it took half a screen from whoever has no tape.
  if (!days.length) return `<div class="card"><h2>Body size</h2><p class="note" style="margin-bottom:12px">Your waist can shrink while the scale stands still. A tape shows it.</p>${add}</div>`;
  const rows = TAPE.map((p) => {
    const all = tapeOf(S.tape, p.k);
    if (!all.length) return '';
    const vs = all.map((x) => fromCm(x.cm, u)),
      now = vs[vs.length - 1],
      by = now - vs[0];
    const note = all.length < 2 ? `Measured ${dayWord(all[0].d)}` : Math.abs(by) < 0.05 ? `The same as on ${niceBack(all[0].d)}` : `${signedKg(by)}&nbsp;${unitWord(u)} since ${niceBack(all[0].d)}`;
    return sparkRow({ name: p.label, num: now.toFixed(1), unit: unitWord(u), vs, note });
  }).join('');
  const list = days
    .slice(0, shown)
    .map((d) => `<li><button class="row sb pastw" data-act="tapeopen" data-k="${esc(d)}"><span>${dayLabel(d)}</span><span><b>${TAPE.filter((p) => S.tape![d][p.k] != null).length} measured</b>${chev}<span class="sr">. Change or delete</span></span></button></li>`)
    .join('');
  const more = days.length > shown ? `<button class="ghost wide dmore" data-act="tapemore">Show older (${days.length - shown} more)</button>` : '';
  return `<div class="card"><h2>Body size</h2><div class="tprows">${rows}</div>${add}<details${open ? ' open' : ''}><summary>All days (${days.length})</summary><ul class="list">${list}</ul>${more}</details></div>`;
}

/**
 * The sheet: the day it is for ('' for one that is picked in it), what is typed into it, and the exact cm behind a number
 * that was turned into the other unit, since 31.5 inches is 80.0 or 80.1 cm. `fresh`: the next drawing starts from here and
 * not from the boxes on the screen. `over`: saved, deleted or left, so there is nothing to ask about.
 */
const T = { day: '', typed: null as Record<string, string> | null, exact: {} as Partial<Record<TapePart, { text: string; cm: number }>>, fresh: true, over: true };
const inBox = (k: string) => document.querySelector<HTMLInputElement>(`#tp-${k}`)?.value;
/** What stands in the boxes, or null when they are not on the screen. */
const typedNow = () => (inBox('waist') == null ? null : Object.fromEntries([...TAPE.map((p) => p.k as string), 'date'].map((k) => [k, inBox(k) ?? ''])));
/** What the box of a part says while nobody has typed: the size saved for that day. */
const savedText = (k: TapePart, u: TapeUnit) => {
  const cm = T.day ? S.tape?.[T.day]?.[k] : undefined;
  return cm == null ? '' : String(fromCm(cm, u));
};
/** The cm a box means. A number nobody changed stays exactly what it was. */
function cmIn(k: TapePart, text: string, u: TapeUnit): number | null {
  if (T.exact[k] && T.exact[k]!.text === text) return T.exact[k]!.cm;
  if (text && text === savedText(k, u)) return S.tape![T.day][k]!;
  const n = num(text);
  return n == null ? null : toCm(n, u);
}
/** Whether a size was typed or changed that is not saved yet. */
function changed() {
  const now = T.over ? null : typedNow(),
    u = tapeUnit(S.prefs);
  return !!now && TAPE.some((p) => now[p.k].trim() !== savedText(p.k, u));
}
function start(day: string) {
  Object.assign(T, { day, typed: null, exact: {}, fresh: true, over: false });
}
/** Saves or gives up what is in the sheet, and closes it without a question. */
function done() {
  T.over = true;
  closeSheet();
}
// Left open overnight with nothing typed, the sheet is one for the new day. What was typed belongs to the evening before.
newDay.push((was, left) => {
  if (!T.over && !changed() && sheetDay(T.day || (inBox('date') ?? ''), was, left) !== (T.day || (inBox('date') ?? ''))) start('');
});

sheetView('tape', () => {
  const u = tapeUnit(S.prefs),
    has = T.day ? S.tape?.[T.day] : undefined;
  const how = !T.fresh && document.querySelector<HTMLDetailsElement>('#sheet .tphow')?.open; // and what was opened
  if (!T.fresh) T.typed = typedNow() ?? T.typed; // a redraw keeps what is typed
  T.fresh = false;
  const row = (p: (typeof TAPE)[number]) => {
    const last = tapeOf(S.tape, p.k).pop(),
      [lo, hi] = tapeRange(p, u),
      v = T.typed?.[p.k] ?? savedText(p.k, u);
    return `<label class="tpr"><span>${p.label}</span><span class="tpbox"><input id="tp-${p.k}" name="${p.k}" type="number" inputmode="decimal" step="any" min="${lo}" max="${hi}" value="${esc(v)}"${last ? ` placeholder="${fromCm(last.cm, u)}"` : ''}><i>${unitWord(u)}</i></span></label>`;
  };
  return {
    title: has ? 'Change body size' : 'Log body size',
    sub: has ? `For ${esc(dayWord(T.day))}` : 'Every 2 to 4 weeks is enough',
    body: `${seg('tapeunit', [['cm', 'Centimetres'], ['in', 'Inches']], u, 'Unit')}
  <form id="tform" data-form="tape" class="tpform" novalidate><p class="note">Fill in the ones you want.</p><details class="tphow"${how ? ' open' : ''}><summary>How to measure</summary><p class="note">Waist at the belly button, hips and chest at the widest point, arm and thigh halfway along. Hold the tape flat, not tight.</p></details>
  ${TAPE.map(row).join('')}${has ? '' : `<label class="tpr tpday"><span>Date</span><input id="tp-date" name="date" type="date" value="${esc(T.typed?.date || today())}" max="${today()}" required></label>`}</form>
  ${has ? `<div class="row del"><button class="ghost danger" data-act="tapedel">${isArmed('tapedel') ? 'Tap again to delete' : 'Delete this day’s sizes'}</button></div>` : ''}`,
    foot: `<div class="fput">${unsavedHtml('day’s sizes') || '<button class="btn wide" form="tform">Save</button>'}</div>`,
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
    start(k && S.tape?.[k] ? k : '');
    if (T.day) open = true;
    disarm('tapedel');
    openAsking('tape', changed, done);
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
      now = typedNow();
    if (was === to) return;
    if (now) {
      const exact: typeof T.exact = {};
      for (const p of TAPE) {
        const cm = cmIn(p.k, now[p.k].trim(), was);
        now[p.k] = cm == null ? '' : String(fromCm(cm, to));
        if (cm != null) exact[p.k] = { text: now[p.k], cm };
      }
      Object.assign(T, { typed: now, exact, fresh: true });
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
    done();
    render(true);
    toast('Sizes deleted');
  },
});

forms({
  tape(f) {
    const d = new FormData(f),
      u = tapeUnit(S.prefs),
      picked = d.get('date'), // no box for it while the sizes of a day are changed
      date = picked == null ? T.day : pickedDay(String(picked), today());
    if (!date) return refuse('Pick a day in the last year, up to today', '#tp-date');
    const t: Tape = {};
    for (const p of TAPE) {
      const cm = cmIn(p.k, String(d.get(p.k) ?? '').trim(), u);
      if (cm == null) continue;
      const issue = tapeIssue(p.k, cm, u);
      if (issue) return refuse(issue, `#tp-${p.k}`);
      t[p.k] = cm;
    }
    if (!Object.keys(t).length) return refuse(picked == null ? 'Enter at least one, or delete them below' : 'Enter at least one size', '#tp-waist');
    // A second look on the same day adds to the first.
    setDay(date, picked == null ? t : { ...S.tape?.[date], ...t });
    save();
    done();
    render(true);
    haptic('success');
    toast('Body size saved');
  },
});
