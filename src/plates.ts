// Plate maths for barbell lifts: which plates go on each side for a weight, with a 20 kg bar and the plates most
// gyms have.

export const BAR = 20;
const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Barbell lifts in the built-in exercises whose names don't say "barbell". */
const BARBELL_KEYS = new Set(['squat', 'rdl', 'deadlift']);

/** Whether an exercise is done with a barbell, from its key or its name. */
export const isBarbell = (key: string, name: string) => BARBELL_KEYS.has(key) || /\bbarbell\b/i.test(name);

/** Plates for each side, biggest first, and any weight per side they can't make. Null below the bar. */
export function plates(total: number, bar = BAR): { side: number[]; left: number } | null {
  if (!(total >= bar)) return null;
  // Half of a quarter kilo has three decimals.
  const exact = (n: number) => Math.round(n * 1000) / 1000;
  let rest = exact((total - bar) / 2);
  const side: number[] = [];
  for (const p of PLATES)
    while (rest >= p - 1e-9) {
      side.push(p);
      rest = exact(rest - p);
    }
  return { side, left: exact(rest * 2) };
}

const kg = (n: number) => String(n);

/** The line under a barbell exercise: "Plates each side: 25 + 15 (20 kg bar)". */
export function plateText(total: number, bar = BAR): string {
  const p = plates(total, bar);
  if (!p) return `Less than the ${bar} kg bar`;
  if (!p.side.length && !p.left) return 'Just the bar';
  const each = p.side.length ? `Plates each side: ${p.side.map(kg).join(' + ')} (${bar} kg bar)` : 'Just the bar';
  return p.left ? `${each}, plus ${kg(p.left)} kg the plates can’t make` : each;
}

// ---------- the bar, drawn ----------
/** How high each plate is drawn, in px: heavier is higher, and the smallest is still high enough for its number. */
const HIGH: Record<number, number> = { 25: 54, 20: 50, 15: 45, 10: 40, 5: 35, 2.5: 31, 1.25: 28 };
/** More plates than this on a side do not fit beside their words on a narrow phone. */
const MAX_ART = 7;

/**
 * The plates of one side, the biggest nearest to the middle, each with its weight on it. Those that were not there
 * before slide on (`new`); with no `before` nothing moves.
 */
export function plateArt(side: number[], before?: number[]): string {
  const had = [...(before ?? side)];
  return side
    .map((p) => {
      const i = had.indexOf(p);
      if (i >= 0) had.splice(i, 1);
      return `<i class="pl${p < 10 ? ' sm' : ''}${i < 0 ? ' new' : ''}" style="--h:${HIGH[p]}px"><b>${kg(p)}</b></i>`;
    })
    .join('');
}

/**
 * The end of the bar with the plates for a weight, over the sets of a barbell exercise: null while there is no weight.
 * The numbers stand on the plates, so the words beside it say only where they go and what they cannot make; a screen
 * reader hears the whole sum. With nothing on the bar it is still drawn, so that typing a weight moves nothing below it.
 */
export function barView(total: number | null, before?: number[]): string {
  const p = total == null ? null : plates(total),
    side = p && p.side.length <= MAX_ART ? p.side : [],
    text = total == null ? 'Type a weight to see its plates' : plateText(total);
  const say = side.length
    ? `<span class="sr">${text}</span><small aria-hidden="true">On each side of the ${BAR}&nbsp;kg bar${p!.left ? `, plus ${kg(p!.left)}&nbsp;kg the plates can’t make` : ''}</small>`
    : `<small>${text}</small>`;
  return `<span class="bart" aria-hidden="true"><i class="bshaft"></i><i class="bstop"></i>${plateArt(side, before)}<i class="bend"></i></span>${say}`;
}

const RAMP: [number, number][] = [
  [0.4, 5],
  [0.6, 3],
  [0.8, 2],
];

/**
 * Warm-up sets before a working weight, as [kg, reps]: the empty bar for 10, then about 40%, 60% and 80% in
 * 2.5 kg steps. Steps that round to the bar or to the step before are left out. None under bar + 20 kg.
 */
export function warmups(work: number, bar = BAR): [number, number][] {
  if (!(work >= bar + 20)) return [];
  const out: [number, number][] = [[bar, 10]];
  for (const [f, r] of RAMP) {
    const w = Math.round((work * f) / 2.5) * 2.5;
    if (w > out[out.length - 1][0] && w < work) out.push([w, r]);
  }
  return out;
}

/** "Warm up: 20 kg × 10, 40 × 5, 60 × 3, 80 × 2", or nothing when no warm-up is needed. */
export function warmupText(work: number, bar = BAR): string {
  const w = warmups(work, bar);
  return w.length ? `Warm up: ${w.map(([kg, r], i) => (i ? `${kg} × ${r}` : `${kg} kg × ${r}`)).join(', ')}` : '';
}
