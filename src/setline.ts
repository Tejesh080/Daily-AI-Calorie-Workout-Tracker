// One line of what somebody did, “bench 40 3x8”, read by the app itself: no connection and no AI. What was understood stands on the screen before it is
// logged. A line on the way (“bench 40”) finds the exercise and says what is missing, and a number that looks like a slip is asked about (29 December 2026).
import { S } from './app';
import { findMoves, ownMoves } from './exsearch';
import { typedExercise } from './exercises';
import { commonExercise, knownExercise, plain, saysMove } from './data/names';
import { isTimed, MOST_KG, MOST_REPS, newRow, type Prescription } from './data/workouts';
import { beside } from './logic';
import { exOf, noKg, oddSet, ownName } from './session';
import type { Session, SetRow } from './state';
import { copyOf, parseDate, today, uid } from './util';

export interface Line { k: string; kg: number | ''; reps: number[]; timed: boolean }
const LB = 0.45359237;
const find = (name: string) => findMoves({ q: name, g: '', gear: '' });
/** A comma stands between sets, “8,8,6”, or in half a kilo: before a unit, before “3x8”, and in the steps plates come in (“42,5 8 8 8”). */
const spaced = (text: string) =>
  text
    .toLowerCase()
    .replace(/(\d),(\d{1,2})(?=\s*(?:kg|kilo|lb|pound)|\s+\d+\s*[x×*])/g, '$1.$2')
    .replace(/^(\D*\d*(?:[27](?=,5\s)|[16](?=,25\s)|[38](?=,75\s))),/, '$1.')
    .replace(/[,;]/g, ' ');

