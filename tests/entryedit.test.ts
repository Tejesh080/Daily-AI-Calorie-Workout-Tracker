import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate, type Entry } from '../src/state';
import { logQuick, logTime, scaledPlanDay } from '../src/logic';
import { logDish, menuDish } from '../src/menu';
import { mealNutrients } from '../src/data/plan';
import { val } from '../src/nutrients';
import { againFrom, applyDraft, clockOf, draftChanged, draftOf, itemsOf, scaleDraft, setDate, setGrams, setItem, setSlot, setTotal, setValue, slotClock, stampOf } from '../src/entryedit';

const NV = (kcal: number, protein: number, carbs = 0, fat = 0) => [kcal, protein, carbs, fat, ...new Array<number>(25).fill(0)];
const food = (over: Partial<Entry> = {}): Entry => ({ id: 'e1', slot: 'b', name: 'Dal', fid: 172421, g: 100, v: NV(200, 10, 30, 4), t: stampOf('2026-11-26', '09:49'), ...over });

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('time of a logged food', () => {
  it('turns a date and a clock time into a timestamp and back', () => {
    const t = stampOf('2026-11-26', '09:49');
    const d = new Date(t);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 26, 9, 49]);
    expect(clockOf(t)).toBe('09:49');
    expect(clockOf(stampOf('2026-11-26', '23:05'))).toBe('23:05');
  });
  it('stamps food logged for today with the time now, and for another day with a usual time for that meal', () => {
    const now = stampOf('2026-11-26', '10:15');
    expect(logTime('2026-11-26', 'b', now)).toBe(now);
    expect(clockOf(logTime('2026-11-24', 'b', now))).toBe('08:00');
    expect(clockOf(logTime('2026-11-24', 'l', now))).toBe('13:00');
    expect(clockOf(logTime('2026-11-24', 's', now))).toBe('17:00');
    expect(clockOf(logTime('2026-11-24', 'd', now))).toBe('20:00');
    expect(new Date(logTime('2026-11-24', 'd', now)).getDate()).toBe(24);
  });
});

describe('editing a logged food', () => {
  it('starts from a copy, so nothing changes until it is saved', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    expect(d).toMatchObject({ id: 'e1', from: '2026-11-26', date: '2026-11-26', time: '09:49', slot: 'b', name: 'Dal', g: 100 });
    setGrams(d, 150);
    d.name = 'Dal tadka';
    expect(e.g).toBe(100);
    expect(e.name).toBe('Dal');
    expect(val(e.v, 'kcal')).toBe(200);
  });
  it('scales every nutrient when the amount changes', () => {
    const d = draftOf('2026-11-26', food());
    setGrams(d, 150);
    expect(d.g).toBe(150);
    expect(val(d.v, 'kcal')).toBeCloseTo(300);
    expect(val(d.v, 'protein')).toBeCloseTo(15);
    setGrams(d, 0);
    expect(d.g).toBe(150);
  });
  it('scales a quick add, which has no grams, by servings', () => {
    const e = logQuick('2026-11-26', 'd', 'Dinner out', 800, 30, 90, 30);
    const d = draftOf('2026-11-26', e);
    scaleDraft(d, 0.5);
    expect(d.g).toBeNull();
    expect(d.serv).toBe(0.5);
    expect(val(d.v, 'kcal')).toBe(400);
    expect(d.v[10]).toBeNull();
  });
  it('lets calories and macros be typed over, never below zero', () => {
    const d = draftOf('2026-11-26', food());
    setValue(d, 'kcal', 260);
    setValue(d, 'protein', -5);
    expect(val(d.v, 'kcal')).toBe(260);
    expect(val(d.v, 'protein')).toBe(0);
    setGrams(d, 200);
    expect(val(d.v, 'kcal')).toBe(520);
  });
  it('saves the name, meal, amount and time on the same day', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e, food({ id: 'e2', t: stampOf('2026-11-26', '07:00') })] };
    const d = draftOf('2026-11-26', e);
    d.name = '  Dal tadka ';
    d.slot = 'l';
    d.time = '06:30';
    setGrams(d, 50);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    const saved = S.days['2026-11-26'].e.find((x) => x.id === 'e1')!;
    expect(saved).toMatchObject({ name: 'Dal tadka', slot: 'l', g: 50 });
    expect(val(saved.v, 'kcal')).toBe(100);
    expect(clockOf(saved.t)).toBe('06:30');
    expect(S.days['2026-11-26'].e.map((x) => x.id)).toEqual(['e1', 'e2']);
  });
  it('moves the food to another day when the date changes', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    d.date = '2026-11-24';
    d.time = '21:10';
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(S.days['2026-11-26'].e).toHaveLength(0);
    const moved = S.days['2026-11-24'].e[0];
    expect(moved.id).toBe('e1');
    expect(new Date(moved.t).getDate()).toBe(24);
    expect(clockOf(moved.t)).toBe('21:10');
  });
  it('refuses a future day, a bad date and an empty name keeps the old one', () => {
    const e = food();
    S.days['2026-11-26'] = { e: [e] };
    const d = draftOf('2026-11-26', e);
    d.date = '2026-11-27';
    expect(applyDraft(d, '2026-11-26')).toMatch(/future/);
    d.date = 'soon';
    expect(applyDraft(d, '2026-11-26')).toMatch(/date/);
    d.date = '2024-01-01';
    expect(applyDraft(d, '2026-11-26')).toMatch(/last year/);
    d.date = '2026-11-26';
    d.name = '   ';
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(S.days['2026-11-26'].e[0].name).toBe('Dal');
  });
  it('says so when the food was deleted in the meantime', () => {
    const d = draftOf('2026-11-26', food());
    expect(applyDraft(d, '2026-11-26')).toMatch(/no longer/);
  });
});

