import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { INDIAN_PLANS } from '../src/data/plan';
import { dayKcal, dayTotals, removeEntry } from '../src/logic';
import { fillPlan, following, loggedFor, pausePlan, planProtein, planTotals, plannedDay, plannedDish, resumePlan, setPlanned, startPlan, stopPlan } from '../src/mealplan';
import { findDishes, logDish, menu, menuDish, plannedByDate } from '../src/menu';
import { merge } from '../src/merge';
import { val } from '../src/nutrients';
import { SLOTS, cleanMealPlan, defaultState, migrate, type State } from '../src/state';
import { applyRecord, recName, toRecords } from '../src/sync/records';
import { addDays, today } from '../src/util';

// The meal plan someone chose to follow (src/mealplan.ts). Until they start one there is none, and nothing about it ever
// reaches the food log by itself.

const WED = '2026-01-14', // the tenth of the 28 plan days
  THU = '2026-01-15';
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 };
  setState(s);
});
const names = (date: string) => plannedDay(date).map((d) => d?.name ?? null);
const other = (date: string, i: number) => menu().find((d) => d.slots.includes(SLOTS[i]) && d.name !== names(date)[i])!;

describe('starting a plan', () => {
  it('is up to the person: nobody has one to begin with, whatever the old switch says', () => {
    expect(following()).toBe(false);
    expect(names(WED)).toEqual([null, null, null, null]);
    for (const plan of [true, false]) expect(migrate({ ...defaultState(), prefs: { ...defaultState().prefs, plan } }).mealplan).toBeUndefined();
  });
  it('fills every meal with the app’s dish of that date', () => {
    startPlan(false, WED);
    expect(following()).toBe(true);
    expect(names(WED)).toEqual(INDIAN_PLANS.veg[9].map((m) => m.name));
    expect(names(THU)).toEqual(INDIAN_PLANS.veg[10].map((m) => m.name));
    expect(S.mealplan).toEqual({ from: WED });
  });
  it('plans nothing for the days before it, and always something for today', () => {
    startPlan(false, WED);
    expect(names('2026-01-13')).toEqual([null, null, null, null]);
    // A first day that has not come yet: the phone's clock was wrong, or they flew west.
    startPlan(false, addDays(today(), 1));
    expect(plannedDay(today()).every(Boolean)).toBe(true);
  });
  it('or begins empty, and holds only what was put into it', () => {
    startPlan(true, WED);
    expect(names(WED)).toEqual([null, null, null, null]);
    const d = other(WED, 3);
    setPlanned(THU, 'd', d.name, WED);
    expect(names(THU)).toEqual([null, null, null, d.name]);
    expect(names(WED)).toEqual([null, null, null, null]);
  });
});

describe('changing a plan', () => {
  it('changes that meal of that day and nothing else, amounts included', () => {
    startPlan(false, WED);
    const before = plannedDay(THU).map((d) => ({ ...d! })),
      d = other(THU, 3);
    setPlanned(THU, 'd', d.name, WED);
    const now = plannedDay(THU);
    expect(now[3]!.name).toBe(d.name);
    expect(now[3]!.meal).toEqual(menuDish(d.name)!.meal);
    for (const i of [0, 1, 2]) expect(now[i]).toEqual(before[i]);
    expect(names(WED)).toEqual(INDIAN_PLANS.veg[9].map((m) => m.name));
  });
  it('takes a meal out, and puts the app’s dish back when it is chosen again', () => {
    startPlan(false, WED);
    setPlanned(THU, 'l', null, WED);
    expect(plannedDish(THU, 'l')).toBeNull();
    setPlanned(THU, 'l', plannedByDate(THU, 'l')!.name, WED);
    expect(names(THU)).toEqual(INDIAN_PLANS.veg[10].map((m) => m.name));
    expect(S.mealplan).toEqual({ from: WED }); // nothing of the person's own is left to keep
  });
  it('takes a meal out of a plan that began empty', () => {
    startPlan(true, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED);
    setPlanned(THU, 'd', null, WED);
    expect(S.mealplan).toEqual({ from: WED, own: true });
  });
  it('forgets choices for days more than four weeks ago when another is made', () => {
    startPlan(true, '2025-11-01');
    const d = other(WED, 3).name;
    setPlanned('2025-12-16', 'd', d, '2025-12-16');
    setPlanned('2025-12-17', 'd', d, '2025-12-17');
    setPlanned(WED, 'd', d, WED);
    expect(Object.keys(S.mealplan!.days!).sort()).toEqual(['2025-12-17', WED]);
  });
});

