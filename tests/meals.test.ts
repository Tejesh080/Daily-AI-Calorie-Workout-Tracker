import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { INDIAN_PLANS, INDIAN_PREP, PREP } from '../src/data/plan';

async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return { ...(await import('../src/views/meals')), ...(await import('../src/views/today')), ...(await import('../src/views/micro')) };
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('Meals text', () => {
  it('uses short words for the switch, the intro and the numbers', async () => {
    const { vMeals } = await views();
    const html = vMeals();
    expect(html).toContain('Show meal plan on Today');
    expect(html).not.toContain('Ideas, not rules.');
    expect(html).toMatch(/<div class="mn"><b>[\d,]+<span class="sbu"> kcal<\/span><\/b><small class="mp">\d+ g protein<\/small><\/div>/);
    expect(html).toContain('class="sbg c2"');
    expect(html).toContain('General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.');
    const { fmt } = await import('../src/util');
    expect((await views()).mealsSub()).toBe(`Veg plan, ${fmt(S.targets.kcal)} kcal a day`);
    // The Sunday prep chores (hang 2 kg curd, cube 600 g tofu) are gone: the groceries list does the planning.
    expect(html).not.toContain('Sunday prep');
    expect(html).not.toContain('data-act="prep"');
    for (const old of ['Suggest on Today', 'Log it, swap it or hide it on Today', 'Suggestions, not rules. Log what you actually eat.', 'Vitamins and minerals for this day', 'Indian Nutrient Databank', 'meal template']) expect(html).not.toContain(old);
  });
  it('says which nutrients a food list can only estimate, in short lines', async () => {
    const { microRows } = await views();
    const { zero, I } = await import('../src/nutrients');
    const v = zero();
    v[I.vitB12] = 1;
    const m = microRows(v, new Set(['vitB12' as const]))!;
    expect(m.note).toContain('Targets: the official ones for India (ICMR-NIN, 2020), for your age and sex.');
    expect(m.note).toContain('Maybe more: for some foods this is not known.');
    expect(m.note).toContain('Not known for Indian dishes: omega-3, sugar and vitamin B12.');
    expect(m.note).not.toContain('Green means');
  });
  it('keeps the prep ticks to a short line each', () => {
    for (const list of [PREP, ...Object.values(INDIAN_PREP).flat()]) for (const p of list) expect(p.split(' ').length, p).toBeLessThanOrEqual(10);
  });
});

describe('Your meals on the Meals tab', () => {
  const own = (id: string, name: string) => ({ id, name, src: 'u', v: Array(40).fill(null).map((_, i) => (i === 0 ? 400 : i === 1 ? 20 : null)), portions: [['1 serving', 100]], recipe: { items: [], servings: 1, cooked: null } }) as never;
  const setup = (plan: boolean, names: string[]) => {
    S.prefs.plan = plan;
    S.myFoods = names.map((n, i) => own('u-' + i, n));
  };
  it('puts Your meals before the meal plan when the plan is off', async () => {
    const { vMeals } = await views();
    setup(false, ['Usual lunch', 'Oats bowl']);
    const html = vMeals();
    expect(html).toContain('Your meals');
    expect(html.indexOf('Your meals')).toBeLessThan(html.indexOf('<h2>Meal plan</h2>'));
    expect(html).toContain('Usual lunch');
    expect(html).toContain('Oats bowl');
    expect(html).toContain('data-act="ownlog"');
    expect(html).toContain('Log<span class="sr">: Usual lunch</span>');
  });
  it('puts Your meals after the plan\'s day when the plan is on, never between its meals and their vitamins', async () => {
    const { vMeals } = await views();
    setup(true, ['Usual lunch']);
    const html = vMeals();
    const at = ['class="slots"', 'Vitamins and minerals', 'Show meal plan on Today', 'Your meals', 'General meal ideas'].map((x) => html.indexOf(x));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeGreaterThan(0);
  });
  it('starts with the groceries and the ideas, and keeps its one setting under them', async () => {
    const { vMeals } = await views();
    for (const plan of [true, false]) {
      setup(plan, ['Usual lunch']);
      const html = vMeals();
      expect(html.indexOf('href="#shop"')).toBeLessThan(html.indexOf('data-act="plantoggle"'));
      expect(html.indexOf('Meal ideas')).toBeLessThan(html.indexOf('data-act="plantoggle"'));
      // the whole row is the switch, as in Settings
      expect(html).toMatch(/<button class="switch srow" data-act="plantoggle"/);
    }
  });
  it('says what a meal is under a heading of its own: Breakfast, then the dish', async () => {
    const { vMeals } = await views();
    const html = vMeals();
    expect(html.match(/<h3>(Breakfast|Lunch|Snacks|Dinner)<\/h3>/g)).toHaveLength(4);
    expect(html.match(/<p class="mdish">[^<]+<\/p>/g)).toHaveLength(4);
    expect(html).not.toMatch(/<small>(Breakfast|Lunch|Snacks|Dinner)<\/small>/);
  });
  it('shows an empty state with the plan off and leaves the section out with it on', async () => {
    const { vMeals } = await views();
    setup(false, []);
    expect(vMeals()).toContain('Meals you save from Today show here.');
    setup(true, []);
    expect(vMeals()).not.toContain('Your meals');
  });
  it('lists ten and offers the rest, and skips single custom foods', async () => {
    const { vMeals } = await views();
    setup(false, Array.from({ length: 13 }, (_, i) => 'Meal ' + i));
    S.myFoods.push({ id: 'u-single', name: 'Plain thing', src: 'u', v: [], portions: [] } as never);
    const html = vMeals();
    expect(html).toContain('Show all (3 more)');
    expect(html).not.toContain('Plain thing');
    expect(html).not.toContain('Meal 12');
  });
  it('escapes names', async () => {
    const { vMeals } = await views();
    setup(false, ['<img src=x onerror=alert(1)>']);
    const html = vMeals();
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });
});


