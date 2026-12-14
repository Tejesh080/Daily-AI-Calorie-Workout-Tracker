import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { logFood } from '../src/logic';
import { logged, refuse, warnOnInvalid } from '../src/feedback';
import type { Food } from '../src/foods';

const buzz = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz }));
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
  it('a browser-blocked form (several bad fields) buzzes one warning', () => {
    let fire: () => void = () => {};
    warnOnInvalid({ addEventListener: (_t: string, f: unknown) => (fire = f as () => void) });
    fire();
    fire();
    fire();
    expect(buzz.mock.calls).toEqual([['warning']]);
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
  it('gives the end of a rest the long alert buzz, felt with the phone in a pocket', () => {
    expect(readFileSync('src/views/train.ts', 'utf8')).toMatch(/rest\.done = true;\s*haptic\('alert'\)/);
  });
});
