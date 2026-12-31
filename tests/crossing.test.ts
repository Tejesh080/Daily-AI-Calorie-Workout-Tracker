import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn, type El } from './page';
import { CROSS_MS } from '../src/motion';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';

// The owner, 23 December 2026: "add a subtle animation and color change to red when the calories are crossed over the
// limit". The card said "535 kcal over" in the same black as "535 kcal left".
const page = standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');

const T = '2026-12-23',
  Y = '2026-12-22';
const eat = (kcal: number): Entry => ({ id: `e${kcal}`, slot: 'l', name: 'x', fid: null, g: null, v: NKEYS.map((k) => (k === 'kcal' ? kcal : 0)), t: 0 });
const day = (kcal: number, d = T) => void (app.S.days[d] = { e: [eat(kcal)] });
const hero = (d = T) => today.heroHtml(d, d === T);
const cls = (h: string) => h.match(/<section class="(hero[^"]*)"/)![1];
const css = readFileSync('src/styles.css', 'utf8');

/** The card on the page, as drawn last: one object until the page is drawn again. */
let drawn: { html: string; card: El | null } = { html: '', card: null };
const view = page.doc.querySelector('#view') as unknown as { innerHTML: string };
const find = page.doc.querySelector.bind(page.doc);
page.doc.querySelector = (q: string) => {
  if (q !== '.hero.cross') return find(q);
  const html = view.innerHTML;
  if (drawn.html !== html) {
    if (drawn.card) (drawn.card as unknown as { isConnected: boolean }).isConnected = false;
    drawn = { html, card: /<section class="hero over cross"/.test(html) ? Object.assign({}, find('header')) as El : null };
    if (drawn.card) {
      const on = new Set(['cross']);
      Object.assign(drawn.card, { isConnected: true, on, classList: { add: (c: string) => on.add(c), remove: (...c: string[]) => c.forEach((x) => on.delete(x)), contains: (c: string) => on.has(c) } });
    }
  }
  return drawn.card;
};
const playing = () => !!(page.doc.querySelector('.hero.cross') as El | null)?.classList.contains('go');
/** Whether the card is in view, for the browser's own watcher. */
let inView: boolean, watched: (() => void)[];
const scrollTo = () => ((inView = true), watched.splice(0).forEach((f) => f()));

let motion: boolean,
  clock = 0;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 13), toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
  vi.advanceTimersByTime((clock += 60_000)); // the app has been open for a while, longer in each test
  vi.setSystemTime(new Date(2026, 11, 23, 13));
  motion = true;
  [inView, watched] = [true, []];
  vi.stubGlobal('matchMedia', () => ({ matches: !motion }));
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private f: (e: { isIntersecting: boolean }[]) => void) {}
    observe() {
      const tell = () => this.f([{ isIntersecting: true }]);
      if (inView) tell();
      else watched.push(tell);
    }
    disconnect() {}
  }); // prettier-ignore
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});
afterEach(() => {
  app.closeSheet();
  vi.advanceTimersByTime(5000);
  day(0);
  hero(); // a day within its target again, so that nothing is left over for the next test
  hero(Y);
  vi.useRealTimers();
});

describe('over the target', () => {
  it('the liquid is red, and the number stays white: a red number is 2 to 1 on some walls (31 December 2026)', () => {
    day(1900);
    expect(cls(hero())).toBe('hero');
    expect(hero()).toContain('<i class="eat" data-tw="kct"');
    day(2420);
    const h = hero();
    expect(cls(h)).toContain('over');
    expect(h).toContain('<i class="over" data-tw="kct"');
    expect(h).not.toContain('class="eat"');
    expect(css).not.toMatch(/\.hero\.over/);
  });
  it('a line in the liquid says where the target was, so 50 over does not look like 1,500 over', () => {
    const mark = () => hero().match(/<u style="left:([\d.]+)%"><\/u>/)?.[1];
    day(1900);
    expect(mark()).toBeUndefined(); // none within the target
    day(2000);
    expect(mark()).toBeUndefined();
    day(2400);
    expect(mark()).toBe('83.3'); // the tube is all that was eaten, 2,000 of 2,400
    day(5000);
    expect(mark()).toBe('40.0');
  });
  it('another day that went over is red as well, and nothing plays', () => {
    day(2600, Y);
    expect(cls(hero(Y))).toBe('hero over');
  });
});

describe('the moment the day goes over its target', () => {
  const crosses = (to = 2535) => {
    day(1791);
    app.render(true);
    day(to);
    app.render(true);
  };
  it('counts down from what was left, then turns red', () => {
    crosses();
    const h = view.innerHTML;
    expect(cls(h)).toBe('hero over cross');
    const was = h.match(/<span class="hnum num hwas" aria-hidden="true">([\s\S]*?)<\/small><\/span>/)![1];
    expect([...was.matchAll(/data-d="(\d)"/g)].map((m) => m[1]).join('')).toBe('209');
    expect(was).toContain(' calories <br>left');
    expect(h).toContain('<span class="hwas" aria-hidden="true">1,791 eaten</span>');
    // The liquid of before starts where it stood: the red one runs over it.
    expect(h).toContain('--e0:0.895');
    expect(h).toContain('<i class="eat s"></i>');
    expect(h).toContain('<span class="sr">535</span><small> calories <br>over</small>'); // a screen reader hears what is true at once
    expect(playing()).toBe(true);
  });
  it('plays once, and leaves the red card behind', () => {
    crosses();
    vi.advanceTimersByTime(CROSS_MS + 100);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over');
    day(2700);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over');
  });
  it('goes on where it was when the page is drawn again meanwhile', () => {
    crosses();
    vi.advanceTimersByTime(300);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over cross go');
    expect(view.innerHTML).toContain('--t:-300ms');
    vi.advanceTimersByTime(CROSS_MS);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over');
  });
  it('waits while a sheet lies over the card, and until that sheet is out of the way', () => {
    day(1791);
    app.render(true);
    app.openSheet('food');
    day(2535);
    app.render(true);
    vi.advanceTimersByTime(3000);
    expect(playing()).toBe(false);
    app.closeSheet();
    expect(playing()).toBe(false);
    vi.advanceTimersByTime(260);
    expect(playing()).toBe(true);
  });
  it('waits while the card is scrolled away', () => {
    inView = false;
    crosses();
    vi.advanceTimersByTime(3000);
    expect(playing()).toBe(false);
    scrollTo();
    expect(playing()).toBe(true);
  });
  it('does not play for a day that was over when it was first looked at, or on another day', () => {
    vi.setSystemTime(new Date(2026, 11, 24, 13));
    day(2535, '2026-12-24');
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over');
    day(500, Y);
    hero(Y);
    day(2600, Y);
    expect(cls(hero(Y))).toBe('hero over');
  });
  it('plays again after the food was taken back and logged once more', () => {
    crosses();
    vi.advanceTimersByTime(CROSS_MS + 100);
    day(1791);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero');
    day(2535);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('hero over cross');
  });
  it('is left out where the phone asks for less motion', () => {
    motion = false;
    crosses();
    expect(cls(view.innerHTML)).toBe('hero over');
  });
  it('plays at once in a browser that cannot say what is in view', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    crosses();
    expect(playing()).toBe(true);
  });
});