/** The lunch of the plan's first day, logged. */
const planLunch = (date: string) => logDish(date, 'l', menuDish(scaledPlanDay(0)[1].name)!);
describe('editing what was in a plan meal', () => {
  it('keeps the items of a plan meal when it is logged', () => {
    const e = planLunch('2026-11-26');
    const plan = scaledPlanDay(0)[1];
    expect(e.items).toEqual(plan.items);
    expect(e.items).not.toBe(plan.items);
    expect(itemsOf(e)).toEqual(plan.items);
  });
  it('works the items back out for meals logged before items were kept, while the plan still matches', () => {
    const e = planLunch('2026-11-26');
    delete e.items;
    e.plan = '0-1'; // its place in the plan, as the log had it then
    expect(itemsOf(e)).toEqual(scaledPlanDay(0)[1].items);
    e.g = (e.g ?? 0) + 40;
    expect(itemsOf(e)).toBeUndefined();
    expect(itemsOf(food())).toBeUndefined();
  });
  it('recounts the meal when one item changes or is taken out', () => {
    const e = planLunch('2026-11-26');
    const d = draftOf('2026-11-26', e);
    const before = d.items!.map(([id, g]): [number | string, number] => [id, g]);
    setItem(d, 0, before[0][1] + 50);
    expect(d.items![0][1]).toBe(before[0][1] + 50);
    expect(d.g).toBe(before.reduce((a, x) => a + x[1], 0) + 50);
    expect(d.v).toEqual(mealNutrients(d.items!));
    const n = d.items!.length;
    setItem(d, 1, 0);
    expect(d.items).toHaveLength(n - 1);
    expect(d.v).toEqual(mealNutrients(d.items!));
    expect(e.items).toEqual(before);
  });
  it('never removes the last item', () => {
    const e = planLunch('2026-11-26');
    const d = draftOf('2026-11-26', e);
    while (d.items!.length > 1) setItem(d, 0, 0);
    setItem(d, 0, 0);
    expect(d.items).toHaveLength(1);
  });
  it('scales the whole meal by its grams, each food keeping its share', () => {
    const e = planLunch('2026-11-26');
    const d = draftOf('2026-11-26', e);
    const kcal = val(d.v, 'kcal'),
      from = d.items!.map(([id, g]): [number | string, number] => [id, g]);
    setTotal(d, 250);
    expect(d.g).toBe(250);
    expect(d.items!.reduce((a, x) => a + x[1], 0)).toBe(250);
    expect(val(d.v, 'kcal') / kcal).toBeCloseTo(250 / e.g!, 1);
    expect(d.v).toEqual(mealNutrients(d.items!));
    // "2" on the way to "250" leaves nothing of the small foods, so every figure is worked out from the foods as they were.
    const typed = draftOf('2026-11-26', e);
    for (const g of [2, 25, 250]) setTotal(typed, g, from);
    expect(typed.items).toEqual(d.items);
  });
  it('saves the changed items with the meal', () => {
    const e = planLunch('2026-11-26');
    const d = draftOf('2026-11-26', e);
    setItem(d, 0, 0);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    const saved = S.days['2026-11-26'].e[0];
    expect(saved.items).toEqual(d.items);
    expect(saved.v).toEqual(mealNutrients(d.items!));
  });
});

