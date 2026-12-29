// Pure helpers for the active workout screen and its finish summary.
import { S } from './app';
import { factsOf, sameKind, type Gear } from './data/moves';
import { musclesOf } from './data/names';
import { blocks, defaultProgramme, dropRow, LIB, MOST_KG, MOST_REPS, MOST_SECONDS, isTimed, liftScore, newRow, swapRow, topOfRange, unblock, type Exercise, type Prescription, type Programme } from './data/workouts';
import { muscleGroups, type Group } from './muscles';
import type { Session, SetRow } from './state';
import { fmt, iso } from './util';

const lifted = (x: SetRow) => !!x.ok && +x.kg > 0 && +x.r > 0;

export interface SessionProgress { done: number; total: number; volume: number; current: string | null }

/** Ticked sets against planned sets, kg x reps moved (timed holds left out), and the first exercise with work left. */
export function sessionProgress(s: Session, plan: Prescription[]): SessionProgress {
  let done = 0,
    total = 0,
    volume = 0,
    current: string | null = null;
  for (const [k, , range] of plan) {
    const sets = s.ex[k] ?? [];
    total += sets.length;
    for (const x of sets) {
      if (!x.ok) continue;
      done++;
      if (!isTimed(range)) volume += Math.max(0, +x.kg || 0) * (+x.r || 0);
    }
    if (current == null && sets.some((x) => !x.ok)) current = k;
  }
  return { done, total, volume, current };
}

/** A personal best: the set, with a weight of 0 for reps with your own weight, and `timed` for a hold in seconds. */
export interface PR { k: string; kg: number; r: number; timed?: true }

const best = (sets: SetRow[] | undefined) => {
  let top: SetRow | null = null;
  for (const x of sets ?? []) if (lifted(x) && (!top || liftScore(+x.kg, +x.r) > liftScore(+top.kg, +top.r))) top = x;
  return top;
};

/** Whether an exercise was done for time in a workout: the numbers in its reps are seconds then. */
export const timedIn = (s: Session, k: string) => isTimed(planOf(s).find((x) => x[0] === k)?.[2] ?? '');

/** The done set with the most reps, or the longest hold. */
const most = (sets: SetRow[] | undefined) => (sets ?? []).reduce<SetRow | null>((a, x) => (x.ok && +x.r > (+(a?.r ?? 0) || 0) ? x : a), null);

/**
 * What this session did better than every other finished one: the heaviest lift by its estimated best single; the
 * longest hold; the most reps with your own weight, or the first weight added to it. A first-ever log is not a best, and neither are reps of a lift
 * whose weight was left out.
 */
export function sessionPrs(s: Session, history: Session[], plan: Prescription[]): PR[] {
  const out: PR[] = [],
    others = history.filter((h) => h.id !== s.id && h.done);
  for (const [k, , range] of plan) {
    const timed = isTimed(range),
      same = others.filter((h) => h.ex[k] && timedIn(h, k) === timed),
      top = timed ? null : best(s.ex[k]);
    if (top) {
      const prev = Math.max(0, ...same.map((h) => best(h.ex[k])).map((b) => (b ? liftScore(+b.kg, +b.r) : 0)));
      // The first weight added to a push-up or a pull-up is more than before, once it was done without.
      const added = !prev && isBodyweight(k) && same.some((h) => most(h.ex[k]));
      if (added || (prev > 0 && liftScore(+top.kg, +top.r) > prev + 1e-9)) out.push({ k, kg: +top.kg, r: +top.r });
      continue;
    }
    const m = timed || ownWeight(k, s.ex[k] ?? []) ? most(s.ex[k]) : null,
      prev = Math.max(0, ...same.map((h) => +(most(h.ex[k])?.r ?? 0)));
    if (m && prev > 0 && +m.r > prev) out.push({ k, kg: Math.max(0, +m.kg || 0), r: +m.r, ...(timed ? { timed: true as const } : {}) });
  }
  return out;
}

