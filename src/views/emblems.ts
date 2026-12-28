import type { MenuDish } from '../menu';
import type { Group } from '../muscles';
import { val } from '../nutrients';
import { clamp } from '../util';
import { muscleThing } from './things';

// Small drawings made of a person's own numbers, one for each part of the app: what a dish is made of, the sets of a
// workout, the muscles of a week, the seven days of a week. The words beside them say the same, so none is read aloud.

const f = (n: number) => n.toFixed(2);
/** Circles of these shares of a whole, one after the other with a gap between them. */
function ring(shares: { of: number; c: string }[], r: number, w: number, gap: number): string {
  const all = 2 * Math.PI * r,
    some = shares.filter((s) => s.of > 0.02),
    sum = some.reduce((a, s) => a + s.of, 0) || 1;
  let at = 0;
  return some
    .map((s) => {
      const len = (s.of / sum) * all,
        on = Math.max(0.5, len - (some.length > 1 ? gap + w : 0)),
        off = at + (some.length > 1 ? (gap + w) / 2 : 0);
      at += len;
      return `<circle r="${r}" cx="22" cy="22" stroke="${s.c}" stroke-width="${w}" stroke-dasharray="${f(on)} ${f(all - on)}" stroke-dashoffset="${f(-off)}"/>`;
    })
    .join('');
}

/**
 * Where the calories of a dish come from: protein, carbs and fat, in the colours they have everywhere. It stands where the
 * picture of the dish goes, until there is one (picOf() in src/views/dishpic.ts).
 */
export function dishRing(d: Pick<MenuDish, 'meal'>, cls = ''): string {
  const v = d.meal.v,
    [p, c, t] = [val(v, 'protein') * 4, val(v, 'carbs') * 4, val(v, 'fat') * 9],
    all = p + c + t || 1;
  return `<span class="dring${cls ? ` ${cls}` : ''}" aria-hidden="true"><svg viewBox="0 0 44 44">${ring([{ of: p / all, c: 'var(--pro)' }, { of: c / all, c: 'var(--carb)' }, { of: t / all, c: 'var(--fat)' }], 17.5, 5.5, 2)}</svg></span>`;
}
/** What the colours of the rings mean, once on a screen that has them. */
export const ringKey = () =>
  `<p class="rkey"><span class="sr">The ring of a dish shows where its calories come from: </span><span><i style="--c:var(--pro)"></i><span>Protein</span></span><span><i style="--c:var(--carb)"></i><span>Carbs</span></span><span><i style="--c:var(--fat)"></i><span>Fat</span></span></p>`;

/** The sets of a workout: a bar for each, those of an exercise together. `done`: how many of each are done, `next`: the exercise to do now, `ticked`: the one a set of was just done. */
export function setMeter(sets: number[], done: number[] = [], next = -1, ticked = -1): string {
  const groups = sets
    .map((n, i) => {
      const bars = Array.from({ length: n }, (_, j) => `<i class="${j < (done[i] ?? 0) ? `on${i === ticked && j === (done[i] ?? 0) - 1 ? ' new' : ''}` : i === next && j === (done[i] ?? 0) ? 'next' : ''}"></i>`).join('');
      return `<span style="flex-grow:${n}">${bars}</span>`;
    })
    .join('');
  return `<div class="smeter" aria-hidden="true">${groups}</div>`;
}

/** A muscle trained this week: its place on the body, lit, in a ring that is full at ten sets, a good amount. */
export function muscleRing(name: Group, sets: number): string {
  const all = 2 * Math.PI * 47,
    on = clamp(sets / 10, 0, 1) * all,
    n = Number.isInteger(sets) ? String(sets) : sets.toFixed(1);
  return `<li><span class="mring${sets >= 10 ? ' ok' : ''}">${muscleThing(name)}<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="b" r="47" cx="50" cy="50"/><circle class="v" r="47" cx="50" cy="50" stroke-dasharray="${f(on)} ${f(all)}"/></svg></span><span class="mrn">${name}</span> <span class="mrs"><b class="num">${n}</b> set${n === '1' ? '' : 's'}</span></li>`;
}

export interface WeekDay {
  letter: string;
  /** Calories eaten, or null for a day with nothing logged. */
  kcal: number | null;
  /** Whether it had enough protein. */
  pro: boolean;
}
/** Seven days as columns against the target: how much was eaten, and a dot for each with enough protein. Or how far was walked (`steps`): no dots, and never too much. */
export function weekBars(days: WeekDay[], target: number, steps = false): string {
  const top = Math.max(target, ...days.map((d) => d.kcal ?? 0)) * 1.06;
  const cols = days
    .map((d) => `<span>${d.kcal == null ? '<i class="none"></i>' : `<i class="${d.kcal > target * 1.05 && !steps ? 'over' : ''}" style="height:${Math.max(4, (d.kcal / top) * 100).toFixed(1)}%"></i>`}</span>`)
    .join('');
  const feet = days.map((d) => `<span>${d.letter}${steps ? '' : `<em class="${d.pro ? 'on' : ''}"></em>`}</span>`).join('');
  return `<div class="wkbars${steps ? ' st' : ''}" aria-hidden="true"><div class="wkb" style="--t:${((target / top) * 100).toFixed(1)}%">${cols}</div><div class="wkf">${feet}</div></div>`;
}
