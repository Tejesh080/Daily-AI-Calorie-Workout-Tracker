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

// ---------- the bar, drawn ----------
/** How high and how thick each plate is drawn, in px: a heavier one is higher. */
const DRAWN: Record<number, [number, number]> = { 25: [54, 10], 20: [50, 10], 15: [44, 9], 10: [37, 8], 5: [29, 7], 2.5: [23, 6], 1.25: [18, 5] };
/** As many as are drawn on a side; a real bar hardly holds more. The words beside it name them all. */
const MAX_ART = 10;

/**
 * The plates of one side, the biggest nearest to the middle. Those that were not there before slide on (`new`); with no
 * `before` nothing moves.
 */
export function plateArt(side: number[], before?: number[]): string {
  const had = [...(before ?? side)];
  return side
    .slice(0, MAX_ART)
    .map((p) => {
      const i = had.indexOf(p);
      if (i >= 0) had.splice(i, 1);
      return `<i class="pl${p < 10 ? ' sm' : ''}${i < 0 ? ' new' : ''}" style="--h:${DRAWN[p][0]}px;--t:${DRAWN[p][1]}px"></i>`;
    })
    .join('');
}

/** What goes on the bar for a weight, in words: "20 + 1.25 kg on each side of the 20 kg bar". */
function barWords(total: number | null): string {
  if (total == null) return '<small>Type a weight to see its plates</small>';
  const p = plates(total);
  if (!p) return `<small>Less than the ${BAR}&nbsp;kg bar</small>`;
  const not = p.left ? `, not&nbsp;${kg(total)}` : '';
  if (!p.side.length) return `<b>Just the bar</b><small>It weighs ${BAR}&nbsp;kg${not}</small>`;
  // Short in both cases: 62 is on the way to 62.5, and a third line would move the box that is being typed in.
  const where = p.left ? `makes ${kg(Math.round((total - p.left) * 1000) / 1000)}&nbsp;kg${not}` : `of the ${BAR}&nbsp;kg bar`;
  return `<b class="num">${p.side.map(kg).join(' + ')}&nbsp;kg</b><small>on each side ${where}</small>`;
}

/**
 * The end of the bar with the plates for a weight, over the sets of a barbell exercise, and what they are in words beside
 * it: null while there is no weight. With nothing on it the bar is still drawn, and as high, or typing a weight would move the box.
 */
export const barView = (total: number | null, before?: number[]): string =>
  `<span class="bart" aria-hidden="true"><i class="bshaft"></i><i class="bstop"></i>${plateArt((total == null ? null : plates(total))?.side ?? [], before)}<i class="bend"></i></span><span class="btx">${barWords(total)}</span>`;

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
