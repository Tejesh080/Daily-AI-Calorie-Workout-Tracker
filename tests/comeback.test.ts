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
