// A workout told in one's own words: from the AI's answer to rows to check, and from those to a finished workout. The screen is src/views/tell.ts.
import { S } from './app';
import { isTimed, newRow, type Prescription } from './data/workouts';
import { typedExercise } from './exercises';
import { lastSets, logActivity, nextDay } from './logic';
import { exOf, isBodyweight, oddSet, programme, setIssue } from './session';
import type { Session, SetRow } from './state';
import { parseDate, today } from './util';
import type { Told } from '../supabase/functions/ai-food/workout';

/** An exercise on the check screen. `gone` are sets taken off its end, so that one more set brings back what was typed. */
export interface TellMove { k: string; timed: boolean; sets: SetRow[]; gone: SetRow[]; keep: boolean; /** A weight that stands nowhere in the words: worked out, or misheard. 0 for none. */ worked: number }
export interface TellOther { name: string; min: number | ''; keep: boolean }

const WORD: Record<string, number> = Object.fromEntries('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i + 1]));
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
/** Hindi as it is typed in English letters: the weights people load. Without “saath”, which is also “with”. */
const HINDI: Record<string, number> = { das: 10, pandrah: 15, bees: 20, pachees: 25, pachis: 25, tees: 30, paintees: 35, chalis: 40, chaalis: 40, paintalis: 45, pachas: 50, pachaas: 50, sattar: 70, assi: 80, nabbe: 90, sau: 100 };
/** Every number in what was said, in digits or in words: "forty two" is 42, "forty two point five" 42.5, "pachaas" 50, "४०" 40. */
export function numbersIn(text: string): Set<number> {
  const out = new Set<number>();
  text = text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));
  for (const m of text.matchAll(/\d+(?:[.,]\d+)?/g)) out.add(parseFloat(m[0].replace(',', '.')));
  const w = text.toLowerCase().split(/[^a-z]+/);
  w.forEach((x, i) => {
    const two = TENS[x] < 100 && WORD[w[i + 1]] < 10,
      n = WORD[x] ?? HINDI[x] ?? (two ? TENS[x] + WORD[w[i + 1]] : TENS[x]);
    if (!n) return;
    out.add(n);
    if (two) out.add(TENS[x]);
    const after = i + (two ? 2 : 1);
    if (w[after] === 'point' && WORD[w[after + 1]] < 10) out.add(n + WORD[w[after + 1]] / 10);
  });
  return out;
}

/** The rows to check: each exercise once, as one the app knows where it does, or by its own name. */
export function tellRows(told: Told, said: string): { moves: TellMove[]; others: TellOther[] } {
  const heard = [...numbersIn(said)],
    moves: TellMove[] = [];
  for (const m of told.moves) {
    const k = typedExercise(m.name);
    if (!k) continue;
    const sets = m.sets.map((s): SetRow => ({ kg: s.kg ?? '', r: s.r ?? '', ok: 1 })),
      // As said, or in pounds to the nearest half kilo.
      worked = m.sets.find((s) => s.kg != null && !heard.some((n) => Math.abs(n - s.kg!) < 0.01 || Math.abs(n * 0.45359237 - s.kg!) <= 0.26))?.kg ?? 0,
      // Named without a number: a plank is asked for its seconds, not for reps.
      timed = m.timed || (m.sets.every((s) => s.r == null) && isTimed(newRow(k, m.name)[2])),
      same = moves.find((x) => x.k === k && x.timed === timed);
    if (same) Object.assign(same, { sets: [...same.sets, ...sets], worked: same.worked || worked });
    else if (!moves.some((x) => x.k === k)) moves.push({ k, timed, sets, gone: [], keep: true, worked });
  }
  return { moves, others: told.others.map((o) => ({ name: o.name, min: o.min ?? '', keep: true })) };
}

