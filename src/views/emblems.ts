// A small drawing made of a person's own numbers: the sets of a workout. The words beside it say the same, so it is not read aloud.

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
