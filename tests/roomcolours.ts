import { readFileSync } from 'node:fs';
import { expect } from 'vitest';

// What the colours of the welcome are in each of its rooms (src/welcome/look.css), for the tests that measure how well something can be read.

const css = readFileSync('src/welcome/look.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const made = readFileSync('src/welcome/look.css', 'utf8');
type Tokens = Record<string, string>;
export type RGB = [number, number, number];

const tokensOf = (text: string): Tokens => Object.fromEntries([...text.matchAll(/--([\w-]+):([^;}]+)/g)].map((m) => [m[1], m[2].trim()]));
/** What a rule says, by its exact selector. */
const block = (sel: string) => {
  const i = css.indexOf(`${sel}{`);
  expect(i, sel).toBeGreaterThan(-1);
  return css.slice(i + sel.length + 1, css.indexOf('}', i));
};

export interface RoomColours {
  name: string;
  /** Every token as it stands in this room. */
  t: Tokens;
  /** The spot of the picture where this room's words are the hardest to read: the lightest, in the cream room the darkest. */
  spot: RGB;
  bytes: number;
}
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

export const ROOMS: RoomColours[] = [...made.matchAll(/\[data-room=(\w+)\]\{([^}]*)\} \/\* (\d+) bytes, (#\w+) to (#\w+) \*\//g)].map(([, name, own, bytes, dark, light]) => ({
  name,
  t: { ...tokensOf(block(':root')), ...tokensOf(block(':root,[data-room]')), ...(name === 'target' ? Object.assign({}, ...[...css.matchAll(/(?:^|[\n}])\[data-room=target\]\{([^}]*)\}/g)].map((m) => tokensOf(m[1]))) : {}), ...tokensOf(own) },
  spot: hex(name === 'target' ? dark : light),
  bytes: Number(bytes),
}));
export const WHITE_WORDS = ROOMS.filter((r) => r.name !== 'target');

/** A colour as it is seen: a token, a hex or an rgba(), laid over `under` where it is see-through. */
export function paint(v: string, room: RoomColours, under: RGB): RGB {
  const k = v.trim().match(/^var\(--([\w-]+)\)$/)?.[1];
  if (k) {
    expect(room.t[k], `--${k} in ${room.name}`).toBeTruthy();
    return paint(room.t[k], room, under);
  }
  if (/^#[0-9A-F]{6}$/i.test(v.trim())) return hex(v.trim());
  const m = v.trim().match(/^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/);
  expect(m, `a colour, not "${v}"`).toBeTruthy();
  const a = Number(m![4]);
  return [1, 2, 3].map((i) => Number(m![i]) * a + under[i - 1] * (1 - a)) as RGB;
}
const lum = (c: RGB) => {
  const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How far two colours stand apart, as WCAG counts it: 4.5 for words, 3 for signs and edges. */
export const ratio = (a: RGB, b: RGB) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** What words can stand on in a room: its hardest spot, a plate over that spot, a pane of glass, the bar at the bottom. */
export const grounds = (r: RoomColours): Record<string, RGB> => ({
  wall: r.spot,
  plate: paint('var(--plate)', r, r.spot),
  glass: hex(r.t.pane),
  ...(r.name === 'target' ? {} : { bar: hex(r.t.deep) }),
});
