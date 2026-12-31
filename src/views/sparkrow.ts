import { smoothPath } from '../trend';
import { esc } from '../util';

// A row with a number and a small line of how it went: a lift, a measurement, a month of calories.

export interface SparkRow {
  name: string;
  /** The number as shown and its unit, put in as given. */
  num: string;
  unit: string;
  /** What the small line is drawn from, oldest first, and its liquid: `eat`, `pro` or `wat`. */
  vs: number[];
  c?: string;
  /** One line under the name. `up`: it went the way it should. */
  note: string;
  tone?: 'up' | 'down' | 'flat';
  /** What a tap does, and what it says to someone who cannot see the arrow of the line. */
  act?: string;
  k?: string;
  more?: string;
}
export function sparkRow(o: SparkRow): string {
  const { vs } = o,
    mn = Math.min(...vs),
    rg = Math.max(...vs) - mn;
  // One value is a drop, more are a line: its colour, and a light along its upper side.
  const xy = vs.map((v, i) => [vs.length === 1 ? 36 : 5 + (i / (vs.length - 1)) * 62, rg ? 25 - ((v - mn) / rg) * 18 : 16]),
    path = (dy: number) => (xy.length > 1 ? smoothPath(xy.map(([x, y]) => [x, y + dy])) : `M36,${16 + dy}h.1`);
  const open = o.act ? ` data-act="${o.act}" data-k="${esc(o.k ?? '')}"` : '';
  return `<${o.act ? 'button' : 'div'} class="lift"${open}><span class="lname">${esc(o.name)}</span><span class="lnum num">${o.num}${o.unit ? ` <small>${o.unit}</small>` : ''}</span><svg class="${o.c ?? 'pro'}" viewBox="0 0 72 32" aria-hidden="true"><path d="${path(0)}"/><path class="top" d="${path(-1.5)}"/></svg><span class="lchg ${o.tone ?? 'flat'}">${o.note}</span>${o.more ? `<span class="sr">. ${o.more}</span>` : ''}</${o.act ? 'button' : 'div'}>`;
}
