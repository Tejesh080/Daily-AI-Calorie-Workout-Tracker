import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn, type El } from './page';
import { MAX_MS } from '../src/motion';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';

// Three reviewers, 23 December 2026: reaching the protein target passed without a sign but a small tick. The edge of the
// calorie card catches the light, once, when the card can be seen. No confetti.
const page = standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');

const T = '2026-12-23',
  Y = '2026-12-22';
const eat = (kcal: number, protein: number): Entry => ({ id: `e${kcal}${protein}`, slot: 'l', name: 'x', fid: null, g: null, v: NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? protein : 0)), t: 0 });
const day = (kcal: number, protein: number, d = T) => void (app.S.days[d] = { e: [eat(kcal, protein)] });
const view = page.doc.querySelector('#view') as unknown as { innerHTML: string };
const cls = (h = view.innerHTML) => h.match(/<section class="(card hero[^"]*)"/)![1];

/** The card on the page as drawn last, for the browser's question "is there one that waits for its light?". */
let drawn: { html: string; card: (El & { isConnected: boolean; on: Set<string> }) | null } = { html: '', card: null };
const find = page.doc.querySelector.bind(page.doc);
page.doc.querySelector = (q: string) => {
  if (q !== '.hero.glint') return find(q);
  const html = view.innerHTML;
  if (drawn.html !== html) {
    if (drawn.card) drawn.card.isConnected = false;
    const on = new Set(['glint']);
    const card = Object.assign({}, find('header'), { isConnected: true, on, classList: { add: (c: string) => on.add(c), remove: (...c: string[]) => c.forEach((x) => on.delete(x)), contains: (c: string) => on.has(c) } });
    drawn = { html, card: /<section class="card hero glint"/.test(html) ? (card as unknown as typeof drawn.card) : null };
  }
  return drawn.card;
};
const lit = () => !!drawn.card?.on.has('go');

let motion: boolean,
  clock = 0;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 13), toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
  vi.advanceTimersByTime((clock += 60_000));
  vi.setSystemTime(new Date(2026, 11, 23, 13));
  motion = true;
  vi.stubGlobal('matchMedia', () => ({ matches: !motion }));
  vi.stubGlobal('IntersectionObserver', undefined);
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});
afterEach(() => {
  app.closeSheet();
  vi.advanceTimersByTime(5000);
  vi.useRealTimers();
});

describe('the day reaches its protein', () => {
  const reach = () => {
    day(900, 120);
    app.render(true);
    day(1200, 151);
    app.render(true);
  };
  it('and the edge of the calorie card catches the light once', () => {
    reach();
    expect(cls()).toBe('card hero glint');
    expect(lit()).toBe(true);
    vi.advanceTimersByTime(MAX_MS + 100);
    expect([...drawn.card!.on]).toEqual([]);
    app.render(true);
    expect(cls()).toBe('card hero');
    day(1300, 170);
    app.render(true);
    expect(cls()).toBe('card hero');
  });
  it('waits while a sheet lies over the card, where food is logged', () => {
    day(900, 120);
    app.render(true);
    app.openSheet('food');
    day(1200, 151);
    app.render(true);
    vi.advanceTimersByTime(3000);
    expect(lit()).toBe(false);
    app.closeSheet();
    vi.advanceTimersByTime(260);
    expect(lit()).toBe(true);
  });
  it('not for a day that had it when it was first looked at, nor on another day', () => {
    day(1200, 160);
    app.render(true);
    expect(cls()).toBe('card hero');
    day(500, 20, Y);
    today.heroHtml(Y, false);
    day(900, 160, Y);
    expect(cls(today.heroHtml(Y, false))).toBe('card hero');
  });
  it('not while the day goes over its calories: that has a moment of its own', () => {
    day(1900, 120);
    app.render(true);
    day(2300, 160);
    app.render(true);
    expect(cls()).toContain('cross');
    expect(cls()).not.toContain('glint');
  });
  it('is left out where the phone asks for less motion', () => {
    motion = false;
    reach();
    expect(cls()).toBe('card hero');
  });
  it('lies over nothing that can be tapped, and ends in time', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const r = /\.hero\.glint\.go::before\{([^}]*)\}/.exec(css)![1];
    expect(r).toContain('pointer-events:none');
    expect(r).toMatch(/animation:glint 280ms/);
    expect(r).toContain('var(--pro)');
  });
});
