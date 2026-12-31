// Small drawings made of a person's own numbers, one for each part of the app: the sets of a workout, the
// muscles of a week, the seven days of a week. The words beside them say the same, so none is read aloud.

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
