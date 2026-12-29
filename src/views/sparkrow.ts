import { esc } from '../util';

// A row with a number and a small line of how it went: a lift, a measurement, a month of calories.

export interface SparkRow {
  name: string;
  /** The number as shown and its unit, put in as given. */
  num: string;
  unit: string;
  /** What the small line is drawn from, oldest first. */
  vs: number[];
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
  const xy = vs.map((v, i) => [vs.length === 1 ? 32 : 3 + (i / (vs.length - 1)) * 58, rg ? 21 - ((v - mn) / rg) * 18 : 12]),
    end = xy[xy.length - 1];
  const pts = xy.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
    line = xy.length > 1 ? `<polygon class="larea" points="3,23 ${pts} 61,23"/><polyline points="${pts}"/>` : '';
  const open = o.act ? ` data-act="${o.act}" data-k="${esc(o.k ?? '')}"` : '';
  return `<${o.act ? 'button' : 'div'} class="lift"${open}><span class="lname">${esc(o.name)}</span><span class="lnum num">${o.num}${o.unit ? ` <small>${o.unit}</small>` : ''}</span><svg viewBox="0 0 64 24" aria-hidden="true"><line class="lbase" x1="0" x2="64" y1="23" y2="23"/>${line}<circle class="lend" cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="3"/></svg><span class="lchg ${o.tone ?? 'flat'}">${o.note}</span>${o.more ? `<span class="sr">. ${o.more}</span>` : ''}</${o.act ? 'button' : 'div'}>`;
}