describe('Meals across the four weeks', () => {
  const at = async (date: string) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${date}T10:00:00`));
    const m = await views();
    m.resetMealsWeek();
    return m;
  };
  afterEach(() => vi.useRealTimers());
  const slotNames = (html: string) => [...html.matchAll(/<p class="mdish">([^<]+)<\/p>/g)].map((x) => x[1]);

  it('shows this calendar week\'s plan day, and moves to the next and last plan week', async () => {
    const m = await at('2026-01-14'); // Wednesday of plan week 2
    let html = m.vMeals();
    expect(slotNames(html)).toEqual(INDIAN_PLANS.veg[9].map((x) => x.name));
    expect(html).toContain('<b>This week</b>');
    m.shiftMealsWeek(1);
    html = m.vMeals();
    expect(slotNames(html)).toEqual(INDIAN_PLANS.veg[16].map((x) => x.name));
    m.shiftMealsWeek(-1);
    m.shiftMealsWeek(-1);
    expect(slotNames(m.vMeals())).toEqual(INDIAN_PLANS.veg[2].map((x) => x.name));
  });
  it('wraps round the four weeks both ways', async () => {
    const m = await at('2026-01-14');
    m.shiftMealsWeek(-1);
    m.shiftMealsWeek(-1);
    expect(slotNames(m.vMeals())).toEqual(INDIAN_PLANS.veg[23].map((x) => x.name));
    m.resetMealsWeek();
    for (let i = 0; i < 3; i++) m.shiftMealsWeek(1);
    expect(slotNames(m.vMeals())).toEqual(INDIAN_PLANS.veg[2].map((x) => x.name));
  });
  it('marks today only in this week, and logging still goes to today', async () => {
    const { S: st } = await import('../src/app');
    const { today } = await import('../src/util');
    const m = await at('2026-01-14');
    st.prefs.plan = true;
    expect(m.vMeals()).toContain('aria-pressed="true">Today</button>');
    m.shiftMealsWeek(1);
    expect(m.vMeals()).not.toContain('>Today</button>');
    const { ACT } = await import('../src/app');
    expect(typeof ACT.mlog).toBe('function');
    expect(today()).toBe('2026-01-14');
  });
  it('keeps the Logged marker on the plan meal that was logged today, in any plan week', async () => {
    const { logPlanMeal, planIndexFor } = await import('../src/logic');
    const m = await at('2026-01-14');
    const d = '2026-01-14';
    const pd = planIndexFor(d);
    expect(pd).toBe(9);
    const e = logPlanMeal(d, 'b', pd, 0);
    expect(m.mealLogState(d, pd, 0).e?.id).toBe(e.id);
    // The same weekday of another plan week is not today's meal.
    expect(m.mealLogState(d, pd + 7, 0).e).toBeUndefined();
    expect(m.vMeals()).toContain(`data-act="munlog" data-k="${e.id}"`);
    m.shiftMealsWeek(1);
    expect(m.vMeals()).not.toContain('data-act="munlog"');
  });
});

// Three pieces of text in a row (Last week, Week 4 of the plan, Next week) said the same thing three ways and wrapped at
// large text (audit finding 3 in #237). Now the week is named once, between two arrows.
describe('the week row', () => {
  const rowOf = async (n: number) => {
    const m = await views();
    m.resetMealsWeek();
    m.shiftMealsWeek(n);
    return m.vMeals().match(/<div class="wknav"[^>]*>.*?<\/div>/s)![0];
  };
  it('names the week as people do, however far it is moved', async () => {
    for (const [n, name] of [[0, 'This week'], [1, 'Next week'], [2, 'In 2 weeks'], [5, 'In 5 weeks'], [-1, 'Last week'], [-3, '3 weeks ago']] as const) expect(await rowOf(n), name).toContain(`<b>${name}</b>`);
  });
  it('has an arrow each way that says what it does and which week is on show', async () => {
    const row = await rowOf(1);
    expect(row).toContain('data-act="mweek" data-k="-1" aria-label="Earlier week, showing next week"');
    expect(row).toContain('data-act="mweek" data-k="1" aria-label="Later week, showing next week"');
    expect(row.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(2);
  });
  it('keeps the arrows at the ends with the name free to wrap between them', async () => {
    const css = (await import('node:fs')).readFileSync('src/styles.css', 'utf8');
    const rule = css.match(/\.wknav\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('justify-content:space-between');
    expect(css).toMatch(/\.wknav b\{[^}]*min-width:0[^}]*text-align:center/);
  });
});
