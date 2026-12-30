// The barbell of the app's icon as a thing that can be turned (31 December 2026): from the side it is the mark on the launch screen, from
// the end it is one round plate, which becomes the bowl of the welcome (src/welcomefx.ts). Seen from far away, so nothing gets smaller with
// distance and it is all circles and straight lines: a plate is an ellipse at each end and the straight edges between them. Units and
// colours are those of public/icons/favicon.svg with its middle at 0.

const STEEL = '#9BA1A8',
  RED = '#D32F27',
  GOLD = '#FFC82E';
/** From the far end to the near one: where a part begins and ends along the bar, how far it reaches from it, and its colour. */
const PARTS: [from: number, to: number, r: number, c: string][] = [
  [-26, -21, 1.5, STEEL], [-21, -15, 18, RED], [-15, -13.5, 1.5, STEEL], [-13.5, -8.5, 12, GOLD], [-8.5, 8.5, 1.5, STEEL],
  [8.5, 13.5, 12, GOLD], [13.5, 15, 1.5, STEEL], [15, 21, 18, RED], [21, 26, 1.5, STEEL],
]; // prettier-ignore
/** The corners of a plate are a little round: its outline is drawn this much inside its size, with a line of the same colour round it. */
const SOFT = 0.7;
const n = (v: number) => +v.toFixed(2) + 0;

/** The barbell turned by `turn` (0: from the side, a quarter of a circle: from its end), as the inside of an svg with the box -32 -32 64 64. */
export function barbell(turn = 0): string {
  const along = Math.cos(turn),
    open = Math.sin(turn);
  return PARTS.map(([from, to, r, c]) => {
    const soft = Math.min(SOFT, r / 2),
      h = n(r - soft),
      w = n((r - soft) * open),
      a = n(from * along + soft * along),
      b = n(to * along - soft * along);
    const body = `<path d="M${a} ${-h}H${b}A${w} ${h} 0 0 1 ${b} ${h}H${a}A${w} ${h} 0 0 1 ${a} ${-h}Z" fill="${c}" stroke="${c}" stroke-width="${n(2 * soft)}" stroke-linejoin="round"/>`;
    if (r < 18 || open < 0.02) return body;
    // The face of a large plate, as soon as it can be seen: a lighter rim, a groove, and the steel the bar runs through.
    const ring = (k: number, look: string) => `<ellipse cx="${b}" rx="${n(r * k * open)}" ry="${n(r * k)}" ${look}/>`;
    return body + ring(1, 'fill="#E2433A"') + ring(0.9, 'fill="#C92B23"') + ring(0.72, 'fill="none" stroke="#F6E7D8" stroke-width=".7"') + ring(0.42, 'fill="#B3221B"') + ring(0.22, 'fill="#C9CED3"') + ring(0.13, 'fill="#7C8187"');
  }).join('');
}