/** What nobody said and only the person can: the weight of a lift from the gym list, or the reps. Never guessed. */
export function missing(m: TellMove): 'kg' | 'r' | null {
  if (!m.timed && !isBodyweight(m.k) && !m.k.startsWith('u:') && m.sets.every((x) => x.kg === '')) return 'kg';
  return m.sets.every((x) => x.r === '') ? 'r' : null;
}
/** The heaviest weight of last time, for "Same as last time". */
export const lastKg = (k: string): number | null => Math.max(0, ...(lastSets(k) ?? []).map((x) => +x.kg || 0)) || null;
/** Why a number of an exercise looks like a slip, in the words a workout uses, or ''. */
export function looksOff(m: TellMove): string {
  for (const x of m.sets) {
    const odd = oddSet(x, { last: lastSets(m.k), today: [], top: null, timed: m.timed });
    if (odd) return `${odd[0]} Is ${odd[1]} right?`;
  }
  return '';
}

/** The workout of the plan this most likely was: at least two of its exercises, and half of what was told. The one that is next wins a tie. */
export function likelyDay(moves: readonly TellMove[]): string | null {
  const p = programme(),
    next = nextDay(),
    score = (d: string) => moves.filter((m) => p.s[d].x.some((r) => r[0] === m.k)).length,
    best = [...p.order].sort((a, b) => score(b) - score(a) || Number(b === next) - Number(a === next))[0];
  return best && score(best) >= 2 && score(best) * 2 >= moves.length ? best : null;
}

/** What stops it from being saved, with the exercise it is about, or ''. */
export function tellIssue(moves: readonly TellMove[], others: readonly TellOther[]): string {
  for (const m of moves) {
    const bad = m.keep && m.sets.map((x) => setIssue(x, m.timed)).find(Boolean);
    if (bad) return `${exOf(m.k).n}: ${bad[0].toLowerCase()}${bad.slice(1)}`;
  }
  const o = others.find((x) => x.keep && !(+x.min >= 1 && +x.min <= 600));
  if (o) return `Type how many minutes the ${o.name.toLowerCase()} was, 1 to 600`;
  return moves.some((m) => m.keep && m.sets.length) || others.some((x) => x.keep) ? '' : 'Nothing is left to save';
}

/** Saves what was checked as a finished workout of that day, and walks and sports as activities. `day` is the plan's workout, or null for none of them: then it moves the plan on as little as an imported one. */
export function saveTold(moves: readonly TellMove[], others: readonly TellOther[], date: string, day: string | null, now = Date.now()): { session: Session | null; acts: Session[] } {
  const kept = moves.filter((m) => m.keep && m.sets.length),
    t0 = date === today() ? now : parseDate(date).getTime() + 12 * 3600e3,
    ses = day ? programme().s[day] : undefined;
  let session: Session | null = null;
  if (kept.length) {
    const key = ses ? day! : 'told';
    let id = `${date}-${key}`,
      i = 2;
    while (S.lifts[id]) id = `${date}-${key}-${i++}`;
    const plan = kept.map((m): Prescription => {
      const row = ses?.x.find((r) => r[0] === m.k) ?? newRow(m.k, exOf(m.k).n),
        range = isTimed(row[2]) === m.timed ? row[2] : m.timed ? '30-45 s' : '8-12';
      return [m.k, m.sets.length, range, row[3]];
    });
    session = { id, day: key, date, name: ses?.n ?? 'Workout', plan, ex: Object.fromEntries(kept.map((m) => [m.k, m.sets.map((x): SetRow => ({ kg: x.kg, r: x.r, ok: 1 }))])), t0, done: 1 };
    S.lifts[id] = session;
  }
  const acts = others.filter((o) => o.keep).flatMap((o) => logActivity(date, o.name, +o.min, t0) ?? []);
  return { session, acts };
}

/** What the check screen shows, in the shape the AI answers in, to go along with a correction. */
export const tellSaid = (moves: readonly TellMove[], others: readonly TellOther[]): string =>
  JSON.stringify({
    moves: moves.filter((m) => m.keep).map((m) => ({ name: exOf(m.k).n, sets: m.sets.map((x) => ({ ...(+x.kg > 0 && { kg: +x.kg }), ...(+x.r > 0 && { [m.timed ? 'sec' : 'reps']: +x.r }) })) })),
    others: others.filter((o) => o.keep).map((o) => ({ name: o.name, ...(+o.min > 0 && { min: +o.min }) })),
  });
