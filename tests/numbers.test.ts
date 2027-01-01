import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { num } from '../src/util';
import { defaultState, type Session } from '../src/state';

// Numbers as people type them. Found on 22 December 2026: "1,250" g in the AI's amount box was read as 1.25 g, and
// "62,5" kg in a workout set became 625 kg, which was then carried to every set after it.

describe('num()', () => {
  it('reads a decimal point, a decimal comma and commas between thousands', () => {
    const cases: [unknown, number | null][] = [
      ['62.5', 62.5],
      ['62,5', 62.5],
      ['62,50', 62.5],
      ['0,125', 0.125],
      [' 84.2 ', 84.2],
      ['12,5 kg', 12.5],
      ['1,250', 1250],
      ['1,234.5', 1234.5],
      ['1,23,456', 123456],
      ['12,34,567.25', 1234567.25],
      ['1.234,5', 1234.5],
      ['-3', -3],
      [7, 7],
      ['', null],
      ['abc', null],
      [null, null],
      [NaN, null],
    ];
    expect(cases.map(([t]) => num(t))).toEqual(cases.map(([, n]) => n));
  });
});

describe('the boxes of a workout set', () => {
  const on: Record<string, ((e: unknown) => void)[]> = {};
  let app: typeof import('../src/app'), train: typeof import('../src/views/train'), lookAt: typeof import('../src/views/setstage').lookAt;
  beforeAll(async () => {
    vi.stubGlobal('document', { addEventListener: (k: string, f: (e: unknown) => void) => (on[k] ??= []).push(f), querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
    vi.stubGlobal('window', { setTimeout: () => 0, addEventListener: () => {} });
    vi.stubGlobal('setInterval', () => 0);
    vi.stubGlobal('CSS', { escape: (x: string) => x });
    app = await import('../src/app');
    train = await import('../src/views/train');
    ({ lookAt } = await import('../src/views/setstage'));
  });
  let s: Session;
  beforeEach(() => {
    app.setState(defaultState());
    s = { id: 'w', day: 'UA', date: '2026-12-21', plan: [['bench', 3, '5-8', 150]], ex: { bench: [1, 2, 3].map(() => ({ kg: '' as const, r: '' as const, ok: 0 as const })) }, t0: Date.now(), done: 0 };
    app.S.lifts.w = s;
    app.S.active = 'w';
  });
  const type = (set: string, value: string) => {
    const box = { dataset: { set }, value, closest: () => null };
    for (const k of ['focusin', 'input', 'change']) for (const f of on[k] ?? []) f({ target: box });
    return box.value;
  };

  it('take a comma for a point, carry it on as that, and show it as it was read', () => {
    expect(type('bench|0|kg', '62,5')).toBe('62.5');
    expect(s.ex.bench.map((x) => x.kg)).toEqual([62.5, 62.5, 62.5]);
  });
  it('never hold a weight or reps below zero, or half a rep', () => {
    expect(type('bench|0|kg', '-20')).toBe('');
    expect(type('bench|0|r', '-8')).toBe('');
    expect(type('bench|1|r', '8.4')).toBe('8');
    expect(s.ex.bench.map((x) => [x.kg, x.r])).toEqual([['', ''], ['', 8], ['', '']]);
  });
  it('are text boxes with a number keyboard, since a number box drops the comma', () => {
    // One set is on show at a time (31 December 2026).
    const html = [0, 1, 2].map((i) => (lookAt(s, 'bench', i), train.vSession(s))).join('');
    expect(html.match(/type="text" inputmode="decimal"[^>]*data-set="bench\|\d\|kg"/g)).toHaveLength(3);
    expect(html.match(/type="text" inputmode="numeric"[^>]*data-set="bench\|\d\|r"/g)).toHaveLength(3);
  });
});
