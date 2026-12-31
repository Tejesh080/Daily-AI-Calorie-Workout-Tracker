import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { bounced } from '../src/bounce';

// A double tap whose second half lands on something else is one tap. Found on 22 December 2026: two taps on the + of a
// search result logged that food and the first of the quick list, and two on a "Next meal" idea logged lunch and a snack.
const button = (act: string, k = '', o: { f?: string; tag?: string; href?: string } = {}) => {
  const el = { dataset: { act, k, ...(o.f ? { f: o.f } : {}) } as Record<string, string | undefined>, tagName: o.tag ?? 'BUTTON', id: '', isConnected: true, out: false, getAttribute: () => o.href ?? null } as Record<string, unknown>;
  if (!act) el.dataset = {};
  el.closest = (q: string) => (q === '.out' ? (el.out ? el : null) : el);
  el.contains = (x: unknown) => x === el;
  return el;
};
let clock = 0;
const click = (el: unknown, o: Partial<{ x: number; y: number; after: number; detail: number }> = {}) => bounced({ target: el, detail: o.detail ?? 1, clientX: o.x ?? 100, clientY: o.y ?? 100, timeStamp: (clock += o.after ?? 180) } as unknown as MouseEvent);
beforeEach(() => void (clock += 5000));
afterEach(() => void vi.unstubAllGlobals());

describe('a tap that bounced', () => {
  it('does not press the different button that came under the finger', () => {
    const plus = button('ftake', '0', { f: 'poha' });
    expect(click(plus)).toBe(false);
    plus.isConnected = false; // the list was drawn again
    const other = button('ftake', '0', { f: 'chai' });
    expect(click(other)).toBe(true);
    expect(click(other, { after: 100 })).toBe(true); // a third bounce of the same finger
    expect(click(other, { after: 500 })).toBe(false); // now it is meant
  });
  // The Add button of the log sheet slides up over the last row of foods with the first one taken: a double tap on a tile
  // there logged the meal and closed the sheet (31 December 2026).
  it('does not press a button that came up over the one that was tapped', () => {
    const tile = button('ftake', 'f:chai'),
      add = button('fput');
    let top: unknown = tile;
    vi.stubGlobal('document', { elementFromPoint: () => top });
    expect(click(tile)).toBe(false);
    top = add;
    expect(click(add)).toBe(true);
    expect(click(add, { after: 500 })).toBe(false); // seen by now, so meant
  });
  it('does not reach the page behind a sheet that is closing', () => {
    const x = button('closesheet');
    expect(click(x)).toBe(false);
    x.out = true; // still there for a moment while the sheet slides away
    expect(click(button('', '', { tag: 'A', href: '#settings' }))).toBe(true);
  });
  it('counts every fast tap on the same control, also when it was drawn again', () => {
    let el = button('h2oadd', '250');
    for (let i = 0; i < 6; i++) {
      expect(click(el, { after: 110 })).toBe(false);
      el.isConnected = false;
      el = button('h2oadd', '250');
    }
  });
  it('counts a tap elsewhere, a later one, and one on a button that stayed', () => {
    const a = button('plate', 'l');
    expect(click(a)).toBe(false);
    a.isConnected = false;
    expect(click(button('plate', 'd'), { y: 160 })).toBe(false);
    const b = button('plate', 'l');
    expect(click(b, { after: 900 })).toBe(false);
    b.isConnected = false;
    expect(click(button('plate', 'd'), { after: 420 })).toBe(false);
    expect(click(button('tab', 'x'), { after: 50 })).toBe(false);
  });
  it('never stops a key press or a screen reader', () => {
    const a = button('plate', 'l');
    click(a);
    a.isConnected = false;
    expect(click(button('plate', 'd'), { detail: 0 })).toBe(false);
  });
});

it('the guard is asked first, before any other listener sees the click', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  expect(main).toMatch(/if \(!bounced\(e\)\) return;\s*e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);/);
  expect(main.indexOf('bounced(e)')).toBeLessThan(main.indexOf("closest<HTMLElement>('.tabs a, .gear')"));
});

it('steppers keep their key while the step changes, so fast taps are never taken for a bounce', () => {
  for (const f of readdirSync('src/views')) {
    const src = readFileSync(`src/views/${f}`, 'utf8');
    for (const [tag] of src.matchAll(/data-act="[a-z]*step"[^>]*>/g)) if (!/wstep/.test(tag)) expect(tag, f).not.toMatch(/data-k="[^"]*step\}/);
  }
});
