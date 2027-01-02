import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, FORMS, S, partOf, setState } from '../src/app';
import { crashWanted } from '../src/crash';
import type { Profile } from '../src/nutrients';
import { defaultState, migrate } from '../src/state';
import { welcomeForm } from './welcomeform';
import { scaleOf } from '../src/views/welcomebits';

// The welcome (Molten Sun, 31 December 2026): a start page with Google, eight questions with one thing on each, and the daily target. It is one form that
// is drawn once. Nothing that is a choice is chosen beforehand, and error reports are asked once, at the end, instead of being on by default.
let m: typeof import('../src/views/welcome'), settings: typeof import('../src/views/settings');
let ROOMS: readonly string[] = [];
let form: unknown = null,
  toast = { innerHTML: '' };
beforeAll(async () => {
  vi.stubGlobal('document', {
    addEventListener: () => {}, querySelector: (q: string) => (q.includes('form[data-form') ? form : q === '#toastbox' ? toast : null), querySelectorAll: () => [], getElementById: () => null, body: { dataset: {} },
    documentElement: { dataset: {} },
  }); // prettier-ignore
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout: () => 0, scrollTo: () => {} });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' }));
  settings = await import('../src/views/settings');
  m = await import('../src/views/welcome');
  ({ ROOMS } = await import('../src/look'));
});
beforeEach(() => {
  setState(defaultState());
  form = null;
  toast = { innerHTML: '' };
});

const step = (html: string, n: number) => html.slice(html.indexOf(`class="ws s${n}`), n < 9 ? html.indexOf(`class="ws s${n + 1}`) : undefined);
const pressed = (h: string, act: string) => [...h.matchAll(new RegExp(`data-act="${act}" data-k="([^"]*)" aria-pressed="(true|false)"`, 'g'))].filter((x) => x[2] === 'true').map((x) => x[1]);
const go = (n: number) => ACT.wstep!(String(n), {} as never, new Event('click'));
const said = () => toast.innerHTML.replace(/<[^>]+>/g, '');
/** The welcome as the page holds it, at one of its questions, with an answer for all before it. */
function at(n: number) {
  const w = welcomeForm(m.vWelcome(), m.answered);
  form = w.form;
  go(1);
  const tap = (a: string, k: string) => ACT[a]!(k, w.el, new Event('click'));
  const answers: Record<number, () => void> = { 1: () => tap('psex', 'm'), 6: () => w.type('activity', '1.55'), 7: () => tap('pdiet', 'veg'), 8: () => tap('pmove', 'gym') };
  for (let i = 1; i < n; i++) {
    answers[i]?.();
    go(i + 1);
  }
  expect(w.form.dataset.step).toBe(String(n));
  return { ...w, tap };
}

