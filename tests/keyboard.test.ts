import { describe, expect, it, vi } from 'vitest';
import { boxToTop, initKeyboard, keyboardGap, keyboardOpen, scrollNeeded } from '../src/keyboard';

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

// In a workout the button that logs a set is stuck above the keyboard (styles.css), so a box over it has less room than the screen shows.
describe('a box typed in while a button is stuck above the keyboard', () => {
  it('is scrolled clear of the button, and no further than the edge where the box stands after it or the button is not stuck', () => {
    vi.useFakeTimers();
    let scrolled = 0;
    let position = 'sticky';
    let after = true; // the button comes after the box in the page
    class Box {
      type = 'text';
      parentElement = null;
      getBoundingClientRect = () => ({ top: 300, bottom: 340 });
      compareDocumentPosition = () => (after ? 4 : 2);
    }
    const box = new Box(),
      go = { offsetHeight: 56 },
      heard: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal('HTMLInputElement', Box);
    vi.stubGlobal('HTMLTextAreaElement', class {});
    vi.stubGlobal('Node', { DOCUMENT_POSITION_FOLLOWING: 4 });
    vi.stubGlobal('getComputedStyle', () => ({ position }));
    vi.stubGlobal('window', { visualViewport: { height: 380, offsetTop: 0, addEventListener: () => {} }, addEventListener: () => {}, scrollBy: (o: { top: number }) => (scrolled += o.top), matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('innerHeight', 800);
    vi.stubGlobal('innerWidth', 400);
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('document', {
      activeElement: box,
      documentElement: { style: { setProperty: () => {} } },
      body: { classList: { toggle: () => {} } },
      querySelector: (q: string) => (q === '.sgo' ? go : null),
      addEventListener: (type: string, f: (e: unknown) => void) => (heard[type] = f),
    });
    initKeyboard();
    // The keyboard comes up once, at the first look: what is scrolled then is counted.
    const focused = () => {
      scrolled = 0;
      heard.focusin({ target: box });
      vi.advanceTimersByTime(80);
      return scrolled;
    };
    focused();
    // The box ends at 340 of 380 px: 12 are kept free under it, and 56 of the button with 12 more over that.
    expect(focused()).toBe(340 - (380 - (56 + 12) - 12));
    after = false;
    expect(focused()).toBe(0);
    after = true;
    position = 'static';
    expect(focused()).toBe(0);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
