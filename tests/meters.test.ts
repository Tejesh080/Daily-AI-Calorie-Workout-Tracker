import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './page';

// The owner, 27 December 2026: 3D things for the four meals and a word for one that is still empty, "because they look plain when nothing is logged", and meters
// like the one of the steps: "that green radium smooth liquid finish ... Can you make those meters bit fancy too in a smooth way?"
const app = await import('../src/app');
const today = await import('../src/views/today');
const { dial, liquid, mealMark } = await import('../src/views/things');
const { SLOTS, defaultState } = await import('../src/state');
const { addDays } = await import('../src/util');
const T = '2026-12-27';
const css = readFileSync('src/styles.css', 'utf8');

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T13:00:00`), toFake: ['Date'] });
  app.setState(defaultState());
});
afterEach(() => vi.useRealTimers());
const at = (h: number) => (vi.setSystemTime(new Date(2026, 11, 27, h, 20)), SLOTS.map((s) => today.emptyWords(T, s)));

describe('a meal with nothing in it', () => {
  it('says how it stands: over, now or still to come', () => {
    // Short enough for four beside each other (31 December 2026); the + on the plate says the rest.
    expect(at(8)).toEqual(['Tap to log', 'Later', 'Later', 'Later']);
    expect(at(13)).toEqual(['Not logged', 'Tap to log', 'Later', 'Later']);
    expect(at(16)).toEqual(['Not logged', 'Not logged', 'Tap to log', 'Later']);
    expect(at(20)).toEqual(['Not logged', 'Not logged', 'Not logged', 'Tap to log']);
  });
  it('does not miss a breakfast at one in the morning', () => {
    expect(at(1)).toEqual(['Later', 'Later', 'Tap to log', 'Later']);
  });
  it('asks for nothing on a day that is over', () => {
    expect(SLOTS.map((s) => today.emptyWords(addDays(T, -1), s))).toEqual(Array(4).fill('Not logged'));
  });
  it('has a picture of its own, small enough to be there at once', () => {
    const pics = SLOTS.map((s) => mealMark(s).match(/src="([^"]+)"/)![1]);
    expect(new Set(pics).size).toBe(4);
    for (const n of ['breakfast', 'lunch', 'snacks', 'dinner']) expect(readFileSync(`src/objects/${n}.webp`).length).toBeLessThan(16_000);
  });
});

describe('a round meter', () => {
  it('fills as far as the day got, in layers that move together', () => {
    const offs = [...dial('x', 0.25, 'red', '').matchAll(/stroke-dasharray="100 100" data-tw="[^"]+" style="stroke-dashoffset:([\d.]+)"/g)].map((m) => m[1]);
    expect(offs).toHaveLength(4);
    expect(new Set(offs).size).toBe(1);
    expect(liquid('', '75.00', 100, { x: 100, r: 80 }).match(/stroke-dashoffset:75\.00/g)).toHaveLength(4);
  });
  it('is empty at nothing, without the round end of a line, and full at most', () => {
    expect(dial('', 0, 'red', '')).not.toContain('class="lq');
    expect(dial('', 3, 'red', '')).toContain('stroke-dashoffset:0.00');
  });
  it('is made of the same dark channel everywhere, ring and bar', () => {
    expect(css).toMatch(/\n\.well\{stroke:var\(--well\)/);
    for (const c of ['track', 'prog']) expect(css).toMatch(new RegExp(`\\n\\.${c}\\{[^}]*var\\(--well\\)`));
    expect(css).not.toContain('repeating-linear-gradient(135deg');
  });
});

describe('an opened dish', () => {
  it('is its picture first, from edge to edge, then its name, its numbers and the amount, without a card of its own', async () => {
    const page = (await import('./page')).standIn();
    const { menu } = await import('../src/menu');
    const { openDish } = await import('../src/views/menudish');
    openDish(menu().find((d) => d.title === 'Moong dal chilla')!.name);
    const h = page.html(),
      at = (s: string) => (expect(h, s).toContain(s), h.indexOf(s));
    const order = ['class="dpic pcover"', 'id="sheet-t"', 'class="hnum num"', 'class="akmacl num"', 'class="tube', 'id="dg"', 'data-act="dslot"', 'What goes in', 'Micronutrients'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(h).not.toContain('class="card hero');
    // Its three round meters are gone (owner, 31 December 2026, on the look with it: "Yes this looks good"): the three are words in one line, and the tube of
    // the day says in words what is left. The button stands in the sheet's foot.
    expect(h).not.toContain('class="dial"');
    expect(h.split('class="akmacl num">')[1].split('</p>')[0].replace(/&nbsp;/g, ' ')).toMatch(/protein.*carbs.*fat/i);
    expect(h).toMatch(/Leaves [\d,]+ calories for today/);
    expect(h).toMatch(/<div class="fput"><button class="btn wide" data-act="dlog">Add to lunch</);
  });
});
