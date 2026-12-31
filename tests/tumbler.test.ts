import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as app from '../src/app';
import { defaultState } from '../src/state';
import { flow, heightFor, REST_MS, send, still, surfaceAt, tumbler, type Water } from '../src/tumbler';
import { today } from '../src/util';

// The glass of water in 3D (owner, 27 December 2026: "a live 3d object of water bottle or a glass that keeps filling in a dynamic way when ever
// someone logs some water and in the today screen add 3d symbols water, steps and weight").
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const src = readFileSync('src/tumbler.ts', 'utf8');

/** Lets the water move at 60 pictures a second until it is at rest, and says when that was. */
function run(w: Water, from: number, look: (w: Water, ms: number) => void = () => {}): number {
  for (let ms = 0; ms < 6000; ms += 16) {
    const on = flow(w, from + ms);
    look(w, ms);
    if (!on) return ms;
  }
  return Infinity;
}
afterEach(() => vi.unstubAllGlobals());

describe('how full the glass is', () => {
  it('follows what was drunk: more is always higher, full at the goal, and it never runs over', () => {
    const at = [0, 0.1, 0.5, 0.9, 1, 1.2, 2, 5].map(heightFor);
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]);
    expect(heightFor(5)).toBeLessThan(9.4); // the glass is 10 high
    expect(heightFor(1) - heightFor(0.9)).toBeGreaterThan(4 * (heightFor(1.1) - heightFor(1)) * 0.3);
  });
  it('knows where the surface stands in the pictures, smaller and lower the less there is', () => {
    let last = surfaceAt(heightFor(0));
    for (let p = 0.05; p <= 1.5; p += 0.05) {
      const s = surfaceAt(heightFor(p));
      expect(s.y).toBeLessThan(last.y);
      expect(s.rx).toBeGreaterThan(last.rx);
      for (const v of [s.y - s.ry, s.y + s.ry, 0.5 - s.rx]) expect(v).toBeGreaterThan(0.03);
      last = s;
    }
  });
});

describe('water that is poured in', () => {
  it('ends at what was logged, at rest, within its time, and never leaves the glass', () => {
    for (const [a, b] of [[0, 0.1], [0.4, 0.5], [0.9, 1.1], [0, 3]]) {
      const w = still(a);
      send(w, b, 1000, true);
      const done = run(w, 1000, (w) => {
        expect(Math.max(...w.h.map(Math.abs))).toBeLessThanOrEqual(0.075);
        expect(w.at).toBeGreaterThanOrEqual(a);
        expect(w.at).toBeLessThanOrEqual(b);
      });
      expect(done).toBeLessThanOrEqual(REST_MS + 16);
      expect(w).toEqual(still(b));
    } // prettier-ignore
  });
  it('makes waves where it lands', () => {
    const w = still(0.3);
    let high = 0;
    send(w, 0.4, 1000, true);
    run(w, 1000, (w) => (high = Math.max(high, ...w.h.map(Math.abs))));
    expect(high).toBeGreaterThan(0.004);
  });
  it('is one stream when a second glass is added while the first still runs, and a new one later', () => {
    const w = still(0.2);
    send(w, 0.3, 5000, true);
    flow(w, 5200);
    send(w, 0.4, 5200, true);
    expect(w.jet).toBe(5000);
    flow(w, 7000);
    w.to = 0.4;
    send(w, 0.5, 7100, true);
    expect(w.jet).toBe(7100);
  });
  it('falls without a stream when a glass is taken off, and swings', () => {
    const w = still(0.6);
    send(w, 0.5, 0, false);
    let high = 0;
    run(w, 0, (w) => {
      expect(w.jet).toBe(0);
      expect(w.drops).toEqual([]);
      high = Math.max(high, Math.abs(w.h[0]));
    });
    expect(high).toBeGreaterThan(0.002);
    expect(w.at).toBe(0.5);
  });
});

