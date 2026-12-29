import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ARM_MIN_MS, ARM_MS, arm, disarm, isArmed, keepFocus, showMore } from '../src/app';

// The buttons that delete or reset something: two taps, the label goes back after 4 s, and focus stays on the button.
// Until December 2026 the 4 s ran out without drawing the button, so "Tap again to delete" stayed on screen while
// one more tap would only have asked again; and drawing it took focus away from a screen reader or keyboard user.

type Fake = { tagName: string; dataset: Record<string, string>; isConnected: boolean; classList: { contains: (c: string) => boolean }; focus: ReturnType<typeof vi.fn> };
/** An element; focusing it makes it the page's focused element, as in a browser. */
function fake(tagName: string, dataset: Record<string, string> = {}, cls = ''): Fake {
  const el: Fake = { tagName, dataset, isConnected: true, classList: { contains: (c) => c === cls }, focus: vi.fn() };
  el.focus.mockImplementation(() => ((globalThis.document as unknown as { activeElement: Fake }).activeElement = el));
  return el;
}
/** A page with only what arm() and keepFocus() look at: the focused element, and the buttons to find again. */
function page(active: Fake | null = null) {
  const body = fake('BODY');
  const doc = { body, activeElement: active ?? body, buttons: [] as Fake[], querySelector: () => null, querySelectorAll: () => doc.buttons };
  vi.stubGlobal('document', doc);
  return doc;
}

beforeEach(() => {
  vi.useFakeTimers();
  disarm();
});
afterEach(() => {
  disarm();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a two-tap button', () => {
  it('is drawn at the first tap, and drawn back exactly when the 4 seconds run out', () => {
    page();
    const redraw = vi.fn();
    expect(arm('del', redraw)).toBe(false);
    expect(redraw).toHaveBeenCalledTimes(1);
    expect(isArmed('del')).toBe(true);
    vi.advanceTimersByTime(ARM_MS - 1);
    expect(redraw).toHaveBeenCalledTimes(1);
    expect(isArmed('del')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(redraw).toHaveBeenCalledTimes(2);
    expect(isArmed('del')).toBe(false);
    // A tap now only asks again, and the button says so.
    expect(arm('del', redraw)).toBe(false);
    expect(redraw).toHaveBeenCalledTimes(3);
  });

  it('is drawn back on time while a box is being typed in, which keeps its focus', () => {
    // The redraws put back only the button (drawTab, drawSheet), never the box, so there is no need to wait.
    const box = fake('INPUT', { nk: 'p' });
    page(box);
    const redraw = vi.fn();
    arm('del', redraw);
    vi.advanceTimersByTime(ARM_MS);
    expect(redraw).toHaveBeenCalledTimes(2);
    expect(isArmed('del')).toBe(false);
    expect(box.focus).not.toHaveBeenCalled();
  });

  it('goes ahead on a second tap, but not on one so quick it was a finger that bounced', () => {
    page();
    const redraw = vi.fn();
    arm('del', redraw);
    vi.advanceTimersByTime(ARM_MIN_MS - 1);
    expect(arm('del', redraw)).toBe(false);
    expect(isArmed('del')).toBe(true);
    vi.advanceTimersByTime(1);
    expect(arm('del', redraw)).toBe(true);
    expect(isArmed('del')).toBe(false);
    // Gone ahead: nothing is drawn later for it.
    vi.advanceTimersByTime(ARM_MS);
    expect(redraw).toHaveBeenCalledTimes(1);
  });

  it('puts the first button back when another one is tapped, so only one ever says Tap again', () => {
    page();
    const first = vi.fn();
    const second = vi.fn();
    arm('exto|incline', first);
    arm('exto|pushdown', second);
    expect(isArmed('exto|incline')).toBe(false);
    expect(isArmed('exto|pushdown')).toBe(true);
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(ARM_MS);
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(2);
  });
});

describe('focus on a button that is drawn again', () => {
  it('goes to the new button with the same action, so a screen reader reads "Tap again ..." and the next press lands on it', () => {
    const remove = fake('BUTTON', { act: 'exdrop' });
    const doc = page(remove);
    const twin = fake('BUTTON', { act: 'exdrop' });
    doc.buttons = [fake('BUTTON', { act: 'exto', k: 'squat' }), twin];
    // Drawing it again replaces the button, and focus falls to the sheet.
    arm('exdrop', () => {
      remove.isConnected = false;
      doc.activeElement = fake('DIV', {}, 'sheet-p');
    });
    expect(twin.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('finds a row by its data-k too, and follows it when the 4 seconds run out', () => {
    const doc = page();
    const bench = fake('BUTTON', { act: 'exto', k: 'bench' });
    let squat = fake('BUTTON', { act: 'exto', k: 'squat' });
    doc.buttons = [bench, squat];
    doc.activeElement = squat;
    // Drawing the sheet again replaces the row that had focus, and focus falls to the page.
    const redraw = () => {
      squat.isConnected = false;
      squat = fake('BUTTON', { act: 'exto', k: 'squat' });
      doc.buttons = [bench, squat];
      doc.activeElement = doc.body;
    };
    arm('exto|squat', redraw);
    const first = squat;
    expect(first.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(first);
    vi.advanceTimersByTime(ARM_MS);
    expect(squat).not.toBe(first);
    expect(squat.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(squat);
    expect(bench.focus).not.toHaveBeenCalled();
  });

  it('is left alone when the button was not replaced, or the redraw put focus somewhere on purpose', () => {
    const btn = fake('BUTTON', { act: 'edel' });
    const doc = page(btn);
    const twin = fake('BUTTON', { act: 'edel' });
    doc.buttons = [twin];
    keepFocus(() => {});
    expect(twin.focus).not.toHaveBeenCalled();
    const box = fake('INPUT');
    keepFocus(() => {
      btn.isConnected = false;
      doc.activeElement = box;
    });
    expect(twin.focus).not.toHaveBeenCalled();
    // and nothing is looked for when what had focus was not a button
    doc.activeElement = doc.body;
    keepFocus(() => {});
    expect(twin.focus).not.toHaveBeenCalled();
  });
});

describe('a "show older" button', () => {
  it('puts focus on the first of the new rows, also when it goes away itself on the last page', () => {
    const doc = page(fake('BUTTON', { act: 'pastmore' }));
    const rows = [1, 2, 3, 4].map((k) => fake('BUTTON', { act: 'pastw', k: String(k) }));
    doc.buttons = rows.slice(0, 2);
    showMore('.pastw', () => (doc.buttons = rows));
    expect(rows[2].focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(doc.activeElement).toBe(rows[2]);
    // nothing new to show: focus is left alone
    showMore('.pastw', () => {});
    expect(rows.map((r) => r.focus.mock.calls.length)).toEqual([0, 0, 1, 0]);
  });
  it('is used by every list that shows a page at a time', () => {
    const of = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    for (const [f, n] of [['saved', 1], ['foodlog', 1], ['progress', 1], ['trainprogress', 1], ['exercise', 1]] as const) expect(of(f).match(/showMore\(/g)?.length, f).toBe(n);
  });
});
