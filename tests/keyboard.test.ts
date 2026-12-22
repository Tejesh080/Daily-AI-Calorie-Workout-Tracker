import { describe, expect, it } from 'vitest';
import { boxToTop, keyboardGap, keyboardOpen, scrollNeeded } from '../src/keyboard';

describe('keyboard detection', () => {
  it('is open when the visible height shrinks a lot', () => {
    expect(keyboardOpen(800, 380, true)).toBe(true);
    expect(keyboardOpen(800, 790, true)).toBe(false); // an address bar, not a keyboard
    expect(keyboardOpen(800, 800, true)).toBe(false);
  });
  it('is never open without a focused text box (split screen, zoom, short window)', () => {
    expect(keyboardOpen(800, 380, false)).toBe(false);
  });
  it('measures the gap the layout did not give up', () => {
    expect(keyboardGap({ layoutH: 800, vvH: 380, vvTop: 0 })).toBe(420);
    expect(keyboardGap({ layoutH: 380, vvH: 380, vvTop: 0 })).toBe(0); // layout resized, nothing to lift
    expect(keyboardGap({ layoutH: 800, vvH: 380, vvTop: 100 })).toBe(320);
    expect(keyboardGap({ layoutH: 800, vvH: 800, vvTop: 0 })).toBe(0);
  });
});

describe('scrollNeeded', () => {
  const view = { top: 0, bottom: 380 };
  it('does nothing for a box that is already in view', () => {
    expect(scrollNeeded({ top: 100, bottom: 150 }, view, 0)).toBe(0);
  });
  it('scrolls a box below the keyboard up until it is clear, with a margin', () => {
    expect(scrollNeeded({ top: 600, bottom: 650 }, view, 0)).toBe(650 - (380 - 12));
  });
  it('keeps the box above the rest bar', () => {
    // rest bar covers the bottom 100 px of the visible area
    expect(scrollNeeded({ top: 300, bottom: 350 }, view, 100)).toBe(350 - (380 - 100 - 12));
  });
  it('scrolls back down when the box is above the top', () => {
    expect(scrollNeeded({ top: -40, bottom: 0 }, view, 0)).toBe(-40 - 12);
  });
  it('never hides the top of a box taller than the free space', () => {
    const d = scrollNeeded({ top: 200, bottom: 700 }, view, 0);
    expect(200 - d).toBe(12);
  });
});

describe('typing in a search box', () => {
  // On a phone 780 px tall the first result stood at 424 px and the keyboard began at 480: not one whole result showed.
  it('puts the box at the top of its sheet, so the results fit above the keyboard', () => {
    const sheet = { scrollTop: 0, getBoundingClientRect: () => ({ top: 87 }) },
      box = { getBoundingClientRect: () => ({ top: 213 - sheet.scrollTop }), closest: (q: string) => (q === '.sheet-b' ? sheet : null) } as never;
    boxToTop(box);
    expect(sheet.scrollTop).toBe(114); // 12 px under the sheet's head, clear of the ring around it
    boxToTop(box); // the next letter moves nothing
    expect(sheet.scrollTop).toBe(114);
  });
  it('does nothing without a box, or outside a sheet', () => {
    boxToTop(null);
    boxToTop({ getBoundingClientRect: () => ({ top: 10 }), closest: () => null } as never);
  });
});