describe('the glass, the shoe and the scale on the page', () => {
  const start = () => {
    const s = defaultState();
    s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
    s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
    s.prefs.waterGoal = 2000;
    s.days[today()] = { e: [], w: 500 };
    app.setState(s);
  };
  it('stand over water, steps and weight on Today, silent for a screen reader, which hears the numbers', async () => {
    start();
    const { habits } = await import('../src/views/today');
    const html = habits(today());
    expect(html).toContain('<canvas class="tumbler" data-id="today" data-part="0.2500" aria-hidden="true">');
    expect(html).toMatch(/<img class="th-shoe" src="[^"]*shoe\.webp" alt=""/);
    expect(html).toMatch(/<span class="th-scale" aria-hidden="true"><img src="[^"]*scale\.webp" width="396" height="330" alt=""/);
    // The glass is a button of its own, so it says what a tap does (31 December 2026).
    expect(html).toContain('<button class="hob pourb" data-act="h2oadd" data-k="250" aria-label="Add a glass of water, 250 ml">');
  });
  it('is the big one in the water sheet, with the words beside it that say how much', async () => {
    start();
    const { waterSheet } = await import('../src/views/water');
    const html = waterSheet().body;
    expect(html).toContain('data-id="sheet" data-part="0.2500"');
    expect(html).toContain('500<span class="sbu"> ml</span>');
    expect(tumbler('x', 1.23456)).toContain('data-part="1.2346"');
  });
  it('is a step counter: the shoe, the steps in their box and a tube that is full at the goal, no ring', async () => {
    start();
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { stepsSheet } = await import('../src/views/steps');
    S.days[today()] = { e: [], st: 7820 };
    const { body, foot } = stepsSheet();
    expect(body).toMatch(/class="sbox stbox"[^>]*>Steps on your phone or watch<input name="n"[^>]*value="7,820"/);
    expect(body).toContain('of 10,000 steps');
    expect(body).toMatch(/<span class="tube thick" aria-hidden="true"><i class="pro"[^>]*width:/);
    expect(body).toContain('class="th-shoe"');
    expect(body).not.toContain('class="ring');
    expect(body).toContain('class="pls"');
    expect(foot).toContain('class="btn wide" form="stform"');
  });
  it('is a weighing scale: the person’s weight stands on its display, and no letters that large text could blow up', async () => {
    const { digits, scaleOf } = await import('../src/views/things');
    /** The bars that are lit; the others are a shade behind them. */
    const lit = (h: string) => (h.replace(/<path class="off"[^>]*>/g, '').match(/M/g) ?? []).length;
    expect(lit(digits('8'))).toBe(7);
    expect(lit(digits('1'))).toBe(2);
    expect(lit(digits('84.5'))).toBe(7 + 4 + 1 + 5);
    expect(digits('<b>')).not.toContain('<b>');
    expect(scaleOf(84.5)).toContain(digits('84.5'));
    expect(scaleOf(84.5)).not.toContain('<text');
    // Three digits and a point fit the 228 of the display, with "kg" after them.
    const at = (kg: number) => [.../translate\(([\d.]+) 14\)[\s\S]*class="kg" transform="translate\(([\d.]+) 0\)/.exec(scaleOf(kg))!].slice(1).map(Number);
    for (const kg of [30, 84.5, 199.9, 300]) {
      const [from, unit] = at(kg);
      expect(from, `${kg}`).toBeGreaterThan(8);
      expect(unit + 20, `${kg}`).toBeLessThan(220);
    }
  });
  it('are pictures of our own, small enough for a slow connection, and only for a dark ground, which every room is', () => {
    const files = ['shoe', 'scale', ...['empty', 'half', 'full'].map((w) => `glass-dark-${w}`)].map((n) => `src/objects/${n}.webp`);
    for (const f of files) {
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size, f).toBeLessThan(65_000);
    }
    expect(files.slice(0, 5).reduce((n, f) => n + statSync(f).size, 0)).toBeLessThan(180_000); // what one phone loads
    expect(readFileSync('scripts/objects_3d.py', 'utf8')).toContain('src/objects/');
  });
  it('take no tap away from the button they stand in, and do not move for someone who asked for less motion', () => {
    expect(css).toMatch(/\.hob \.tumbler\{[^}]*pointer-events:none/); // the canvas is taller than the glass: its air lies over the meals
    expect(src).toMatch(/still\(reduced\(\) \? to : 0\)/);
    // a step count or a weigh-in was saved: the shoe takes a step, the scale is stepped on
    expect(readFileSync('src/views/steps.ts', 'utf8')).toContain("flashLater(() => [document.querySelector('#view .th-shoe')])");
    expect(readFileSync('src/views/weight.ts', 'utf8')).toContain("flashLater(() => [document.querySelector('#view .th-scale')])");
    expect(src).toMatch(/if \(reduced\(\)\) Object\.assign\(w, still\(to\)\);/);
  });
  it('draws nothing on a page that has no glass, and starts no clock there', async () => {
    const { tumblers } = await import('../src/tumbler');
    const raf = vi.fn();
    vi.stubGlobal('document', { querySelectorAll: () => [] });
    vi.stubGlobal('requestAnimationFrame', raf);
    tumblers();
    expect(raf).not.toHaveBeenCalled();
  });
});