describe('old saves', () => {
  it('still load and edit meals logged before items and times could be changed', () => {
    const old = { v: 2, days: { '2026-11-20': { e: [{ id: 'o1', slot: 'd', name: 'Rajma chawal', fid: null, g: 400, v: NV(600, 25), plan: '2-3', t: 0 }] } } };
    setState(migrate(old));
    const e = S.days['2026-11-20'].e[0];
    const d = draftOf('2026-11-20', e);
    expect(d.items).toBeUndefined();
    setGrams(d, 200);
    expect(applyDraft(d, '2026-11-26')).toBeNull();
    expect(val(S.days['2026-11-20'].e[0].v, 'kcal')).toBe(300);
  });
});

describe('moving a whole meal in one go', () => {
  const T = '2026-11-26';
  const Y = '2026-11-25';
  const lunch = () => {
    S.days[Y] = {
      e: [
        food({ id: 'a', slot: 'l', name: 'Roti', t: stampOf(Y, '13:00') }),
        food({ id: 'b', slot: 'l', name: 'Dal tadka', t: stampOf(Y, '13:01') }),
        food({ id: 'c', slot: 'l', name: 'Raita', t: stampOf(Y, '13:02') }),
        food({ id: 'x', slot: 'd', name: 'Khichdi', t: stampOf(Y, '20:00') }),
      ],
    };
  };
  const names = (date: string, slot: string) => (S.days[date]?.e ?? []).filter((e) => e.slot === slot).map((e) => e.name);

  it('gives every food of the meal the new time and keeps their order', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'l', time: '14:15' }, T)).toBe(3);
    const l = S.days[Y].e.filter((e) => e.slot === 'l');
    expect(l.map((e) => clockOf(e.t))).toEqual(['14:15', '14:15', '14:15']);
    expect(l.map((e) => e.name)).toEqual(['Roti', 'Dal tadka', 'Raita']);
    expect(names(Y, 'd')).toEqual(['Khichdi']); // other meals are left alone
  });
  it('moves the meal to another meal and day, each food keeping its own clock time when none is given', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: T, slot: 'd' }, T)).toBe(3);
    expect(names(Y, 'l')).toEqual([]);
    expect(names(T, 'd')).toEqual(['Roti', 'Dal tadka', 'Raita']);
    expect(S.days[T].e.map((e) => clockOf(e.t))).toEqual(['13:00', '13:01', '13:02']);
    expect(new Date(S.days[T].e[0].t).getDate()).toBe(26);
  });
  it('joins the foods already in the meal it goes to', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'd' }, T)).toBe(3);
    expect(names(Y, 'd')).toEqual(['Roti', 'Dal tadka', 'Raita', 'Khichdi']);
  });
  it('puts the meal after the foods already eaten at the time it is given, keeping its own order', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'd', time: '20:00' }, T)).toBe(3);
    expect(names(Y, 'd')).toEqual(['Khichdi', 'Roti', 'Dal tadka', 'Raita']);
    expect(S.days[Y].e.map((e) => clockOf(e.t))).toEqual(['20:00', '20:00', '20:00', '20:00']);
  });
  it('moves nothing and says why for a future day, a day too far back or an empty meal', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: '2026-11-27', slot: 'l' }, T)).toBe('You can’t log food for a future day');
    expect(moveMeal({ date: Y, slot: 'l' }, { date: '2024-01-01', slot: 'l' }, T)).toBe('Pick a day in the last year');
    expect(moveMeal({ date: Y, slot: 's' }, { date: T, slot: 's' }, T)).toBe('There is nothing in that meal to move');
    expect(names(Y, 'l')).toEqual(['Roti', 'Dal tadka', 'Raita']);
  });
});