export interface SessionSummary { sets: number; volume: number; minutes: number; prs: PR[] }

export function sessionSummary(s: Session, history: Session[], plan: Prescription[], now: number): SessionSummary {
  const p = sessionProgress(s, plan);
  const ms = (s.t1 ?? now) - s.t0;
  return { sets: p.done, volume: p.volume, minutes: Math.max(1, Math.floor(ms / 60000)), prs: sessionPrs(s, history, plan) };
}

/** A workout left open for longer than this many minutes has no meaningful duration. */
export const MAX_MIN = 240;

/** Whole minutes a finished workout took, at least 1, or null with no end time, a bad one, or more than MAX_MIN. */
export function tookMinutes(s: Session): number | null {
  const ms = (s.t1 ?? NaN) - s.t0;
  return ms >= 0 && ms <= MAX_MIN * 60000 ? Math.max(1, Math.floor(ms / 60000)) : null;
}

/** The rest after a set of an exercise that no plan says one for, by how large the exercise is. */
const REST_OF = { big: 150, middle: 90, small: 60, hold: 45 } as const;
/** What the sets that were done need, in seconds: each with its rest. */
export function needSeconds(s: Pick<Session, 'ex' | 'plan' | 'day'>): number {
  const plan = new Map((s.plan ?? []).map((x) => [x[0], x[3]]));
  return Object.entries(s.ex).reduce((a, [k, rows]) => a + rows.filter((x) => x.ok).length * (SET_SEC + (plan.get(k) ?? REST_OF[factsOf(k).size as keyof typeof REST_OF] ?? 90)), 0);
}
/**
 * How long workouts took, together. The clock is believed where it is near what the sets need: six sets ticked one after the other in the evening were
 * “1 min” and “10 kcal” (owner, 29 December 2026: “It's showing 10 kilocalories”), and a workout left open took three hours. Then the sets say it, to
 * the nearest five minutes (`about`). Null when nothing was done.
 */
export function timeOf(list: readonly Session[]): { min: number; about: boolean } | null {
  let sure = 0,
    sec = 0;
  for (const s of list) {
    const need = needSeconds(s),
      took = tookMinutes(s);
    if (!isLogged(s)) sure += s.min ?? 0;
    else if (s.hc && took) sure += took;
    else if (need && took != null && took * 60 >= need * 0.6 && took * 60 <= need * 1.5) sure += took;
    else sec += need;
  }
  if (!sure && !sec) return null;
  return sec ? { min: Math.max(5, Math.round((sure + sec / 60) / 5) * 5), about: true } : { min: sure, about: false };
}
/** A workout with sets, and none that is logged in minutes. */
const isLogged = (s: Session) => s.min == null;
/** “45 min”, “about 20 min”, or ''. */
export const timeText = (list: readonly Session[]): string => { const t = timeOf(list); return t ? `${t.about ? 'about ' : ''}${t.min} min` : ''; }; // prettier-ignore

/** The names the app's own workouts had until 29 December 2026: they said nothing (“No “Upper body A””), and what each is for stood beside it. */
const DULL = /^(Upper|Lower|Full) body [ABC]$|^Home [ABC]$/;
/** What a workout of the plan is called: what it is for, unless somebody gave it a name of their own. */
export const planName = (n: string, t = ''): string => (t && DULL.test(n) ? t : n);

/** A workout that is typed in for an earlier day and not saved yet. */
export const loggedBack = (s: Pick<Session, 'done' | 'back'>): boolean => !s.done && s.back === 1;

/**
 * A workout opened by mistake, or hours before it was done, starts with its first set: its day and its clock move to
 * now. Called before a set is ticked or its reps are typed; does nothing once one was, or within MAX_MIN of the start.
 * Finishing it moves nothing: typed in the evening and finished the next morning, it was done in the evening.
 */
