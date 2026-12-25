import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// Settings as a short list (the owner, 25 December 2026, idea 1): it was one page almost six screens long, with three save
// buttons. Each topic is a line that says what it is set to and opens a page of its own; everything that was there still is.
const page = standIn();
const app = await import('../src/app');
const settings = await import('../src/views/settings');
const { backAction } = await import('../src/native');
const WHERE = ['profile', 'targets', 'goals', 'habits', 'app', 'data', 'about'];

const nav = globalThis.navigator;
const at = (hash: string) => {
  vi.stubGlobal('location', { hash });
  app.route();
};
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();
const lines = () => Object.fromEntries([...settings.vSettings().matchAll(/<a class="setrow" href="#settings\?(\w+)"><span><b>([^<]+)<\/b><small>([^<]*)</g)].map((m) => [m[1], `${m[2]}: ${read(m[3])}`]));

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 };
  s.prefs.waterGoal = 2500;
  s.prefs.stepGoal = 10000;
  s.prefs.gymDays = [0, 1, 3, 4];
  app.setState(s);
  at('#train');
  at('#settings');
  page.clear();
});

describe('the list', () => {
  it('has the targets in use on top and a line for each topic that says what it is set to', () => {
    const h = settings.vSettings();
    expect(read(h.slice(0, h.indexOf('setlist')))).toContain('Your targets now 2,240 calories a day 156 g protein 264 g carbs 62 g fat');
    expect(lines().about).toMatch(/^About: Version [\d.]+, privacy, credits$/);
    expect(lines()).toMatchObject({
      profile: 'Profile and targets: 29 years, 175 cm, goal 78 kg',
      targets: 'Your own targets: Not in use',
      goals: 'Daily goals: 2.5 L of water, 10,000 steps',
      habits: 'Meals and training: Veg, gym, 4 days a week',
      app: 'App and reminders: Error reports off',
      data: 'Your data: On this phone. Back up, restore, import',
    });
    expect(h).not.toMatch(/<form|<input|savebtn/);
  });
  it('follows what is changed', () => {
    app.S.targets.custom = true;
    app.S.prefs.move = 'walk';
    app.S.prefs.heightUnit = 'ftin';
    app.S.profile!.diet = 'nonveg';
    expect(lines()).toMatchObject({ targets: 'Your own targets: In use', habits: 'Meals and training: Non-veg, walking', profile: 'Profile and targets: 29 years, 5 ft 8.9 in, goal 78 kg' });
  });
  it('says of the app what is on, and how many reminders there are on a phone', async () => {
    vi.stubGlobal('navigator', { vibrate: () => true });
    app.S.prefs.haptics = false;
    app.S.prefs.crash = true;
    expect(lines().app).toBe('App and reminders: Vibration off, error reports on');
    app.S.prefs.crash = false;
    app.S.prefs.haptics = true;
    expect(lines().app).toBe('App and reminders: Vibration on, error reports off');
    const { appLine } = settings;
    app.S.prefs.remind = {};
    expect(appLine(true)).toBe('No reminders, vibration on');
    app.S.prefs.remind = { weigh: '07:00', gym: '18:00' };
    expect(appLine(true)).toBe('2 reminders, vibration on');
    // Someone who walks has no workout reminder on this page, so it is not counted either.
    app.S.prefs.move = 'walk';
    expect(appLine(true)).toBe('1 reminder, vibration on');
    vi.stubGlobal('navigator', nav);
  });
  it('tells a browser on an iPhone that what is there can go, and names nothing twice', () => {
    vi.stubGlobal('navigator', { standalone: false, maxTouchPoints: 5 });
    expect(lines().data).toBe('Your data: In this browser only. How to keep it safe');
    expect(lines().app).toBe('App: Error reports off');
    vi.stubGlobal('location', { hash: '#settings?app' });
    app.route();
    expect(settings.vSettings()).not.toContain('<h2>App</h2>');
    vi.stubGlobal('navigator', { standalone: true, maxTouchPoints: 5 });
    at('#settings');
    expect(lines().data).toBe('Your data: On this phone. Back up, restore, import');
    vi.stubGlobal('navigator', nav);
  });
  it('keeps each button of Your data and the line about it together', () => {
    at('#settings?data');
    const h = settings.vSettings();
    expect(h).toMatch(/data-act="exportcsv">Export food log<\/button><p class="note">/);
    expect(h).toMatch(/data-k="importcsv">Import from another app<\/button><p class="note">/);
  });
  it('leads to every setting there was before', () => {
    const has: Record<string, string[]> = {
      profile: ['data-act="psex"', 'name="age"', 'name="start"', 'name="height"', 'data-act="hunit"', 'name="goal"', 'data-act="pactivity"', 'data-act="ppace"', 'id="tprev"', 'Save profile'],
      targets: ['name="kcal"', 'name="protein"', 'name="carbs"', 'name="fat"', 'name="fibre"', 'Save targets'],
      goals: ['name="water"', 'name="steps"', 'Save goals'],
      habits: ['data-act="pdiet"', 'data-act="pmove"', 'id="currency"', 'aria-label="Days you train"'],
      app: ['data-act="crashtoggle"', 'data-act="remind" data-k="weigh"'],
      data: ['data-act="export"', 'Restore backup', 'data-act="exportcsv"', 'id="importcsv"', 'data-act="wipe"'],
      about: ['data-act="pro"', 'href="privacy.html"', 'href="licences.html"', '<dl class="credits">'],
    };
    expect(Object.keys(has)).toEqual(WHERE);
    for (const [k, all] of Object.entries(has)) {
      at(`#settings?${k}`);
      const h = settings.vSettings();
      for (const x of all) expect(h, `${k}: ${x}`).toContain(x);
      expect(h).not.toContain('setrow');
    }
    // An address nobody knows shows the list.
    at('#settings?nonsense');
    expect(settings.vSettings()).toContain('setrow');
  });
});

