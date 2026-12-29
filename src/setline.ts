// One line of what somebody did, “bench 40 3x8”, read by the app itself: no connection and no AI. What was understood stands on the screen before it is
// logged; a line that is not finished (“bench 40”) only finds the exercise.
import { S } from './app';
import { findMoves } from './exsearch';
import { typedExercise } from './exercises';
import { knownExercise } from './data/names';
import { isTimed, MOST_KG, MOST_REPS, newRow, type Prescription } from './data/workouts';
import { exOf, noKg, ownName } from './session';
import type { Session, SetRow } from './state';
import { copyOf, today } from './util';

export interface Line { k: string; kg: number | ''; reps: number[]; timed: boolean }
const LB = 0.45359237;

/** What a line says, or null when it names no exercise the app knows or says no sets. */
export function readLine(text: string): Line | null {
  let q = ` ${text.toLowerCase().replace(/,(?=\d)/g, '.').replace(/[,;]/g, ' ')} `;
  if (/\bthen\b|\band\b.*\d.*\d.*\band\b|\n/.test(q)) return null; // more than one
  const pounds = /\d\s*(lbs?|pounds?)\b/.test(q);
  q = q.replace(/(\d)\s*(kgs?|kilos?|lbs?|pounds?)\b/g, '$1kg ').replace(/(\d+)\s*sets?\s*(?:of|x)?\s*(\d+)/g, '$1x$2').replace(/\b(sets?|reps?|of|at|with|for|each|secs?|seconds?)\b/g, ' ').replace(/(\d)\s*s\b/g, '$1 ');
  let kg: number | '' = '';
  const said = /(\d+(?:\.\d+)?)kg/.exec(q);
  if (said) {
    kg = +said[1];
    q = q.replace(said[0], ' ');
  }
  const by = /(\d+)\s*[x×*]\s*(\d+)(?!\.)/.exec(q);
  if (by) q = q.replace(by[0], ' ');
  const words = q.split(/\s+/).filter(Boolean),
    isNum = (w: string) => /^\d+(\.\d+)?$/.test(w),
    nums = words.filter(isNum).map(Number),
    name = words.filter((w) => !isNum(w)).join(' ');
  if (name.length < 3 || /\d/.test(name)) return null;
  const k = knownExercise(name) ?? findMoves({ q: name, g: '', gear: '' }, new Map(), false)[0] ?? null;
  if (!k) return null;
  let reps: number[];
  if (by) {
    if (nums.length > 1 || (nums.length && kg !== '')) return null;
    if (nums.length) kg = nums[0];
    const [a, b] = [+by[1], +by[2]];
    // “bench 60x8” is one set of 8 with 60 kg.
    if (kg === '' && a > 10 && !noKg(k)) [kg, reps] = [a, [b]];
    else reps = Array.from({ length: a }, () => b);
  } else {
    if (kg === '' && !noKg(k) && nums.length > 1) kg = nums.shift()!;
    else if (kg === '' && !noKg(k)) return null; // “bench 40”: is it the weight?
    reps = nums;
  }
  if (kg !== '' && pounds) kg = Math.round(kg * LB * 2) / 2;
  const right = reps.length >= 1 && reps.length <= 10 && reps.every((r) => Number.isInteger(r) && r >= 1 && r <= MOST_REPS) && (kg === '' || (kg > 0 && kg <= MOST_KG));
  return right ? { k, kg, reps, timed: isTimed(newRow(k, exOf(k).n)[2]) } : null;
}

export const rowsOf = (l: Line): SetRow[] => l.reps.map((r): SetRow => ({ kg: l.kg, r, ok: 1 }));
/** Logs it on a day: what was typed there goes together into one workout. Returns how to take it back. */
export function logLine(l: Line, d = today(), now = Date.now()): { s: Session; undo: () => void } {
  const id = `${d}-line`,
    was = S.lifts[id] ? (copyOf(S.lifts[id])) : null,
    k = typedExercise(exOf(l.k).n) ?? l.k,
    s: Session = was ? S.lifts[id] : (S.lifts[id] = { id, day: 'own', date: d, ex: {}, name: '', plan: [], t0: now, done: 1 }),
    row = newRow(k, exOf(k).n);
  const plan = s.plan!;
  if (s.ex[k]) s.ex[k].push(...rowsOf(l));
  else {
    plan.push([k, l.reps.length, row[2], row[3]]);
    s.ex[k] = rowsOf(l);
  }
  s.plan = plan.map((x): Prescription => (x[0] === k ? [k, Math.min(20, s.ex[k].length), x[2], x[3]] : x));
  s.name = ownName(s.plan);
  return { s, undo: () => void (was ? (S.lifts[id] = was) : delete S.lifts[id]) };
}
