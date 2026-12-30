import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, FORMS, S, setState } from '../src/app';
import { defaultState, migrate } from '../src/state';
import { crashWanted } from '../src/crash';
import { CAL_C } from '../src/views/todaybits';

// Welcome (audit C8): sex that must be chosen, step names in the header, and error reports asked once instead of being on by default. Since
// 31 December 2026 the target is the last step of its own, after all that it is made of (docs/rules/design.md).
let m: typeof import('../src/views/settings');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => ({ innerHTML: '', classList: { add() {}, remove() {}, toggle() {} }, style: { setProperty() {}, getPropertyValue: () => '' } }), querySelectorAll: () => [], body: { dataset: {} } });
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout: () => 0, scrollTo: () => {} });
  m = await import('../src/views/settings');
});
beforeEach(() => setState(defaultState()));

const step = (html: string, n: number) => html.slice(html.indexOf(`class="ws s${n}"`), html.indexOf(`class="ws s${n + 1}"`) > 0 ? html.indexOf(`class="ws s${n + 1}"`) : undefined);
const pressedSex = (h: string) => [...h.matchAll(/data-act="psex" data-k="([^"]*)" aria-pressed="(true|false)"/g)].filter((x) => x[2] === 'true').map((x) => x[1]);

describe('welcome step 1', () => {
  it('opens with the dal, roti and chai of its title, hidden from screen readers', () => {
    const s1 = step(m.vWelcome(), 0);
    expect(s1).toContain('<div class="wstage" aria-hidden="true">');
    expect([...s1.matchAll(/welcome\/([a-z]+)\.webp/g)].map((m) => m[1]).sort()).toEqual(['chai', 'dal', 'roti']);
    // What this app is for, in food its users eat. It was "Food, training and weight in one place." and a row of three
    // ticks, which could stand on any app.
    expect(s1).toContain('See the calories in your dal, roti and chai.</h2>');
    expect(s1).toContain('Write down what you eat and train. It’s free, and once you’re in it works without internet.');
    expect(s1).not.toContain('<li>');
    // Google is the only way in (owner, 28 December 2026: "there should be only one option to sign in").
    expect([...s1.matchAll(/data-act="([^"]+)"/g)].map((x) => x[1]).filter((a) => a !== 'onemore')).toEqual(['signin']);
    expect(m.vWelcome()).toContain('data-step="0"');
  });
  it('has nothing chosen for sex', () => {
    expect(pressedSex(m.vWelcome())).toEqual([]);
  });
  it('will not continue until sex is chosen, then does', () => {
    m.vWelcome();
    ACT.wstep!('1', { closest: () => ({ dataset: {}, querySelectorAll: () => [], querySelector: () => null }) } as never, new Event('click'));
    const f = { dataset: { step: '1' }, querySelectorAll: () => [] as never[], querySelector: () => null };
    const el = { closest: () => f };
    expect(m.sexMissing()).toBe('Choose male or female');
    vi.stubGlobal('FormData', class { get = () => ''; });
    ACT.wstep!('2', el as never, new Event('click'));
    expect(f.dataset.step).toBe('1');
    const attrs: string[] = [];
    const btn = { dataset: { k: 'f' }, setAttribute: (_n: string, v: string) => attrs.push(v), closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } };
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

describe('going from step to step', () => {
  /** The welcome form as the page holds it, on a step. */
  const form = (at: number) => {
    m.vWelcome();
    ACT.wstep!('1', { closest: () => ({ dataset: {}, querySelectorAll: () => [], querySelector: () => null }) } as never, new Event('click'));
    const f = { dataset: { form: 'welcome', step: '1' } as Record<string, string>, querySelectorAll: () => [] as never[], querySelector: () => null };
    vi.stubGlobal('document', { ...document, querySelector: (q: string) => (q.includes('data-form') ? f : q === '#toastbox' ? { innerHTML: '' } : null) });
    ACT.psex!('m', { setAttribute() {}, closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } } as never, new Event('click'));
    const data: Record<string, string> = { age: '30', height: '175', start: '90', goal: '80', activity: '1.55', pace: '0.5' };
    vi.stubGlobal('FormData', class { get = (k: string) => data[k] ?? null; });
    for (let n = 2; n <= at; n++) ACT.wstep!(String(n), { closest: () => f } as never, new Event('click'));
    expect(f.dataset.step).toBe(String(at));
    return f;
  };
  // Found on 22 December 2026: Go on the keyboard complained about a goal weight that is only asked on the next step.
  it('Go on the keyboard means Continue', () => {
    const f = form(1);
    FORMS.welcome!(f as never);
    expect(f.dataset.step).toBe('2');
    FORMS.welcome!(f as never);
    expect(f.dataset.step).toBe('3');
    expect(m.welcomeStep()).toBe(3);
    FORMS.welcome!(f as never); // nothing is chosen of how somebody eats and moves: it asks for that and stays
    expect(f.dataset.step).toBe('3');
    expect(S.profile).toBeNull();
  });
  it('shows the target only once it is known how somebody eats and moves: with workouts there is more protein in it', () => {
    const f = form(3);
    const el = { setAttribute() {}, closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } } as never;
    vi.stubGlobal('document', { ...document, getElementById: () => null });
    ACT.pdiet!('veg', el, new Event('click'));
    FORMS.welcome!(f as never);
    expect(f.dataset.step).toBe('3');
    ACT.pmove!('gym', el, new Event('click'));
    FORMS.welcome!(f as never);
    expect(f.dataset.step).toBe('4');
    expect(S.profile).toBeNull(); // only Start saves it
  });
  it('says under the goal how much there is to lose, and how long that takes at the pace the calories give', () => {
    const fields: Record<string, string> = { age: '30', height: '175', start: '90', goal: '80', activity: '', pace: '0.5' };
    vi.stubGlobal('FormData', class { get = (k: string) => fields[k] ?? null; });
    ACT.psex!('m', { setAttribute() {}, closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } } as never, new Event('click'));
    const f = { dataset: { form: 'welcome' }, querySelector: () => null } as never;
    expect(m.loseWords(f)).toBe('10&nbsp;kg to lose');
    fields.activity = '1.55';
    expect(m.loseWords(f)).toBe('10&nbsp;kg to lose, about 20&nbsp;weeks');
    fields.goal = '';
    expect(m.loseWords(f)).toBe('');
    fields.goal = '95';
    expect(m.loseWords(f)).toBe('');
  });
  it('does not go on, and shows no target, until the normal week is chosen', () => {
    const f = form(2);
    const box = { innerHTML: '' },
      said = { innerHTML: '' },
      fields: Record<string, string> = { age: '30', height: '175', start: '90', goal: '80', activity: '', pace: '0.5' };
    vi.stubGlobal('document', { ...document, querySelector: (q: string) => (q === '#tprev' ? box : q === '#toastbox' ? said : null) });
    vi.stubGlobal('FormData', class { get = (k: string) => fields[k] ?? null; });
    ACT.wstep!('3', { closest: () => f } as never, new Event('click'));
    expect(f.dataset.step).toBe('2');
    expect(m.welcomePreview(m.readProfile(f as never, true))).toContain('Choose your normal week to see your daily target');
    fields.goal = '';
    expect(m.readProfile(f as never, true)).toBe('Enter a goal weight and choose your normal week to see your daily target');
    fields.activity = '1.2';
    expect(m.readProfile(f as never, true)).toBe('Enter a goal weight to see your daily target');
    fields.goal = '80';
    ACT.wstep!('3', { closest: () => f } as never, new Event('click'));
    expect(f.dataset.step).toBe('3');
  });
  it('the phone\'s back button goes back one step, and leaves from the first', () => {
    const f = form(3);
    expect(m.welcomeStep()).toBe(3);
    m.welcomeBack();
    expect([f.dataset.step, m.welcomeStep()]).toEqual(['2', 2]);
    m.welcomeBack();
    m.welcomeBack();
    expect([f.dataset.step, m.welcomeStep()]).toEqual(['1', 1]); // before the questions is only the way in, which is done
    expect(m.canGoBack()).toBe(false);
  });
});

describe('welcome header', () => {
  it('names the step in the title and counts it in the small line', () => {
    m.vWelcome();
    // The first screen of a new phone says whose app it is.
    expect(m.welcomeHead(0)).toEqual({ title: 'Cals and Reps', sub: 'Food, workouts and weight' });
    expect(m.welcomeHead(1)).toEqual({ title: 'About you', sub: 'Step 1 of 4' });
    expect(m.welcomeHead(2)).toEqual({ title: 'Your goal', sub: 'Step 2 of 4' });
    expect(m.welcomeHead(3)).toEqual({ title: 'How you eat and move', sub: 'Step 3 of 4' });
    expect(m.welcomeHead(4)).toEqual({ title: 'Your daily target', sub: 'Step 4 of 4' });
  });
});

describe('welcome step 3', () => {
  it('does not ask for gym days before anyone has said that they go to a gym', () => {
    expect(step(m.vWelcome(), 3)).toMatch(/<div class="card" id="wdays"[^>]* hidden>/);
  });
  it('asks for the right days as the way of moving is chosen', () => {
    // On 22 December 2026 the heading had lost the class the code looked for, and choosing Home workouts said
    // "Something went wrong".
    const s3 = step(m.vWelcome(), 3),
      box = s3.slice(s3.indexOf('id="wdays"')),
      heading = { textContent: box.match(/<h2>([^<]+)<\/h2>/)![1] };
    const days = { hidden: false, querySelector: (q: string) => (q === 'h2' ? heading : null) };
    vi.stubGlobal('document', { ...document, getElementById: (id: string) => (id === 'wdays' ? days : null) });
    const el = { parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } } as never;
    const after = (k: string) => (ACT.pmove!(k, el, new Event('click')), [heading.textContent, days.hidden]);
    expect(after('home')).toEqual(['Workout days', false]);
    expect(after('gym')).toEqual(['Gym days', false]);
    expect(after('walk')[1]).toBe(true);
  });
  it('is opened without a ring on its first button, which looked like a choice already made', () => {
    const asked: string[] = [];
    const f = { dataset: { form: 'welcome', step: '2' } as Record<string, string>, querySelectorAll: () => [] as never[], querySelector: (q: string) => (asked.push(q), null) };
    m.vWelcome();
    m.wizardStep(f as never, 3);
    expect(asked.pop()).toBe('.ws.s3');
    m.wizardStep(f as never, 2); // nor in its number, where the keyboard came up over the ruler that sets it
    expect(asked.pop()).toBe('.ws.s2');
    expect(m.vWelcome().match(/<div class="ws s\d" role="group" aria-label="[^"]+" tabindex="-1">/g)).toHaveLength(5);
  });
});

describe('the last step and error reports', () => {
  it('has every switch on the same side, as in Settings', () => {
    const s4 = step(m.vWelcome(), 4);
    expect(s4.match(/<button class="switch srow"/g)).toHaveLength(1);
    expect(s4.match(/class="switch[" ]/g)).toHaveLength(1);
  });
  it('has a Send error reports switch that starts off', () => {
    const s3 = step(m.vWelcome(), 4);
    expect(s3).toContain('data-act="wcrash"');
    expect(s3).toContain('Send error reports');
    expect(s3).toContain('What broke and which screens were open, never your food, weight or name');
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
  it('nothing is sent before the welcome is done, nor from an old save that was never asked', () => {
    expect(crashWanted(defaultState())).toBe(false);
    const old = migrate({ profile: { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' }, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' }, days: {}, weights: {}, targets: {} });
    expect(old.prefs.crash).toBeUndefined();
    expect(crashWanted(old)).toBe(false);
    old.prefs.crash = true;
    expect(crashWanted(old)).toBe(true);
  });
});

describe('the target at the end', () => {
  it('shows the target as a calorie card with a ring and protein, carbs and fat blocks', () => {
    const html = m.welcomeReveal({ sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5 });
    expect(html).toContain('class="cring"');
    expect(html).toContain('kcal a day');
    // The ring shows where the day's calories come from, in the colours of the numbers under it.
    for (const c of ['pro', 'carb', 'fat']) expect(html).toContain(`<circle class="m ${c}"`);
    for (const l of ['protein', 'carbs', 'fat']) expect(html).toContain(`>${l}</small>`);
  });
});

describe('the ring of the target', () => {
  it('gives protein, carbs and fat the share of the calories each one brings', () => {
    const arcs = m.macroArcs({ protein: 100, carbs: 200, fat: 50 }); // 400, 800 and 450 kcal
    const len = arcs.map((a) => a.len),
      all = len.reduce((a, b) => a + b, 0);
    expect(all).toBeCloseTo(CAL_C - 3 * 3, 1); // three small gaps
    expect(len[0] / all).toBeCloseTo(400 / 1650, 2);
    expect(len[1] / all).toBeCloseTo(800 / 1650, 2);
    expect(arcs[0].turn).toBe(0);
    expect(arcs[1].turn).toBeCloseTo(((len[0] + 3) / CAL_C) * 360, 1);
  });
  it('draws nothing out of nothing', () => {
    expect(m.macroArcs({ protein: 0, carbs: 0, fat: 0 })).toEqual([]);
  });
});

describe('welcome look', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('keeps "252 g" on one line in the three narrow columns: the calories are the big number, these are smaller', () => {
    // 28 px in a third of a 320 px screen put the g on a line of its own at large text.
    expect(css).toMatch(/\n\.wmac \.stb b\{font-size:calc\(var\(--fs-head\) \/ var\(--ts,1\)\)[;}]/);
  });
  it('shows the dal, roti and chai of its title, as wide as the phone allows and no taller than leaves room for the button', () => {
    expect(css).toMatch(/\n\.wstage\{position:relative;width:min\(100%,400px,54vh\)/);
    expect(css).toMatch(/@media \(max-height:720px\)\{\.wstage\{width:min\(100%,400px,39vh\)\}/);
  });
});
