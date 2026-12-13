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