describe('copying a whole meal', () => {
  const T = '2026-11-26';
  const Y = '2026-11-25';
  const lunch = () => {
    S.days[Y] = {
      e: [
        food({ id: 'a', slot: 'l', name: 'Roti', t: stampOf(Y, '13:00'), x: ['iron', 'zinc'], est: { from: 'Roti', k: ['fibre'] } }),
        food({ id: 'b', slot: 'l', name: 'Plan lunch', t: stampOf(Y, '13:01'), items: [['x', 50]], plan: 'b1' }),
        food({ id: 'x', slot: 'd', name: 'Khichdi', t: stampOf(Y, '20:00') }),
      ],
    };
  };
  const names = (date: string, slot: string) => (S.days[date]?.e ?? []).filter((e) => e.slot === slot).map((e) => e.name);

  it('keeps the originals and adds copies with new ids at the chosen day, meal and time', async () => {
    const { copyMeal } = await import('../src/entryedit');
    lunch();
    const before = JSON.parse(JSON.stringify(S.days[Y].e));
    expect(copyMeal({ date: Y, slot: 'l' }, { date: T, slot: 'b', time: '08:30' }, T)).toBe(2);
    expect(S.days[Y].e).toEqual(before);
    const c = S.days[T].e;
    expect(c.map((e) => e.name)).toEqual(['Roti', 'Plan lunch']);
    expect(c.every((e) => e.slot === 'b' && clockOf(e.t) === '08:30')).toBe(true);
    expect(new Set([...c.map((e) => e.id), 'a', 'b']).size).toBe(4);
    expect(c[0].v).toEqual(before[0].v);
    expect(c[0].v).not.toBe(S.days[Y].e[0].v);
    expect(c[0].x).toEqual(['iron', 'zinc']);
    expect(c[0].est).toEqual({ from: 'Roti', k: ['fibre'] });
    expect(c[1].items).toEqual([['x', 50]]);
  });
  it('copies into the same day, meal and time to double a meal', async () => {
    const { copyMeal } = await import('../src/entryedit');
    lunch();
    expect(copyMeal({ date: Y, slot: 'l' }, { date: Y, slot: 'l', time: '13:00' }, T)).toBe(2);
    expect(names(Y, 'l')).toHaveLength(4);
    expect(S.days[Y].e.filter((e) => e.name === 'Roti')).toHaveLength(2);
  });
  it('refuses a future day, a day too far back and an empty meal, and adds nothing', async () => {
    const { copyMeal } = await import('../src/entryedit');
    lunch();
    expect(copyMeal({ date: Y, slot: 'l' }, { date: '2026-11-27', slot: 'l' }, T)).toBe('You can’t log food for a future day');
    expect(copyMeal({ date: Y, slot: 'l' }, { date: '2024-01-01', slot: 'l' }, T)).toBe('Pick a day in the last year');
    expect(copyMeal({ date: Y, slot: 's' }, { date: T, slot: 's' }, T)).toBe('There is nothing in that meal to copy');
    expect(S.days[T]).toBeUndefined();
  });
  it('leaves moving as it was', async () => {
    const { moveMeal } = await import('../src/entryedit');
    lunch();
    expect(moveMeal({ date: Y, slot: 'l' }, { date: T, slot: 'b', time: '08:30' }, T)).toBe(2);
    expect(names(Y, 'l')).toEqual([]);
    expect(names(T, 'b')).toEqual(['Roti', 'Plan lunch']);
  });
});

describe('logging a changed food again today', () => {
  const T = '2026-11-26';
  const Y = '2026-11-25';
  const oats = () => food({ id: 'oats', name: 'Oats', fid: 173904, g: 60, v: NV(120, 6, 20, 2), t: stampOf(Y, '07:40') });

  it('logs what is on screen, not what was saved, and leaves the saved food alone', () => {
    const e = oats();
    S.days[Y] = { e: [e] };
    const d = draftOf(Y, e);
    setGrams(d, 80);
    d.name = 'Oats with milk';
    const now = stampOf(T, '10:15');
    const copy = againFrom(d, T, now)!;
    expect(S.days[T].e).toEqual([copy]);
    expect(copy).toMatchObject({ name: 'Oats with milk', slot: 'b', fid: 173904, g: 80, t: now });
    expect(copy.id).not.toBe('oats');
    expect(val(copy.v, 'kcal')).toBe(160);
    expect(S.days[Y].e).toEqual([e]);
    expect(e).toMatchObject({ name: 'Oats', g: 60 });
    expect(val(e.v, 'kcal')).toBe(120);
  });
  it('goes into the meal on screen, at that meal\'s usual time when today is not the clock\'s day', () => {
    const e = oats();
    S.days[Y] = { e: [e] };
    const d = draftOf(Y, e);
    d.slot = 'l';
    const copy = againFrom(d, T)!;
    expect(copy.slot).toBe('l');
    expect(clockOf(copy.t)).toBe('13:00');
    expect(new Date(copy.t).getDate()).toBe(26);
  });
  it('copies a plan meal\'s changed items and an estimate, never sharing them with the draft', () => {
    const e = planLunch(Y);
    const d = draftOf(Y, e);
    setItem(d, 0, d.items![0][1] + 50);
    const copy = againFrom(d, T)!;
    expect(copy.items).toEqual(d.items);
    expect(copy.items).not.toBe(d.items);
    expect(copy.v).toEqual(mealNutrients(d.items!));
    expect(e.items).not.toEqual(d.items);
    const q = logQuick(Y, 'd', 'Dinner out', 800, 30, 90, 30);
    q.est = { from: 'Thali', k: ['fibre'] };
    const qd = draftOf(Y, q);
    const qc = againFrom(qd, T)!;
    expect(qc.est).toEqual({ from: 'Thali', k: ['fibre'] });
    expect(qc.est).not.toBe(qd.est);
  });
  it('does nothing when the food was deleted in the meantime', () => {
    const d = draftOf(Y, oats());
    expect(againFrom(d, T)).toBeNull();
    expect(S.days[T]).toBeUndefined();
  });
});