describe('the way back', () => {
  it('goes from a part to the list, and from the list to the screen Settings was opened from', () => {
    at('#settings?data');
    expect(settings.settingsHead().title).toBe('Your data');
    expect(settings.settingsHead().extra).toContain('href="#settings"');
    expect(read(settings.settingsHead().extra!)).toBe('Back to Settings');
    at('#settings');
    expect(settings.settingsHead().title).toBe('Settings');
    expect(read(settings.settingsHead().extra!)).toBe('Back to Train');
    expect(app.beforeSettings()).toBe('train');
  });
  it('is the same with the phone’s own button', () => {
    expect(backAction({ sheetOpen: false, tab: 'settings', from: 'train', inside: true })).toBe('inside');
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toContain("inside: tab === 'settings' ? !!inner() : mealsInside()");
    expect(main).toContain("goInside: () => (tab === 'settings' ? go('settings') : void mealsBack())");
  });
  it('stays in the part when the browser’s Back only closes a sheet', () => {
    const put = vi.fn();
    vi.stubGlobal('history', { state: null, replaceState: put });
    at('#settings?about');
    app.openSheet('signout');
    vi.stubGlobal('location', { hash: '#settings' });
    app.hashMoved();
    expect(app.sheet).toBeNull();
    expect(app.inner()).toBe('about');
    expect(put).toHaveBeenCalledWith(null, '', '#settings?about');
  });
});

describe('what is typed and not saved', () => {
  it('is kept when another part, or another screen, is opened, and its line says so', () => {
    const form = { dataset: { form: 'targets', typed: '' } },
      view = page.doc.querySelector('#view')!;
    view.querySelector = ((q: string) => (view.innerHTML.includes(q.match(/data-form="\w+"/)?.[0] ?? 'nothing') ? view : null)) as never;
    page.doc.querySelectorAll = ((q: string) => (q === '#view form[data-typed]' ? [form] : [])) as never;
    at('#settings?targets');
    at('#settings');
    page.doc.querySelectorAll = () => [];
    expect(lines().targets).toBe('Your own targets: Changed, not saved yet');
    expect(lines().goals).toBe('Daily goals: 2.5 L of water, 10,000 steps');
    at('#today');
    at('#settings');
    expect(lines().targets).toBe('Your own targets: Changed, not saved yet');
    // A restored backup or an emptied phone has nothing half done.
    app.replaced.forEach((f) => f());
    expect(lines().targets).toBe('Your own targets: Not in use');
  });
});
