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
const { settingsAll, vWelcome } = await import('../src/views/settings');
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
    ['tape', () => tap('tapeopen'), 'Pick a day'],
    ['actsave', () => {}, 'Pick a day'],
    ['prename', () => tap('prog', programme().order[0]), 'Type a name for this workout'],
    ['savemeal', () => tap('savemeal', 'l'), 'Give the meal a name'],
    ['exown', () => {}, 'Type the name of the exercise'],
    ['pexown', () => {}, 'Type the name of the exercise'],
    ['mealmove', () => tap('mealmove', 'l'), 'Pick a day'],
    ['profile', () => void settingsAll(), 'Enter your age'],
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

describe('why a form cannot be sent', () => {
  // The owner, 25 December 2026, on idea 3: "errors next to the box". The message lay over the page, on the boxes still to fill
  // in and sometimes on the button itself.
  type Node = { tag: string; name?: string; kids: Node[]; at: Record<string, string>; [k: string]: unknown };
  /** A row of boxes in a form, as far as the line under them needs it: each at a place on the page. */
  function part(tag: string, rect: [number, number, number, number], kids: Node[] = [], o: Record<string, unknown> = {}): Node {
    const [left, top, width, height] = rect,
      at: Record<string, string> = {},
      cls = new Set<string>();
    const n: Node = {
      tag, kids, at, isConnected: true, style: {}, id: '', className: '', textContent: '', scrollIntoView: vi.fn(), focus: vi.fn(() => void (page.doc.activeElement = n)),
      classList: { add: (c: string) => void cls.add(c), remove: (c: string) => void cls.delete(c), contains: (c: string) => cls.has(c) },
      getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }),
      getAttribute: (k: string) => at[k] ?? null, setAttribute: (k: string, v: string) => void (at[k] = v), removeAttribute: (k: string) => void delete at[k],
      closest: (q: string): unknown => (n.tag === q ? n : (n.parentElement as Node | null)?.tag === q ? n.parentElement : null),
      contains: (x: unknown) => n === x || n.kids.includes(x as Node),
      parentElement: null,
      ...o,
    }; // prettier-ignore
    const adopt = (k: Node) => {
      k.parentElement = n;
      Object.defineProperty(k, 'nextElementSibling', { configurable: true, get: () => n.kids[n.kids.indexOf(k) + 1] ?? null });
      k.after = (x: Node) => void (n.kids.splice(n.kids.indexOf(k) + 1, 0, x), adopt(x));
      k.remove = () => void n.kids.splice(n.kids.indexOf(k), 1);
    };
    kids.forEach(adopt);
    return n;
  }
  const input = (name: string, rect: [number, number, number, number], validity = {}) => part('input', rect, [], { type: 'number', name, valueAsNumber: 5, validity: { ...OK, ...validity } });
  function make() {
    const age = input('age', [16, 40, 150, 48]),
      kg = input('kg', [180, 40, 150, 48], { valueMissing: true }),
      goal = input('goal', [16, 120, 314, 48]);
    const row = [part('label', [16, 20, 150, 68], [age]), part('label', [180, 20, 150, 68], [kg]), part('label', [16, 100, 314, 68], [goal]), part('button', [16, 190, 314, 48])];
    const f = part('form', [0, 0, 346, 260], row, { dataset: {}, querySelectorAll: () => [age, kg, goal], querySelector: (q: string) => [age, kg, goal].find((b) => q === `[name="${b.name}"]`) ?? null });
    return { f, age, kg, goal, order: () => f.kids.map((k) => (k.id === 'berr' ? `line: ${k.textContent}` : (k.kids[0]?.name ?? k.tag))) };
  }
  let make1: ReturnType<typeof make>, refuse: typeof import('../src/feedback').refuse;
  beforeEach(async () => {
    ({ refuse } = await import('../src/feedback'));
    page.doc.createElement = (() => part('p', [0, 0, 0, 20])) as never;
    page.doc.activeElement = null;
    make1 = make();
  });
  it('stands under the row of the box it is about, which is described by it, and no message lies over the page', () => {
    const { f, kg, order } = make1;
    submitForm(f as never, () => refuse('Enter a weight between 30 and 300 kg'));
    expect(order()).toEqual(['age', 'kg', 'line: Enter a weight between 30 and 300 kg', 'goal', 'button']);
    expect(kg.at).toEqual({ 'aria-describedby': 'berr', 'aria-invalid': 'true' });
    expect(kg.focus).toHaveBeenCalledOnce();
    expect(page.message()).toBe('');
    expect(buzz.mock.calls).toEqual([['warning']]);
    const line = f.kids[2] as unknown as { classList: DOMTokenList; at: Record<string, string>; scrollIntoView: () => void };
    expect(line.classList.contains('end')).toBe(true); // under the right one of two boxes
    expect(line.at.role).toBeUndefined(); // the cursor goes there and reads it out
    expect(line.scrollIntoView).toHaveBeenCalledOnce();
  });
  it('is found by name where the box itself is fine, speaks up where the cursor already is, and goes when the form is sent again', () => {
    const { f, goal, kg, order } = make1;
    page.doc.activeElement = goal;
    submitForm(f as never, () => refuse('Set a goal weight below your current weight', '[name="goal"]'));
    expect(order()).toEqual(['age', 'kg', 'goal', 'line: Set a goal weight below your current weight', 'button']);
    expect((f.kids[3] as Node).at.role).toBe('alert');
    expect(kg.at).toEqual({});
    submitForm(f as never, () => {});
    expect(order()).toEqual(['age', 'kg', 'goal', 'button']);
    expect(goal.at).toEqual({});
  });
  it('is a message at the top of the screen where there is no box, never over a button', () => {
    refuse('Tick the sets you did first');
    expect(page.message()).toContain('class="toast no"');
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.toast\.no\{bottom:auto!important;top:calc\(12px \+ var\(--safe-t\)\)!important\}/);
  });
  it('goes away with the first letter typed into the box, or a choice', () => {
    const src = readFileSync('src/feedback.ts', 'utf8');
    expect(src).toContain("addEventListener('input', (e) => said && e.target === said.at && unsay())");
    expect(src).toContain("addEventListener('click', (e) => said && !('type' in said.at) && said.at.contains(e.target as Node) && unsay())");
  });
});

describe('the welcome', () => {
  it('says in the app’s own words what its first two steps still need', async () => {
    vWelcome();
    app.ACT.wstep('1', { closest: () => ({ dataset: {}, querySelectorAll: () => [], querySelector: () => null }) } as never, {} as Event);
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