describe('changing the meal of a logged food', () => {
  const T = '2026-11-26';
  const Y = '2026-11-25';
  const day = () => {
    S.days[Y] = {
      e: [
        food({ id: 'milk', slot: 'b', name: 'Milk', t: stampOf(Y, '07:40') }),
        food({ id: 'chicken', slot: 'l', name: 'Chicken', t: stampOf(Y, '12:50') }),
        food({ id: 'rice', slot: 'l', name: 'Rice', t: stampOf(Y, '13:10') }),
      ],
    };
  };

  it('finds the time of the earliest other food in that meal', () => {
    day();
    expect(slotClock(Y, 'l', ['milk'])).toBe('12:50');
    expect(slotClock(Y, 'l', ['chicken'])).toBe('13:10');
  });
  it('uses the usual time for an empty meal, never later than now on today', () => {
    day();
    expect(slotClock(Y, 's', [])).toBe('17:00');
    expect(slotClock(Y, 'b', ['milk'])).toBe('08:00');
    const now = stampOf(T, '10:15');
    expect(slotClock(T, 'b', [], now)).toBe('08:00');
    expect(slotClock(T, 'd', [], now)).toBe('10:15');
  });
  it('saves a food moved to lunch at lunch\'s time, below breakfast', () => {
    day();
    const d = draftOf(Y, S.days[Y].e[0]);
    setSlot(d, 'l');
    expect(d.time).toBe('12:50');
    expect(applyDraft(d, T)).toBeNull();
    const milk = S.days[Y].e.find((e) => e.id === 'milk')!;
    expect(milk.slot).toBe('l');
    expect(clockOf(milk.t)).toBe('12:50');
    // It joins the end of the foods already eaten at that minute, not the front.
    expect(S.days[Y].e.map((e) => e.name)).toEqual(['Chicken', 'Milk', 'Rice']);
  });
  it('goes back to its own time when it goes back to its own meal', () => {
    day();
    const d = draftOf(Y, S.days[Y].e[0]);
    setSlot(d, 'l');
    setSlot(d, 'b');
    expect(d.time).toBe('07:40');
  });
  it('keeps a time that was typed in', () => {
    day();
    const d = draftOf(Y, S.days[Y].e[0]);
    d.time = '11:30';
    setSlot(d, 'l', true);
    expect(d).toMatchObject({ slot: 'l', time: '11:30' });
  });
  it('takes the meal\'s time on the day picked, when the date was changed first', () => {
    day();
    S.days[T] = { e: [food({ id: 'dal', slot: 'd', name: 'Dal', t: stampOf(T, '19:05') })] };
    const d = draftOf(Y, S.days[Y].e[0]);
    d.date = T;
    setSlot(d, 'd');
    expect(d.time).toBe('19:05');
  });
  it('takes the meal\'s time on the new day when the date is changed after the meal, never later than now', () => {
    day();
    S.days[Y].e.push(food({ id: 'paneer', slot: 'd', name: 'Paneer', t: stampOf(Y, '19:30') }));
    const d = draftOf(Y, S.days[Y].e[0]);
    setSlot(d, 'd');
    expect(d.time).toBe('19:30');
    const now = stampOf(T, '10:00');
    setDate(d, T, false, now);
    expect(d).toMatchObject({ date: T, slot: 'd', time: '10:00' });
    setDate(d, Y, false, now);
    expect(d.time).toBe('19:30');
  });
  it('keeps the time when only the day changes, and a typed time whatever changes', () => {
    day();
    const d = draftOf(Y, S.days[Y].e[0]);
    setDate(d, T, false, stampOf(T, '10:00'));
    expect(d).toMatchObject({ date: T, slot: 'b', time: '07:40' });
    const typed = draftOf(Y, S.days[Y].e[0]);
    typed.time = '11:30';
    setSlot(typed, 'd', true);
    setDate(typed, T, true, stampOf(T, '10:00'));
    expect(typed).toMatchObject({ date: T, slot: 'd', time: '11:30' });
    // A half-typed date changes nothing else.
    setDate(d, '2026-11', false);
    expect(d.time).toBe('07:40');
  });
  it('keeps a moved food in its place when it is saved again with a new amount', () => {
    // Food logged for today carries the seconds of the moment it was logged, so it is not on the minute.
    S.days[Y] = {
      e: [
        food({ id: 'milk', slot: 'b', name: 'Milk', t: stampOf(Y, '07:40') + 23000 }),
        food({ id: 'chicken', slot: 'l', name: 'Chicken', t: stampOf(Y, '12:50') + 37000 }),
        food({ id: 'rice', slot: 'l', name: 'Rice', t: stampOf(Y, '13:10') }),
      ],
    };
    const d = draftOf(Y, S.days[Y].e[0]);
    setSlot(d, 'l');
    expect(applyDraft(d, T)).toBeNull();
    const names = () => S.days[Y].e.map((e) => e.name);
    expect(names()).toEqual(['Chicken', 'Milk', 'Rice']);
    const milk = S.days[Y].e[1];
    const t = milk.t;
    const again = draftOf(Y, milk);
    setGrams(again, 150);
    expect(applyDraft(again, T)).toBeNull();
    expect(names()).toEqual(['Chicken', 'Milk', 'Rice']);
    expect(milk).toMatchObject({ g: 150, t });
  });
  it('keeps the exact time, seconds included, when the day and the clock time are not changed', () => {
    const t = stampOf(Y, '07:40') + 23456;
    S.days[Y] = { e: [food({ id: 'milk', name: 'Milk', t })] };
    const d = draftOf(Y, S.days[Y].e[0]);
    setGrams(d, 50);
    setSlot(d, 's', true);
    expect(applyDraft(d, T)).toBeNull();
    expect(S.days[Y].e[0]).toMatchObject({ slot: 's', g: 50, t });
  });
});