/** What a line says, or null when it names no exercise the app knows or says no sets. */
export function readLine(text: string): Line | null {
  if (named(text).length > 1) return null; // more than one
  let q = ` ${spaced(text)} `;
  const pounds = /\d\s*(lbs?|pounds?)\b/.test(q);
  q = q.replace(/(\d)\s*(kgs?|kilos?|lbs?|pounds?)\b/g, '$1kg ').replace(/(\d+)\s*sets?\s*(?:of|x)?\s*(\d+)/g, '$1x$2').replace(/\b(sets?|reps?|of|at|with|for|each|secs?|seconds?)\b/g, ' ').replace(/(\d)\s*s\b/g, '$1 ');
  if (/\d\s*sets?\b/.test(` ${spaced(text)}`) && !/\dx\d/.test(q)) return null; // “3 sets”, and of how many is still to come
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
  const k = knownExercise(name) ?? find(name)[0] ?? null;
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

/** The words between the numbers and their units: “40 kg bench 3x8 easy” has “bench” and “easy”. */
const runs = (text: string): string[] =>
  spaced(text)
    .split(/(?:^|\s)\d\S*(?=\s|$)|(?:^|\s)(?:[x×*]|kgs?|kilos?|kilograms?|lbs?|pounds?|sets?|reps?|s|secs?|seconds?)(?=\s|$)|[\n&+]/)
    .map((w) => w.trim().replace(/^(?:(?:and|then|plus|of|at|with|for|each)\b\s*)+|(?:\s*\b(?:and|then|plus|of|at|with|for|each))+$/g, ''))
    .filter((w) => w.length > 2);
/** The exercises a text names, each once: “bench and squat” names two, “clean and jerk” one. */
function named(text: string): string[] {
  const whole = (w: string) => knownExercise(w) ?? commonExercise(w)?.n ?? ownMoves().find((k) => plain(exOf(k).n) === plain(w)),
    out = new Map<string, string>();
  for (const w of runs(text).flatMap((r) => (whole(r) ? [r] : r.split(/\s+(?:and|then|plus)\s+/)))) {
    const k = whole(w) ?? (saysMove(w) ? find(w)[0] : undefined);
    if (k && !out.has(k)) out.set(k, w);
  }
  return [...out.values()];
}
/**
 * The exercise a text with numbers names, to find it without them, and what is still to be typed before it can be logged (`says`, or '' when the line
 * is whole). Null where nothing has that name: it can be one of the person's own, “21s” too.
 */
export function onTheWay(text: string): { name: string; says: string } | null {
  const all = /\d/.test(text) ? named(text) : [];
  if (all.length > 1) return { name: all[0], says: 'One exercise at a time' };
  const name = all[0] ?? (/\d/.test(text) && runs(text).find((w) => find(w).length));
  if (!name) return null;
  if (readLine(text)) return { name, says: '' };
  const k = knownExercise(name) ?? find(name)[0],
    at = spaced(text),
    // “3x” and “3 sets of” are the beginning of 3x8, and no number yet. One number can be the weight.
    n = at.replace(/\d+\s*(?:[x×*]|sets?(?:\s*(?:of|x))?)\s*$/, '').match(/\d+(?:\.\d+)?/g)?.length ?? 0,
    weight = !noKg(k) || /\d\s*(?:kg|kilo|lb|pound)/.test(at) ? 1 : 0;
  if (n > weight) return { name, says: `Type it like ${noKg(k) ? 'push-ups 3x12' : 'bench 40 3x8'}` };
  return { name, says: isTimed(newRow(k, exOf(k).n)[2]) ? 'Add sets and seconds, like 3x45' : 'Add sets and reps, like 3x8' };
}

export const rowsOf = (l: Line): SetRow[] => l.reps.map((r): SetRow => ({ kg: l.kg, r, ok: 1 }));
/** The workout that holds what was typed for a day, with this line in it, and where its sets begin. Nothing is kept yet. */
function withLine(l: Line, d: string, now: number): { s: Session; k: string; from: number } {
  // The first one typed for a day is called the same on every phone, so that two phones make one workout of it
  // (mergeRecord()). One of that name that was moved to another day keeps it, and the new one gets a name of its own.
  const kept = Object.values(S.lifts).filter((x) => x.date === d && x.id.startsWith(`${d}-line`)).sort((a, b) => a.t0 - b.t0)[0],
    first = `${d}-line-0`,
    id = kept?.id ?? (S.lifts[first] ? `${d}-line-${uid()}` : first),
    k = typedExercise(exOf(l.k).n) ?? l.k,
    [, , range, rest] = newRow(k, exOf(k).n),
    // For an earlier day nobody knows when it was: noon, as for a workout typed in later (finishSession()).
    s: Session = kept ? copyOf(kept) : { id, day: 'own', date: d, ex: {}, name: '', plan: [], t0: d === today() ? now : parseDate(d).getTime() + 12 * 3600e3, done: 1 },
    had = s.ex[k] ?? [],
    from = had.length,
    // Which line these sets are, the same on any phone: what it says, and how often it has been typed in this workout.
    tag = `${l.kg}x${l.reps.join('.')}#`,
    nth = 1 + Math.max(0, ...had.map((r) => (r.id?.startsWith(tag) ? parseInt(r.id.slice(tag.length), 10) : 0)));
  s.ex[k] = [...had, ...rowsOf(l).map((r, i) => ({ ...r, id: `${tag}${nth}.${i}` }))];
  if (!s.plan!.some((x) => x[0] === k)) s.plan!.push([k, 1, range, rest]);
  s.plan = s.plan!.map((x): Prescription => (x[0] === k ? [k, Math.min(20, s.ex[k].length), x[2], x[3]] : x));
  s.name = ownName(s.plan);
  return { s, k, from };
}
/** The number in a line that looks like a slip, measured as a set in a workout is: 400 for 40 was logged without a word. Null when there is none. */
export function oddLine(l: Line, d = today()): ReturnType<typeof oddSet> {
  const { s, k, from } = withLine(l, d, Date.now());
  for (let i = from; i < s.ex[k].length; i++) {
    const odd = oddSet(s.ex[k][i], beside({ ...s, ex: { [k]: s.ex[k].slice(0, i + 1) } }, k, i)); // by the sets before it, not by its own like
    if (odd) return odd;
  }
  return null;
}
/** Logs it on a day: what was typed there goes together into one workout. Returns how to take it back. */
export function logLine(l: Line, d = today(), now = Date.now()): { s: Session; undo: () => void } {
  const { s, k, from } = withLine(l, d, now),
    was = S.lifts[s.id];
  S.lifts[s.id] = s;
  const undo = () => {
    if (S.lifts[s.id] === s) return void (was ? (S.lifts[s.id] = was) : delete S.lifts[s.id]);
    // Another phone's lines have come into it since (mergeRecord()), and they stay: only this line's sets go.
    takeBack(s.id, k, new Set(s.ex[k].slice(from).map((r) => r.id)));
  };
  return { s, undo };
}
/** Takes sets out of a workout. An exercise with none left goes, and a workout with no exercise left goes with it. */
function takeBack(id: string, k: string, sets: Set<string | undefined>): void {
  const w = S.lifts[id];
  if (!w?.ex[k]) return;
  w.ex[k] = w.ex[k].filter((r) => !sets.has(r.id));
  if (!w.ex[k].length) delete w.ex[k];
  if (!Object.keys(w.ex).length) return void delete S.lifts[id];
  w.plan = w.plan?.filter((x) => w.ex[x[0]]).map((x): Prescription => (x[0] === k ? [k, Math.min(20, w.ex[k].length), x[2], x[3]] : x));
  w.name = ownName(w.plan ?? []);
}
