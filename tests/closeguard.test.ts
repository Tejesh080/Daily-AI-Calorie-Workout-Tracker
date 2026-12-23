import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// A sheet draws into the page, which a test has none of: a stand-in page is enough to open and close one.
const box = () => ({ innerHTML: '', firstElementChild: null, querySelector: (q: string) => (q === '.sheet-p' ? box() : null), contains: () => false, classList: { add() {}, remove() {} }, style: {}, focus() {}, tabIndex: 0 });
let app: typeof import('../src/app');
beforeAll(async () => {
  const el = box();
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal('document', {
    addEventListener() {},
    querySelector: () => el,
    querySelectorAll: () => [],
    getElementById: () => el,
    activeElement: null,
    body: { classList: { add() {}, remove() {} } },
    documentElement: { dataset: {} },
  });
  app = await import('../src/app');
  app.sheetView('g1', () => ({ title: 'One', body: '' }));
  app.sheetView('g2', () => ({ title: 'Two', body: '' }));
});
beforeEach(() => {
  app.setCloseGuard(null);
  app.closeSheet();
});

describe('close guard', () => {
  it('keeps the sheet open while the guard says no, and closes once it says yes', () => {
    app.openSheet('g1');
    let ok = false;
    app.setCloseGuard(() => ok);
    app.closeSheet();
    expect(app.sheet).toBe('g1');
    ok = true;
    app.closeSheet();
    expect(app.sheet).toBeNull();
  });
  it('is cleared when the next sheet opens', () => {
    app.openSheet('g1');
    app.setCloseGuard(() => false);
    app.openSheet('g2');
    app.closeSheet();
    expect(app.sheet).toBeNull();
  });
  it('is cleared after the sheet closes', () => {
    app.openSheet('g1');
    app.setCloseGuard(() => true);
    app.closeSheet();
    app.openSheet('g1');
    app.setCloseGuard(null);
    app.closeSheet();
    expect(app.sheet).toBeNull();
  });
});

describe('the keyboard and screen reader, after a sheet closes', () => {
  type B = { dataset: Record<string, string>; isConnected: boolean; focus: ReturnType<typeof vi.fn> };
  const button = (act: string, k: string): B => ({ dataset: { act, k }, isConnected: true, focus: vi.fn() });
  /** Opens a sheet with `opener`, draws the page behind it with `after` in its place or not, and closes the sheet. */
  const closeAfter = (opener: B, after: B[] | null) => {
    const view = { querySelectorAll: () => after ?? [opener] },
      el = box(),
      doc = document as unknown as { activeElement: unknown; querySelector: (q: string) => unknown };
    const was = doc.querySelector;
    doc.querySelector = (q) => (q === '#view' ? view : el);
    doc.activeElement = opener;
    app.openSheet('g1');
    if (after) opener.isConnected = false;
    app.closeSheet();
    doc.querySelector = was;
    doc.activeElement = null;
  };
  it('are back on the button that opened it', () => {
    const log = button('logslot', 'l');
    closeAfter(log, null);
    expect(log.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
  it('are on its new self when a food logged in the sheet drew the page again: they fell to the top of the page', () => {
    const log = button('logslot', 'l'),
      drawn = [button('logslot', 'b'), button('entry', 'l'), button('logslot', 'l')];
    closeAfter(log, drawn);
    expect(drawn.map((b) => b.focus.mock.calls.length)).toEqual([0, 0, 1]);
    expect(log.focus).not.toHaveBeenCalled(); // it is no longer on the page
  });
  it('are left where the browser puts them when nothing on the page does the same', () => {
    const other = button('logslot', 'b');
    closeAfter(button('logslot', 'l'), [other]);
    expect(other.focus).not.toHaveBeenCalled();
  });
});
