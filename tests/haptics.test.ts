import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { ARM_MIN_MS, S, arm, disarm, setState } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { logFood } from '../src/logic';
import { logged, refuse } from '../src/feedback';
import type { Food } from '../src/foods';

const buzz = vi.hoisted(() => vi.fn());
const hapticsSet = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz, setHaptics: hapticsSet }));
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'render' || k === 'renderSheet' || k === 'save' ? none : t[k as string]) });
});

const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] };
const D = '2026-12-01';

beforeEach(() => {
  setState(defaultState());
  buzz.mockClear();
  const box = { innerHTML: '', firstElementChild: null as unknown };
  vi.stubGlobal('document', { querySelector: (q: string) => (q === '#toastbox' ? box : null), querySelectorAll: () => [], getElementById: () => null, activeElement: null, addEventListener: () => {} });
  vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => {}, addEventListener: () => {} });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  return () => vi.unstubAllGlobals();
});

describe('haptics', () => {
  it('a failed validation fires one warning', () => {
    refuse('Enter a weight between 30 and 300 kg');
    expect(buzz.mock.calls).toEqual([['warning']]);
  });
  it('one log fires exactly one success, with or without Undo', () => {
    logged(D, () => logFood(D, 'b', oats, 40), 'Oats logged');
    expect(buzz.mock.calls).toEqual([['success']]);
    buzz.mockClear();
    logged(D, () => logFood(D, 'b', oats, 40), 'Oats logged', { undo: true });
    expect(buzz.mock.calls).toEqual([['success']]);
    expect(S.days[D].e).toHaveLength(2);
  });
  it('no view shows a rejection toast without a warning', () => {
    for (const f of readdirSync('src/views')) {
      const src = readFileSync(`src/views/${f}`, 'utf8');
      expect(src, f).not.toMatch(/return toast\(/);
    }
  });
});

describe('one way to vibrate', () => {
  it('never calls the vibrator directly outside haptic(), so the haptics setting always applies', () => {
    const files = readdirSync('src/views').map((f) => `src/views/${f}`).concat(['src/main.ts', 'src/app.ts', 'src/feedback.ts', 'src/session.ts']);
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/navigator\.vibrate/);
  });
  it('gives the end of a rest the long alert buzz, once, felt with the phone in a pocket', () => {
    expect(readFileSync('src/views/train.ts', 'utf8')).toMatch(/if \(!rest\.done\) haptic\('alert'\);[^\n]*\n\s*rest\.done = true;/);
  });
});

// The rest of the audit in #237 (findings 6 to 8): two failures that were silent, confirming taps that were silent or
// buzzed differently on each screen, a silent workout start, and a vibration setting that a restore did not apply.
describe('haptics, the rest', () => {
  it('the confirming tap of every two-tap button buzzes once, the same way everywhere', () => {
    vi.useFakeTimers();
    try {
      arm('x', () => {});
      expect(buzz.mock.calls).toEqual([['warning']]);
      buzz.mockClear();
      vi.advanceTimersByTime(ARM_MIN_MS + 1);
      expect(arm('x', () => {})).toBe(true);
      expect(buzz.mock.calls).toEqual([['press']]);
    } finally {
      disarm();
      vi.useRealTimers();
    }
  });
  it('callers of arm() do not buzz again after it confirms', () => {
    const hits = readdirSync('src/views').flatMap((f) => [...readFileSync(`src/views/${f}`, 'utf8').matchAll(/!arm\(([^,]*), [\s\S]*?\n {2}\},/g)]);
    expect(hits.length).toBeGreaterThan(8);
    for (const m of hits) expect(m[0], m[1]).not.toMatch(/haptic\(/);
  });
  it('the last two silent failures warn', () => {
    expect(readFileSync('src/views/ai.ts', 'utf8')).toMatch(/refuse\('Couldn’t open that photo/);
    expect(readFileSync('src/views/train.ts', 'utf8')).toMatch(/refuse\(f === 'sets' \? 'Use 1 to 20 sets'/);
  });
  it('starting a workout buzzes', () => {
    const src = readFileSync('src/views/train.ts', 'utf8');
    const start = src.slice(src.indexOf('function openWorkout('), src.indexOf('const cur = () =>'));
    expect(start).toMatch(/haptic\('press'\)/);
  });
  it('a new state (a restore, Delete all data) applies its own vibration setting at once', () => {
    const s = defaultState();
    s.prefs.haptics = false;
    setState(s);
    expect(hapticsSet).toHaveBeenLastCalledWith(false);
    setState(defaultState());
    expect(hapticsSet).toHaveBeenLastCalledWith(true);
  });
});

// Vibration means something happened (15 December 2026): a light tick for a choice, a firm buzz when food is logged,
// a warning before deleting. Moving around (opening a sheet, changing day, swiping a sheet away) never buzzes, or
// every tap would buzz and none would mean anything.
const srcOf = (f: string) => readFileSync(`src/${f}`, 'utf8');
/** The body of a handler `name(...) {` in a file, up to the next handler at the same indent. */
const handler = (text: string, name: string) => {
  const i = text.search(new RegExp(`\\n  ${name}\\([^)]*\\) \\{`));
  expect(i, name).toBeGreaterThan(-1);
  const rest = text.slice(i + 1);
  const end = rest.slice(1).search(/\n {2}[a-zA-Z]+(\([^)]*\) \{|: )/);
  return end < 0 ? rest : rest.slice(0, end + 1);
};

describe('vibration', () => {
  it('stays still when moving around Today', () => {
    const today = srcOf('views/today.ts');
    for (const h of ['wkday', 'daytoday', 'foodlog', 'mealopen']) expect(handler(today, h), h).not.toContain('haptic(');
    for (const h of ['nutri', 'nutr', 'nutrback', 'nsrc', 'nkey', 'nrange']) expect(handler(srcOf('views/nutrition.ts'), h), h).not.toContain('haptic(');
    expect(handler(srcOf('views/foodlog.ts'), 'flday')).not.toContain('haptic(');
    expect(srcOf('views/quick.ts')).not.toContain('haptic('); // the + opens a sheet, and so do the things at its end
  });
  it('ticks on a choice, and buzzes when food is logged and before a delete', () => {
    expect(srcOf('feedback.ts')).toContain("haptic('success')");
    expect(srcOf('app.ts')).toContain("haptic('warning')");
  });
  it('never asks a browser to buzz before the first tap: it refuses, and writes an error (31 December 2026, coming back from Google)', async () => {
    const real = await vi.importActual<typeof import('../src/native')>('../src/native'),
      vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: false } });
    real.haptic('tap');
    expect(vibrate).not.toHaveBeenCalled();
    for (const nav of [{ vibrate, userActivation: { hasBeenActive: true } }, { vibrate }]) {
      vi.stubGlobal('navigator', nav);
      real.haptic('tap');
    }
    expect(vibrate).toHaveBeenCalledTimes(2);
  });
});
