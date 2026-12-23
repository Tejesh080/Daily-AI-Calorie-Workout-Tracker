import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';

// "Please fill out this field", in the browser's own bubble and language, was the answer to an empty weight box and to
// 20 other forms, beside the app's own words everywhere else (the review of 23 December 2026). Now no form is checked by
// the browser: its handler says what is missing, and the cursor goes to the box it is about.
const buzz = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz }));
const page = standIn();
const app = await import('../src/app');
for (const f of ['today', 'food', 'steps', 'meals', 'train', 'progress', 'shop', 'settings', 'mealmove', 'pro', 'water', 'weight', 'savemeal', 'ai']) await import(`../src/views/${f}.ts`);
const { submitForm } = await import('../src/feedback');
const { openLog } = await import('../src/views/food');
const { vSettings, vWelcome } = await import('../src/views/settings');
const { defaultState } = await import('../src/state');
const { logActivity, programme } = await import('../src/logic');
const { NKEYS } = await import('../src/nutrients');
const { today } = await import('../src/util');

const tap = (a: string, k = '') => {
  try {
    app.ACT[a](k, { closest: () => null, dataset: {}, parentElement: null } as never, {} as Event);
  } catch {
    /* what it does to the page is not looked at here */
  }
};
const empty = () => vi.stubGlobal('FormData', class { get = () => ''; }); // prettier-ignore
const D = today();

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.days[D] = { e: [{ id: 'e1', slot: 'l', name: 'Dal', fid: null, g: 100, v: NKEYS.map(() => 5), t: Date.now() }] };
  app.setState(s);
  app.closeSheet();
  page.clear();
  buzz.mockClear();
});

type Box = Record<string, unknown>;
const OK = { badInput: false, valueMissing: false, rangeUnderflow: false, rangeOverflow: false };
/** A number box as the browser gives it. */
const box = (o: Box = {}) => ({ type: 'number', valueAsNumber: 5, validity: OK, closest: () => null, focus: vi.fn(), ...o });

describe('a form with nothing in it', () => {
  const log = (mode: string) => () => {
    openLog('l', D);
    tap('fmode', mode);
  };
  const forms: [string, () => void, string][] = [
    ['quick', log('quick'), 'Enter the calories'],
    ['customfood', log('custom'), 'Enter a name, the calories and the protein'],
    ['barcode', log('scan'), 'Type the number under the barcode'],
    ['shopitem', () => {}, 'Name the item'],
    ['shopquick', () => {}, 'Type an item to add'],
    ['stepgoal', () => tap('stopen', D), 'Set a goal between 1,000 and 100,000 steps'],
    ['h2oamt', () => tap('h2oopen', D), 'Type an amount'],
    ['h2ogoal', () => tap('h2oopen', D), 'Set a goal'],
    ['wsheet', () => tap('wopen', D), 'Enter a weight between 30 and 300 kg'],
    ['weigh', () => {}, 'Pick the day you weighed yourself'],
    ['actsave', () => {}, 'Pick a day'],
    ['prename', () => tap('prog', programme().order[0]), 'Type a name for this workout'],
    ['savemeal', () => tap('savemeal', 'l'), 'Give the meal a name'],
    ['exown', () => {}, 'Type the name of the exercise'],
    ['pexown', () => {}, 'Type the name of the exercise'],
    ['mealmove', () => tap('mealmove', 'l'), 'Pick a day'],
    ['profile', () => void vSettings(), 'Enter your age'],
    ['targets', () => {}, 'Enter a number for calories'],
    ['goals', () => {}, 'Set'],
    ['tester', () => tap('pro'), 'code'],
    ['aicode', () => {}, 'code'],
  ];
  it.each(forms)('%s says what is missing, with one warning buzz', async (form, setup, words) => {
    setup();
    page.clear();
    buzz.mockClear();
    empty();
    await app.FORMS[form]({ dataset: {}, isConnected: true } as never);
    expect(page.message()).toContain(words);
    expect(buzz.mock.calls).toEqual([['warning']]);
  });
  it('is every form of the app but the welcome, and those that take an empty box', () => {
    // Emptied steps clear the day; Edit food, Edit meal and a changed activity have tests of their own.
    const other = ['welcome', 'stepsave', 'esave', 'dishsave', 'actedit'];
    expect(Object.keys(app.FORMS).filter((f) => !other.includes(f)).sort()).toEqual(forms.map(([f]) => f).sort());
  });
  it('a changed activity', () => {
    const a = logActivity(D, 'Walk', 30)!;
    tap('pastw', a.id);
    empty();
    app.FORMS.actedit({} as never);
    expect(page.message()).toContain('Pick a day in the last year, up to today');
  });
});