describe('taking one change back', () => {
  it('puts that meal back as it was, and leaves what came in meanwhile', () => {
    startPlan(false, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED);
    const was = names(THU)[3],
      undo = setPlanned(THU, 'd', null, WED);
    // Lunch, changed on their other phone while the message with Undo is still there.
    setPlanned(THU, 'l', other(THU, 1).name, WED);
    const lunch = names(THU)[1];
    undo();
    expect(names(THU)[3]).toBe(was);
    expect(names(THU)[1]).toBe(lunch);
  });
  it('does nothing once that meal was changed again, or the plan has ended', () => {
    startPlan(false, WED);
    const undo = setPlanned(THU, 'd', null, WED),
      d = other(THU, 3).name;
    setPlanned(THU, 'd', d, WED);
    undo();
    expect(names(THU)[3]).toBe(d);
    const again = setPlanned(THU, 'd', null, WED);
    stopPlan();
    again();
    expect('mealplan' in S).toBe(false);
  });
  it('leaves nothing behind when it was the only change', () => {
    startPlan(true, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED)();
    expect(S.mealplan).toEqual({ from: WED, own: true });
  });
});

describe('the meals left open', () => {
  it('are filled by the app or stay empty, whichever way the plan began, and no choice is lost', () => {
    startPlan(true, WED);
    const d = other(THU, 3).name;
    setPlanned(THU, 'd', d, WED);
    fillPlan(true);
    expect(names(THU)).toEqual([...INDIAN_PLANS.veg[10].slice(0, 3).map((m) => m.name), d]);
    setPlanned(THU, 'b', null, WED);
    fillPlan(false);
    expect(names(THU)).toEqual([null, null, null, d]);
    fillPlan(true);
    expect(names(THU)[0]).toBeNull();
  });
});

describe('a planned meal that was eaten', () => {
  it('is the food of that name in its own meal, or in another one', () => {
    startPlan(false, WED);
    expect(loggedFor(WED, 'd')).toBeUndefined();
    const e = logDish(WED, 'l', plannedDish(WED, 'd')!); // the dinner, eaten at lunch
    expect(loggedFor(WED, 'd')).toBe(e);
    expect(loggedFor(WED, 'l')).toBeUndefined();
  });
  it('is not another meal of the same day with the same dish: cooked once, eaten twice', () => {
    startPlan(false, WED);
    const d = plannedDish(WED, 'l')!;
    setPlanned(WED, 'd', d.name, WED);
    const lunch = logDish(WED, 'l', d);
    expect(loggedFor(WED, 'l')).toBe(lunch);
    expect(loggedFor(WED, 'd')).toBeUndefined();
    const dinner = logDish(WED, 'd', d);
    expect(loggedFor(WED, 'l')).toBe(lunch);
    expect(loggedFor(WED, 'd')).toBe(dinner);
  });
  it('comes to what was planned when all four are eaten as planned, to the calorie', () => {
    for (const diet of ['veg', 'egg', 'nonveg', 'jain'] as const)
      for (const kcal of [1500, 2240])
        for (let i = 0; i < 28; i++) {
          S.profile!.diet = diet;
          S.targets.kcal = kcal;
          S.days = {};
          const date = addDays(WED, i);
          startPlan(false, WED);
          const day = plannedDay(date),
            t = planTotals(day);
          day.forEach((d, k) => logDish(date, SLOTS[k], d!));
          expect([dayKcal(date), Math.round(val(dayTotals(date), 'protein'))], `${diet} ${kcal} ${date}`).toEqual([t.kcal, t.protein]);
        }
  });
});

