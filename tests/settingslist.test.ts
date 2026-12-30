import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

vi.mock('../src/config', async (orig) => ({ ...(await orig<Record<string, unknown>>()), GOOGLE_WEB_CLIENT_ID: 'web-client' }));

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
const lines = () => Object.fromEntries([...settings.vSettings().replace(/<wbr>/g, '').matchAll(/<a class="setrow" href="#settings\?(\w+)"><svg class="setic"[\s\S]*?<\/svg><span><b>([^<]+)<\/b><small>([^<]*)</g)].map((m) => [m[1], `${m[2]}: ${read(m[3])}`]));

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
    expect(lines().about).toMatch(/^About: Version [\d.]+, feedback, privacy, credits$/);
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
      habits: ['data-act="pdiet"', 'data-act="pmove"', 'aria-label="Days you train"'],
      app: ['data-act="crashtoggle"', '<h2>Reminders</h2>'],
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

// The account is a line like every other. As a card it stood over the targets, signed in with three buttons (26 December 2026).
describe('Back up and sync', () => {
  const hook = async () => import('../src/sync/hook'),
    kept = globalThis.localStorage;
  afterEach(async () => {
    (await hook()).setSync(null);
    vi.stubGlobal('localStorage', kept);
  });
  it('is a line that opens what an account is for, and has no page while nobody is signed in', () => {
    const list = settings.vSettings();
    expect(list).toMatch(/<button type="button" class="setrow" data-act="signin"><svg class="setic"[\s\S]*?<\/svg><span><b>Back up and sync<\/b><small>Sign in with Google to keep a copy of your data<\/small>/);
    at('#settings?account');
    expect(settings.vSettings()).toBe(list);
  });
  it('says whose account it is, and leads to how sync is going and the ways out', async () => {
    const { setSync, setSyncStatus } = await hook();
    setSync({ changed: () => {}, now: async () => {} }, 'person@example.com');
    expect(lines().account).toBe('Back up and sync: person@example.com');
    expect(settings.vSettings()).not.toMatch(/data-act="(signin|signout|delacct)"/);
    at('#settings?account');
    expect(settings.vSettings()).toContain('person@<wbr>example.<wbr>com');
    const h = settings.vSettings().replace(/<wbr>/g, '');
    expect(settings.settingsHead().title).toBe('Back up and sync');
    for (const w of ['person@example.com', 'id="syncst"', 'data-act="syncnow"', 'data-act="signout"', 'within 7 days']) expect(h, w).toContain(w);
    // Deleting stands under everything else, in a row of its own, as everywhere.
    expect(h).toMatch(/data-act="signout">Sign out<\/button><\/div><\/div>\s*<div class="row del"><button class="ghost danger" data-act="delacct">Delete account</);
    at('#settings');
    setSyncStatus({ state: 'full' });
    expect(lines().account).toBe('Back up and sync: Your account is full');
  });
  it('is there from the first second after a start, before the code for the account is loaded', () => {
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'calsandreps-auth' ? JSON.stringify({ user: { id: 'u1', email: 'person@example.com' } }) : null), setItem: () => {}, removeItem: () => {} });
    expect(lines()).toMatchObject({ account: 'Back up and sync: person@example.com', data: 'Your data: On this phone and in your account' });
    at('#settings?account');
    expect(settings.vSettings()).toContain('<small id="syncst">Starting</small>');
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
    expect(main).toContain("inside: tab === 'settings' ? !!inner() : tab === 'train' ? trainInside() : mealsInside()");
    expect(main).toContain("goInside: () => (tab === 'settings' ? go('settings') : tab === 'train' ? trainBack() : void mealsBack())");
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
