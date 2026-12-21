import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState } from '../src/app';
import { defaultState, migrate } from '../src/state';
import { crashWanted } from '../src/crash';

// Welcome (audit C8): a drawing on step 1, sex that must be chosen, step names in the header, the target as a
// small calorie card on step 2, and crash reports asked once on step 3 instead of being on by default.
let m: typeof import('../src/views/settings');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => ({ innerHTML: '', classList: { add() {}, remove() {} } }), querySelectorAll: () => [] });
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout: () => 0, scrollTo: () => {} });
  m = await import('../src/views/settings');
});
beforeEach(() => setState(defaultState()));

const step = (html: string, n: number) => html.slice(html.indexOf(`class="ws s${n}"`), html.indexOf(`class="ws s${n + 1}"`) > 0 ? html.indexOf(`class="ws s${n + 1}"`) : undefined);
const pressedSex = (h: string) => [...h.matchAll(/data-act="psex" data-k="([^"]*)" aria-pressed="(true|false)"/g)].filter((x) => x[2] === 'true').map((x) => x[1]);

describe('welcome step 1', () => {
  it('opens with the plate and dumbbell drawing, hidden from screen readers, and three ticked points', () => {
    const s1 = step(m.vWelcome(), 1);
    expect(s1).toContain('class="art wart"');
    expect(s1).toMatch(/<svg class="art wart"[^>]*aria-hidden="true"/);
    for (const t of ['Free', 'Stays on your phone', 'Works offline']) expect(s1).toContain(t);
    expect(s1).toContain('Food, training and weight in one place.');
  });
  it('has nothing chosen for sex', () => {
    expect(pressedSex(m.vWelcome())).toEqual([]);
  });
  it('will not continue until sex is chosen, then does', () => {
    m.vWelcome();
    const f = { dataset: { step: '1' }, querySelectorAll: () => [] as never[], querySelector: () => null };
    const el = { closest: () => f };
    expect(m.sexMissing()).toBe('Choose male or female');
    ACT.wstep!('2', el as never, new Event('click'));
    expect(f.dataset.step).toBe('1');
    const attrs: string[] = [];
    const btn = { dataset: { k: 'f' }, setAttribute: (_n: string, v: string) => attrs.push(v), closest: () => null, parentElement: { querySelectorAll: () => [] as never[] } };
    ACT.psex!('f', btn as never, new Event('click'));
    expect(m.sexMissing()).toBeNull();
  });
  it('Settings still shows the saved sex', () => {
    const s = defaultState();
    s.profile = { sex: 'f', age: 30, heightCm: 165, startKg: 80, goalKg: 70, activity: 1.55, pace: 0.5, diet: 'veg' };
    setState(s);
    expect(pressedSex(m.profileFormHtml(s.profile))).toEqual(['f']);
  });
});

describe('welcome header', () => {
  it('names the step in the title and counts it in the small line', () => {
    m.vWelcome();
    expect(m.welcomeHead(1)).toEqual({ title: 'About you', sub: 'Step 1 of 3' });
    expect(m.welcomeHead(2)).toEqual({ title: 'Your goal', sub: 'Step 2 of 3' });
    expect(m.welcomeHead(3)).toEqual({ title: 'How you eat and train', sub: 'Step 3 of 3' });
  });
});

describe('welcome step 3 and crash reports', () => {
  it('has a Send crash reports switch that starts off', () => {
    const s3 = step(m.vWelcome(), 3);
    expect(s3).toContain('data-act="wcrash"');
    expect(s3).toContain('Send crash reports');
    expect(s3).toContain('Only the error, never your log or weight');
    expect(s3).toMatch(/data-act="wcrash"[^>]*aria-pressed="false"/);
  });
  it('turning it on and saving stores true, leaving it off stores false', () => {
    const p = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5 };
    m.applyWelcome(p, 'veg', false);
    expect(S.prefs.crash).toBe(false);
    setState(defaultState());
    m.applyWelcome(p, 'veg', true);
    expect(S.prefs.crash).toBe(true);
    expect(S.profile?.diet).toBe('veg');
  });
  it('the switch flips the choice', () => {
    m.vWelcome();
    const el = { setAttribute: vi.fn() };
    ACT.wcrash!('', el as never, new Event('click'));
    expect(el.setAttribute).toHaveBeenCalledWith('aria-pressed', 'true');
  });
  it('a new install that has not finished welcome sends no reports, an old save without the pref still does', () => {
    expect(crashWanted(defaultState())).toBe(false);
    const old = migrate({ profile: { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' }, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' }, days: {}, weights: {}, targets: {} });
    expect(old.prefs.crash).toBeUndefined();
    expect(crashWanted(old)).toBe(true);
    old.prefs.crash = false;
    expect(crashWanted(old)).toBe(false);
  });
});

describe('welcome step 2 reveal', () => {
  it('shows the target as a calorie card with a ring and protein, carbs and fat blocks', () => {
    const html = m.welcomeReveal({ sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5 });
    expect(html).toContain('class="cring"');
    expect(html).toContain('kcal a day');
    for (const l of ['protein', 'carbs', 'fat']) expect(html).toContain(`>${l}</small>`);
  });
});

describe('welcome look', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('draws the picture 140 px tall', () => {
    expect(css).toMatch(/\.wart\{[^}]*height:140px/);
  });
});