describe('what the app’s plan gives', () => {
  it('is the protein of its average day, in a round number', () => {
    const all = Array.from({ length: 28 }, (_, i) => planTotals(SLOTS.map((s) => plannedByDate(addDays(WED, i), s))).protein);
    expect(planProtein() % 5).toBe(0);
    expect(Math.abs(planProtein() - all.reduce((a, b) => a + b) / 28)).toBeLessThanOrEqual(2.5);
    S.targets.kcal = 1330;
    expect(planProtein()).toBeLessThan(100);
  });
});

describe('pausing and stopping', () => {
  it('a plan that goes on after a pause begins again that day: the days of the pause stay empty', () => {
    startPlan(false, WED);
    pausePlan(THU);
    resumePlan('2026-01-18');
    expect(names('2026-01-17')).toEqual([null, null, null, null]);
    expect(names('2026-01-18')).toEqual(INDIAN_PLANS.veg[13].map((m) => m.name));
    // Paused by mistake and put right the same day: nothing is lost.
    startPlan(false, WED);
    pausePlan(THU);
    resumePlan(THU);
    expect(S.mealplan).toEqual({ from: WED });
  });
  it('a paused plan plans nothing and keeps every change', () => {
    startPlan(false, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED);
    const was = names(THU);
    pausePlan(WED);
    expect(following()).toBe(false);
    expect(names(THU)).toEqual([null, null, null, null]);
    resumePlan(WED);
    expect(following()).toBe(true);
    expect(names(THU)).toEqual(was);
  });
  it('a stopped plan is gone, and starting again starts afresh', () => {
    startPlan(false, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED);
    stopPlan();
    expect('mealplan' in S).toBe(false);
    startPlan(false, THU);
    expect(names(THU)).toEqual(INDIAN_PLANS.veg[10].map((m) => m.name));
  });
  it('does nothing without a plan', () => {
    pausePlan(WED);
    resumePlan();
    setPlanned(WED, 'd', other(WED, 3).name, WED);
    expect('mealplan' in S).toBe(false);
  });
});

describe('the plan and the log', () => {
  it('never touch each other: no food, no water and no target changes with the plan', () => {
    const e = logDish(WED, 'b', findDishes('paneer')[0]);
    S.days[WED].w = 500;
    const log = JSON.stringify(S.days),
      targets = JSON.stringify(S.targets);
    startPlan(false, WED);
    setPlanned(WED, 'b', other(WED, 0).name, WED);
    setPlanned(WED, 'l', null, WED);
    pausePlan(WED);
    resumePlan();
    stopPlan();
    startPlan(true, WED);
    setPlanned(WED, 'd', other(WED, 3).name, WED);
    expect(JSON.stringify(S.days)).toBe(log);
    expect(JSON.stringify(S.targets)).toBe(targets);
    const plan = JSON.stringify(S.mealplan);
    logDish(WED, 'd', plannedDish(WED, 'd')!);
    removeEntry(e.id);
    expect(JSON.stringify(S.mealplan)).toBe(plan);
  });
});

describe('what the day comes to', () => {
  it('is the sum of the numbers on its rows', () => {
    startPlan(false, WED);
    setPlanned(WED, 's', null, WED);
    const day = plannedDay(WED);
    expect(planTotals(day)).toEqual({ kcal: day.reduce((a, d) => a + (d?.kcal ?? 0), 0), protein: day.reduce((a, d) => a + (d?.protein ?? 0), 0) });
    expect(planTotals([null, null])).toEqual({ kcal: 0, protein: 0 });
  });
});