export function restartIfStale(s: Session, now = Date.now()) {
  if (s.done || loggedBack(s) || now - s.t0 <= MAX_MIN * 60000 || Object.values(s.ex).some((sets) => sets.some((x) => x.ok || +x.r > 0))) return;
  s.date = iso(new Date(now));
  s.t0 = now;
}

/** Seconds a set itself takes, on top of its rest. */
const SET_SEC = 40;
/**
 * About how many minutes a list of exercises takes: every set with its rest, to the nearest 5 minutes and never
 * less than 5 once there is a set. The first exercise of a superset has no rest of its own. 0 for an empty list.
 */
export function sessionMinutes(x: Prescription[]): number {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const sec = x.reduce((a, [, sets, , rest, ss], i) => a + n(sets) * ((ss === 1 && x[i + 1] ? 0 : n(rest)) + SET_SEC), 0);
  return sec > 0 ? Math.max(5, Math.round(sec / 300) * 5) : 0;
}
/** "about 50 min" for a list of exercises, or nothing for an empty one. */
export const aboutMinutes = (x: Prescription[]): string => {
  const m = sessionMinutes(x);
  return m ? `about ${m} min` : '';
};

/** "1 exercise", "6 exercises". */
export const exCount = (n: number) => `${n} exercise${n === 1 ? '' : 's'}`;

