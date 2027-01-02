import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, migrate, type State } from '../src/state';
import { SCREENS } from '../src/crash-clean';

// Error reports are sent only for who said yes, on the phone where they said it. Who started before the welcome asked is
// asked once; until 25 December 2026 their phones sent reports without a word.
const page = standIn();
const crash = await import('../src/crash');
const seen = vi.spyOn(crash, 'letCrashReports');
const app = await import('../src/app');
const settings = await import('../src/views/settings');
const welcome = await import('../src/views/welcome');
const { applyRecord, toRecords } = await import('../src/sync/records');
await import('../src/views/today');
await import('../src/views/meals');
await import('../src/views/train');
await import('../src/views/food');
const { openProgress } = await import('../src/views/progress');

const person = (prefs: Partial<State['prefs']> = {}) => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  Object.assign(s.prefs, prefs);
  return s;
};
const at = (hash: string) => {
  vi.stubGlobal('location', { hash });
  app.route();
};
beforeEach(() => {
  if (app.sheet) app.closeSheet();
  app.setState(person());
  at('#train');
  at('#today');
  page.clear();
});

describe('the question for who was never asked', () => {
  it('is asked once, in one sheet, and a yes turns reports on', () => {
    settings.askReports(true);
    expect(app.sheet).toBe('reports');
    app.ACT.reports('yes', {} as never, {} as never);
    expect([app.sheet, app.S.prefs.crash]).toEqual([null, true]);
    expect(seen).toHaveBeenLastCalledWith(true);
    settings.askReports(true);
    expect(app.sheet).toBeNull();
  });
  it('takes a no, and a sheet that is only closed, as a no for good', () => {
    for (const no of [() => app.ACT.reports('no', {} as never, {} as never), () => app.closeSheet()]) {
      app.setState(person());
      settings.askReports(true);
      no();
      expect([app.sheet, app.S.prefs.crash]).toEqual([null, false]);
      expect(seen).toHaveBeenLastCalledWith(false);
      settings.askReports(true);
      expect(app.sheet).toBeNull();
    }
  });
  it('is not asked of who has answered, on the welcome, on another screen, or over an open sheet', () => {
    for (const crash of [true, false]) {
      app.setState(person({ crash }));
      settings.askReports(true);
      expect(app.sheet).toBeNull();
    }
    app.setState(defaultState());
    settings.askReports(true);
    expect(app.sheet).toBeNull();
    app.setState(person());
    at('#progress');
    settings.askReports(true);
    expect(app.sheet).toBeNull();
    at('#today');
    app.openSheet('water');
    settings.askReports(true);
    expect(app.sheet).toBe('water');
  });
  it('is not asked while a workout is open, nor in a copy of the app that cannot send', () => {
    app.S.active = 'w1';
    settings.askReports(true);
    expect(app.sheet).toBeNull();
    app.S.active = null;
    settings.askReports(false);
    settings.askReports(); // these tests are such a copy
    expect(app.sheet).toBeNull();
  });
  it('comes with the first screen and not a moment later, when a finger may be on its way to something else', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/route\(\);\s*\} finally \{[\s\S]{0,460}\}\s*askReports\(\);/);
  });
  it('waits for another start when a tapped reminder takes the screen, and goes when another window has the answer', () => {
    settings.askReports(true);
    settings.reportsLater();
    app.go('train');
    expect([app.sheet, app.S.prefs.crash]).toEqual([null, undefined]);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/onReminder: \(k\) => \{\s*reportsLater\(\);/);
    at('#today');
    settings.askReports(true);
    app.setState(person({ crash: true }));
    app.adopted.forEach((f) => f(person()));
    expect([app.sheet, app.S.prefs.crash]).toEqual([null, true]);
  });
});

