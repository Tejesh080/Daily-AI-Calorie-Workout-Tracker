import { esc } from '../src/util';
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
    expect(html).toContain('Veg plan. Ideas, not rules.');
    expect(html).toMatch(/<div class="mn"><b>[\d,]+<span class="sbu"> kcal<\/span><\/b><small class="mp">\d+ g protein<\/small><\/div>/);
    expect(html).toContain('class="sbg c2"');
    expect(html).toMatch(/This week: [\d,]+ to [\d,]+ kcal and \d+ to \d+ g protein a day, sized for your [\d,]+ kcal target\./);
    expect(html).toContain('General meal ideas, not medical advice. Talk to a doctor or dietitian if you have a medical condition, or if hunger or tiredness gets severe.');
    expect(html).toContain('Sunday prep (45 min)');
    for (const old of ['Suggest on Today', 'Log it, swap it or hide it on Today', 'Suggestions, not rules. Log what you actually eat.', 'Vitamins and minerals for this day', 'Indian Nutrient Databank', 'meal template']) expect(html).not.toContain(old);
  });
  it('says which nutrients a food list can only estimate, in short lines', async () => {
    const { microRows } = await views();
    const { zero, I } = await import('../src/nutrients');
    const v = zero();
    v[I.vitB12] = 1;
    const m = microRows(v, new Set(['vitB12' as const]))!;
    expect(m.note).toContain('Targets: ICMR-NIN 2020 for your age and sex.');
    expect(m.note).toContain('At least: some foods have no data, so the real amount is higher.');
    expect(m.note).toContain('Indian recipes have no B12, sugar or omega-3 data.');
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
  it('puts Your meals before Meal ideas when the plan is off', async () => {
    const { vMeals } = await views();
    setup(false, ['Usual lunch', 'Oats bowl']);
    const html = vMeals();
    expect(html).toContain('Your meals');
    expect(html.indexOf('Your meals')).toBeLessThan(html.indexOf('Meal ideas'));
    expect(html).toContain('Usual lunch');
    expect(html).toContain('Oats bowl');
    expect(html).toContain('data-act="ownlog"');
    expect(html).toContain('Log<span class="sr">: Usual lunch</span>');
  });
  it('puts Your meals after the plan meals when the plan is on', async () => {
    const { vMeals } = await views();
    setup(true, ['Usual lunch']);
    const html = vMeals();
    expect(html.indexOf('Your meals')).toBeGreaterThan(html.indexOf('class="slots"'));
    expect(html.indexOf('Your meals')).toBeLessThan(html.indexOf('Vitamins and minerals'));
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
  const slotNames = (html: string) => [...html.matchAll(/<div class="mt">.*?<b>([^<]+)<\/b><\/div>/g)].map((x) => x[1]);

  it('shows this calendar week\'s plan day, and moves to the next and last plan week', async () => {
    const m = await at('2026-01-14'); // Wednesday of plan week 2
    let html = m.vMeals();
    expect(slotNames(html)).toEqual(INDIAN_PLANS.veg[9].map((x) => x.name));
    expect(html).toContain('data-act="mweek" data-k="1">Next<span class="wkw"> week</span>');
    expect(html).toContain('data-act="mweek" data-k="-1">Last<span class="wkw"> week</span>');
    m.shiftMealsWeek(1);
    html = m.vMeals();
    expect(slotNames(html)).toEqual(INDIAN_PLANS.veg[16].map((x) => x.name));
    m.shiftMealsWeek(-1);
    m.shiftMealsWeek(-1);
    expect(slotNames(m.vMeals())).toEqual(INDIAN_PLANS.veg[2].map((x) => x.name));
  });
  it('shows the prep list of the week on screen after Next week', async () => {
    const { INDIAN_PREP } = await import('../src/data/plan');
    const m = await at('2026-01-14'); // Wednesday of plan week 2
    const prepOf = (html: string) => html.slice(html.indexOf('<h2>Prep</h2>'));
    expect(prepOf(m.vMeals())).toContain(esc(INDIAN_PREP.veg[1][0]));
    m.shiftMealsWeek(1);
    const next = prepOf(m.vMeals());
    expect(next).toContain(esc(INDIAN_PREP.veg[2][0]));
    expect(next).not.toContain(esc(INDIAN_PREP.veg[1][0]));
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
  it('shows next week\'s prep list on a Sunday and this week\'s on other days', async () => {
    const { prepFor } = await import('../src/data/plan');
    const sun = await at('2026-01-11'); // Sunday of plan week 1, so prep is for week 2
    expect(sun.prepCard('2026-01-11')).toContain(prepFor('veg', 'INR', 1)[0].replace(/'/g, '&#39;'));
    expect(sun.prepCard('2026-01-11')).not.toContain(prepFor('veg', 'INR', 0)[0].replace(/'/g, '&#39;'));
    expect(sun.vMeals()).toContain(prepFor('veg', 'INR', 1)[0].replace(/'/g, '&#39;'));
    const wed = await at('2026-01-14'); // Wednesday of plan week 2
    expect(wed.vMeals()).toContain(prepFor('veg', 'INR', 1)[0].replace(/'/g, '&#39;'));
  });
  it('starts a new prep week unticked, and keeps a Sunday tick for the week it was for', async () => {
    const { S: st } = await import('../src/app');
    const { prepKey } = await import('../src/logic');
    const m = await at('2026-01-11');
    expect(prepKey('2026-01-11')).toBe('2026-01-12'); // Sunday: the list is for the week ahead
    expect(prepKey('2026-01-12')).toBe('2026-01-12'); // Monday: the same list, so the tick is still there
    expect(prepKey('2026-01-14')).toBe('2026-01-12');
    expect(prepKey('2026-01-17')).toBe('2026-01-12');
    expect(prepKey('2026-01-18')).toBe('2026-01-19');
    st.prep['2026-01-12'] = { 0: 1 };
    expect(m.prepCard('2026-01-11')).toContain('aria-pressed="true"');
    expect(m.prepCard('2026-01-14')).toContain('aria-pressed="true"');
    expect(m.prepCard('2026-01-18')).not.toContain('aria-pressed="true"');
  });
});

// At large text the week row wrapped and Next week dropped under Last week (audit finding 3 in #237).
describe('the week row', () => {
  it('keeps Last week and Next week on one line, with the label between them free to wrap', async () => {
    const css = (await import('node:fs')).readFileSync('src/styles.css', 'utf8');
    const rule = css.match(/\.wknav\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('display:grid');
    expect(rule).toMatch(/grid-template-columns:auto minmax\(0,\s?1fr\) auto/);
    expect(css).toMatch(/\.wknav small\{[^}]*text-align:center/);
    // At large text the visible words shorten to Last and Next, and "week" stays in the spoken name.
    expect(css).toMatch(/\.bigtext \.wknav \.wkw\{position:absolute/);
  });
});
