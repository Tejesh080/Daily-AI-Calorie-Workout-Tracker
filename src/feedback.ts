import { S, render, renderSheet, save, sheet, toast } from './app';
import { dayTotals, peekDay } from './logic';
import { val } from './nutrients';
import { haptic } from './native';
import { flashLater } from './motion';

// The same word as the note under Today's calorie card ("Protein target reached").
const HIT = 'Protein target reached. Nice work.';

/**
 * Runs a logging action and gives feedback: a firm tap normally, a celebration when this log takes the day's
 * protein past the target. Shows `msg` as the toast unless the target was just hit.
 */
export function logged(date: string, fn: () => void, msg: string, opts: UndoOpts = {}) {
  const snap = opts.undo ? snapshot(date) : null;
  const before = val(dayTotals(date), 'protein');
  const had = new Set((peekDay(date)?.e ?? []).map((e) => e.id));
  fn();
  const added = (peekDay(date)?.e ?? []).filter((e) => !had.has(e.id)).map((e) => e.id);
  // Show where the food landed: the running total in the log sheet, or the meal on Today.
  flashLater(() => [
    document.querySelector('.fadded'),
    ...added.map((id) => {
      const el = document.querySelector(`#view [data-act="entry"][data-k="${CSS.escape(id)}"]`);
      // One food among several lights up on its own; a meal's only food lights up the whole meal.
      return el && el.parentElement && el.parentElement.querySelectorAll('.mfood').length > 1 ? el : el?.closest('li');
    }),
  ]);
  const after = val(dayTotals(date), 'protein');
  const t = S.targets.protein;
  if (before < t && after >= t) {
    haptic('success');
    toast(HIT, snap && undoOf(date, snap, added, opts, msg));
  } else {
    haptic('press');
    toast(msg, snap && undoOf(date, snap, added, opts, msg));
  }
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
  return { day: d ? structuredClone(d) : undefined, used: structuredClone(S.used) };
}

/** The Undo button for a message: puts the snapshot back, saves, and draws the screen and any open sheet again. */
function undoOf(date: string, snap: ReturnType<typeof snapshot>, added: string[], opts: UndoOpts, msg: string) {
  return {
    what: msg,
    undo() {
      if (snap.day) S.days[date] = snap.day;
      else delete S.days[date];
      S.used = snap.used;
      opts.onUndo?.(added);
      haptic('tap');
      save();
      render(true);
      if (sheet) renderSheet();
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
