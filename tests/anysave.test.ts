import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mealPages } from './mealpages';

// Whatever one value in a save is, every screen and sheet must draw, with no "NaN" or "undefined" on it. A save can hold
// anything after a backup was edited by hand, damaged on the way, or written by a newer version of the app, and a
// screen that cannot be drawn leaves the person stuck (bug hunt, 21 December 2026: 3,690 damaged saves broke the app
// in 69 ways before migrate() cleaned everything it reads).

const reg = vi.hoisted(() => ({ views: {} as Record<string, { fn: () => string; head?: () => unknown }>, sheets: {} as Record<string, () => unknown> }));
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, any>>();
  // The real app, with every screen and sheet noted as it registers. Getters, so S stays the live one.
  return Object.defineProperties(
    {},
    Object.fromEntries(
      Object.keys(m).map((k) => [
        k,
        {
          enumerable: true,
          get: () =>
            k === 'view'
              ? (t: string, fn: () => string, after?: () => void, head?: () => unknown) => ((reg.views[t] = { fn, head }), m.view(t, fn, after, head))
              : k === 'sheetView'
                ? (n: string, fn: () => unknown) => ((reg.sheets[n] = fn), m.sheetView(n, fn))
                : m[k],
        },
      ]),
    ),
  );
});

const NOW = new Date(2026, 11, 21, 19).getTime();
const day = (n: number) => {
  const x = new Date(2026, 11, 21 + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

beforeAll(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  const el = { classList: { toggle: () => {}, contains: () => false, add: () => {}, remove: () => {} }, dataset: {}, style: { setProperty: () => {} } };
  vi.stubGlobal('document', { addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null, body: el, documentElement: el });
  vi.stubGlobal('window', { addEventListener: () => {}, setTimeout: () => 0 });
  vi.stubGlobal('location', { hash: '#today', hostname: 'localhost', search: '' });
});
// The stand-in page stays: a timer a sheet started can still look for it after the last test.
afterAll(() => void vi.useRealTimers());

async function load() {
  const app = await import('../src/app');
  const { migrate, defaultState } = await import('../src/state');
  const { setDB } = await import('../src/foods');
  setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
  for (const f of ['today', 'food', 'foodlog', 'steps', 'meals', 'train', 'progress', 'settings', 'mealmove', 'nutrition', 'quick', 'recipe', 'pro', 'water', 'weight', 'edit', 'ai']) await import(`../src/views/${f}.ts`);
  const { openMealMove } = await import('../src/views/mealmove');
  const logic = await import('../src/logic');
  const { widgetData } = await import('../src/widget');
  const { foodLogCsv } = await import('../src/export');
  const { toRecords } = await import('../src/sync/records');
  const { planReminders } = await import('../src/reminders');
  const { NKEYS } = await import('../src/nutrients');
  const { defaultProgramme, PROG } = await import('../src/data/workouts');
  const inMeals = await mealPages();

  // Three weeks of a person who uses everything.
  const vec = (kcal: number, protein = 10) => NKEYS.map((_, i) => (i === 0 ? kcal : i === 1 ? protein : i));
  const s: any = defaultState();
  const food = { id: 9000002, name: 'Poha', src: 'i', v: vec(170), portions: [['1 plate', 200]] };
  s.profile = { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.prefs = { ...s.prefs, adjusted: day(-20), ckSeen: day(-9), remind: { log: '20:30', weigh: '07:30', gym: '17:30' }, stepGoal: 9000, waterGoal: 2500, health: true, heightUnit: 'cm', lifts: ['bench', 'squat'], move: 'gym', crash: true, meals: 'saved', photos: false, out: ['mushroom', 'curd'], tape: 'in' };
  s.tape = { [day(-40)]: { waist: 96, hips: 104, arm: 33 }, [day(-2)]: { waist: 92.5, chest: 101 } };
  for (let k = -20; k <= 0; k++)
    s.days[day(k)] = {
      e: [
        { id: `a${k}`, slot: 'b', name: 'Poha', fid: 9000002, g: 150, v: vec(250), t: NOW + k * 864e5 - 36e6 },
        // two foods read as one meal, on the day on screen
        ...(k ? [] : ['Rajma', 'Rice'].map((name, i) => ({ id: `c${i}`, slot: 's', name, fid: `ai-${i}`, g: 150, v: vec(200), dish: { id: 'd0', n: 'Rajma chawal' }, pic: 'mjl2k3f8abcde', t: NOW - 1e7 + i }))),
        { id: `b${k}`, slot: 'l', name: 'Plan lunch', fid: null, g: 400, v: vec(600, 40), x: ['iron'], plan: '2-1', items: [['i-BFP047', 200], [169138, 120]], est: { from: 'Dal', k: ['zinc'] }, t: NOW + k * 864e5 - 2e7 },
      ],
      st: 7000,
      typed: 1,
      w: 1500,
      steps: 1,
      hide: { s: 1 },
    };
  for (let k = -30; k <= 0; k += 2) s.weights[day(k)] = 88 + k * -0.05;
  s.myFoods = [
    { id: 'u-1', name: "Mum's poha", src: 'u', v: vec(180), portions: [['1 plate', 200]], brand: 'Home', x: ['iron'], est: { from: 'Poha', k: ['zinc'] } },
    { id: 'u-2', name: 'Dal rice', src: 'u', v: vec(120), portions: [['1 bowl', 180]], recipe: { items: [{ f: food, g: 200 }], servings: 2, cooked: 400 } },
    { id: 'd-1', name: 'Dal dhokli with curd', src: 'u', v: vec(120), portions: [['1 serving', 300]], recipe: { items: [{ f: food, g: 300 }], servings: 1, cooked: null, dish: 'Dal dhokli with curd' } },
  ];
  s.recent = [food];
  s.favs = [
    { id: 'fv-1', name: 'Usual breakfast', t: NOW - 1e7, es: [{ name: 'Poha', fid: 'u-1', g: 200, v: vec(360), pic: 'abcdefghij1', est: { from: 'Poha', k: ['zinc'] } }, { name: 'Chai', fid: null, g: null, v: vec(60), x: ['iron'] }] },
    { id: 'fv-2', name: 'Dal rice', t: NOW - 2e7, es: [{ name: 'Dal rice', fid: 'u-2', g: 180, v: vec(216), items: [['9000002', 100]] }] },
  ];
  s.used = { '9000002': [5, 150, NOW - 1e7], 'u-1': [2, 200, NOW - 2e7] };
  s.shop = { items: [{ id: 'i-1', name: 'Atta', qty: '1 kg', store: 'DMart', product: 'Atta', pack: 60, use: 1, weekly: 60, unit: 'kg', checked: day(-3) }], have: { 'i-1': 1 }, trim: false, checked: day(-3), plan: { week: day(-2), diet: 'veg', kcal: 2000, dishes: 'x1' }, kept: [{ id: 'plan-mutton', name: 'Mutton', qty: '300 g', store: '', product: '', pack: 750, use: 0.3, checked: day(-9) }] };
  const plan = PROG.UA.x.map((x) => [...x]);
  s.lifts = {
    done1: { id: 'done1', day: 'UA', date: day(-3), ex: Object.fromEntries(plan.map((p) => [p[0], [{ kg: 60, r: 8, ok: 1, rir: 2 }, { kg: '', r: '', ok: 0 }]])), plan, name: 'Upper A', t0: NOW - 3 * 864e5, t1: NOW - 3 * 864e5 + 36e5, done: 1 },
    act: { id: 'act', day: 'other', date: day(-2), ex: {}, name: 'Walk', min: 30, t0: NOW - 2 * 864e5, t1: NOW - 2 * 864e5, done: 1 },
    imp: { id: 'imp', day: 'import', date: day(-10), ex: { bench: [{ kg: 50, r: 8, ok: 1 }] }, plan: [['bench', 1, '8-12', 90]], name: 'Push', t0: NOW - 10 * 864e5, t1: NOW - 10 * 864e5, done: 1 },
    open: { id: 'open', day: 'LA', date: day(0), ex: { squat: [{ kg: 80, r: '', ok: 0 }] }, plan: PROG.LA.x.map((x) => [...x]), name: 'Lower A', t0: NOW - 6e5, done: 0 },
  };
  s.active = 'open';
  s.prep = { [day(0)]: { 0: 1 } };
  s.mealplan = { from: day(-10), days: { [day(0)]: { b: 'Rava idli with paneer, low-fat hung curd and guava', l: '' }, [day(1)]: { d: 'Dal dhokli' } } };
  s.prog = defaultProgramme();
  s.prog.s.UA.n = 'My upper';

  // Opens the sheets as a tap would, so each has something to show; putting it on the page fails here and is not the point.
  const tap = (a: string, k = '') => {
    try {
      app.ACT[a]?.(k, {} as never, {} as never);
    } catch {
      /* no page in this test */
    }
  };
  const NONSENSE = /\bNaN\b|\bundefined\b|\bInfinity\b|\[object /;
  /** Everything wrong with the app on this save: screens that do not draw, and ones that show nonsense. */
  function wrong(raw: unknown): string[] {
    const out: string[] = [];
    const run = (name: string, f: () => unknown) => {
      try {
        const r = f();
        const html = typeof r === 'string' ? r : JSON.stringify(r) ?? '';
        const bad = NONSENSE.exec(html);
        if (bad) out.push(`${name} shows ${html.slice(Math.max(0, bad.index - 30), bad.index + 30)}`);
      } catch (e) {
        out.push(`${name}: ${(e as Error).message}`);
      }
    };
    run('restoring it', () => void app.setState(migrate(raw)));
    if (out.length) return out;
    const st = app.S;
    if (st.profile) {
      tap('logslot', 'l');
      tap('entry', st.days[day(0)]?.e[0]?.id);
      tap('pastw', 'done1');
      tap('lifthist', 'bench');
      for (const a of ['h2oopen', 'stopen', 'wopen', 'foodlog']) tap(a);
      for (const a of ['dish', 'dishedit']) tap(a, 'd0');
      try {
        openMealMove(day(0), 'l');
      } catch {
        // there is no page to draw on here; what it opened is drawn below
      }
      tap('nutri', 'n');
      tap('exchg', 'squat');
      tap('prog', 'UA');
      for (const [k, v] of Object.entries(reg.views)) {
        if (k === 'welcome') continue;
        run(k, v.fn);
        if (v.head) run(`${k} header`, v.head);
      }
      for (const [k, f] of Object.entries(reg.sheets)) run(`${k} sheet`, f);
      tap('entry', `b0`); // a meal of the plan, with its own foods to change
      run('edit sheet of a plan meal', reg.sheets.edit);
      run('widget', () => widgetData(st, day(0)));
      const wasPlan = st.mealplan && JSON.parse(JSON.stringify(st.mealplan));
      try {
        inMeals.pages(run);
        inMeals.sheets((name) => run(`${name} sheet, opened`, reg.sheets[name]));
      } catch (e) {
        out.push(`Meals: ${(e as Error).message}`);
      }
      if (wasPlan) st.mealplan = wasPlan;
    }
    run('export', () => foodLogCsv(st.days));
    run('sync', () => [...toRecords(st).keys()]);
    run('reminders', () => planReminders(new Date(NOW), st.prefs.remind ?? {}, st.prefs.gymDays, logic.programme().s[logic.nextDay()].n, () => ({ weighed: false, logged: 0, trained: false })));
    return out;
  }
  return { s, wrong, app, migrate };
}

describe('every screen draws, whatever one value in the save is', () => {
  /** Every place in the save, one of each repeated thing. */
  function places(s: any) {
    const out: (string | number)[][] = [];
    const walk = (x: any, p: (string | number)[]) => {
      if (p.length) out.push(p);
      // The first of a list; of a day's foods the last as well, a meal of the plan.
      if (Array.isArray(x)) x.forEach((y, i) => (i === 0 || (p[0] === 'days' && p[p.length - 1] === 'e' && i === x.length - 1)) && walk(y, [...p, i]));
      else if (x && typeof x === 'object') {
        let ks = Object.keys(x);
        if (p.length === 1 && (p[0] === 'days' || p[0] === 'weights')) ks = ks.slice(-1);
        if (p[p.length - 1] === 'ex' && p[0] === 'lifts') ks = ks.slice(0, 1);
        for (const k of ks) walk(x[k], [...p, k]);
      }
    };
    walk(s, []);
    return out;
  }
  const set = (s: any, p: (string | number)[], v: unknown) => {
    const c = JSON.parse(JSON.stringify(s));
    let o = c;
    for (const k of p.slice(0, -1)) o = o[k];
    const k = p[p.length - 1];
    if (v !== undefined) o[k] = v;
    else if (Array.isArray(o)) o.splice(+k, 1);
    else delete o[k];
    return c;
  };

  it('starts from a save that draws', async () => {
    const { s, wrong } = await load();
    expect(wrong(JSON.parse(JSON.stringify(s)))).toEqual([]);
    const { migrate } = await import('../src/state');
    const { brokenNumbers } = await import('../src/datacheck');
    expect(brokenNumbers(migrate(JSON.parse(JSON.stringify(s))))).toEqual([]);
  }, 20_000);

  for (const [what, v] of [['missing', undefined], ['null', null], ['text', 'x'], ['a negative number', -1], ['an object', {}], ['a name every object has', 'constructor']] as [string, unknown][])
    it(`${what} where something else belongs`, async () => {
      const { s, wrong } = await load();
      const found = places(s).flatMap((p) => wrong(set(s, p, v)).map((w) => `${p.join('.')} is ${what}: ${w}`));
      expect(found.slice(0, 12)).toEqual([]);
    }, 60_000);

  // An exercise, a workout or a food called "constructor": every look-up by name found JavaScript's own, and restoring
  // the backup failed, or a screen did (the review of 23 December 2026).
  for (const name of ['constructor', '__proto__'])
    it(`a list whose first name is ${name}`, async () => {
      const { s, wrong } = await load();
      const found = places(s)
        .filter((p) => typeof p[p.length - 1] === 'string')
        .flatMap((p) => {
          const c = JSON.parse(JSON.stringify(s));
          let o = c;
          for (const k of p.slice(0, -1)) o = o[k];
          const k = p[p.length - 1];
          // Written as JSON, because in code "__proto__" is no ordinary name.
          const renamed = JSON.parse(`{${Object.entries(o).map(([n, v]) => `${JSON.stringify(n === k ? name : n)}:${JSON.stringify(v)}`).join()}}`);
          return wrong(p.length > 1 ? set(s, p.slice(0, -1), renamed) : renamed).map((w) => `${p.join('.')} is called ${name}: ${w}`);
        });
      expect(found.slice(0, 12)).toEqual([]);
    }, 60_000);
});