describe('the switch in Settings', () => {
  it('says the same as on the welcome', () => {
    at('#settings?app');
    const row = (h: string, k: string) => new RegExp(`data-act="${k}"[\\s\\S]*?</button>`).exec(h)![0].replace(/<[^>]+>/g, '').replace(/^[^>]*>/, '');
    expect(row(welcome.vWelcome(), 'wcrash')).toBe(row(settings.vSettings(), 'crashtoggle'));
  });
  it('shows off until there is a yes, and changes it at once', () => {
    const on = () => {
      at('#settings?app');
      return /data-act="crashtoggle"[^>]*aria-pressed="(\w+)"/.exec(settings.vSettings())![1];
    };
    expect(on()).toBe('false');
    app.ACT.crashtoggle('', {} as never, {} as never);
    expect([app.S.prefs.crash, on()]).toEqual([true, 'true']);
    expect(seen).toHaveBeenLastCalledWith(true);
    app.ACT.crashtoggle('', {} as never, {} as never);
    expect([app.S.prefs.crash, on()]).toEqual([false, 'false']);
    expect(seen).toHaveBeenLastCalledWith(false);
  });
});

describe('an answer belongs to the phone it was given on', () => {
  it('does not travel to another phone with the account', () => {
    const rec = [...toRecords(person({ crash: true })).values()].find((r) => r.id === 'prefs')!;
    expect(rec.data).not.toHaveProperty('value.crash');
    for (const mine of [undefined, false, true]) {
      const s = person(mine === undefined ? {} : { crash: mine });
      applyRecord(s, 'profile', 'prefs', { value: { ...defaultState().prefs, crash: !mine } });
      expect(s.prefs.crash).toBe(mine);
    }
  });
  it('is read from a save only when it is a plain yes or no', () => {
    for (const crash of ['yes', 1, null, {}]) expect(migrate({ ...person(), prefs: { ...person().prefs, crash } } as never).prefs.crash).toBeUndefined();
  });
});

describe('the screen an error came up on', () => {
  const names = vi.spyOn(crash, 'noteScreen');
  const last = () => names.mock.lastCall![0];
  it('is the tab with its part and the sheet over it, by their names in the code', () => {
    at('#train');
    expect(last()).toBe('train day');
    openProgress('food');
    at('#progress');
    expect(last()).toBe('progress food');
    at('#settings?habits');
    expect(last()).toBe('settings habits');
    at('#today');
    app.openSheet('water');
    expect(last()).toBe('today > water');
    app.closeSheet();
    expect(last()).toBe('today');
  });
  it('never holds what somebody puts into the address', () => {
    at('#settings?Paneer');
    expect(last()).toBe('settings');
  });
  it('says what a sheet with steps is at: a search, the scanner, the AI', () => {
    app.ACT.logslot('b', { dataset: {} } as never, {} as never);
    expect(last()).toBe('today > food search');
    app.ACT.fmode('quick', { dataset: {} } as never, {} as never);
    expect(last()).toBe('today > food quick');
  });
  // A fault in the numbers broke Settings and the name of its part alike, and the report named the screen before it.
  it('is at least the tab when its part cannot be told', () => {
    at('#settings?habits');
    const was = app.partOf.settings;
    app.partOf.settings = () => { throw new Error('no'); }; // prettier-ignore
    at('#today');
    at('#settings?app');
    expect(last()).toBe('settings');
    app.partOf.settings = was;
  });
  it('is noted before it is drawn, or a screen that cannot be drawn is blamed on the one before', () => {
    const src = readFileSync('src/app.ts', 'utf8');
    for (const f of ['render', 'renderSheet']) expect(src.slice(src.indexOf(`export function ${f}(`)).search(/\btell\(\);/), f).toBeLessThan(src.slice(src.indexOf(`export function ${f}(`)).search(/try \{/));
  });
  it('has every screen, part and sheet of the app on the list', () => {
    const src = readdirSync('src', { recursive: true }).map((f) => `src/${String(f)}`).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(f, 'utf8')); // prettier-ignore
    const sheets = src.flatMap((t) => [...t.matchAll(/\bsheetView\('([^']+)'/g)].map((m) => m[1]));
    expect(sheets.length).toBeGreaterThan(30);
    expect([...sheets, ...app.TABS, 'explore', 'saved', 'over', 'body', 'food', 'activity', 'profile', 'targets', 'goals', 'habits', 'app', 'data', 'about', 'search', 'detail', 'custom', 'quick', 'scan', 'describe', 'photo', 'thinking', 'review', 'error'].filter((k) => !SCREENS.has(k))).toEqual([]);
  });
});
