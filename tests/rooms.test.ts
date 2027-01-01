import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { standIn } from './page';
import { ROOMS, WHITE_WORDS, grounds, paint, ratio } from './roomcolours';

// Molten Sun (owner, 31 December 2026, of the prototype: "Yes this looks good"): every screen stands in a room in the sun, in
// a colour of its own. Words lie straight on it, so what is measured here is the picture itself: its lightest spot.
standIn();
const room = await import('../src/room');
const { ACT, roomOf } = await import('../src/app');
// Meals, its lists and an opened dish say their room themselves: that of the meal.
await import('../src/views/explore');
const { MEAL_ROOM, openDish } = await import('../src/views/menudish');
const css = readFileSync('src/styles.css', 'utf8');

describe('the rooms', () => {
  it('are the same ones in the pictures, in their colours and in the code', () => {
    const names = ROOMS.map((r) => r.name);
    expect(names).toHaveLength(26);
    expect([...room.ROOMS]).toEqual(names);
    expect(readdirSync('src/rooms').sort()).toEqual([...names, 'titanium'].map((n) => `${n}.webp`).sort());
  });
  it('are the pictures that were measured, and take less than 100 KB together', () => {
    // scripts/rooms.mjs draws a room, measures it and writes both; a picture changed by hand would not be measured
    for (const r of ROOMS) expect(readFileSync(`src/rooms/${r.name}.webp`).length, r.name).toBe(r.bytes);
    expect(ROOMS.reduce((sum, r) => sum + r.bytes, 0)).toBeLessThan(100_000);
    expect(existsSync('scripts/rooms.mjs')).toBe(true);
  });
});

describe('words in every room', () => {
  const read = (token: string, min: number) => {
    const low: string[] = [];
    for (const r of ROOMS) for (const [on, bg] of Object.entries(grounds(r))) {
      const x = ratio(paint(`var(--${token})`, r, bg), bg);
      if (x < min) low.push(`--${token} on the ${on} of ${r.name}: ${x.toFixed(2)}`);
    }
    return low;
  };
  it('read 4.5 to 1 on the hardest spot of the picture, the quiet ones too', () => {
    expect(read('ink', 4.5)).toEqual([]);
    expect(read('mute', 4.5)).toEqual([]);
  });
  it('read 4.5 to 1 in the light green, red and amber that are for words', () => {
    // Not in the cream room, where nothing is good or bad yet.
    for (const k of ['good', 'bad', 'warm']) expect(read(k, 4.5).filter((x) => !x.includes('target'))).toEqual([]);
  });
  it('are never set in a colour of the data: the red of "over" is 2 to 1 on some walls', () => {
    const DATA = 'pro|carb|fat|fib|water|over|amber|okc|eaten';
    const used = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(new RegExp(`([^{}]+)\\{[^{}]*?(?<![-\\w])color:var\\(--(?:${DATA})\\)`, 'g'))].map((m) => m[1].trim());
    expect(used).toEqual(['.spi', '.spi.wk']); // the drawings of sports, which are signs beside a word
  });
  it('read 4.5 to 1 on the main button', () => {
    for (const r of ROOMS) expect(ratio(paint('var(--acc-ink)', r, r.spot), paint('var(--acc)', r, r.spot)), r.name).toBeGreaterThanOrEqual(4.5);
  });
});

describe('signs in every room', () => {
  it('a circle to tick and a box to fill in have an edge of 3 to 1', () => {
    for (const r of ROOMS) for (const [on, bg] of Object.entries(grounds(r))) expect(ratio(paint('var(--field)', r, bg), bg), `${on} of ${r.name}`).toBeGreaterThanOrEqual(3);
  });
  it('the line round what can be tapped is seen on wall and plate', () => {
    for (const r of ROOMS) for (const on of ['wall', 'plate']) expect(ratio(paint('var(--line)', r, grounds(r)[on]), grounds(r)[on]), `${on} of ${r.name}`).toBeGreaterThanOrEqual(1.8);
  });
  it('a meter is 3 to 1 against its empty part', () => {
    for (const r of WHITE_WORDS) for (const k of ['pro', 'carb', 'fat', 'fib', 'water', 'eaten', 'amber', 'okc', 'over']) {
      const track = paint('var(--track)', r, r.spot);
      expect(ratio(paint(`var(--${k})`, r, track), track), `${k} in ${r.name}`).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('which room', () => {
  it('Today has the light of the hour', () => {
    expect([0, 4.9, 5, 10.9, 11, 16.4, 16.5, 19.4, 19.5, 23.9].map(room.byHour)).toEqual(['night', 'night', 'morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night']);
  });
  it('every sheet has one of its own', () => {
    const names = readdirSync('src/views').flatMap((f) => [...readFileSync(`src/views/${f}`, 'utf8').matchAll(/sheetView\(\s*'(\w+)'/g)].map((m) => m[1]));
    expect(names.length).toBeGreaterThan(30);
    expect(names.filter((n) => !(room.ROOMS as readonly string[]).includes(roomOf[n]?.() ?? ''))).toEqual([]);
  });
  it('every screen has one', async () => {
    // The room of Meals is that of a meal, so it asks what is eaten now.
    (await import('../src/app')).setState((await import('../src/state')).defaultState());
    for (const t of ['today', 'meals', 'dishes', 'train', 'progress', 'settings', 'welcome']) expect(room.ROOMS as readonly string[], t).toContain(roomOf[t]());
  });
});

describe('the room of a meal', () => {
  it('is that of the meal on Meals, in a list and on an opened dish (owner, 31 December 2026, on the look with it: "Yes this looks good")', async () => {
    const { menu } = await import('../src/menu');
    const app = await import('../src/app'),
      { defaultState } = await import('../src/state');
    app.setState(defaultState());
    for (const slot of ['b', 'l', 's', 'd'] as const) {
      ACT.exmeal(slot, {} as never, {} as never);
      expect([roomOf.meals(), roomOf.dishes()], slot).toEqual([MEAL_ROOM[slot], MEAL_ROOM[slot]]);
      openDish(menu().find((d) => d.slots.includes(slot))!.name, slot);
      expect(roomOf.menudish(), slot).toBe(MEAL_ROOM[slot]);
    }
    expect(new Set(Object.values(MEAL_ROOM)).size).toBe(4);
  });
});

describe('the change from one room to the next', () => {
  it('fades and does nothing else: a room is a picture that keeps still', () => {
    const src = readFileSync('src/room.ts', 'utf8');
    expect(src).toContain('[{ opacity: 0 }, { opacity: 1 }], { duration: ROOM_MS,');
    expect(src).not.toMatch(/pointer|touch|mousemove|deviceorientation|requestAnimationFrame|scroll/); // it never answers a finger
    expect(css).toMatch(/\.room\{[^}]*pointer-events:none/);
  });
});
