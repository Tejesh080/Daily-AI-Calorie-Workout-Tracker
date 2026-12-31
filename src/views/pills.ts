import { NO_BAR } from './statblock';

// Days or weeks beside each other as tubes of liquid on the wall, with a line of dots where the target is (Molten Sun, 31 December 2026). The one
// way to draw amounts over time: Progress, the days of the week, the week. What they say stands in words beside them.

export interface Pills {
  /** The liquid: `eat`, `pro`, `carb`, `fat`, `wat` or `neu` (`.pls` in src/styles.css). */
  kind: string;
  /** Where the dots stand, 0 for none. Past `over` times the target a pill is red, or where `red` says so. */
  target: number;
  over?: number;
  red?: (i: number) => boolean;
  /** Makes each pill a button: its `data-act` and the rest. It is called by what `say` says. */
  tap?: (i: number) => string;
  /** What the tallest pill may reach, as a part of the height: a glass or a number needs room over it. */
  room?: number;
  /** What each is called for a screen reader; without it the chart is silent, and somebody else says it. */
  say?: (i: number) => string;
  /** A number to stand over each pill (leave room for it); '' for none. */
  num?: (i: number) => string;
}
/** How high each stands, from 0 to 1, and the line of the target. */
export function heights(vals: readonly (number | null)[], target: number, room = 1) {
  const top = Math.max(target * 1.04, ...vals.map((v) => v ?? 0), 1) / room;
  return { of: vals.map((v) => (v == null ? null : Math.max(0.03, v / top))), line: target / top };
}
export function pills(vals: readonly (number | null)[], o: Pills): string {
  const h = heights(vals, o.target, o.room),
    many = vals.length > 31 ? ' thin' : vals.length > 13 ? ' slim' : '';
  const liquid = (v: number, i: number) => ((o.red ? o.red(i) : o.over && v > o.target * o.over) ? 'over' : o.kind);
  const one = (v: number | null, i: number) => {
    const inner = (o.num?.(i) ? `<b class="num">${o.num(i)}</b>` : '') + (v == null ? NO_BAR : `<i class="${liquid(v, i)}" style="height:${(h.of[i]! * 100).toFixed(1)}%"></i>`);
    if (o.tap) return `<button ${o.tap(i)} aria-label="${o.say!(i)}"><span>${inner}</span></button>`;
    return `<span${o.say ? ` role="img" aria-label="${o.say(i)}"` : ''}>${inner}</span>`;
  };
  return `<div class="pls${many}${o.target ? '' : ' free'}${o.num ? ' told' : ''}" style="--n:${vals.length};--t:${(h.line * 100).toFixed(1)}%"${o.say ? '' : ' aria-hidden="true"'}>${vals.map(one).join('')}</div>`;
}
/** The days under seven pills, each by its letter, with a dot for each that had enough of something. */
export const letters = (days: readonly string[], dots?: readonly boolean[]): string =>
  `<div class="plax" aria-hidden="true">${days.map((l, i) => `<span>${l}${dots ? `<em class="${dots[i] ? 'on' : ''}"></em>` : ''}</span>`).join('')}</div>`;
