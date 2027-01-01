import { beforeAll, describe, expect, it, vi } from 'vitest';

// "Leave without adding?" stands in place of a sheet's button, and it outlived what it asked about (31 December 2026): after the
// back arrow it stood over an empty thali, and after Enter in Calories only over food that had just been added. Once the sheet
// shows anything else, or something is done in it, the question is gone and the button is back.

const heard: Record<string, ((e: unknown) => void)[]> = {};
let foot: { innerHTML: string; remove: () => void } | null = null;
const panel = {
  classList: { toggle() {}, add() {}, remove() {} },
  querySelector: (q: string) => (q === '.sheet-f' ? foot : null),
  append: (x: typeof foot) => void (foot = x),
  contains: () => false,
  focus() {},
  tabIndex: 0,
  style: {},
};
const sheetEl = { innerHTML: '', firstElementChild: null, contains: () => false, querySelector: (q: string) => (q === '.sheet-p' ? panel : null), classList: panel.classList, style: {} };
const newFoot = () => ({ innerHTML: '', remove: () => void (foot = null) });

let app: typeof import('../src/app'), unsaved: typeof import('../src/views/unsaved');
beforeAll(async () => {
  vi.stubGlobal('window', { setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal('document', {
    addEventListener: (type: string, fn: (e: unknown) => void, capture?: boolean) => void (capture && (heard[type] ??= []).push(fn)),
    createElement: () => newFoot(),
    querySelector: (q: string) => (q === '#sheet' ? sheetEl : q === '#sheet .sheet-p' ? panel : null),
    querySelectorAll: () => [],
    getElementById: () => null,
    activeElement: null,
    body: { classList: panel.classList, dataset: {} },
    documentElement: { dataset: {} },
  });
  app = await import('../src/app');
  unsaved = await import('../src/views/unsaved');
  app.sheetView('q1', () => ({ title: 'One', body: '', foot: unsaved.askHtml('Leave without adding?', '', 'Keep adding', 'Leave') || '<button>Add</button>' }));
  app.sheetView('q2', () => ({ title: 'Two', body: '', foot: unsaved.askHtml('Leave without adding?', '', 'Keep adding', 'Leave') }));
});

/** Opens a sheet and tries to close it, so that the question stands. */
function ask(k: string) {
  unsaved.openAsking(k, () => true, () => {});
  foot = newFoot();
  app.closeSheet();
  expect(sheetEl.innerHTML).toContain('Leave without adding?');
}
/** Something happens to an element of the sheet: a button with `act`, or a box. */
function happens(type: string, o: { act?: string; tag?: string; key?: string } = {}) {
  const at = { tagName: o.tag ?? 'BUTTON', closest: (q: string) => (q === '#sheet' ? sheetEl : o.act ? { dataset: { act: o.act } } : null) };
  for (const f of heard[type] ?? []) f({ type, target: at, key: o.key });
}

describe('the question before a sheet closes', () => {
  it('leaves the sheet where it was scrolled to, with the boxes and what is typed in them', () => {
    type Body = { scrollTop: number; replaceWith: (b: Body) => void };
    let body: Body | null = null;
    const make = (scrollTop: number): Body => ({ scrollTop, replaceWith: (b) => ((body = b), void (b.scrollTop = 0)) }); // taken out of the page it forgets the place
    const q = document.querySelector,
      mine = make(140);
    unsaved.openAsking('q1', () => true, () => {});
    body = mine;
    foot = newFoot();
    // Drawing the sheet makes a new body.
    document.querySelector = ((s: string) => (s === '#sheet .sheet-b' ? body : q(s))) as never;
    let html = '';
    Object.defineProperty(sheetEl, 'innerHTML', { configurable: true, get: () => html, set: (v: string) => ((html = v), (body = make(0))) });
    app.closeSheet();
    expect(html).toContain('Leave without adding?');
    expect(body).toBe(mine);
    expect(mine.scrollTop).toBe(140);
    Object.defineProperty(sheetEl, 'innerHTML', { configurable: true, writable: true, value: html });
    document.querySelector = q;
  });
  it('is gone once the sheet is drawn again', () => {
    ask('q1');
    app.renderSheet();
    expect(sheetEl.innerHTML).not.toContain('Leave without adding?');
    expect(sheetEl.innerHTML).toContain('<button>Add</button>');
  });
  it('is gone after a tap, a letter, a picked day or Enter in the sheet, and the button is back', () => {
    for (const [type, o] of [['click', { act: 'ftake' }], ['input', { tag: 'INPUT' }], ['change', { tag: 'INPUT' }], ['submit', { tag: 'FORM' }], ['keyup', { tag: 'INPUT', key: 'Enter' }]] as const) {
      ask('q1');
      happens(type, o);
      expect(foot?.innerHTML, type).toBe('<button>Add</button>');
    }
  });
  it('leaves no foot behind where the sheet has none without it', () => {
    ask('q2');
    happens('input', { tag: 'INPUT' });
    expect(foot).toBeNull();
  });
  it('stays for a tap on nothing, on its own buttons, and for another key', () => {
    ask('q1');
    happens('click', { tag: 'INPUT' });
    happens('click', { act: 'sheetbg' });
    happens('click', { act: 'ekeep' });
    happens('keyup', { tag: 'INPUT', key: 'a' });
    happens('keyup', { tag: 'BUTTON', key: 'Enter' });
    expect(foot?.innerHTML).toBe('');
  });
});