describe('every form', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));
  it('is left to the app to check, never to the browser', () => {
    const tags = files('src').filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/<form [^>]*>/g)].map((m) => `${f}: ${m[0]}`));
    expect(tags.length).toBeGreaterThan(20);
    expect(tags.filter((t) => !/ novalidate[ >]/.test(t))).toEqual([]);
    expect(files('src').filter((f) => /\breportValidity\(|\bcheckValidity\(/.test(readFileSync(f, 'utf8')))).toEqual([]);
  });

  const form = (...boxes: Box[]) => ({ dataset: {}, isConnected: true, querySelectorAll: () => boxes }) as never;
  it('refuses something that is no number, which a handler would read as an empty box', () => {
    const odd = box({ validity: { ...OK, badInput: true }, valueAsNumber: NaN }),
      save = vi.fn();
    submitForm(form(box(), odd), save);
    expect(save).not.toHaveBeenCalled();
    expect(page.message()).toContain('Use digits only, like 62.5');
    expect(odd.focus).toHaveBeenCalledOnce();
    page.clear();
    submitForm(form(box({ type: 'date', validity: { ...OK, badInput: true } })), save);
    expect(page.message()).toContain('That date isn’t complete');
    page.clear();
    submitForm(form(box({ valueAsNumber: -5 })), save);
    expect(page.message()).toContain('No number here can be below 0');
    expect(save).not.toHaveBeenCalled();
    submitForm(form(box({ type: 'date', valueAsNumber: -6e13 })), save); // the year 26: its handler asks for all 4 digits
    expect(save).toHaveBeenCalledOnce();
  });
  it('and the same in a box for a number that is a text box to the browser, which lets anything in', () => {
    // The tiles of Edit food: "12a" would be saved as 12, and "abc" as a number nobody knows.
    const typed = (value: string) => box({ type: 'text', inputMode: 'decimal', value, closest: (q: string) => (q === '.nbx' ? {} : null) } as never);
    for (const bad of ['abc', '12a', '1 .2.', '-']) {
      const save = vi.fn();
      page.clear();
      submitForm(form(typed(bad)), save);
      expect(save, bad).not.toHaveBeenCalled();
      expect(page.message(), bad).toContain('Use digits only, like 62.5');
    }
    page.clear();
    const save = vi.fn();
    submitForm(form(typed('-5')), save);
    expect(page.message()).toContain('No number here can be below 0');
    expect(save).not.toHaveBeenCalled();
    for (const fine of ['', '62,5', '1,250', ' 62.5 ', '0']) submitForm(form(typed(fine)), save);
    expect(save).toHaveBeenCalledTimes(5);
  });
  it('puts the cursor in the box that is empty or out of range, once its handler refused', async () => {
    const { refuse } = await import('../src/feedback');
    const fine = box(),
      closed = { open: false },
      high = box({ validity: { ...OK, rangeOverflow: true }, closest: (q: string) => (q === 'details' ? closed : null) }),
      late = box({ validity: { ...OK, valueMissing: true } });
    submitForm(form(fine, high, late), () => refuse('Fat must be between 20 and 300'));
    expect([fine, high, late].map((b) => b.focus.mock.calls.length)).toEqual([0, 1, 0]);
    expect(closed.open).toBe(true); // "More nutrients" has boxes nobody sees while it is closed
    submitForm(form(fine, high), () => {}); // taken: 2.3 l is no step of the water box, and nothing to complain about
    expect(high.focus).toHaveBeenCalledOnce();
  });
});

describe('the welcome', () => {
  it('says in the app’s own words what its first two steps still need', async () => {
    vWelcome();
    const data: Record<string, string> = { age: '', height: '', start: '', goal: '', activity: '', pace: '0.5' };
    vi.stubGlobal('FormData', class { get = (k: string) => data[k] ?? null; }); // prettier-ignore
    const age = box({ validity: { ...OK, valueMissing: true } }),
      f = { dataset: { form: 'welcome', step: '1' } as Record<string, string>, querySelectorAll: () => [], querySelector: () => ({ querySelectorAll: () => [age], focus() {} }) };
    const go = (n: number) => {
      page.clear();
      app.ACT.wstep(String(n), { closest: () => f } as never, {} as Event);
      return page.message().replace(/<[^>]+>/g, '');
    };
    expect(go(2)).toBe('Choose male or female');
    expect(age.focus).not.toHaveBeenCalled(); // that is no box to type in
    app.ACT.psex('f', { setAttribute() {}, closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] } } as never, {} as Event);
    const said = [go(2)];
    expect(age.focus).toHaveBeenCalledOnce();
    for (const [k, v] of [['age', '16'], ['age', '130'], ['age', '30'], ['start', '29.9'], ['start', '70'], ['height', '1.65'], ['height', '165']] as const) {
      data[k] = v;
      said.push(go(2));
    }
    expect(said).toEqual([
      'Enter your age',
      'Cals and Reps is for adults aged 18 and over.',
      'Enter your age in years, up to 100',
      'Enter your current weight, between 30 and 300 kg',
      'Enter your current weight, between 30 and 300 kg',
      'Enter your height in cm, between 120 and 230',
      'Enter your height in cm, between 120 and 230',
      '',
    ]);
    expect(f.dataset.step).toBe('2');
    expect(go(3)).toBe('Enter a goal weight between 30 and 300 kg');
    data.goal = '60';
    expect(go(3)).toBe('Choose your normal week, from mostly sitting to hard workouts');
  });
});
