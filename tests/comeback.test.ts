import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteThen, readThen, takeThen } from '../src/comeback';

// Signing in from "What did you eat?" came back to Settings, with the meal gone (27 December 2026).
const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

it('knows the screen and the meal after Google’s page, once', () => {
  noteThen({ hash: '#today', slot: 'd', date: '2026-12-21' });
  expect(readThen()).toEqual({ hash: '#today', slot: 'd', date: '2026-12-21' });
  expect(takeThen()).toEqual({ hash: '#today', slot: 'd', date: '2026-12-21' });
  expect(takeThen()).toBeNull();
});
// The words typed for the meal come back too, and go to the AI (31 December 2026): nobody types them twice.
it('keeps the words typed for that meal, as many as the field takes', () => {
  noteThen({ hash: '#today', slot: 'd', date: '2026-12-21', text: '2 roti and dal' });
  expect(takeThen()).toEqual({ hash: '#today', slot: 'd', date: '2026-12-21', text: '2 roti and dal' });
  noteThen({ hash: '#today', slot: 'd', date: '2026-12-21', text: 'dal '.repeat(300) });
  expect(takeThen()!.text!.length).toBeLessThanOrEqual(500);
  // nothing that is no text, and no words without a meal to put them in
  for (const text of [5, null, '   ', ['dal']]) {
    kept.set('calsandreps-then', JSON.stringify({ hash: '#today', slot: 'd', date: '2026-12-21', text }));
    expect(readThen()).toEqual({ hash: '#today', slot: 'd', date: '2026-12-21' });
  }
  kept.set('calsandreps-then', JSON.stringify({ hash: '#today', text: '2 roti and dal' }));
  expect(readThen()).toEqual({ hash: '#today' });
});
// "Try AI logging" from Train led to a meal, and so did coming back from Google (29 December 2026).
it('knows the workout too, with its day, and never both', () => {
  noteThen({ hash: '#train', tell: 1, date: '2026-12-21' });
  expect(takeThen()).toEqual({ hash: '#train', tell: 1, date: '2026-12-21' });
  kept.set('calsandreps-then', JSON.stringify({ hash: '#train', tell: 1, slot: 'd', date: '2026-12-21' }));
  expect(readThen()).toEqual({ hash: '#train', tell: 1, date: '2026-12-21' });
  kept.set('calsandreps-then', JSON.stringify({ hash: '#train', tell: 'yes', date: '2026-12-21' }));
  expect(readThen()).toEqual({ hash: '#train' });
  kept.set('calsandreps-then', JSON.stringify({ hash: '#train', tell: 1, date: 'x' }));
  expect(readThen()).toEqual({ hash: '#train' });
});
it('takes no address and no meal that the app does not have', () => {
  for (const hash of ['#welcome', 'https://example.com', '#today"onload', '']) {
    noteThen({ hash });
    expect(readThen(), hash).toBeNull();
  }
  kept.set('calsandreps-then', JSON.stringify({ hash: '#today', slot: 'x', date: '2026-12-21' }));
  expect(readThen()).toEqual({ hash: '#today' });
  kept.set('calsandreps-then', '{');
  expect(readThen()).toBeNull();
  vi.stubGlobal('sessionStorage', undefined);
  expect(() => noteThen({ hash: '#today' })).not.toThrow();
  expect(takeThen()).toBeNull();
});
