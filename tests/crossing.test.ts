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
const cls = (h: string) => h.match(/<section class="(card hero[^"]*)"/)![1];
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
    drawn = { html, card: /<section class="card hero over cross"/.test(html) ? Object.assign({}, find('header')) as El : null };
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
  it('the card is red: its number, its ring and its light', () => {
    day(1900);
    expect(cls(hero())).toBe('card hero');
    expect(hero()).toMatch(/<i class="hhot"[^>]*style="opacity:0"/);
    expect(hero()).not.toContain('class="o"');
    day(2420);
    const h = hero();
    expect(cls(h)).toContain('over');
    expect(h).toContain('class="e over"');
    expect(css).toMatch(/\.hero\.over \.hnum:not\(\.hwas\)\{color:var\(--over\)\}/);
    expect(css).toMatch(/\.hero\.over \.hnum:not\(\.hwas\)>small,[^{]*\{color:color-mix\(in srgb,var\(--over\) 72%,var\(--ink\)\)\}/);
  });
  it('the ring starts a second lap for what is over it', async () => {
    const { calArcs, CAL_C } = await import('../src/views/todaybits');
    expect(calArcs(1900, 2000).more).toBe(CAL_C.toFixed(2)); // none
    expect(calArcs(2400, 2000).more).toBe((CAL_C * 0.8).toFixed(2)); // a fifth of the way round
    expect(calArcs(2003, 2000).more).toBe((CAL_C * (47 / 48)).toFixed(2)); // one tick at least, or it would say nothing
    expect(calArcs(5000, 2000).more).toBe('0.00'); // no more than a full lap
    // It grows from where it was, as every ring does, and is not there on a day within the target.
    day(2400);
    expect(hero()).toMatch(/<circle class="o"[^>]*data-tw="ro" style="stroke-dashoffset:[\d.]+"/);
    expect(css).toMatch(/\.cring \.l,\.cring \.e,\.cring \.o\{transition:stroke-dashoffset 300ms/);
    day(1900);
    expect(hero()).not.toContain('class="o"');
  });
  it('has a light as strong as the day is over, never faint', async () => {
    const { calArcs } = await import('../src/views/todaybits');
    const light = (kcal: number) => Number(calArcs(kcal, 2000).light);
    expect([light(1900), light(2000)]).toEqual([0, 0]);
    expect(light(2005)).toBeGreaterThanOrEqual(0.5);
    expect(light(2100)).toBeGreaterThan(light(2005));
    expect([light(2600), light(4000)]).toEqual([1, 1]);
  });
  it('the light stands behind the ring at every text size, as the ring grows and moves down', () => {
    expect(css).toMatch(/\.hhot\{[^}]*--lx:calc\(100% - 19px - min\(62px,54px \* var\(--ts,1\)\)\);--ly:calc\(61px \+ 47px \* var\(--ts,1\)\)/);
    expect(css.match(/radial-gradient\(circle at var\(--lx\) var\(--ly\),/g)).toHaveLength(2);
  });
  it('is red in the browsers of old phones too, where the card has the page’s colours and no colours can be mixed', () => {
    // Before Chrome 123 the card is light on a light page, so the light of the two cards changes places.
    const both = (k: string) => [...css.matchAll(new RegExp(`--${k}:light-dark\\((rgba\\([^)]*\\)),(rgba\\([^)]*\\))\\)`, 'g'))].map((m) => [m[1], m[2]]);
    for (const k of ['hero-hot', 'hero-cool', 'hero-edge']) {
      const [now, old, ...more] = both(k);
      expect(old, k).toEqual([...now].reverse());
      expect(more).toEqual([]);
    }
    expect(css).toMatch(/@supports not \(color:light-dark\(#000,#fff\)\)\{:root\{--hero-hot:/);
    // Before Chrome 111 the small red numbers would take the ink of the words around them and look within the target again.
    const none = css.slice(css.indexOf('@supports not (color:color-mix(in srgb,red,blue)){'));
    expect(none.slice(0, none.indexOf('\n}'))).toMatch(/\.danger,\.hero\.over \.hnum:not\(\.hwas\)>small,\.hero\.over \.nmac \.ov\{color:light-dark\(/);
  });
  it('another day that went over is red as well, and nothing plays', () => {
    day(2600, Y);
    expect(cls(hero(Y))).toBe('card hero over');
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
    expect(cls(h)).toBe('card hero over cross');
    const was = h.match(/<span class="hnum num hwas" aria-hidden="true">([\s\S]*?)<\/small><\/span>/)![1];
    expect([...was.matchAll(/data-d="(\d)"/g)].map((m) => m[1]).join('')).toBe('209');
    expect(was).toContain(' kcal left');
    expect(h).toMatch(/<span class="c hwas"><b class="num">1,791<\/b>/);
    expect(h).toContain('<span class="sr">535</span><small> kcal over</small>'); // a screen reader hears what is true at once
    expect(playing()).toBe(true);
  });
  it('plays once, and leaves the red card behind', () => {
    crosses();
    vi.advanceTimersByTime(CROSS_MS + 100);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero over');
    day(2700);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero over');
  });
  it('goes on where it was when the page is drawn again meanwhile', () => {
    crosses();
    vi.advanceTimersByTime(300);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero over cross go');
    expect(view.innerHTML).toContain('--t:-300ms');
    vi.advanceTimersByTime(CROSS_MS);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero over');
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
    expect(cls(view.innerHTML)).toBe('card hero over');
    day(500, Y);
    hero(Y);
    day(2600, Y);
    expect(cls(hero(Y))).toBe('card hero over');
  });
  it('plays again after the food was taken back and logged once more', () => {
    crosses();
    vi.advanceTimersByTime(CROSS_MS + 100);
    day(1791);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero');
    day(2535);
    app.render(true);
    expect(cls(view.innerHTML)).toBe('card hero over cross');
  });
  it('is left out where the phone asks for less motion', () => {
    motion = false;
    crosses();
    expect(cls(view.innerHTML)).toBe('card hero over');
  });
  it('plays at once in a browser that cannot say what is in view', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    crosses();
    expect(playing()).toBe(true);
  });
});