describe('the start page', () => {
  it('shows a bowl of dal, a roti and a cup of chai, with the calories the app has for them', () => {
    const s0 = step(m.vWelcome(), 0);
    expect([...s0.matchAll(/welcome\/food\/([a-z-]+)[^"]*\.webp/g)].map((x) => x[1])).toEqual(['khatti-dal', 'roti', 'chai']);
    // What this app is for, in food its users eat. It was "Food, training and weight in one place." and a row of three
    // ticks, which could stand on any app.
    expect(s0).toContain('See the calories in your dal, roti and chai.</h2>');
    expect(s0).toContain('It’s free, and once you’re in it works without internet.');
    // Google is the only way in (owner, 28 December 2026: "there should be only one option to sign in").
    expect([...s0.matchAll(/data-act="([^"]+)"/g)].map((x) => x[1])).toEqual(['signin']);
    expect(m.vWelcome()).toContain('data-step="0"');
  });
  it('has the same numbers as the search', () => {
    const db = JSON.parse(readFileSync('public/foods.json', 'utf8')) as { f: [string | number, string, string, number[], [string, number][]][] },
      kcal = (id: string | number) => {
        const f = db.f.find((x) => x[0] === id)!;
        return Math.round((f[3][0] * f[4][0][1]) / 100);
      };
    expect(m.TABLE.map((x) => x[2])).toEqual([kcal('i-BFP170'), kcal('i-ASC096'), kcal(9000009)]);
    expect(step(m.vWelcome(), 0)).toContain(`>${m.TABLE.reduce((a, x) => a + x[2], 0)}</span><small>calories</small>`);
  });
});

describe('the questions', () => {
  it('have nothing chosen beforehand: a default would quietly set the target', () => {
    const h = m.vWelcome();
    for (const a of ['psex', 'pactivity', 'pdiet', 'pmove']) expect(pressed(h, a), a).toEqual([]);
    expect(h).toContain('<input type="hidden" name="activity" value="">');
    // Until there is an answer the button is quiet. A number to turn is one.
    for (let n = 1; n <= 8; n++) expect(step(h, n), String(n)).toContain(`class="${[1, 6, 7, 8].includes(n) ? 'ghost' : 'btn'}" data-act="wstep" data-k="${n + 1}">Continue</button>`);
  });
  it('are the title of the page, with their place among the eight, and an arrow back from the second on', () => {
    m.vWelcome();
    // The first screen of a new phone says whose app it is.
    expect(m.welcomeHead(0)).toEqual({ title: 'Cals and Reps' });
    expect(m.welcomeHead(1)).toMatchObject({ title: 'Are you male or female?', sub: '1 of 8', extra: '' });
    expect(m.welcomeHead(2)).toMatchObject({ title: 'How old are you?', sub: '2 of 8' });
    expect(m.welcomeHead(2).extra).toMatch(/data-act="wstep" data-k="1".*<span class="sr">Back<\/span>/);
    expect(m.welcomeHead(9)).toMatchObject({ title: 'Your daily target', sub: '' });
  });
  it('stand in a room each', () => {
    const rooms = Array.from({ length: 9 }, (_, i) => (at(i + 1), ROOMS[+partOf.welcome!()]));
    expect(new Set(rooms).size).toBe(9);
    expect(rooms[8]).toBe('target');
  });
  it('do not go on without an answer, and say what is missing', () => {
    const missing: [n: number, why: string][] = [
      [1, 'Choose male or female'],
      [6, 'Choose your normal week, from mostly sitting to hard workouts'],
      [7, 'Choose what you eat: veg, veg and egg, non-veg or Jain'],
      [8, 'Choose how you like to move: walking, home workouts or gym'],
    ];
    for (const [n, why] of missing) {
      const w = at(n);
      toast.innerHTML = '';
      go(n + 1);
      expect([w.form.dataset.step, said()], why).toEqual([String(n), why]);
    }
  });
  it('take a number that cannot be right as no answer, each on its own page', () => {
    const wrong: [n: number, box: string, v: string, why: string][] = [
      [2, 'age', '', 'Enter your age'],
      [2, 'age', '16', 'Cals and Reps is for adults aged 18 and over.'],
      [2, 'age', '130', 'Enter your age in years, up to 100'],
      [3, 'height', '1.65', 'Enter your height in cm, between 120 and 230'],
      [4, 'start', '29.9', 'Enter your current weight, between 30 and 300 kg'],
      [5, 'goal', '', 'Enter a goal weight between 30 and 300 kg'],
      [5, 'goal', '85', 'Set a goal weight below your current weight'],
      [5, 'goal', '50', 'That goal is below a healthy weight for your height. Choose a higher one.'],
    ];
    for (const [n, b, v, why] of wrong) {
      const w = at(n);
      w.type(b, v);
      toast.innerHTML = '';
      go(n + 1);
      expect([w.form.dataset.step, said()], why).toEqual([String(n), why]);
    }
  });
  // Found on 22 December 2026: Go on the keyboard complained about a goal weight that is only asked on the next step.
  it('Go on the keyboard means Continue', () => {
    const w = at(2);
    FORMS.welcome!(w.form as never);
    expect(w.form.dataset.step).toBe('3');
    expect(S.profile).toBeNull();
  });
  it('the phone’s back button goes back one, and leaves from the first', () => {
    const w = at(3);
    m.welcomeBack();
    expect([w.form.dataset.step, m.welcomeStep()]).toEqual(['2', 2]);
    m.welcomeBack();
    m.welcomeBack();
    expect([w.form.dataset.step, m.welcomeStep()]).toEqual(['1', 1]); // before the questions is only the way in, which is done
    expect(m.canGoBack()).toBe(false);
  });
  it('are opened without a ring on their first button, which looked like a choice already made', () => {
    const w = at(7);
    expect(w.form.asked.at(-1)).toBe('.ws.on'); // the step itself takes the focus
    expect(m.vWelcome().match(/<div class="ws s\d(?: on)?" role="group" aria-label="[^"]+" tabindex="-1">/g)).toHaveLength(10);
  });
});

const turn = (k: string, dir: string) => ACT.turn!(`welcome:${k}`, { dataset: { f: dir }, parentElement: null } as never, new Event('click'));
describe('the wheels', () => {
  it('take the reason under the box away, which the cm and ft switch does too: it stood on under a number that was right by then', async () => {
    const { refuse } = await import('../src/feedback'),
      w = at(5),
      row = { classList: { add() {}, remove() {} }, getBoundingClientRect: () => ({ left: 0, width: 100 }) };
    let line: { textContent: string } | null = null;
    const cell = { parentElement: row, nextElementSibling: null, getBoundingClientRect: () => ({ left: 0, bottom: 10 }), after: (x: typeof line) => void (line = x) },
      box = { type: 'text', closest: () => cell, getAttribute: () => null, setAttribute() {}, removeAttribute() {}, focus() {} };
    (document as { createElement: unknown }).createElement = () => ({ classList: row.classList, parentElement: row, setAttribute() {}, scrollIntoView() {}, remove: () => void (line = null) });
    box.closest = ((q: string) => (q === 'details' ? null : cell)) as never;
    const parts = { ...w.form, querySelector: (q: string) => ({ ...(w.form.querySelector(q) ?? {}), setAttribute() {}, removeAttribute() {} }) },
      ftin = () => ACT.hunit!('ftin', { ...w.el, closest: () => parts } as never, new Event('click'));
    for (const mend of [() => turn('goal', 'more'), ftin]) {
      refuse('Enter a number', box as never);
      expect(line).toMatchObject({ textContent: 'Enter a number' });
      mend();
      expect(line).toBeNull();
    }
  });
  it('start at a height and a weight for the sex, and leave alone what somebody has said', () => {
    const w = at(3);
    expect(w.value('height')).toBe('170');
    w.type('height', '181');
    go(2);
    go(1);
    w.tap('psex', 'f');
    go(2);
    go(3);
    expect(w.value('height')).toBe('181');
    go(4);
    expect(w.value('start')).toBe('68');
  });
  it('go by half a kilo and a whole centimetre, and stop where the app does', () => {
    const w = at(4);
    turn('start', 'more');
    expect(w.value('start')).toBe('80.5');
    w.type('start', '80.3');
    turn('start', 'less');
    expect(w.value('start')).toBe('80');
    w.type('start', '300');
    turn('start', 'more');
    expect(w.value('start')).toBe('300');
    w.type('height', '120');
    turn('height', 'less');
    expect(w.value('height')).toBe('120');
    w.type('age', '18');
    turn('age', 'less');
    expect(w.value('age')).toBe('18');
  });
  it('go by whole inches in feet, and the real height stays in centimetres', () => {
    const w = at(3);
    w.hfi.hidden = false;
    w.type('hft', '5');
    w.type('hin', '11');
    turn('height', 'more');
    expect([w.value('hft'), w.value('hin'), Math.round(+w.value('height'))]).toEqual(['6', '0', 183]);
  });
  it('take "5.3" in the feet box as 5 ft 3, whatever inches stand beside it', () => {
    const w = at(3);
    w.hfi.hidden = false;
    w.type('hft', '5');
    w.type('hin', '7');
    w.type('hft', '5.3');
    expect([w.value('hin'), w.value('height')]).toEqual(['', '160']);
  });
  it('say nothing about what there is to lose while the goal box is empty or out of range', () => {
    const w = at(5),
      line = { textContent: '' },
      find = w.form.querySelector;
    w.form.querySelector = (q: string) => (q === '#wlose' ? (line as never) : find(q));
    w.type('goal', '72');
    expect(line.textContent).toBe('8 kg to lose');
    for (const v of ['', '29']) {
      w.type('goal', v);
      expect(line.textContent, `goal ${v}`).toBe('');
    }
  });
  it('say no height in the other unit while the height boxes are empty', () => {
    for (const ftin of [false, true]) {
      const w = at(3),
        line = { textContent: '' },
        find = w.form.querySelector;
      w.form.querySelector = (q: string) => (q === '.asku' ? (line as never) : find(q));
      w.hfi.hidden = !ftin;
      w.type('height', '170');
      expect(line.textContent).toBe(ftin ? '170 cm' : '5 ft 7 in');
      w.type(ftin ? 'hft' : 'height', '');
      expect([w.value('height'), line.textContent], ftin ? 'ft + in' : 'cm').toEqual(['', '']);
    }
  });
  it('begin a tenth under the weight of now, but never under a healthy one', () => {
    const w = at(5);
    expect(w.value('goal')).toBe('72');
    go(4);
    w.type('start', '56');
    go(5);
    expect(w.value('goal')).toBe('54'); // 18.5 at 170 cm is 53.5 kg
    turn('goal', 'more');
    turn('goal', 'more');
    turn('goal', 'more');
    turn('goal', 'more');
    expect(w.value('goal')).toBe('55.5'); // under what they weigh
  });
  // 180 cm and 50 kg: 18.5 at that height is 60 kg. The welcome filled in 49, said "1 kg to lose" and then refused it.
  it('suggest no weight to lose to somebody for whom no goal can be healthy, and say why', () => {
    const w = at(3),
      line = { textContent: '' },
      find = w.form.querySelector;
    w.form.querySelector = (q: string) => (q === '#wlose' ? (line as never) : find(q));
    w.type('height', '180');
    go(4);
    w.type('start', '50');
    const lcd = { innerHTML: 'what it showed before' },
      box = w.form.querySelector('[name="goal"]') as unknown as { closest: () => unknown };
    box.closest = () => ({ querySelector: (q: string) => (q === '.lcd' ? lcd : null), style: { setProperty() {} } });
    go(5);
    // Said at once, before any tap on Continue, and the scale shows nothing where it read "0.0 kg".
    const why = 'For your height there is no healthy goal below 50 kg. Check your height and weight.';
    expect([w.value('goal'), line.textContent, lcd.innerHTML]).toEqual(['', why.replace('50 kg', '50\u00a0kg'), '']);
    for (const goal of ['', '49', '55']) {
      w.type('goal', goal);
      toast.innerHTML = '';
      go(6);
      expect([w.form.dataset.step, said(), line.textContent], `goal ${goal}`).toEqual(['5', why, why.replace('50 kg', '50\u00a0kg')]);
    }
    w.type('goal', '');
    turn('goal', 'less');
    expect(w.value('goal')).toBe('49.5');
    w.type('goal', '');
    turn('goal', 'more');
    expect(w.value('goal')).toBe('49.5');
    expect(lcd.innerHTML).toContain('<path class="kg"');
    // Back to put the weight right: all is as usual again.
    go(4);
    w.type('start', '80');
    w.type('goal', '');
    go(5);
    expect([w.value('goal'), line.textContent]).toEqual(['72', '8 kg to lose']);
  });
  it('fill in a goal that is accepted just above that line', () => {
    for (const [cm, kg, goal] of [['180', '61', '60'], ['170', '53.8', '53.5']]) {
      const w = at(3);
      w.type('height', cm);
      go(4);
      w.type('start', kg);
      go(5);
      expect(w.value('goal'), `${cm} cm ${kg} kg`).toBe(goal);
      go(6);
      expect(w.form.dataset.step).toBe('6');
    }
  });
});

const P: Profile = { sex: 'm', age: 30, heightCm: 170, startKg: 80, goalKg: 72, activity: 1.375, pace: 0.5 };
describe('the daily target', () => {
  it('is one large number, a day of the app’s own dishes that comes to it, and what it is made of', async () => {
    const { calcTargets } = await import('../src/nutrients'),
      { atRest } = await import('../src/motion');
    for (const diet of ['veg', 'egg', 'nonveg', 'jain'] as const)
      for (const activity of [1.2, 1.55]) {
        const t = calcTargets({ ...P, activity }, true),
          h = atRest(() => m.targetPage(t, diet)).html,
          day = h.slice(h.indexOf('class="wday"'), h.indexOf('class="wparts"')),
          each = [...day.matchAll(/<b>(\d+)<\/b>/g)].map((x) => +x[1]);
        expect(day.match(/<img src="[^"]+"/g), diet).toHaveLength(4);
        expect(Math.abs(each.reduce((a, b) => a + b, 0) - t.kcal) / t.kcal, `${diet} ${t.kcal}`).toBeLessThan(0.02);
        for (const l of ['Protein', 'Carbs', 'Fat']) expect(h).toContain(`<span>${l}</span>`);
        expect(h).toContain('calories a day');
      }
  });
  it('says when the goal comes at this pace, and is honest where the lowest target is slow', () => {
    const said = (p: Profile) => m.targetWhen(p, '2026-12-31').replace(/\u00a0|&nbsp;/g, ' ');
    expect(said(P)).toMatch(/^Your body uses about 2,3\d\d calories a day\. At this pace you’re at 72 kg around 22 Apr 2027\.$/);
    expect(said({ ...P, startKg: 110, goalKg: 90, activity: 1.725, pace: 1 })).toContain('1 kg a week is hard to keep up.');
    const small: Profile = { ...P, sex: 'f', age: 60, heightCm: 150, startKg: 58, goalKg: 50, activity: 1.2, pace: 1 };
    expect(said(small)).toMatch(/lowest Cals and Reps suggests, so expect about|your weight may barely move/);
    expect(said(small)).not.toContain('At this pace');
  });
  it('has the switch for error reports, off, and the medical note', () => {
    const s9 = step(m.vWelcome(), 9);
    expect(s9).toMatch(/data-act="wcrash"[^>]*aria-pressed="false"/);
    expect(s9).toContain('What broke and which screens were open, never your food, weight or name');
    expect(s9).toContain('General fitness guidance, not medical advice.');
    expect(pressed(s9, 'ppace')).toEqual(['0.5']);
  });
  it('Start keeps the answers and opens Today', () => {
    const loc = { hash: '#welcome' };
    vi.stubGlobal('location', loc);
    const w = at(9);
    FORMS.welcome!(w.form as never);
    expect(S.profile).toMatchObject({ sex: 'm', age: 30, heightCm: 170, startKg: 80, goalKg: 72, activity: 1.55, pace: 0.5, diet: 'veg' });
    expect(S.prefs).toMatchObject({ move: 'gym', gymDays: [0, 1, 3, 4], crash: false });
    expect(Object.values(S.weights)).toEqual([80]);
    expect(loc.hash).toBe('today');
  });
  it('turning error reports on and starting stores true, leaving it off stores false', () => {
    m.applyWelcome(P, 'veg', false);
    expect(S.prefs.crash).toBe(false);
    setState(defaultState());
    m.applyWelcome(P, 'veg', true);
    expect(S.prefs.crash).toBe(true);
    m.vWelcome();
    const el = { setAttribute: vi.fn() };
    ACT.wcrash!('', el as never, new Event('click'));
    expect(el.setAttribute).toHaveBeenCalledWith('aria-pressed', 'true');
  });
  it('nothing is sent before the welcome is done, nor from an old save that was never asked', () => {
    expect(crashWanted(defaultState())).toBe(false);
    const old = migrate({ profile: { ...P, diet: 'veg' }, prefs: { plan: true, gymDays: [], haptics: true, currency: 'INR' }, days: {}, weights: {}, targets: {} });
    expect(old.prefs.crash).toBeUndefined();
    expect(crashWanted(old)).toBe(false);
    old.prefs.crash = true;
    expect(crashWanted(old)).toBe(true);
  });
});

describe('how somebody moves', () => {
  it('asks for days only once somebody works out, by the right name', () => {
    // On 22 December 2026 the heading had lost the class the code looked for, and choosing Home workouts said
    // "Something went wrong".
    const s8 = step(m.vWelcome(), 8);
    expect(s8).toMatch(/<div id="wdays" hidden>/);
    const heading = { textContent: s8.slice(s8.indexOf('id="wdays"')).match(/<h2>([^<]+)<\/h2>/)![1] },
      days = { hidden: true, querySelector: (q: string) => (q === 'h2' ? heading : null) };
    vi.stubGlobal('document', { ...document, getElementById: (id: string) => (id === 'wdays' ? days : null) });
    const el = { closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] as never[] } } as never;
    const after = (k: string) => (ACT.pmove!(k, el, new Event('click')), [heading.textContent, days.hidden]);
    expect(after('home')).toEqual(['Workout days', false]);
    expect(after('gym')).toEqual(['Gym days', false]);
    expect(after('walk')[1]).toBe(true);
  });
  it('Settings still shows the saved sex', () => {
    const s = defaultState();
    s.profile = { ...P, sex: 'f', diet: 'veg' };
    setState(s);
    expect(pressed(settings.profileFormHtml(s.profile), 'psex')).toEqual(['f']);
  });
});

describe('its pictures', () => {
  it('has both people in every pose, in one size, so that one takes the place of the other', () => {
    const all = readdirSync('src/welcome').filter((f) => /^[fm]-/.test(f)).sort();
    expect(all).toEqual(['f', 'm'].flatMap((s) => ['run', 'sit', 'squat', 'stand', 'walk'].map((p) => `${s}-${p}.webp`)));
    const size = (f: string) => {
      const b = readFileSync(`src/welcome/${f}`),
        i = b.indexOf('VP8X');
      return [b.readUIntLE(i + 12, 3) + 1, b.readUIntLE(i + 15, 3) + 1].join('x');
    };
    expect(new Set(all.map(size))).toEqual(new Set(['500x800']));
  });
  it('keep their room before they are there, so that on a slow line nothing under them jumps when they arrive', () => {
    const css = readFileSync('src/welcome/look.css', 'utf8');
    // The dal, roti and chai of the first page: the word under each was 200 px higher until its picture came.
    expect(css).toContain('.wtable img{display:block;width:100%;height:var(--d)}');
    // The scale of the weight questions, and the dishes of the day under the target: their own size says their shape.
    expect(scaleOf(80)).toMatch(/<img [^>]*width="396" height="330"/);
    expect(css).toContain('.th-scale img{display:block;width:100%;height:auto}');
    expect(readFileSync('src/views/welcome.ts', 'utf8')).toMatch(/width="240" height="240" alt="" draggable="false"><b>\$\{kcal\(m\)\}/);
    expect(css).toContain('.wday img{display:block;width:100%;max-width:104px;height:auto}');
  });
  it('leave a tile in its shape where they are not there yet, or never come: Walking, Home workouts and Gym were bare words until then', () => {
    const css = readFileSync('src/welcome/look.css', 'utf8');
    for (const tile of [/\.askt button::before,\.askr button::before\{[^}]*background:var\(--plate\)/, /\.askc button::before\{[^}]*background:var\(--plate\)/]) expect(css).toMatch(tile);
  });
});

describe('the shortest and narrowest phones (320 by 568)', () => {
  const css = readFileSync('src/welcome/look.css', 'utf8');
  // The Android app's page reaches under the clock and the phone's row of buttons (24 and 48 px on a common cheap phone). Sizes that went by the
  // whole height counted those 72 px as room: "Continue" lay under the buttons on three questions, and "Continue with Google" half under them.
  it('size the welcome by the room between the phone’s bars, never by the whole height or a media query on it', () => {
    expect(css).toContain('body[data-tab=welcome]{--free:calc(var(--vh) - var(--safe-t) - var(--safe-b));');
    const part = css.slice(css.indexOf('body[data-tab=welcome]{--free')).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(part.match(/var\(--vh\)/g)).toHaveLength(2); // the room itself, and the height of the whole page
    expect(part).not.toMatch(/@media\([^)]*height/);
    for (const sized of ['.wtable{', '.askt button{', '.askt.four{', '.askw{', '.ws .wscale .th-scale{', '.asks{', '.askc button{'])
      expect(part.split('\n').find((l) => l.startsWith(sized)), sized).toContain('var(--free)');
  });
  it('keep the roti beside the number and the name of the dal above the words, where the table lost height', () => {
    const rule = css.match(/\n\.wtable\{[^}]*\}/)![0];
    expect(rule).toContain('--all:min(78vw,300px,calc(var(--free) * .36));--h:min(var(--all),max(106px,calc(var(--free) - 262px - min(55vw,230px))));--up:calc((var(--all) - var(--h)) * .6)');
    expect(css).toContain('.wtable .khatti-dal{--d:calc(var(--h) * .72 + var(--up) * .2);left:-2%;top:calc(12% - var(--up) * .2)}');
    expect(css).toContain('.wtable .roti{--d:calc((var(--h) + var(--up)) * .66);right:-2%;top:calc(-12% - var(--up))}');
    const sizes = (w: number, room: number) => {
      const all = Math.min(0.78 * w, 300, 0.36 * room),
        h = Math.min(all, Math.max(106, room - 262 - Math.min(0.55 * w, 230)));
      return { all, h, up: (all - h) * 0.6 };
    };
    // The room kept for the number went on growing with the width: on a laptop the foods were 76 px in an empty page.
    for (const [w, room] of [[1366, 768], [1920, 1080], [1024, 768], [800, 800], [673, 841]]) expect(sizes(w, room).up, `${w} by ${room}`).toBeLessThan(1);
    for (const w of [320, 340, 360, 384, 412])
      for (let room = 540; room < 900; room += 10) {
        const { h, up } = sizes(w, room);
        // “254” ends at 188 px on a phone of 320, at 219 px on one of 412. With more room the plate stands lower, under the number's foot.
        if (room < 600) expect(w - 16 + 0.02 * (w - 32) - (h + up) * 0.66 * 0.97, `${w} by ${room}`).toBeGreaterThan(80 + 0.337 * w);
        expect(0.12 * h - 0.2 * up + 0.97 * (0.72 * h + 0.2 * up) + 22, `${w} by ${room}`).toBeLessThan(h + 10 + 14); // the margin under the table, and the air over the words
      }
  });
  it('keep each dish above its name: in a low tile the bowl lay under “Veg”', () => {
    const [part, up, share, less] = css
      .match(/\.askt\.four img\{top:min\(4%,calc\(var\(--tile\) \* ([\d.]+) - (\d+)px\)\);.*?,calc\(var\(--tile\) \* ([\d.]+) - (\d+)px\)\)\}/)!
      .slice(1)
      .map(Number);
    // The button has a border of 4 px, the name stands 12 px from its foot and is 24 px high at most; the dish ends at 89% of its picture.
    for (let tile = 146; tile <= 270; tile++) {
      const top = Math.min(0.04 * (tile - 8), tile * part - up),
        wide = Math.min(170, tile * share - less);
      expect(top + wide * 0.89, `a tile of ${tile} px`).toBeLessThanOrEqual(tile - 8 - 12 - 24);
      expect(top + wide * 0.095, `a tile of ${tile} px`).toBeGreaterThan(4);
    }
  });
  it('set the reason that no goal can be healthy in close lines, so that three of them leave the button in sight', () => {
    expect(css).toContain('#wlose{min-height:1.4em;margin:6px 0 0;line-height:1.25;text-align:center;');
  });
  it('never say that reason twice, once under the box after Continue and once in the line that had it already', () => {
    expect(css).toContain('.wnum .berr~#wlose{display:none}');
  });
  it('keep the figure beside the question about the week off “6 of 8”, where the question is only two lines', () => {
    expect(css).toContain('@media(max-width:349px){.asks{--fig:clamp(80px,calc(var(--free) - 500px),340px);margin-top:calc(-1 * min(72px,var(--fig) - 6px))}}');
  });
  it('do not squeeze the question about the week into four lines beside the figure', () => {
    expect(css).toContain('@media(max-width:349px){[data-room=week] body[data-tab=welcome] .top.lead h1{padding-right:27%}}');
  });
});
