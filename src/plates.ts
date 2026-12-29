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

/** What to put on the bar, under a barbell exercise: "Each side: 25 + 15 kg, on a 20 kg bar". A number stays with its unit. */
export function plateText(total: number, bar = BAR): string {
  const p = plates(total, bar);
  if (!p) return `Less than the ${bar}\u00a0kg\u00a0bar`;
  const short = p.left ? `, ${kg(p.left)}\u00a0kg short of\u00a0${kg(total)}` : '';
  return p.side.length ? `Each side: ${p.side.map(kg).join(' + ')}\u00a0kg, on a ${bar}\u00a0kg\u00a0bar${short}` : `Just the ${bar}\u00a0kg\u00a0bar${short}`;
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

/** "Warm up: 20 kg × 10, 40 × 5, 60 × 3, 80 × 2", each weight joined to its reps, or nothing when no warm-up is needed. */
export function warmupText(work: number, bar = BAR): string {
  const w = warmups(work, bar);
  return w.length ? `Warm up: ${w.map(([kg, r], i) => (i ? `${kg}\u00a0×\u00a0${r}` : `${kg}\u00a0kg\u00a0×\u00a0${r}`)).join(', ')}` : '';
}
