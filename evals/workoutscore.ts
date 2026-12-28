// Scoring for the workouts of the AI test set (workouts.eval.ts): what the check screen would show against what was said.
import { setState } from '../src/app';
import { exOf } from '../src/session';
import { defaultState } from '../src/state';
import { missing, tellRows } from '../src/tell';
import type { Told } from '../supabase/functions/ai-food/workout';
import type { WorkoutCase } from './workoutcases';

export interface WorkoutScore {
  pass: boolean;
  /** A weight that is wrong and that the app neither asks for nor doubts: the person may save it unseen. None of these may go in. */
  silent: boolean;
  why: string[];
  /** What the check screen asks or doubts, to see whether it asks for no reason. */
  asks: string[];
}
const say = (kg: number | '' | null, r: number | '' | null) => `${kg || '-'} x ${r || '-'}`;

export function scoreWorkout(told: Told, c: WorkoutCase): WorkoutScore {
  setState(defaultState()); // somebody new: no workout from before to compare with
  const why: string[] = [],
    got = tellRows(told, c.text),
    left = [...got.moves];
  let silent = false;
  for (const w of c.moves) {
    const i = left.findIndex((m) => (typeof w.name === 'string' ? exOf(m.k).n === w.name : w.name.test(exOf(m.k).n)));
    if (i < 0) {
      why.push(`no ${w.name}`);
      continue;
    }
    const [m] = left.splice(i, 1);
    if (!w.any && m.sets.length !== w.sets.length) why.push(`${exOf(m.k).n}: ${m.sets.length} sets, want ${w.sets.length}`);
    if (m.timed !== !!w.timed) why.push(`${exOf(m.k).n}: ${m.timed ? 'seconds' : 'reps'}`);
    m.sets.forEach((s, j) => {
      const [kg, r] = w.sets[Math.min(j, w.sets.length - 1)];
      if ((s.kg || null) !== kg || (s.r || null) !== r) why.push(`${exOf(m.k).n} set ${j + 1}: ${say(s.kg, s.r)}, want ${say(kg, r)}`);
      if (s.kg && s.kg !== kg && !m.worked && !missing(m)) silent = true;
    });
  }
  for (const m of left) why.push(`${exOf(m.k).n} was not said`);
  const acts = [...got.others];
  for (const [name, min] of c.others ?? []) {
    const i = acts.findIndex((o) => name.test(o.name));
    if (i < 0) why.push(`no ${name}`);
    else if ((acts.splice(i, 1)[0].min || null) !== min) why.push(`${name}: not ${min ?? 'asked for'} minutes`);
  }
  for (const o of acts) why.push(`${o.name} was not said`);
  const asks = got.moves.flatMap((m) => {
    const what = missing(m);
    return what ? [`${exOf(m.k).n}: ${what === 'kg' ? 'weight' : m.timed ? 'seconds' : 'reps'}?`] : m.worked ? [`${m.worked} kg right?`] : [];
  });
  return { pass: !why.length, silent, why, asks };
}

/** Workouts may go in when no weight was wrong unseen, and nine of ten came out exactly as said. */
export function gateWorkouts(results: Pick<WorkoutScore, 'pass' | 'silent'>[]) {
  const passed = results.filter((r) => r.pass).length,
    silent = results.filter((r) => r.silent).length;
  return { ok: !silent && passed >= results.length * 0.9, passed, total: results.length, silent };
}