/** A rest in words: "90 s", "2.5 min", "3 min 20 s". */
export const restText = (sec: number) => (sec < 120 ? `${sec} s` : sec % 30 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec / 60} min`);

/** Seconds left on a rest (negative once over) and the share still to go, for the draining bar. */
export function restLeft(r: { end: number; total: number }, now: number) {
  const ms = r.end - now;
  return { left: Math.ceil(ms / 1000), frac: Math.min(1, Math.max(0, ms / (r.total * 1000))) };
}

/**
 * The notification to show at the end of a rest while the app is in the background, or null when there is nothing
 * to wait for. The page's own timer can't run then, so the phone shows this instead.
 */
export function restAlert(r: { end: number; total: number; name: string; done?: boolean } | null, now: number) {
  if (!r || r.done || r.end <= now) return null;
  return { at: r.end, title: 'Rest over', body: `Next: ${r.name}` };
}

/**
 * The reps (or seconds) that stand grey in the box of set `i`, which are what a tick without typing logs. They are never more than
 * was really done: the same set of last time, when that was at least this heavy, and the set before it today at the same weight,
 * whichever is less. With neither the plan's number stands there, its lowest once the weight is a new one. Until 29 December 2026 it
 * was always the top of the range: after a set of 8 the next tick logged 12, and so did one where last time was 9.
 */
export function greyReps(rows: readonly SetRow[], i: number, last: readonly SetRow[] | null, range: string): number | null {
  const kg = +rows[i]?.kg || 0,
    then = last?.length ? last[Math.min(i, last.length - 1)] : null,
    now = rows[i - 1];
  const real = [then && (+then.kg || 0) >= kg ? +then.r : 0, now?.ok && (+now.kg || 0) >= kg ? +now.r : 0].filter((n) => n > 0);
  if (real.length) return Math.min(...real);
  const top = topOfRange(range),
    low = +(/\d+/.exec(range)?.[0] ?? 0);
  return then && kg && top && low ? Math.min(low, top) : top;
}

/** What is wrong with the numbers of a set, or ''. */
export const setIssue = (x: SetRow, timed: boolean): string => {
  if (+x.kg > MOST_KG) return 'That is more than 1,000 kg. Check the weight.';
  if (+x.r > (timed ? MOST_SECONDS : MOST_REPS)) return timed ? 'That is more than an hour. Check the seconds.' : 'That is more than 1,000 reps. Check the number.';
  return '';
};

/** What the numbers of a set are measured by: last time's sets, the other sets done today, and the top of the range. */
export interface Beside { last: SetRow[] | null; today: SetRow[]; top: number | null; timed: boolean }
const topKg = (sets: SetRow[] | null) => Math.max(0, ...(sets ?? []).map((x) => +x.kg || 0));
/**
 * What makes a number of a set look like a slip that setIssue() lets through, as [why, the number], or null: 425 for 42.5
 * became the record, the chart and next time's weights without a word (27 December 2026). More than three times what was
 * lifted before, or with nothing to go by more than 250 kg; for reps and seconds by the plan too. It is asked about, never
 * refused: a set can be ticked all the same.
 */
export function oddSet(x: SetRow, { last, today, top, timed }: Beside, only?: 'kg' | 'r'): [why: string, what: string] | null {
  const kg = +x.kg || 0,
    before = topKg(last),
    now = topKg(today),
    most = Math.max(before, now);
  if (only !== 'r' && (before ? kg > most * 3 && kg >= most + 15 : kg > Math.max(250, now)))
    return [!before ? `${fmt(kg)} kg is a lot for one set.` : now > before ? `The most today was ${now} kg.` : `Last time it was ${before} kg.`, `${kg} kg`];
  const r = +x.r || 0,
    usual = Math.max(top ?? 0, ...[...(last ?? []), ...today].map((y) => +y.r || 0));
  if (only !== 'kg' && r > (timed ? Math.max(usual ? 600 : 1200, usual * 3) : usual ? Math.max(50, usual * 3) : 200))
    return timed ? [`${fmt(r)} seconds is a long hold.`, `${r} s`] : [`${fmt(r)} reps is a lot for one set.`, `${r}`];
  return null;
}

/** Why a set without reps cannot be done, or ''. One ticked with an empty box is given the plan's own number first. */
export const repsMissing = (x: SetRow, timed: boolean) => (+x.r > 0 ? '' : timed ? 'Type how many seconds it was.' : 'Type how many reps you did.');

/** Reps left in the tank for a set, 0 to 3, or null when not given (old sets, or a bad value from a backup). */
export const rirOf = (x: SetRow): number | null => (typeof x.rir === 'number' && Number.isInteger(x.rir) && x.rir >= 0 && x.rir <= 3 ? x.rir : null);

/** The exercise done straight after this one with no rest between (a superset), or null. */
export function pairedNext(plan: Prescription[], k: string): string | null {
  const i = plan.findIndex((r) => r[0] === k);
  return i >= 0 && plan[i][4] === 1 && plan[i + 1] ? plan[i + 1][0] : null;
}
/** The exercise this one follows in a superset, or null. */
export function pairedPrev(plan: Prescription[], k: string): string | null {
  const i = plan.findIndex((r) => r[0] === k);
  return i > 0 && plan[i - 1][4] === 1 ? plan[i - 1][0] : null;
}

const hasOpen = (s: Session, k: string | null): k is string => !!k && (s.ex[k] ?? []).some((x) => !x.ok);

/** The exercises done back to back with `k` in a superset, in order and `k` among them; just `k` when it is in none. */
function superset(plan: Prescription[], k: string): string[] {
  const i = plan.findIndex((r) => r[0] === k);
  if (i < 0) return [k];
  let a = i,
    b = i;
  while (a > 0 && plan[a - 1][4] === 1) a--;
  while (plan[b + 1] && plan[b][4] === 1) b++;
  return plan.slice(a, b + 1).map((r) => r[0]);
}

/**
 * The exercise to do after a set of `ex` is ticked, for the rest bar and the locked-phone alert: the next exercise
 * of its superset with sets left, back to the first one after the last, then `ex` itself while it has sets left,
 * then the first exercise with work left (the one marked Now). Null once every set is done.
 */
export function restNext(s: Session, plan: Prescription[], ex: string): string | null {
  const g = superset(plan, ex),
    i = g.indexOf(ex);
  for (const k of [...g.slice(i + 1), ...g.slice(0, i)]) if (hasOpen(s, k)) return k;
  if (hasOpen(s, ex)) return ex;
  return sessionProgress(s, plan).current;
}

/**
 * The next set to do as [exercise, set]: the first one not ticked of `ex` when it has one, otherwise the first in
 * the workout. Null once every set is done. So an exercise left for later is not jumped back to mid-way through another.
 */
export function nextOpenSet(s: Session, plan: Prescription[], ex?: string | null): [string, number] | null {
  const keys = plan.map((r) => r[0]);
  for (const k of ex && keys.includes(ex) ? [ex, ...keys] : keys) {
    const i = (s.ex[k] ?? []).findIndex((x) => !x.ok);
    if (i >= 0) return [k, i];
  }
  return null;
}

export interface AfterTick {
  /** What comes next, from restNext(); null once every set is done. */
  to: string | null;
  /** Its name, for the rest bar and the alert on a locked phone: "the walk" once every set is done. */
  name: string;
  /** `to` comes after the exercise just ticked in its superset: straight on to it, with no rest. */
  jump: boolean;
  /** The set to bring into view, from nextOpenSet(); null once every set is done, for the Finish button. */
  show: [string, number] | null;
  /**
   * The reps-left question is open under the set just ticked and the next set is in another exercise, so moving
   * there now would scroll the question away unanswered: the page keeps the question in view and moves on once it is
   * answered. Within one exercise the question sits just above the next set, so both stay in view. After the last set
   * it never waits: the page goes to Finish, which would otherwise sit under the rest bar.
   */
  wait: boolean;
}

/** What follows a ticked set of `ex`; `asking` is true while the reps-left question is open under it. */
export function afterTick(s: Session, plan: Prescription[], ex: string, asking: boolean): AfterTick {
  const to = restNext(s, plan, ex),
    g = superset(plan, ex),
    show = nextOpenSet(s, plan, to);
  return { to, name: to ? exOf(to).n : 'the walk', jump: !!to && g.indexOf(to) > g.indexOf(ex), show, wait: asking && !!show && show[0] !== ex };
}

/** Every one of the `n` planned sets reached `top`, the top of the rep range (seconds for a timed exercise). */
const hitTop = (last: SetRow[], n: number, top: number | null) => top != null && last.length >= n && last.every((x) => +x.r >= top);
/** Every set had 2 or more reps left in the tank. */
const toSpare = (last: SetRow[]) => last.every((x) => (rirOf(x) ?? 0) >= 2);
/**
 * How much weight to add once every set reached the top of its range: about a tenth at most, in steps a gym has. 1 kg under
 * 10 kg, 2.5 kg from there, and 5 kg from 50 kg when every set had 2 or more reps left. It was 2.5 or 5 kg for everything:
 * an 8 kg lateral raise was told to try 5 kg more.
 */
const jump = (last: SetRow[]) => {
  const kg = Math.max(0, ...last.map((x) => +x.kg || 0));
  return kg > 0 && kg < 10 ? 1 : kg >= 50 && toSpare(last) ? 5 : 2.5;
};

/**
 * The advice for next time from last time's sets: `n` sets were planned and `top` is the top of the rep range
 * (seconds for a timed exercise). Reps left in the tank, when given, push the jump up or explain a stall. `own` is
 * for sets done with your own weight (ownWeight()).
 */
export function nextStep(last: SetRow[], n: number, top: number | null, timed: boolean, own = false): string {
  if (!last.some((x) => +x.r > 0)) return ''; // no reps to add one to
  const hit = hitTop(last, n, top);
  // Your own weight: more reps, then a harder version (hands lower for push-ups, a pause in the squat), never kilos.
  if (own && !timed) {
    if (hit) return 'Today, try a harder version or 2 more reps on each set';
    return rirOf(last[last.length - 1] ?? {}) === 0 ? 'Today, try one more rep. Rest longer if reps drop.' : 'Today, try one more rep on any set';
  }
  if (hit && timed) return 'Today, try 10 s longer';
  if (hit) return `Today, try ${jump(last)} kg more`;
  if (timed) return 'Today, try holding 5 s longer on one set';
  const end = last[last.length - 1];
  if (end && rirOf(end) === 0) return 'Today, try the same weight and one more rep. Rest longer if reps drop.';
  return 'Today, try one more rep on any set';
}

/**
 * The weight for every set this time when nextStep() says to add weight: last time's heaviest set and its
 * `jump()`. Null when the advice is something else or nothing was lifted.
 */
export function nextWeight(last: SetRow[], n: number, top: number | null, timed: boolean): number | null {
  if (timed || !hitTop(last, n, top)) return null;
  const kg = Math.max(0, ...last.map((x) => +x.kg || 0));
  return kg > 0 ? +(kg + jump(last)).toFixed(2) : null;
}

/**
 * Sets that were done, on one line: "62.5 kg × 8, 8, 7, 7". Sets in a row at the same weight say it once, holds read in
 * seconds, and sets with no weight in reps ("12, 10, 8 reps"). How many more reps were possible is not said here: next
 * to a number it read "8 0 left", and the advice for next time already goes by it (nextStep()).
 */
export function setsText(sets: SetRow[], timed: boolean): string {
  const kg = (x: SetRow) => (+x.kg > 0 ? +x.kg : 0),
    out: string[] = [];
  if (!sets.some((x) => kg(x) || +x.r > 0)) return `${sets.length} ${sets.length === 1 ? 'set' : 'sets'} done`;
  for (let i = 0; i < sets.length; ) {
    const x = sets[i];
    let j = i + 1;
    if (+x.r > 0) {
      while (j < sets.length && +sets[j].r > 0 && kg(sets[j]) === kg(x)) j++;
      const reps = sets.slice(i, j).map((y) => `${y.r}${timed ? ' s' : ''}`).join(', ');
      out.push(kg(x) ? `${kg(x)} kg × ${reps}` : timed ? reps : `${reps} ${j - i === 1 && +x.r === 1 ? 'rep' : 'reps'}`);
    } else out.push(kg(x) ? `${kg(x)} kg` : 'done'); // no reps were typed
    i = j;
  }
  return out.join(', ');
}

/**
 * A done set as words: "62.5 kg × 8", or for a hold "40 s", with the weight only when some was added ("10 kg × 40 s").
 * A set with no weight (your own weight, or none typed) reads as its reps alone, and one with no reps as its weight.
 */
export function setText(x: SetRow, timed: boolean): string {
  const kg = +x.kg > 0 ? `${x.kg} kg` : '',
    n = +x.r > 0 ? `${x.r}${timed ? ' s' : kg ? '' : +x.r === 1 ? ' rep' : ' reps'}` : '';
  return [kg, n].filter(Boolean).join(' × ') || 'Done';
}

/** Where people do hang on a weight, though nothing of the exercise asks for one. */
const LOADED = new Set(['pullup', 'chinup', 'fullpullup', 'pushup', 'chairdip', 'calf', 'bss', 'stepup', 'bwsquat', 'revlunge', 'bridge', 'onebridge', 'backext']);
/** Done without a weight that has a number: with your own body, or with a band. */
export const noKg = (k: string): boolean => isBodyweight(k) || factsOf(k).gear.join() === 'band';
/** Whether a box for the kilos stands beside the reps: not where there is nothing to weigh, unless some was typed before (owner, 29 December 2026: “I also don't get it home exercises like this have kg tracking when these workouts don't need any weights”). */
export const showsKg = (k: string, ...sets: (readonly SetRow[] | null | undefined)[]): boolean => !noKg(k) || sets.some((x) => x?.some((r) => +r.kg > 0));
export const canLoad = (k: string): boolean => LOADED.has(k);

/** An exercise done with your own weight (the home plan's, a pull-up, a calf raise): its weight is only what is added. */
export const isBodyweight = (k: string) => !!factsOf(k).own;
/**
 * Whether these sets of an exercise were done with your own weight, so more reps are the next step and a best. An
 * exercise of the person's own counts while no weight was typed; a lift from the gym list never does.
 */
export const ownWeight = (k: string, sets: SetRow[]) => (isBodyweight(k) || k.startsWith('u:')) && !sets.some((x) => +x.kg > 0);

/**
 * Carries a weight just typed into set `i` on to the later sets still to do. A later set takes it when it is empty
 * or still has `was`, the weight set `i` had before the change, so a lighter back-off set changed on purpose keeps
 * its own. Returns the sets that changed, so their boxes can be updated where they are.
 */
export function carryWeight(rows: SetRow[], i: number, was: number | '', kg: number | ''): number[] {
  const out: number[] = [];
  if (kg === '') return out;
  rows.forEach((x, j) => {
    if (j <= i || x.ok || x.kg === kg) return;
    if (x.kg === '' || (was !== '' && +x.kg === +was)) {
      x.kg = kg;
      out.push(j);
    }
  });
  return out;
}

/** Puts a heavier weight in every set still to do that is empty or lighter. Returns how many changed. */
export function fillWeight(rows: SetRow[], kg: number): number {
  let n = 0;
  for (const x of rows)
    if (!x.ok && (x.kg === '' || +x.kg < kg)) {
      x.kg = kg;
      n++;
    }
  return n;
}

// ---------- the person's own programme ----------
/**
 * The one place the programme is read: the person's edited copy once they have changed anything, otherwise a
 * fresh copy of the built-in programme that is not kept, so a later app version can still improve the default (PROG and ORDER in src/data/workouts.ts). Never read PROG or ORDER
 * directly where the person's programme is meant; the built-in ones are only the default and the names of
 * sessions from old saves.
 */
export const programme = (): Programme => S.prog ?? defaultProgramme();

// ---------- changing a workout while doing it ----------
// A workout starts from the programme. The first change gives it its own list of exercises, so the programme
// itself never changes and the next session starts from the programme again.

const blank = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));

/** The exercises of a workout: its own list once it has one, otherwise the programme's. */
export const planOf = (s: Session): Prescription[] => s.plan ?? programme().s[s.day]?.x ?? [];

function own(s: Session): Prescription[] {
  return (s.plan ??= (programme().s[s.day]?.x ?? []).map((x): Prescription => [...x]));
}

const OWN = new Map<string, Exercise>();
/** An exercise from the library, or one of the person's own (keys starting "u:" carry their name), with the muscles its name says. */
export function exOf(k: string): Exercise {
  if (LIB[k]) return LIB[k];
  let e = OWN.get(k);
  if (!e) {
    const n = k.startsWith('u:') ? k.slice(2) : k;
    OWN.set(k, (e = { n, m: musclesOf(n) ?? 'Your exercise', v: '', c: [] }));
  }
  return e;
}

/**
 * A typed name made safe to show and to use in keys: letters (with the vowel signs and joiners Indian scripts are
 * written with), digits and a few plain marks only, first letter capital, at most 40 characters. Empty when nothing usable was typed.
 */
export function cleanName(name: string): string {
  const plain = name
    .replace(/[^\p{L}\p{M}\p{N} \-/()+.,\u200c\u200d]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const n = [...plain].slice(0, 40).join('').trim();
  return n ? n[0].toUpperCase() + n.slice(1) : '';
}

/** The key for an exercise of the person's own, from the name they typed. Null when the name is empty. */
export function customKey(name: string): string | null {
  const n = cleanName(name);
  return n ? `u:${n}` : null;
}

/** Swaps one exercise for another in the same place, keeping its sets, reps and rest. The new one starts empty. */
export function swapExercise(s: Session, from: string, to: string): boolean {
  const plan = planOf(s);
  const i = plan.findIndex((x) => x[0] === from);
  if (i < 0 || from === to || plan.some((x) => x[0] === to)) return false;
  const mine = own(s);
  mine[i] = swapRow(mine[i], to, exOf(to).n);
  delete s.ex[from];
  s.ex[to] = blank(mine[i][1]);
  return true;
}

/** Takes an exercise out of this workout, with its sets. The last exercise cannot be removed. */
export function removeExercise(s: Session, k: string): boolean {
  const plan = planOf(s);
  if (plan.length <= 1 || !plan.some((x) => x[0] === k)) return false;
  s.plan = dropRow(own(s), k);
  delete s.ex[k];
  return true;
}

/** What a workout is called that somebody put together themselves: its one exercise, or the muscles it is for. */
export function ownName(plan: readonly Prescription[]): string {
  if (plan.length === 1) return exOf(plan[0][0]).n;
  const n = new Map<Group, number>();
  for (const [k] of plan) for (const [g, w] of Object.entries(muscleGroups(exOf(k).m)) as [Group, number][]) if (w === 1) n.set(g, (n.get(g) ?? 0) + 1);
  const gs = [...n].sort((a, b) => b[1] - a[1]).map(([g]) => g);
  if (!gs.length) return 'My workout';
  if (gs.length < 3) return gs.map((g, i) => (i ? g.toLowerCase() : g)).join(' and ');
  const low = gs.filter((g) => LOWER.has(g)).length;
  return low === gs.length ? 'Lower body' : low ? 'Full body' : 'Upper body';
}
const LOWER = new Set<Group>(['Thighs', 'Hamstrings', 'Hips', 'Calves']);

/** Adds an exercise at the end of this workout: three sets, or as many as there were last time (`sets`), to fill in. */
export function addExercise(s: Session, k: string, sets = 0): boolean {
  if (!k || planOf(s).some((x) => x[0] === k)) return false;
  const row = newRow(k, exOf(k).n);
  if (sets) row[1] = Math.min(sets, 10);
  s.plan = unblock([...blocks(own(s)), [row]]);
  s.ex[k] = blank(row[1]);
  return true;
}

const GROUP: [RegExp, string][] = [
  [/chest/, 'chest'],
  [/shoulder/, 'shoulders'],
  [/back/, 'back'],
  [/tricep/, 'triceps'],
  [/bicep|forearm/, 'biceps'],
  [/thigh/, 'thighs'],
  [/hips/, 'hips'],
  [/hamstring/, 'hamstrings'],
  [/cal(f|ves)/, 'calves'],
  [/core|abs/, 'core'],
];
const groups = (k: string): string[] => {
  const out: string[] = [];
  for (const part of exOf(k).m.toLowerCase().split(',')) {
    const g = GROUP.find(([re]) => re.test(part))?.[1];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
};

/**
 * Library exercises that work this one's main muscle, best match first: one that moves in the same way, with as many of its muscles,
 * as hard and with the same equipment. For a deadlift the first was a hip bridge on the floor (until 29 December 2026).
 * Only what can be done with the things the person has, or any of them when that is not known (null). Without a barbell,
 * a cable or a machine they train at home: what needs nothing at all comes first.
 */
export function alternatives(k: string, have: readonly Gear[] | null = null): string[] {
  const mine = groups(k);
  if (!mine.length) return [];
  const home = !!have && !have.some((x) => x === 'barbell' || x === 'cable' || x === 'machine'),
    me = factsOf(k);
  return Object.keys(LIB)
    .filter((o) => o !== k && (!have || factsOf(o).gear.every((x) => have.includes(x))))
    .map((o) => {
      const g = groups(o),
        it = factsOf(o),
        half = (yes: boolean) => (yes ? 0.5 : 0);
      const like = g.filter((x) => mine.includes(x)).length + (g[0] === mine[0] ? 1 : 0) + (sameKind(o, k) ? 1 : 0) + half(it.effort === me.effort) + half(it.size === me.size) + half(it.gear.some((x) => me.gear.includes(x)));
      return { o, free: home && !it.gear.length ? 1 : 0, works: g.includes(mine[0]), like };
    })
    // It has to work this exercise's main muscle, not just share a helper muscle.
    .filter((x) => x.works)
    .sort((a, b) => b.free - a.free || b.like - a.like)
    .map((x) => x.o);
}
