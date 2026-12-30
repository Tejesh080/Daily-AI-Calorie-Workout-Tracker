// A number that is set by sliding a ruler under it (31 December 2026; the owner on the drawing of the welcome: no boxes to type in). The number is
// still a box a number can be typed into, so a keyboard, a screen reader and the check of the answers know nothing new. Nothing is chosen
// until the ruler was touched: a number that stands there by itself would quietly set the calorie target. The ruler moves in src/welcomefx.ts.

export interface Dial {
  /** What it sets: the name of its box, or `inch` for the height in feet and inches. */
  k: string;
  min: number;
  max: number;
  step: number;
  /** Pixels for one unit, and after how many units a figure stands. */
  per: number;
  every: number;
  /** Where it stands before anything is chosen. */
  at: number;
  say?: (v: number) => string;
}
/** The marks of a ruler: one for each unit, a longer one with its figure at every `every`. */
export function ruler(d: Dial): string {
  const say = d.say ?? String,
    wide = (d.max - d.min) * d.per;
  let small = '',
    long = '',
    text = '';
  for (let v = d.min; v <= d.max; v++) {
    const x = (v - d.min) * d.per;
    if (v % d.every) small += `M${x} 0v10`;
    else {
      long += `M${x} 0v18`;
      text += `<text x="${x}" y="38">${say(v)}</text>`;
    }
  }
  return `<div class="drule" aria-hidden="true"><svg width="${wide}" height="46" viewBox="0 0 ${wide} 46" style="transform:translateX(${-(d.at - d.min) * d.per}px)"><path d="${small}"/><path class="l" d="${long}"/>${text}</svg><i></i></div>`;
}
/** A dial round whatever box or boxes hold its number. */
export const dial = (d: Dial, boxes: string) =>
  `<div class="wdial unset" data-dial="${d.k}" data-min="${d.min}" data-max="${d.max}" data-step="${d.step}" data-per="${d.per}" data-at="${d.at}">${boxes}${ruler(d)}</div>`;

const feet = (v: number) => `${v / 12} ft`;
export const DIALS = {
  age: { k: 'age', min: 18, max: 100, step: 1, per: 11, every: 5, at: 30 },
  start: { k: 'start', min: 30, max: 300, step: 0.5, per: 11, every: 5, at: 80 },
  height: { k: 'height', min: 120, max: 230, step: 1, per: 11, every: 5, at: 168 },
  inch: { k: 'inch', min: 48, max: 90, step: 1, per: 16, every: 12, at: 66, say: feet },
  goal: { k: 'goal', min: 30, max: 300, step: 0.5, per: 14, every: 5, at: 72 },
} satisfies Record<string, Dial>;
