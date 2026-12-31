import { touched } from './state';
import { S, render, renderSheet, save, sheet, sheetClosers, toast, send } from './app';
import { dayTotals, findEntry, peekDay } from './logic';
import { val } from './nutrients';
import { haptic } from './native';
import { land } from './effects';
import { flashLater } from './motion';
import { copyOf } from './util';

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
  if (added.length) land();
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
      // Protein has just reached its target: light runs along its bar once.
      !before && reached() ? document.querySelector('#view .nmac .mc') : null,
      // One food among several lights up on its own; a meal's only food lights up the whole meal.
      ...[...rows].map((el) => (el && el.closest('.mfoods') && el.closest('.mfoods')!.querySelectorAll('.mfood').length > 1 ? el : el?.closest('li'))),
    ];
  });
  // One success buzz per log, whatever the message. Callers of logged() never buzz themselves.
  haptic('success');
  toast(!before && reached() ? HIT : msg, snap && undoOf(date, snap, added, opts, msg));
}

/** The box or group of choices a refusal is about: the element, or how to find it in the form that is being sent. */
type Spot = string | HTMLElement | null | undefined;
/** The form being sent, and what its handler refused it for. */
let sending: { said?: string; at?: Spot } | null = null;
/**
 * A form or tap that cannot go ahead: one warning buzz and the reason. Use it for every "Enter ..." message. The reason
 * stands under the box it is about, where the cursor goes: a message over the page lay on the main button and on the boxes
 * still to fill in. In a form the box is found by itself when it is empty, out of its range or the only one; say `at` for any
 * other. A reason with no box is a message at the top of the screen, never over a button.
 */
export function refuse(msg: string, at?: Spot) {
  haptic('warning');
  if (sending) Object.assign(sending, { said: msg, at });
  else say(msg, typeof at === 'string' ? document.querySelector<HTMLElement>(at) : at);
}
function say(msg: string, at?: HTMLElement | null) {
  const box = at && 'type' in at; // choices take no cursor
  const closed = box && at.closest('details'); // "Micronutrients" has some
  if (closed) closed.open = true;
  const line = at && sayUnder(at, msg);
  if (box) at.focus();
  if (line) line.scrollIntoView({ block: 'nearest' });
  else toast(msg, null, true);
}

/** What stands under a box now: the box, its line, and what the box was described by before. */
let said: { at: HTMLElement; line: HTMLElement; was: string | null; msg: string; t: number } | null = null;
/** Puts the reason under a box, under the whole row it stands in. Null where there is no page to put it in. */
function sayUnder(at: HTMLElement, msg: string): HTMLElement | null {
  unsay();
  // A question of the welcome that lies on glass: the line comes under the whole answer. Inside the glass it lay over the number.
  const cell = at.closest?.('.askn,.askw') ?? at.closest?.('label') ?? at,
    row = cell.parentElement;
  if (!row) return null;
  const line = document.createElement('p'),
    where = cell.getBoundingClientRect();
  line.id = line.className = 'berr';
  line.textContent = msg;
  // The cursor is on its way there and reads it out. Where it is already, the line has to speak by itself.
  // So it does under a row, which takes no cursor.
  if (document.activeElement === at || !('type' in at)) line.setAttribute('role', 'alert');
  let last: Element = cell;
  for (let next = cell.nextElementSibling; next; next = next.nextElementSibling) {
    const r = next.getBoundingClientRect();
    if (r.height && r.top >= where.bottom - 2) break;
    if (r.height) last = next;
  }
  const all = row.getBoundingClientRect();
  if (where.left - all.left > all.width * 0.4) line.classList.add('end');
  row.classList.add('haserr');
  last.after(line);
  said = { at, line, was: at.getAttribute('aria-describedby'), msg, t: performance.now() };
  at.setAttribute('aria-describedby', said.was ? `berr ${said.was}` : 'berr');
  if ('type' in at) at.setAttribute('aria-invalid', 'true');
  return line;
}
/** Takes the reason away: the box was changed, a choice was made, or the form is sent again. */
export function unsay() {
  if (!said) return;
  const { at, line, was } = said;
  said = null;
  line.parentElement?.classList.remove('haserr');
  line.remove();
  at.removeAttribute('aria-invalid');
  if (was) at.setAttribute('aria-describedby', was);
  else at.removeAttribute('aria-describedby');
}
// Closing a sheet leaves the box being typed in first. What was wrong with it would go with the sheet, before anyone read it.
sheetClosers.push(() => {
  if (said?.at.closest('#sheet') && performance.now() - said.t < 50) toast(said.msg, null, true);
});
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => said && e.target === said.at && unsay());
  // Not the tap that left the box and brought the line up: it ends on the next box of the same row.
  document.addEventListener('click', (e) => said && !('type' in said.at) && performance.now() - said.t > 400 && said.at.contains(e.target as Node) && unsay());
}

/**
 * Sends a form to its handler. No form is checked by the browser (`novalidate`): it would answer with a bubble in its own
 * words and language. The handler says what is missing, and the cursor goes to the box it is about. What is no number or
 * no date reads as an empty box to a handler, which would leave out what was typed, so that is refused here.
 */
export function submitForm(f: HTMLFormElement, fn: (f: HTMLFormElement) => void) {
  unsay();
  const now: NonNullable<typeof sending> = (sending = {}),
    odd = [...f.querySelectorAll('input')].find((b) => b.validity.badInput || (b.type === 'number' && b.valueAsNumber < 0));
  try {
    if (odd) refuse(odd.type !== 'number' ? 'That date isn’t complete' : odd.validity.badInput ? 'Use digits only, like 62.5' : 'No number here can be below 0', odd);
    else send(f, fn);
  } finally {
    sending = null;
  }
  if (now.said == null) return;
  const at = typeof now.at === 'string' ? f.querySelector<HTMLElement>(now.at) : now.at;
  say(now.said, f.isConnected ? (at ?? wrongBox(f)) : null);
}
/** The first box that is empty though it is asked for, or out of its range; else the only one there is. */
export function wrongBox(at: Element | null): HTMLInputElement | undefined {
  const all = [...(at?.querySelectorAll('input') ?? [])],
    seen = all.filter((b) => b.type !== 'hidden' && !b.disabled);
  return all.find(({ validity: v }) => v.valueMissing || v.rangeUnderflow || v.rangeOverflow) ?? (seen.length === 1 ? seen[0] : undefined);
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
      touched.add(date);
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
  if (added.length) land();
  const text = typeof msg === 'function' ? msg(added) : msg;
  if (text) toast(text, undoOf(date, snap, added, opts, text));
}

/**
 * What is being waited for (the AI reading a meal, a photo opening, Google signing someone in): the words, and a glass tube whose liquid runs from one end
 * to the other and back until it is there. Nothing round it moves or lights up (owner, 31 December 2026, on a spectrum of colours: “is cringe”).
 */
export const waiting = (words: string, small = false) => `<div class="wait${small ? ' sm' : ''}"><span class="tube" aria-hidden="true"><i class="eat"></i></span><p>${words}</p></div>`;
