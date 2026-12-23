import { S, render, renderSheet, save, sheet, toast, send } from './app';
import { dayTotals, findEntry, peekDay } from './logic';
import { val } from './nutrients';
import { haptic } from './native';
import { flashLater } from './motion';
import { copyOf, num } from './util';

// The same words as the note under Today's calorie card, and no praise: the number is the good news.
const HIT = 'Protein target reached';

/**
 * Runs a logging action and gives feedback: a firm tap normally, a celebration when this log takes the day's
 * protein past the target. Shows `msg` as the toast unless the target was just hit.
 */
export function logged(date: string, fn: () => void, msg: string, opts: UndoOpts = {}) {
  const snap = opts.undo ? snapshot(date) : null;
  // By the number on screen, as the tick beside it on Today.
  const reached = () => Math.round(val(dayTotals(date), 'protein')) >= S.targets.protein,
    before = reached();
  const had = new Set((peekDay(date)?.e ?? []).map((e) => e.id));
  fn();
  const added = (peekDay(date)?.e ?? []).filter((e) => !had.has(e.id)).map((e) => e.id);
  // Show where the food landed: the running total in the log sheet, or the meal on Today. The foods of a meal that was
  // read as one are folded under its row.
  const rowOf = (id: string) => {
    const at = (act: string, k: string) => document.querySelector(`#view [data-act="${act}"][data-k="${CSS.escape(k)}"]`),
      dish = findEntry(id)?.e.dish;
    return at('entry', id) ?? (dish ? at('dish', dish.id) : null);
  };
  flashLater(() => {
    const rows = new Set(added.map(rowOf));
    return [
      document.querySelector('.fadded'),
      // One food among several lights up on its own; a meal's only food lights up the whole meal.
      ...[...rows].map((el) => (el && el.closest('.mfoods') && el.closest('.mfoods')!.querySelectorAll('.mfood').length > 1 ? el : el?.closest('li'))),
    ];
  });
  // One success buzz per log, whatever the message. Callers of logged() never buzz themselves.
  haptic('success');
  toast(!before && reached() ? HIT : msg, snap && undoOf(date, snap, added, opts, msg));
}

let refusals = 0;
/** A form or tap that cannot go ahead: one warning buzz and the reason. Use it for every "Enter ..." message. */
export function refuse(msg: string) {
  refusals++;
  haptic('warning');
  toast(msg);
}

/**
 * Sends a form to its handler. No form is checked by the browser (`novalidate`): it would answer with a bubble in its own
 * words and language. The handler says what is missing, and the cursor goes to the box it is about. What is no number or
 * no date reads as an empty box to a handler, which would leave out what was typed, so that is refused here.
 */
export function submitForm(f: HTMLFormElement, fn: (f: HTMLFormElement) => void) {
  const before = refusals,
    // A box for a number is a text box to the browser where it is as wide as its figures (src/views/numbox.ts). Another
    // text box with the number pad may take a unit, as the one for water does ("330 ml"): its handler reads that.
    typed = (b: HTMLInputElement) => b.type === 'text' && !!b.closest('.nbx') && !!b.value.trim(),
    noNumber = (b: HTMLInputElement) => (b.type === 'number' && b.validity.badInput) || (typed(b) && !/^-?(?:\d[\d,]*)?(?:[.,]\d*)?$/.test(b.value.trim())) || (typed(b) && num(b.value) == null),
    below = (b: HTMLInputElement) => (b.type === 'number' && b.valueAsNumber < 0) || (typed(b) && num(b.value)! < 0),
    odd = [...f.querySelectorAll('input')].find((b) => b.validity.badInput || noNumber(b) || below(b));
  if (odd) refuse(noNumber(odd) ? 'Use digits only, like 62.5' : below(odd) ? 'No number here can be below 0' : 'That date isn’t complete');
  else send(f, fn);
  if (refusals > before && f.isConnected) toWrongBox(f, odd);
}
/** Puts the cursor in a box, or in the first one that is empty though it is asked for, or out of its range. */
export function toWrongBox(at: Element | null, box?: HTMLInputElement) {
  const b = box ?? [...(at?.querySelectorAll('input') ?? [])].find(({ validity: v }) => v.valueMissing || v.rangeUnderflow || v.rangeOverflow);
  if (!b) return;
  const closed = b.closest('details'); // "More nutrients" has some
  if (closed) closed.open = true;
  b.focus();
}

export type UndoOpts = {
  /** Offer Undo on the message. */
  undo?: boolean;
  /** Runs when Undo is tapped, with the ids of the foods the action added (the log sheet's running list). */
  onUndo?: (added: string[]) => void;
};

/** A deep copy of what a one-tap action can change: the day and how often foods were used. */
function snapshot(date: string) {
  const d = S.days[date];
  return { day: d ? copyOf(d) : undefined, used: copyOf(S.used) };
}

/** Puts back in `now` what differs between `was` and `did`, and leaves alone what has changed again since. */
function takeBack<T extends object>(now: T, was: T | undefined, did: T, skip?: string) {
  for (const k of new Set([...Object.keys(was ?? {}), ...Object.keys(did)]) as Set<string & keyof T>) {
    const a = JSON.stringify(was?.[k]);
    if (k === skip || a === JSON.stringify(did[k]) || JSON.stringify(now[k]) !== JSON.stringify(did[k])) continue;
    if (a === undefined) delete now[k];
    else now[k] = was![k];
  }
}

/**
 * The Undo button for a message: takes back what the action did, saves, and draws the screen and any open sheet again.
 * Only that: steps from Health Connect, or food from another phone, may have come in for the same day meanwhile.
 */
function undoOf(date: string, was: ReturnType<typeof snapshot>, added: string[], opts: UndoOpts, msg: string) {
  const did = snapshot(date);
  const left = new Set((did.day?.e ?? []).map((e) => e.id));
  const taken = (was.day?.e ?? []).filter((e) => !left.has(e.id));
  return {
    what: msg,
    undo() {
      const open = sheet; // one that onUndo opens is drawn already: a second draw would cut its slide-up short
      const now = (S.days[date] ??= { e: [] });
      const back = taken.filter((e) => !now.e.some((x) => x.id === e.id));
      now.e = [...now.e.filter((e) => !added.includes(e.id)), ...back];
      if (back.length) now.e.sort((a, b) => a.t - b.t);
      takeBack(now, was.day, did.day ?? { e: [] }, 'e');
      if (!was.day && !now.e.length && Object.keys(now).length === 1) delete S.days[date];
      takeBack(S.used, was.used, did.used);
      opts.onUndo?.(added);
      haptic('tap');
      save();
      render(true);
      // A form that keeps what is typed only in its boxes (data-keep) is left as it is: drawn again, it would be empty.
      if (open && sheet === open && !document.querySelector('#sheet [data-keep]')) renderSheet();
    },
  };
}

/**
 * Runs a one-tap change to a day (copying yesterday, water) and shows `msg` with an Undo button that puts the
 * day and the use counts back as they were (a message function returning '' shows nothing). The caller saves and draws the screen after it, as with logged().
 */
export function undoable(date: string, fn: () => void, msg: string | ((added: string[]) => string), opts: UndoOpts = {}) {
  const snap = snapshot(date);
  const had = new Set((peekDay(date)?.e ?? []).map((e) => e.id));
  fn();
  const added = (peekDay(date)?.e ?? []).filter((e) => !had.has(e.id)).map((e) => e.id);
  const text = typeof msg === 'function' ? msg(added) : msg;
  if (text) toast(text, undoOf(date, snap, added, opts, text));
}
