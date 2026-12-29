// A workout told in one's own words: from the AI's answer to rows to check, and from those to a finished workout. The screen is src/views/tell.ts.
import { S } from './app';
import { isTimed, newRow, type Prescription } from './data/workouts';
import { typedExercise } from './exercises';
import { lastSets, logActivity, nextDay } from './logic';
import { joinNames } from './names';
import { exOf, isBodyweight, oddSet, ownName, programme, setIssue } from './session';
import type { Session, SetRow } from './state';
import { addDays, dowOf, hasKey, parseDate, today } from './util';
import { LB, type Told } from '../supabase/functions/ai-food/workout';

/** An exercise on the check screen. `gone` are sets taken off its end, so that one more set brings back what was typed. */
export interface TellMove { k: string; timed: boolean; sets: SetRow[]; gone: SetRow[]; keep: boolean; /** A weight to be looked at: it stands nowhere in the words (worked out, or misheard), or `unit`: it could be kilos or pounds. 0 for none. */ worked: number; unit: boolean }
export interface TellOther { name: string; min: number | ''; keep: boolean }

const WORD: Record<string, number> = Object.fromEntries('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((w, i) => [w, i + 1]));
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** Hindi as it is typed in English letters: the weights people load. Without “saath”, which is also “with”. */
const HINDI: Record<string, number> = { das: 10, pandrah: 15, bees: 20, pachees: 25, pachis: 25, tees: 30, paintees: 35, chalis: 40, chaalis: 40, paintalis: 45, pachas: 50, pachaas: 50, sattar: 70, assi: 80, nabbe: 90, sau: 100 };
// The Hindi script stands here as codes, पाउंड for pounds, किलो and केजी for kilos: the app reads it and never writes it (tests/type.test.ts).
const POUNDS = /^(lbs?|pounds?|\u092a\u093e\u0909\u0902\u0921)$/,
  KILOS = /^(kgs?|kilos?|kilograms?|\u0915\u093f\u0932\u094b|\u0915\u0947\u091c\u0940)$/;
type Unit = 'kg' | 'lb' | '';
interface Heard { n: number; unit: Unit }

const wordsOf = (text: string): string[] => text.toLowerCase().replace(/[\u0966-\u096f]/g, (d) => String(d.charCodeAt(0) - 0x966)).match(/\d+(?:[.,]\d+)?|[a-z]+|[\u0900-\u097f]+/g) ?? [];

/** Every number in what was said, with the unit right after it: "135 lbs", "forty two point five kilos", "two hundred", "pachaas", "४०". */
function heardIn(w: readonly string[]): Heard[] {
  const out: Heard[] = [],
    unit = (i: number): Unit => (POUNDS.test(w[i] ?? '') ? 'lb' : KILOS.test(w[i] ?? '') ? 'kg' : ''),
    // Below a hundred, in one word or two: the number and how many words it took.
    small = (i: number): [number, number] => (TENS[w[i]] ? (WORD[w[i + 1]] < 10 ? [TENS[w[i]] + WORD[w[i + 1]], 2] : [TENS[w[i]], 1]) : [WORD[w[i]] ?? HINDI[w[i]] ?? 0, 1]);
  for (let i = 0; i < w.length; i++) {
    if (/^\d/.test(w[i])) {
      out.push({ n: parseFloat(w[i].replace(',', '.')), unit: unit(i + 1) });
      continue;
    }
    let [n, used] = w[i] === 'hundred' ? [1, 0] : small(i);
    if (!n) continue;
    if (n < 10 && w[i + used] === 'hundred') {
      const and = w[i + used + 1] === 'and' ? 1 : 0,
        [more, took] = small(i + used + 1 + and);
      n *= 100;
      used++;
      // "a hundred, eight reps" is no 108: only what is said with "and", or from twenty on, belongs to it.
      if (more && (and || more >= 20)) [n, used] = [n + more, used + and + took];
    }
    const point = w[i + used] === 'point' && WORD[w[i + used + 1]] < 10;
    if (point) [n, used] = [n + WORD[w[i + used + 1]] / 10, used + 2];
    out.push({ n, unit: unit(i + used) });
    // Its parts count as heard too, "forty two" may be 40 kg and two sets, but not where one number is certain: "forty two kilos".
    if (used > 1 && !point && !unit(i + used)) for (const x of w.slice(i, i + used)) if (TENS[x] ?? WORD[x] ?? (x === 'hundred' && 100)) out.push({ n: TENS[x] ?? WORD[x] ?? 100, unit: '' });
    i += used - 1;
  }
  return out;
}
export const numbersIn = (text: string): Set<number> => new Set(heardIn(wordsOf(text)).map((x) => x.n));

export const inKilos = (lb: number) => Math.round(lb * LB * 2) / 2;
/**
 * A weight of the answer against the words. The AI wrote "135 lbs" down as 135 kg once in two tries (28 December 2026), so pounds are read
 * here: a number said in pounds is turned into kilos, whatever unit the answer has. `ask` is why the person has to look: it stands nowhere
 * in the words ('new'), or it could be either unit ('unit').
 */
export function weighed(kg: number, said: string): { kg: number; ask: '' | 'new' | 'unit' } {
  const w = wordsOf(said),
    heard = heardIn(w),
    pounds = w.some((x) => POUNDS.test(x)),
    same = heard.filter((x) => Math.abs(x.n - kg) < 0.01),
    turned = pounds && heard.some((x) => x.unit !== 'kg' && Math.abs(inKilos(x.n) - kg) < 0.3);
  if (!same.length) return { kg, ask: turned ? '' : 'new' };
  if (!pounds) return { kg, ask: '' };
  const asLb = same.some((x) => x.unit === 'lb'),
    asKg = same.some((x) => x.unit === 'kg');
  if (asKg) return { kg, ask: asLb ? 'unit' : '' };
  if (asLb) return turned ? { kg, ask: 'unit' } : { kg: inKilos(kg), ask: '' };
  if (turned) return { kg, ask: '' };
  // Said without a unit: pounds where nothing was in kilos ("all in pounds"), else it could be either.
  return w.some((x) => KILOS.test(x)) ? { kg, ask: 'unit' } : { kg: inKilos(kg), ask: '' };
}

const WEEKDAY = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  /** How many days ago a word means. In Hindi "kal" and "parso" are also tomorrow and the day after: a workout that was done was yesterday. */
  AGO: Record<string, number> = { today: 0, aaj: 0, '\u0906\u091c': 0, yesterday: 1, kal: 1, '\u0915\u0932': 1, parso: 2, parson: 2, '\u092a\u0930\u0938\u094b\u0902': 2 };
/**
 * The day the words name: "yesterday", "kal", "3 days ago", "on Monday" (the last one). Null where they name none, or more than one.
 * "Yesterday bench 60 kg" was saved for today until 29 December 2026.
 */
export function daySaid(text: string, t = today()): string | null {
  const w = wordsOf(text),
    ago = new Set<number>();
  w.forEach((x, i) => {
    if (x === 'yesterday' && w[i - 1] === 'before') ago.add(2);
    else if (hasKey(AGO, x)) ago.add(AGO[x]);
    else if (x === 'night' && w[i - 1] === 'last') ago.add(1);
    else if (x === 'ago' && /^days?$/.test(w[i - 1] ?? '')) ago.add(+w[i - 2] || WORD[w[i - 2]] || NaN);
    else if (WEEKDAY.includes(x)) ago.add((dowOf(t) - WEEKDAY.indexOf(x) + 7) % 7 || (w[i - 1] === 'last' ? 7 : 0));
  });
  const [n] = ago;
  return ago.size === 1 && n <= 60 ? addDays(t, -n) : null;
}

/** The rows to check: each exercise once, as one the app knows where it does, or by its own name. */
export function tellRows(told: Told, said: string): { moves: TellMove[]; others: TellOther[] } {
  const moves: TellMove[] = [];
  for (const m of told.moves) {
    const k = typedExercise(m.name);
    if (!k) continue;
    const read = m.sets.map((s) => (s.kg == null ? null : weighed(s.kg, said))),
      sets = m.sets.map((s, i): SetRow => ({ kg: read[i]?.kg ?? '', r: s.r ?? '', ok: 1 })),
      odd = read.find((x) => x?.ask),
      worked = odd?.kg ?? 0,
      unit = odd?.ask === 'unit',
      // Named without a number: a plank is asked for its seconds, not for reps.
      timed = m.timed || (m.sets.every((s) => s.r == null) && isTimed(newRow(k, m.name)[2])),
      same = moves.find((x) => x.k === k && x.timed === timed);
    if (same) Object.assign(same, { sets: [...same.sets, ...sets], worked: same.worked || worked, unit: same.worked ? same.unit : unit });
    else if (!moves.some((x) => x.k === k)) moves.push({ k, timed, sets, gone: [], keep: true, worked, unit });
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
  // Among sets that have a weight, one without: "one more set with 6" was written down so once (29 December 2026).
  const bare = m.timed || isBodyweight(m.k) ? [] : m.sets.flatMap((x, i) => (x.kg === '' ? [`${i + 1}`] : []));
  return bare.length && bare.length < m.sets.length ? `Set${bare.length === 1 ? '' : 's'} ${joinNames(bare)} ${bare.length === 1 ? 'has' : 'have'} no weight. Is that right?` : '';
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
    session = { id, day: key, date, name: ses?.n ?? ownName(plan), plan, ex: Object.fromEntries(kept.map((m) => [m.k, m.sets.map((x): SetRow => ({ kg: x.kg, r: x.r, ok: 1 }))])), t0, done: 1 };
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
