import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../src/state';

// How the pictures of the dishes come onto the page (src/views/dishpic.ts). A list of twenty plates is 160 KB of drawing: a
// cheap phone must show the screen first, then what can be seen, and the rest only while it has nothing else to do.
type Fake = { dataset: Record<string, string>; innerHTML: string; isConnected: boolean; classes: Set<string>; box: { top: number; left: number } };
let page: Fake[] = [];
const idle: ((t: { timeRemaining: () => number }) => void)[] = [];
const plate = (pic: string, top: number, left = 16, cls = ''): Fake => ({ dataset: { pic }, innerHTML: '', isConnected: true, classes: new Set(cls ? [cls] : []), box: { top, left } });
/** How far down the open sheet still is, or null for none. */
let sheet: number | null = null;
const el = (f: Fake) =>
  Object.assign(f, {
    classList: { contains: (c: string) => f.classes.has(c), add: (c: string) => void f.classes.add(c) },
    removeAttribute: (a: string) => void (a === 'data-pic' && delete f.dataset.pic),
    getBoundingClientRect: () => ({ top: f.box.top, height: 72, left: f.box.left, right: f.box.left + 72 }),
    closest: () => (sheet == null ? null : {}),
  });
vi.stubGlobal('document', { addEventListener() {}, querySelectorAll: () => page.filter((f) => f.dataset.pic !== undefined).map(el), querySelector: () => (sheet == null ? null : { getBoundingClientRect: () => ({ top: sheet }) }), getElementById: () => null });
vi.stubGlobal('window', { addEventListener() {}, requestIdleCallback: (f: (typeof idle)[number]) => idle.push(f) });
vi.stubGlobal('innerHeight', 900);
vi.stubGlobal('innerWidth', 400);
const app = await import('../src/app');
const { menu } = await import('../src/menu');
const { fillPlates, foodOf, loadPictures, plateOf } = await import('../src/views/dishpic');

/** The phone has nothing to do for so many looks at the clock. */
const run = (ms: number) =>
  idle.splice(0).forEach((f) => {
    let left = ms;
    f({ timeRemaining: () => left-- });
  });
beforeEach(async () => {
  while (idle.length) run(50); // what the test before left waiting
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  page = [];
  sheet = null;
  await loadPictures();
});
const full = () => page.filter((f) => f.innerHTML.startsWith('<svg')).length;

describe('the plates of a screen', () => {
  it('are filled at once where they can be seen, and the rest while the phone is idle', () => {
    const ds = menu().slice(0, 12);
    page = ds.map((d, i) => plate(d.name, i * 100));
    page.push(plate(ds[0].name, 100, 500)); // off to the right, in the shelf
    fillPlates();
    expect(full()).toBe(9);
    expect(page.slice(9).every((f) => f.innerHTML === '')).toBe(true);
    while (idle.length) run(7);
    expect(full()).toBe(13);
    // Nothing is left to do, and nothing is drawn twice.
    fillPlates();
    expect(idle).toHaveLength(0);
  });
  it('of a sheet that is opening are filled before it is up', () => {
    sheet = 950; // it slides in from below the screen
    page = [plate(menu()[0].name, 950 + 90), plate(menu()[1].name, 950 + 1200)];
    fillPlates();
    expect(page.map((f) => !!f.innerHTML)).toEqual([true, false]);
  });
  it('are filled in the end on a phone that is never idle for long', () => {
    page = menu().slice(0, 4).map((d) => plate(d.name, 2000));
    fillPlates();
    for (let i = 0; i < 4; i++) run(0);
    expect(full()).toBe(4);
  });
  it('that went with their screen meanwhile are left alone', () => {
    page = menu().slice(0, 3).map((d) => plate(d.name, 2000));
    fillPlates();
    for (const f of page) f.isConnected = false;
    while (idle.length) run(50);
    expect(full()).toBe(0);
  });
  it('show the dish with this person’s amounts, small in a list, and nothing but the plate where there is no dish', () => {
    const d = menu()[0],
      big = plate(d.name, 0),
      small = plate(d.name, 0, 16, 'xpr'),
      none = plate('', 0),
      gone = plate('A dish of another version', 0);
    page = [big, small, none, gone];
    fillPlates();
    expect(small.innerHTML).not.toBe(big.innerHTML);
    expect(none.innerHTML).toBe(gone.innerHTML);
    expect(none.innerHTML).not.toBe(big.innerHTML);
    const before = big.innerHTML;
    app.S.targets.kcal = 1300; // smaller portions, another picture
    page = [plate(menu().find((x) => x.name === d.name)!.name, 0)];
    fillPlates();
    expect(page[0].innerHTML).not.toBe(before);
  });
  it('never keep a screen from being shown: a dish that cannot be drawn is an empty plate, and the next one is drawn', () => {
    const [bad, good] = menu().slice(0, 2),
      { meal } = bad;
    Object.defineProperty(bad, 'meal', {
      configurable: true,
      get() {
        throw new Error('no such food');
      },
    });
    page = [plate(bad.name, 0), plate(good.name, 100)];
    expect(() => fillPlates()).not.toThrow();
    Object.defineProperty(bad, 'meal', { configurable: true, writable: true, value: meal });
    expect(page[0].innerHTML).toBe('');
    expect(page[1].innerHTML).toMatch(/^<svg/);
    expect(page[0].dataset.pic).toBeUndefined(); // it is not tried again and again
  });
  it('and the foods of an opened dish are drawn one by one', () => {
    const d = menu().find((x) => x.meal.items.length > 2)!;
    page = d.meal.items.map((_, i) => ({ ...plate(d.name, 0), dataset: { pic: d.name, food: String(i) } }));
    fillPlates();
    expect(full()).toBe(d.meal.items.length);
    expect(new Set(page.map((f) => f.innerHTML)).size).toBe(d.meal.items.length);
  });
  it('are places for the eye only, with the name escaped', () => {
    expect(plateOf({ name: 'A "quoted" <dish>' })).toBe('<span class="xp" data-pic="A &quot;quoted&quot; &lt;dish&gt;" aria-hidden="true"></span>');
    expect(plateOf(null, 'xpr')).toBe('<span class="xp xpr" data-pic="" aria-hidden="true"></span>');
    expect(foodOf(menu()[0], 1)).toContain('data-food="1" aria-hidden="true"');
  });
});
