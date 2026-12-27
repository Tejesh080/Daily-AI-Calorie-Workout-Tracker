import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Entry } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';
import * as app from '../src/app';
import { swiped, swipeTip } from '../src/views/swipe';
import { vToday } from '../src/views/today';

// Nothing on Today showed that a food can be pulled to the left (27 December 2026).
const kept = new Map<string, string>();
const on = (day: number) => vi.setSystemTime(new Date(2026, 11, day, 12));
const e = (id: string, slot: 'b' | 'l'): Entry => ({ id, slot, name: 'Poha', fid: null, g: 100, v: NKEYS.map(() => 100), t: 0 });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  on(21);
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('is said on three days, however often the screen is drawn', () => {
  for (const d of [21, 23, 24]) {
    on(d);
    for (let i = 0; i < 5; i++) expect(swipeTip()).toContain('Swipe a food to the left');
  }
  on(25);
  expect(swipeTip()).toBe('');
});
it('goes for good once a row was pulled', () => {
  expect(swipeTip()).not.toBe('');
  swiped();
  expect(swipeTip()).toBe('');
});
it('is not said where the browser keeps nothing, or it would never stop', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(swipeTip()).toBe('');
  expect(() => swiped()).not.toThrow();
});
it('stands once on Today, under food that is shown', () => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  const said = () => vToday().split('class="swtip"').length - 1;
  expect(said()).toBe(0);
  expect(kept.size).toBe(0); // a day without food is not one of the three
  s.days['2026-12-21'] = { e: [e('a', 'b')] };
  expect(said()).toBe(1);
  s.days['2026-12-21'].e.push(e('b', 'l'));
  expect(said()).toBe(1);
});
