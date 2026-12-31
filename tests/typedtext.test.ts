import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { S, setState } from '../src/app';
import { logActivity, programme } from '../src/logic';
import { cleanName, customKey } from '../src/session';
import { defaultState } from '../src/state';

// Text typed into a sheet and not lost. Found on 22 December 2026: a new workout name was only kept by "Save name",
// so closing the sheet lost it, and Android's back button closed a sheet before the box being typed in was saved.

type Fn = (e: unknown) => void;
const on: Record<string, Fn[]> = {};
const order: string[] = [];
const title = { textContent: '' };
/** What the messages at the top of the screen said. */
const said: string[] = [];
const toasts = { set innerHTML(v: string) { const t = v.replace(/<[^>]+>/g, '').trim(); if (t) said.push(t); }, querySelector: () => null }; // prettier-ignore
const box = () => ({ closest: () => null, setAttribute() {}, innerHTML: '', firstElementChild: null, querySelector: (q: string) => (q === '.sheet-p' ? box() : null), contains: () => true, classList: { add() {}, remove() {}, toggle() {} }, style: {}, focus() {}, tabIndex: 0 });
let app: typeof import('../src/app'), ACT: typeof ActMap;
const doc = {
  addEventListener: (t: string, f: Fn) => (on[t] ??= []).push(f),
  querySelector: (q: string) => (q === '#sheet-t' ? title : q === '#toastbox' ? toasts : box()),
  querySelectorAll: () => [],
  getElementById: () => null,
  activeElement: null as unknown,
  body: { classList: { add() {}, remove() {}, toggle() {} }, dataset: {} },
  documentElement: { dataset: {} },
};
beforeAll(async () => {
  vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener() {}, matchMedia: () => ({ matches: true, addEventListener() {} }) });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' })); // the wall of a workout changes colour with the rest
  vi.resetModules();
  app = await import('../src/app');
  ACT = app.ACT;
  await import('../src/views/train');
});
beforeEach(() => {
  order.length = said.length = 0;
  doc.activeElement = null;
  app.setState(defaultState());
  setState(defaultState());
});

describe('closing a sheet', () => {
  it('first leaves the box being typed in, so it is saved before the sheet asks to close or goes', () => {
    app.sheetView('t1', () => ({ title: 'One', body: '' }));
    app.openSheet('t1');
    app.setCloseGuard(() => {
      order.push('guard');
      return true;
    });
    doc.activeElement = { tagName: 'INPUT', blur: () => order.push(`blur while ${app.sheet} is open`), closest: (q: string) => (q === '#sheet' ? {} : null) };
    app.closeSheet();
    expect(order).toEqual(['blur while t1 is open', 'guard']);
    expect(app.sheet).toBeNull();
  });
  it('leaves a box on the page behind it alone', () => {
    app.openSheet('t1');
    doc.activeElement = { tagName: 'INPUT', blur: () => order.push('blur'), closest: () => null };
    app.closeSheet();
    expect(order).toEqual([]);
  });
});

describe('the name of a workout in the programme editor', () => {
  const change = (value: string) => {
    const t = { name: 'name', value, dataset: {}, form: { dataset: { form: 'prename' } }, closest: () => null };
    for (const f of on.change) f({ target: t });
    return t;
  };
  const prog = () => app.S.prog?.s.UA.n ?? 'Upper body A';
  beforeEach(() => ACT.progedit('UA', {} as HTMLElement, {} as Event));
  it('is kept when the box is left, without a tap on Save name', () => {
    const t = change('  Push   day ');
    expect(prog()).toBe('Push day');
    expect(t.value).toBe('Push day');
    expect(title.textContent).toBe('Push day');
  });
  const saveName = (name: string) => {
    vi.stubGlobal('FormData', class { get = () => name; }); // prettier-ignore
    app.FORMS.prename({} as HTMLFormElement);
  };
  it('stays as it was when the box is emptied, and the box stays empty: Save name then says that a name is missing', () => {
    for (const empty of ['', '  ', '!!']) {
      said.length = 0;
      expect(change(empty).value).toBe(empty);
      saveName(empty);
      expect(prog()).toBe('Upper body A');
      expect(new Set(said)).toEqual(new Set(['Type a name for this workout']));
    }
  });
  it('is said to be renamed once, by Save name, and only when it changed', () => {
    saveName('Upper body A');
    expect(said).toEqual([]);
    change('Push day'); // the tap on the button leaves the box first
    expect(said).toEqual([]);
    saveName('Push day');
    saveName('Push day');
    expect(said).toEqual(['Workout renamed']);
    saveName('Pull day'); // Enter in the box
    expect([said.length, prog()]).toEqual([2, 'Pull day']);
  });
});

describe('names in other scripts', () => {
  it('keep their vowel signs, and are never cut inside a letter', () => {
    expect(cleanName('दंड बैठक')).toBe('दंड बैठक');
    expect(customKey('স্কোয়াট')).toBe('u:স্কোয়াট');
    expect(cleanName('क्‍ष')).toBe('क्‍ष'); // the joiner that shapes the letter stays
    expect(logActivity('2026-12-20', 'सैर', 30)?.name).toBe('सैर');
    const long = cleanName('कि'.repeat(40));
    expect([...long].length).toBeLessThanOrEqual(40);
    expect(long.endsWith('कि')).toBe(true);
    expect(cleanName('<b>Push & pull</b>')).toBe('BPush pull/b');
  });
});

describe('the built-in programme', () => {
  it('is only read here', () => {
    expect(programme().s.UA.n).toBe('Upper body A');
    expect(S.prog).toBeUndefined();
  });
});
