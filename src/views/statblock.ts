import { tickSvg } from '../util';

// One way to show a number with a label (audit C3): the number big and tabular, its unit small and grey right
// after it, the label small and grey underneath, left aligned, no box. Blocks sit in a grid split by hairlines.
// Use these for any "number and what it is" on a card: Progress, Meals, Settings, and the finish sheet.
// Text rules that go with it: say "of" between a count and its total ("5 of 7", never "5/7"), use a real minus
// sign (`signedKg()`), and keep the unit out of the number (pass it as `unit`).

export interface StatOpts {
  /** The target was reached: a tick goes after the label. In front it read "✓ a day (target 2,100)". */
  hit?: boolean;
}

/**
 * One stat. `num` and `label` are put in as given (the caller escapes anything the person typed); `unit` is
 * drawn small and grey right after the number, so pass "kg", "of 7" or "" (nothing). A leading space is added.
 */
export function statBlock(num: string, unit: string, label: string, o: StatOpts = {}): string {
  // The tick stays with the last word: alone on a second line it would belong to nothing.
  const words = o.hit ? label.replace(/\S+$/, (last) => `<span class="nw">${last} ${tickSvg}</span>`) : label;
  return `<div class="stb${o.hit ? ' hit' : ''}"><b class="num">${num}</b>${unit ? `<span class="sbu"> ${unit}</span>` : ''}<small class="sbl">${words}</small></div>`;
}

/** Stat blocks in 2, 3 or 4 columns, split by hairlines. Four across only where each number is short. */
export const statGrid = (blocks: string[], cols: 2 | 3 | 4 = 2): string => `<div class="sbg c${cols}">${blocks.join('')}</div>`;

/** A row of choices, one of them on: `act` is what a tap does, with the choice's key. The labels are put in as given. */
export const seg = (act: string, items: [string, string][], on: string, name: string): string =>
  `<div class="seg" role="group" aria-label="${name}">${items.map(([k, l]) => `<button data-act="${act}" data-k="${k}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;

/**
 * How far back a chart looks. One control in one set of words, for every chart in the app. `far`: also half a year and a
 * year, for a chart that can show them once there is that much to show.
 */
export const rangeSeg = (act: string, days: number, far = false): string => {
  const near: [string, string][] = [['7', 'Week'], ['30', 'Month'], ['90', '3 months']],
    row = seg(act, far ? [...near, ['182', '6 months'], ['364', 'Year']] : near, String(days), 'How far back');
  return far ? row.replace('class="seg"', 'class="seg tseg"') : row; // five in a row: see .tseg in src/styles.css
};
/** In a small chart of days: nothing was logged on this one. A stub on the ground, where a full-height pillar made an empty week look full. */
export const NO_BAR = '<i class="none"></i>';

/** The mark of something that opens downwards. */
export const chevDown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
/** A choice over a list: a pill with the phone's own list of choices behind it. */
export const pickPill = (id: string, name: string, items: [string, string][], on: string): string =>
  `<span class="chip pickp"><span aria-hidden="true">${items.find(([k]) => k === on)![1]}</span>${chevDown}<select id="${id}" aria-label="${name}">${items.map(([k, l]) => `<option value="${k}"${k === on ? ' selected' : ''}>${l}</option>`).join('')}</select></span>`;