describe('unsaved changes in the edit sheet', () => {
  const start = () => draftOf('2026-11-26', food());
  it('is unchanged for a fresh copy and after a value is typed back', () => {
    const a = start();
    expect(draftChanged(a, start())).toBe(false);
    const b = start();
    setGrams(b, 150);
    expect(draftChanged(a, b)).toBe(true);
    setGrams(b, 100);
    expect(draftChanged(a, b)).toBe(false);
    setValue(b, 'protein', 12);
    setValue(b, 'protein', 10);
    expect(draftChanged(a, b)).toBe(false);
  });
  it('tolerates floating point noise', () => {
    const a = start();
    const b = start();
    b.v[0] = 200 + 1e-9;
    expect(draftChanged(a, b)).toBe(false);
  });
  it('sees a change of name, amount, nutrient, meal, date or time', () => {
    const a = start();
    const edits: ((d: ReturnType<typeof start>) => void)[] = [
      (d) => (d.name = 'Dal fry'),
      (d) => setGrams(d, 120),
      (d) => setValue(d, 'carbs', 31),
      (d) => (d.slot = 'l'),
      (d) => (d.date = '2026-11-25'),
      (d) => (d.time = '10:30'),
    ];
    for (const f of edits) {
      const b = start();
      f(b);
      expect(draftChanged(a, b)).toBe(true);
    }
  });
  it('sees a change to a plan meal item', () => {
    const base = start();
    base.items = [[1, 100]];
    const b = { ...base, items: [[1, 150]] as [number, number][] };
    expect(draftChanged(base, b)).toBe(true);
    expect(draftChanged(base, { ...base, items: [[1, 100]] })).toBe(false);
  });
});
