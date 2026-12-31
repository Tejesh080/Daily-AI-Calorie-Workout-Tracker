// How Progress is drawn since Molten Sun (31 December 2026): days as tubes of liquid, a line of liquid for the weight, small lines in a few steps.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { heights, letters, pills } from '../src/views/pills';
import { sparkRow } from '../src/views/sparkrow';
import { defaultState, type Entry } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { addDays } from '../src/util';
import { standIn } from './page';

standIn();
const app = await import('../src/app');
const progress = await import('../src/views/progress');
const T = '2026-12-21';
const food = (kcal: number): Entry => ({ id: `e${kcal}`, slot: 'b', name: 'Poha', fid: null, g: null, v: NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? 90 : 0)), t: 0 });
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
const pillsOf = (h: string) => [...h.matchAll(/<span><i class="(\w+)"/g)].map((m) => m[1]);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});

describe('days as tubes of liquid', () => {
  it('stand against the tallest or the target, whichever is more, and a small day can still be seen', () => {
    expect(heights([1000, 2000], 2000).line).toBeCloseTo(1 / 1.04, 3);
    expect(heights([1000, 4000], 2000).of).toEqual([0.25, 1]);
    expect(heights([5, 2000], 2000).of[0]).toBe(0.03);
    expect(heights([4000], 2000, 0.8).of[0], 'with room over it for a number').toBeCloseTo(0.8);
  });
  it('are a gap where nothing was logged, never a pill of zero', () => {
    const h = pills([null, 1800], { kind: 'eat', target: 2000 });
    expect(pillsOf(h)).toEqual(['none', 'eat']);
    expect(h.match(/height:/g)).toHaveLength(1);
  });
  it('are red only for calories, and only 5% past the target', () => {
    expect(pillsOf(pills([2000, 2099, 2101], { kind: 'eat', target: 2000, over: 1.05 }))).toEqual(['eat', 'eat', 'over']);
    expect(pillsOf(pills([9000], { kind: 'wat', target: 2000 }))).toEqual(['wat']);
  });
  it('are thinner the more there are, and silent unless somebody gives them words', () => {
    const n = (k: number) => pills(Array(k).fill(1), { kind: 'pro', target: 1 }).match(/class="(pls[^"]*)"/)![1];
    expect([7, 13, 30, 52].map(n)).toEqual(['pls', 'pls', 'pls slim', 'pls thin']);
    expect(pills([1], { kind: 'pro', target: 1 })).toContain('aria-hidden="true"');
    expect(pills([1], { kind: 'pro', target: 1, say: () => 'Monday' })).toContain('role="img" aria-label="Monday"');
    expect(letters(['M'])).toContain('aria-hidden="true"');
  });
});

describe('the page', () => {
  const show = (part: string, range = '30') => (tap('pgpart', part), tap('trange', range), progress.vProgress());
  it('has a pill for each day up to a month, and one for each week past it', () => {
    for (let i = 0; i < 200; i++) app.S.days[addDays(T, -i)] = { e: [food(1800)] };
    tap('tmetric', 'k');
    expect(['7', '30', '90', '182', '364'].map((r) => pillsOf(show('food', r)).length)).toEqual([7, 30, 13, 26, 52]);
  });
  it('lays the glass on the last day there is something of, and says its number over it', () => {
    app.S.days[addDays(T, -3)] = { e: [food(1700)] };
    app.S.days[addDays(T, -5)] = { e: [food(1900)] };
    tap('tmetric', 'k');
    const h = show('food', '7');
    expect(h).toMatch(/aria-valuenow="3" aria-valuetext="Fri 18\sDec, 1,700\skcal, 85% of target"/);
    expect(h).toMatch(/<p class="ttag num" aria-hidden="true"><b>1,700<\/b>Fri 18\sDec<\/p>/);
  });
  it('shows the thing itself and one button before there is anything to draw', () => {
    for (const [part, button] of [['body', 'wlog'], ['food', 'qsearch'], ['activity', 'qsteps']]) {
      tap('tmetric', 'k');
      const h = show(part);
      expect(h, part).toMatch(new RegExp(`class="pgo">[^]*data-act="${button}"`));
      expect(h, part).not.toContain('id="tfig"');
      expect(h, part).not.toContain('data-act="trange"'); // no choice of ranges over an empty page
    }
  });
  it('shows the days so far in the first week, and what comes', () => {
    app.S.days[T] = { e: [food(900)] };
    const h = show('over');
    expect(h).toContain('Your first week');
    expect(pillsOf(h)).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'eat']);
    expect(h).toContain('Once you have used the app for a week');
  });
  it('has a tube from the start to the goal only for someone who wants to weigh less', () => {
    app.S.weights = { [T]: 80 };
    expect(progress.weightCard()).toContain('Start 82&nbsp;kg');
    app.S.profile!.goalKg = 82;
    expect(progress.weightCard()).not.toMatch(/Start 82|NaN|Infinity/);
  });
});

describe('the small lines', () => {
  it('go up and down in six steps at most: thirty days were a knot', () => {
    for (const n of [1, 2, 6, 7, 13, 30]) {
      const c = progress.calm(Array.from({ length: n }, (_, i) => (i % 2 ? 100 : 0)));
      expect(c.length, String(n)).toBeLessThanOrEqual(6);
      expect(c.length).toBeGreaterThan(0);
    }
    expect(progress.calm([1, 2, 3])).toEqual([1, 2, 3]);
    expect(progress.calm(Array(30).fill(50))).toEqual(Array(6).fill(50));
  });
  it('stay in their frame, steady ones in its middle', () => {
    const y = (vs: number[]) => [...sparkRow({ name: 'x', num: '1', unit: '', vs, note: '' }).match(/ d="([^"]+)"/)![1].matchAll(/,(-?[\d.]+)/g)].map((m) => +m[1]);
    for (const v of y([1, 9, 3, 100])) expect(v >= 7 && v <= 25).toBe(true);
    expect(new Set(y([4, 4, 4]))).toEqual(new Set([16]));
  });
});
