import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// Changing screen while a sheet is open. Found on 22 December 2026: a tapped reminder, and the browser's Back, changed
// the screen under the open sheet, which then covered a screen it had nothing to do with.
standIn();
const app = await import('../src/app');
app.view('today', () => 'TODAY');
app.view('progress', () => 'PROGRESS');
app.view('train', () => 'TRAIN');
app.sheetView('quick', () => ({ title: 'Add', body: '' }));
let was: string[] = [];
const at = (h: string) => vi.stubGlobal('location', { get hash() { return `#${was[was.length - 1]}`; }, set hash(v: string) { was.push(String(v).replace('#', '')); } }) && (was = [h]);
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.setCloseGuard(null);
  app.closeSheet();
  at('today');
  vi.stubGlobal('history', { state: null, replaceState: (_s: unknown, _t: string, u: string) => (was[was.length - 1] = u.replace('#', '')) });
  app.route();
});

describe('a sheet that is open', () => {
  it('closes when the app goes to another screen, as a tapped reminder does', () => {
    app.openSheet('quick');
    app.go('progress');
    app.hashMoved();
    expect([app.sheet, app.tab]).toEqual([null, 'progress']);
  });
  it('closes too when that screen is already behind it', () => {
    app.openSheet('quick');
    app.go('today');
    expect([app.sheet, app.tab]).toEqual([null, 'today']);
  });
  it('is what the browser\'s Back closes, and the screen stays', () => {
    app.go('progress');
    app.hashMoved();
    app.openSheet('quick');
    was.pop(); // Back
    app.hashMoved();
    expect([app.sheet, app.tab, location.hash]).toEqual([null, 'progress', '#progress']);
    app.go('train'); // and the app still moves on from there
    app.hashMoved();
    expect(app.tab).toBe('train');
  });
  it('goes one step back with the browser\'s Back where it was opened from another, as with Android\'s', () => {
    app.go('progress');
    app.hashMoved();
    app.sheetView('inner-test', () => ({ title: 'Iron', body: '', back: { act: 'inner-back', to: 'Micronutrients' } }));
    app.act({ 'inner-back': () => app.openSheet('quick') });
    app.openSheet('inner-test');
    was.pop();
    app.hashMoved();
    expect([app.sheet, app.tab, location.hash]).toEqual(['quick', 'progress', '#progress']);
  });
  it('stays, and so does the screen, when it asks first about unsaved changes', () => {
    app.openSheet('quick');
    app.setCloseGuard(() => false);
    app.go('progress');
    expect([app.sheet, app.tab, location.hash]).toEqual(['quick', 'today', '#today']);
    was.push('train');
    app.hashMoved();
    expect([app.sheet, app.tab, location.hash]).toEqual(['quick', 'today', '#today']);
  });
  it('one opened right after going to a screen stays open on it', () => {
    app.go('progress');
    app.openSheet('quick'); // before the browser has said that the address changed
    app.hashMoved();
    expect([app.sheet, app.tab]).toEqual(['quick', 'progress']);
  });
});

// 27 December 2026: with a food open on the first screen, Back had no page of the app to go to and closed the website.
describe('the browser’s Back with no page of the app before', () => {
  let steps: { state: any }[] = [],
    now = 0,
    left = 0;
  const go = (n: number) => {
    if (!steps[now + n]) return void left++;
    now += n;
    app.stepMoved();
  };
  beforeEach(() => {
    steps = [{ state: null }];
    now = left = 0;
    vi.stubGlobal('history', {
      get state() { return steps[now].state; },
      replaceState: (s: unknown) => void (steps[now].state = s),
      pushState: (s: unknown) => void (steps = [...steps.slice(0, ++now), { state: s }]),
      back: () => go(-1),
      forward: () => go(1),
    });
  });
  it('closes the sheet and stays, as often as one is opened', () => {
    for (let i = 0; i < 3; i++) {
      app.openSheet('quick');
      go(-1);
      expect(app.sheet).toBeNull();
      expect([now, steps.length, left]).toEqual([1, 2, 0]);
    }
  });
  it('leaves with one tap when no sheet is open', () => {
    app.openSheet('quick');
    app.closeSheet();
    go(-1);
    expect(left).toBe(1);
  });
  it('is left alone by a page that is only opened', () => {
    app.stepMoved();
    expect([steps, left]).toEqual([[{ state: null }], 0]);
  });
});
