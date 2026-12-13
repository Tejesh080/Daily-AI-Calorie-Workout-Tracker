import { tickSvg } from '../util';

// One way to show a number with a label (audit C3): the number big and tabular, its unit small and grey right
// after it, the label small and grey underneath, left aligned, no box. Blocks sit in a grid split by hairlines.
// Use these for any "number and what it is" on a card: Progress, Meals, Settings, and the finish sheet.
// Text rules that go with it: say "of" between a count and its total ("5 of 7", never "5/7"), use a real minus
// sign (`signedKg()`), and keep the unit out of the number (pass it as `unit`).

export interface StatOpts {
  /** The target was reached: a sage tick goes before the label. */
  hit?: boolean;
}

/**
 * One stat. `num` and `label` are put in as given (the caller escapes anything the person typed); `unit` is
 * drawn small and grey right after the number, so pass "kg", "of 7" or "" (nothing). A leading space is added.
 */
export function statBlock(num: string, unit: string, label: string, o: StatOpts = {}): string {
  return `<div class="stb${o.hit ? ' hit' : ''}"><b class="num">${num}</b>${unit ? `<span class="sbu"> ${unit}</span>` : ''}<small class="sbl">${o.hit ? tickSvg : ''}${label}</small></div>`;
}

/** Stat blocks in 2, 3 or 4 columns, split by hairlines. Four across only where each number is short. */
export const statGrid = (blocks: string[], cols: 2 | 3 | 4 = 2): string => `<div class="sbg c${cols}">${blocks.join('')}</div>`;
