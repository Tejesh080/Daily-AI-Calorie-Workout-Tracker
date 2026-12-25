import { readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// The addresses of the app and the way between them. Meals is three addresses since 25 December 2026: itself, Groceries and
// a list of dishes, and looking into one of the others must not lose the place in the first.
const page = standIn();
const app = await import('../src/app');
for (const f of readdirSync('src/views').filter((x) => x.endsWith('.ts'))) await import(`../src/views/${f}`);
const view = () => page.doc.querySelector('#view')!;
/** The title in the header. */
const title = { innerHTML: '', style: { setProperty() {} } };
const find = page.doc.querySelector.bind(page.doc);
page.doc.querySelector = ((q: string) => (q === '#ttitle' ? title : find(q))) as typeof page.doc.querySelector;
const win = window as unknown as { scrollY: number; scrollTo: (x: number, y: number) => void };
let at: number[] = [];
const to = (hash: string) => {
  location.hash = `#${hash}`;
  app.route();
  return at.at(-1);
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T19:40:00'), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  win.scrollTo = (_x, y) => void at.push(y);
  win.scrollY = 0;
  to('today');
  at = [];
  return () => vi.useRealTimers();
});

it('every address has a screen and a name of its own', () => {
  const names = app.TABS.filter((t) => t !== 'welcome').map((t) => {
    to(t);
    expect(view().innerHTML, t).not.toContain('This screen couldn’t be shown');
    expect(view().innerHTML.length, t).toBeGreaterThan(200);
    // Without a title of its own a screen would be called after the app.
    expect(title.innerHTML, t).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
    return title.innerHTML;
  });
  expect(new Set(names).size).toBe(names.length);
  // An address that is none of these is Today.
  to('nonsense');
  expect(document.body.dataset.tab).toBe('today');
});

describe('Meals', () => {
  it('stands where it was when Groceries or a list of dishes is left again', () => {
    for (const other of ['shop', 'dishes']) {
      to('meals');
      win.scrollY = 900;
      expect(to(other), other).toBe(0);
      win.scrollY = 40;
      expect(to('meals'), other).toBe(900);
    }
  });
  it('begins at its top when it is opened from anywhere else', () => {
    to('meals');
    win.scrollY = 900;
    to('today');
    expect(to('meals')).toBe(0);
    // Groceries can be left for another tab as well.
    win.scrollY = 700;
    to('shop');
    to('train');
    expect(to('meals')).toBe(0);
  });
});
