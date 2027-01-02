import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROOMS, WHITE_WORDS, grounds, paint, ratio } from './roomcolours';

// Behind each question of the welcome stands a room in a colour of its own, and words lie straight on it, so what is measured here is the picture
// itself: its lightest spot. No other screen has one (owner, 2 January 2027).
const css = readFileSync('src/welcome/look.css', 'utf8');

describe('the rooms of the welcome', () => {
  it('are the same ones in the pictures and in the code, as they were measured, and take less than 40 KB together', async () => {
    const look = readFileSync('src/look.ts', 'utf8');
    const steps = [...look.match(/ROOMS = \[([^\]]+)\]/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect(steps).toHaveLength(10);
    expect(ROOMS.map((r) => r.name)).toEqual([...steps, 'quiet']);
    expect(readdirSync('src/welcome/rooms').sort()).toEqual(ROOMS.map((r) => `${r.name}.webp`).sort());
    for (const r of ROOMS) expect(readFileSync(`src/welcome/rooms/${r.name}.webp`).length, r.name).toBe(r.bytes);
    expect(ROOMS.reduce((sum, r) => sum + r.bytes, 0)).toBeLessThan(40_000);
  });
  it('give the browser over the website the colour of their upper edge', () => {
    const look = readFileSync('src/look.ts', 'utf8');
    for (const r of ROOMS) if (r.name !== 'quiet') expect(look, r.name).toContain(`${r.name}: '${r.t.top}'`);
  });
});

describe('what is read in every room', () => {
  const read = (token: string, min: number) =>
    ROOMS.flatMap((r) => Object.entries(grounds(r)).flatMap(([on, bg]) => (ratio(paint(`var(--${token})`, r, bg), bg) < min ? [`--${token} on the ${on} of ${r.name}`] : [])));
  it('has 4.5 to 1 on the hardest spot of the picture, the quiet words too', () => {
    expect(read('ink', 4.5)).toEqual([]);
    expect(read('mute', 4.5)).toEqual([]);
  });
  it('has 4.5 to 1 on the main button', () => {
    for (const r of ROOMS) expect(ratio(paint('var(--acc-ink)', r, r.spot), paint('var(--acc)', r, r.spot)), r.name).toBeGreaterThanOrEqual(4.5);
  });
  it('has an edge that is seen round what can be tapped', () => {
    for (const r of ROOMS) for (const on of ['wall', 'plate']) expect(ratio(paint('var(--line)', r, grounds(r)[on]), grounds(r)[on]), `${on} of ${r.name}`).toBeGreaterThanOrEqual(1.8);
    expect(WHITE_WORDS).toHaveLength(ROOMS.length - 1);
  });
  it('keeps still: a room fades in and never answers a finger', () => {
    const src = readFileSync('src/look.ts', 'utf8');
    expect(src).toContain('[{ opacity: 0 }, { opacity: 1 }], { duration: ROOM_MS,');
    expect(src).not.toMatch(/pointer|touchstart|mousemove|deviceorientation|requestAnimationFrame|scroll\(/);
    expect(css).toMatch(/\.room\{[^}]*pointer-events:none/);
  });
});