describe('a person who changes how they eat', () => {
  it('is never shown a planned dish they do not eat, and gets it back when they do again', () => {
    S.profile!.diet = 'nonveg';
    startPlan(false, WED);
    const chicken = findDishes('chicken')[0].name;
    setPlanned(THU, 'l', chicken, WED);
    S.profile!.diet = 'veg';
    expect(names(THU)).toEqual(INDIAN_PLANS.veg[10].map((m) => m.name));
    S.profile!.diet = 'nonveg';
    expect(names(THU)[1]).toBe(chicken);
    // In a plan of their own the meal is empty meanwhile.
    stopPlan();
    startPlan(true, WED);
    setPlanned(THU, 'l', chicken, WED);
    S.profile!.diet = 'jain';
    expect(names(THU)).toEqual([null, null, null, null]);
  });
});

describe('a saved plan', () => {
  const plan = () => {
    startPlan(false, WED);
    setPlanned(THU, 'd', other(THU, 3).name, WED);
    setPlanned(THU, 'l', null, WED);
    pausePlan(THU);
    return S.mealplan!;
  };
  it('comes back from a backup as it was', () => {
    const p = plan();
    expect(migrate(JSON.parse(JSON.stringify(S))).mealplan).toEqual(p);
  });
  it('loses only what cannot be read', () => {
    expect(cleanMealPlan(undefined)).toBeUndefined();
    for (const bad of [null, 5, 'plan', [], true]) expect(cleanMealPlan(bad), String(bad)).toBeUndefined();
    const ok = other(THU, 3).name;
    expect(cleanMealPlan({ from: WED, own: 'yes', off: 'soon', days: { [THU]: { d: ok, l: 5, x: 'y', b: '' }, nonsense: { d: ok }, '2026-01-16': 'no', '2026-01-17': {} } })).toEqual({ from: WED, days: { [THU]: { b: '', d: ok } } });
    // A start that cannot be read does not cost the plan.
    expect(cleanMealPlan({ from: 'whenever', own: true, days: { [THU]: { d: ok } } })).toEqual({ from: THU, own: true, days: { [THU]: { d: ok } } });
    expect(cleanMealPlan({ own: true })).toMatchObject({ own: true });
    // Nothing that says there was one: nobody is given a plan by a damaged save.
    for (const none of [{}, { from: 'whenever' }, { days: { [THU]: { d: 5 } } }, { off: 'soon', own: 'yes' }]) expect(cleanMealPlan(none), JSON.stringify(none)).toBeUndefined();
  });
  it('shows nothing for a dish the app does not have', () => {
    startPlan(false, WED);
    S.mealplan!.days = { [THU]: { d: 'A dish of a later version', l: 'constructor' } };
    expect(names(THU)).toEqual(INDIAN_PLANS.veg[10].map((m) => m.name));
  });
  it('goes into the account and comes back on another phone, and so does the end of it', () => {
    const p = plan(),
      rec = toRecords(S).get('profile/mealplan')!;
    expect(rec.data).toEqual({ value: p });
    expect(recName(rec)).toBe('Your meal plan');
    const there = defaultState();
    applyRecord(there, 'profile', 'mealplan', JSON.parse(JSON.stringify(rec.data)));
    expect(there.mealplan).toEqual(p);
    applyRecord(there, 'profile', 'mealplan', null);
    expect('mealplan' in there).toBe(false);
    stopPlan();
    expect(toRecords(S).has('profile/mealplan')).toBe(false);
  });
  it('keeps what two windows of the website changed', () => {
    startPlan(false, WED);
    const was = JSON.parse(JSON.stringify(S)) as State,
      copy = () => JSON.parse(JSON.stringify(was)) as State;
    const mine = copy(),
      theirs = copy(),
      [a, b] = [other(THU, 3).name, other(THU, 1).name];
    mine.mealplan!.days = { [THU]: { d: a } };
    theirs.mealplan!.days = { [THU]: { l: b }, '2026-01-16': { b: '' } };
    expect((merge(was, mine, theirs) as State).mealplan).toEqual({ from: WED, days: { [THU]: { d: a, l: b }, '2026-01-16': { b: '' } } });
  });
});
