import { beforeAll, describe, expect, it, vi } from 'vitest';

// "Leave without adding?" drew the sheet again, and every box of Calories only and Food label was empty, then and after "Keep adding"
// (31 December 2026). The question stands at the foot of the sheet, so the body with the boxes stays the one that was typed in.

type Body = { typed: string; scrollTop: number; replaceWith: (x: Body) => void; contains: () => boolean };
let body: Body;
const newBody = (): Body => ({ typed: '', scrollTop: 0, replaceWith: (x) => void (body = x), contains: () => false });
const el = () => ({ innerHTML: '', firstElementChild: null, querySelector: (q: string) => (q === '.sheet-p' ? el() : null), contains: () => false, classList: { add() {}, remove() {} }, style: {}, focus() {}, tabIndex: 0 });
let drawn = '';
const sheetEl = { ...el(), set innerHTML(v: string) { drawn = v; body = newBody(); }, get innerHTML() { return drawn; } }; // prettier-ignore
/** The box that had focus when the question came, and whether it was marked as one to come back to. */
const box = { dataset: {} as Record<string, string>, id: 'kcal', back: null as boolean | null, focus: () => void (box.back = box.dataset.back != null) };

let app: typeof import('../src/app'), unsaved: typeof import('../src/views/unsaved');
beforeAll(async () => {
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal('document', {
    addEventListener() {},
    querySelector: (q: string) => (q === '#sheet' ? sheetEl : q === '#sheet .sheet-b' || q === '.sheet-b' ? body : q === '#kcal' ? box : el()),
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null,
    body: { classList: { add() {}, remove() {} }, dataset: {} },
    documentElement: { dataset: {} },
  });
  app = await import('../src/app');
  unsaved = await import('../src/views/unsaved');
});

describe('a sheet that asks before it closes', () => {
  it('keeps what is typed in it while the question stands and after it is answered', () => {
    app.sheetView('f1', () => ({ title: 'One', body: '', foot: unsaved.askHtml('Leave without adding?', '', 'Keep adding', 'Leave') }));
    unsaved.openAsking('f1', () => true, () => {});
    body.typed = '650';
    body.scrollTop = 40;
    const doc = document as unknown as { activeElement: unknown };
    doc.activeElement = box;
    app.closeSheet();
    doc.activeElement = null;
    expect(app.sheet).toBe('f1');
    expect(drawn).toContain('Leave without adding?');
    expect(body).toMatchObject({ typed: '650', scrollTop: 40 });
    app.ACT.ekeep('', box as never, {} as Event);
    expect(drawn).not.toContain('Leave without adding?');
    expect(body).toMatchObject({ typed: '650', scrollTop: 40 });
    expect(box.back).toBe(true); // main.ts leaves the number as it is, so the next digit does not replace it
    expect(box.dataset.back).toBeUndefined();
  });
});
