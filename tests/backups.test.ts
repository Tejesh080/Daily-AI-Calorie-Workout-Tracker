import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { backupSummary, isValidBackup, migrate, type State } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { activePlan, scaledPlanDay, dayTotals, sessionName, isGymSession, trainedDates } from '../src/logic';
import { planOf, programme, rirOf } from '../src/session';
import { stepGoal, stepsShown, stepsDone } from '../src/steps';
import { waterGoal, waterOf } from '../src/water';
import { widgetData } from '../src/widget';
import { foodLogCsv } from '../src/export';
import { draftOf } from '../src/entryedit';
import { applyRecord, toRecords } from '../src/sync/records';
import { logDays, weekSummary } from '../src/foodlog';
import { lastGrams } from '../src/usage';
import { mealLines } from '../src/dish';
import { brokenNumbers } from '../src/datacheck';
import { INDIAN_PLANS } from '../src/data/plan';
import { dietOf } from '../src/nutrients';

// Backups, the app's own save and sync records written by older versions must keep loading, and every screen must
// work on them. Each test below is a State field added since November: a save from before it, and odd values a
// hand-edited or broken backup could hold.

const v = (kcal: number, protein = 0) => NKEYS.map((k) => (k === 'kcal' ? kcal : k === 'protein' ? protein : 0));
const T = '2026-11-28';

/** A backup as the app wrote it on 25 November: before steps counts, water, programme edits, usage, rir and plans on workouts. */
function nov25(): unknown {
  return JSON.parse(
    JSON.stringify({
      v: 2,
      profile: { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' },
      targets: { kcal: 2200, protein: 160, carbs: 220, fat: 60, fibre: 30 },
      prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: 'INR', adjusted: '2026-11-20' },
      days: {
        '2026-11-24': { e: [{ id: 'a1', slot: 'b', name: 'Poha', fid: 12, g: 150, v: v(250, 6), t: Date.parse('2026-11-24T08:00') }], steps: 1 },
        '2026-11-25': { e: [{ id: 'a2', slot: 'l', name: 'Plan lunch', fid: null, g: null, v: v(600, 40), plan: '2-1', t: Date.parse('2026-11-25T13:00') }] },
      },
      weights: { '2026-11-24': 99.4, '2026-11-25': 99.1 },
      myFoods: [],
      recent: [],
      shop: { items: [], have: {}, trim: false, checked: '2026-11-24' },
      lifts: {
        old: { id: 'old', day: 'UA', date: '2026-11-24', ex: { bench: [{ kg: 60, r: 8, ok: 1 }] }, t0: 1, t1: 2, done: 1 },
        open: { id: 'open', day: 'LA', date: '2026-11-25', ex: { squat: [{ kg: 80, r: '', ok: 0 }] }, t0: 3, done: 0 },
      },
      active: 'open',
      prep: {},
    }),
  );
}

const load = (raw: unknown) => {
  const s = migrate(raw);
  // An old or damaged save is no fault of the app, so none of them may sound like one.
  expect(brokenNumbers(s)).toEqual([]);
  setState(s);
  return s;
};

describe('a backup from 25 November', () => {
  it('loads with every newer field at its default', () => {
    const s = load(nov25());
    expect(s.used).toEqual({});
    expect(s.prog).toBeUndefined();
    expect(programme().order).toEqual(['UA', 'LA', 'UB', 'LB']);
    expect(stepGoal(s.prefs)).toBe(10000);
    expect(waterGoal(s.prefs)).toBe(2000);
    expect(s.prefs.health).toBeUndefined();
  });

  it('keeps old step ticks as done, with no water', () => {
    const s = load(nov25());
    const L = s.days['2026-11-24'];
    expect(stepsDone(L, 10000)).toBe(true);
    expect(stepsShown(L, 10000)).toBe(10000);
    expect(waterOf(L)).toBe(0);
  });

  it('freezes finished workouts with the programme of the day, and the open one still has its exercises', () => {
    const s = load(nov25());
    expect(s.lifts.old.plan?.[0][0]).toBe('bench');
    expect(sessionName(s.lifts.old)).toBe('Upper body A');
    expect(isGymSession(s.lifts.old)).toBe(true);
    expect(planOf(s.lifts.open).length).toBeGreaterThan(0);
    expect(rirOf(s.lifts.old.ex.bench[0])).toBeNull();
    expect(trainedDates('2026-11-24').size).toBe(1);
  });

  it('works on every screen that reads the data', () => {
    const s = load(nov25());
    expect(Math.round(dayTotals('2026-11-25')[0] ?? 0)).toBe(600);
    expect(logDays().map((d) => d.date)).toEqual(['2026-11-25', '2026-11-24']);
    expect(weekSummary(T).days).toBe(2);
    expect(widgetData(s, '2026-11-25').water).toBe('0 ml of 2 L water');
    expect(foodLogCsv(s.days).split('\n').length).toBeGreaterThan(2);
    expect(lastGrams(s.used, { id: 12, name: 'Poha', src: 'i', v: v(160), portions: [['1 plate', 150]] })).toBeGreaterThan(0);
  });

  it('an Australian dollars save loads with the diet plan, scaled to its target, and keeps its logged food', () => {
    const raw = nov25() as { prefs: { currency: string } };
    raw.prefs.currency = 'AUD';
    const s = load(raw);
    expect(s.prefs.currency).toBe('AUD');
    expect(activePlan(s)).toBe(INDIAN_PLANS[dietOf(s.profile ?? {})]);
    const kcal = scaledPlanDay(0, s).reduce((a: number, m) => a + (m.v?.[NKEYS.indexOf('kcal')] ?? 0), 0);
    expect(Math.abs(kcal - s.targets.kcal)).toBeLessThan(s.targets.kcal * 0.06);
    expect(s.days['2026-11-25'].e[0].name).toBe('Plan lunch');
  });

  it('keeps an old plan meal and an old prep tick working now the plan runs four weeks', () => {
    const raw = nov25() as { prep: Record<string, Record<string, number>> };
    raw.prep = { '2026-11-23': { 0: 1 } };
    const s = load(raw);
    // Plan day 2 of the first week is still plan day 2: the old entry points at the same meal.
    const e = s.days['2026-11-25'].e[0];
    expect(e.plan).toBe('2-1');
    expect(scaledPlanDay(2, s)[1].name).toBe(INDIAN_PLANS.veg[2][1].name);
    expect(draftOf('2026-11-25', e).name).toBe('Plan lunch');
    // Ticks kept under their week's Monday stay there; a new week's list starts clear.
    expect(s.prep['2026-11-23']).toEqual({ 0: 1 });
    expect(s.prep['2026-11-30']).toBeUndefined();
  });

  it('opens an old plan meal for editing, though it was saved before meals kept their items', () => {
    const s = load(nov25());
    const d = draftOf('2026-11-25', s.days['2026-11-25'].e[0]);
    expect(d.name).toBe('Plan lunch');
  });

  it('syncs: its records rebuild the same state', () => {
    const s = load(nov25());
    const recs = toRecords(s);
    const fresh = migrate({ ...(nov25() as object), days: {}, weights: {}, lifts: {} }) as State;
    for (const r of recs.values()) applyRecord(fresh, r.kind, r.id, r.data);
    expect(Object.keys(fresh.days).sort()).toEqual(Object.keys(s.days).sort());
    expect(fresh.weights).toEqual(s.weights);
    // The workout in progress stays on this phone; finished ones sync.
    expect(Object.keys(fresh.lifts)).toEqual(['old']);
    expect(fresh.days['2026-11-24'].steps).toBe(1);
  });
});

describe('a damaged or hand-edited backup', () => {
  /** Everything a screen reads must still be the right type after loading. */
  function broken(): unknown {
    const b = nov25() as Record<string, any>;
    b.days['2026-11-26'] = { steps: 1 }; // no food list
    b.days['2026-11-27'] = { e: null, st: '7000', w: '500' }; // numbers as text
    b.days['bad'] = 'x';
    b.days['2026-11-24'].e.push(null, { id: 'z', slot: 'b', name: 'No numbers', fid: null, g: null, t: 5 });
    b.lifts.junk = 'x';
    b.lifts.noex = { id: 'noex', day: 'UB', date: '2026-11-26', t0: 1, t1: 2, done: 1 };
    b.prefs.gymDays = 'mon';
    b.prefs.stepGoal = 'lots';
    b.prefs.waterGoal = -5;
    b.prefs.heightUnit = 'furlongs';
    b.prefs.move = 'swim';
    b.used = [1, 2];
    b.active = 'missing';
    return b;
  }

  it('loads, keeping every day and workout that can be read', () => {
    const s = load(broken());
    for (const L of Object.values(s.days)) expect(Array.isArray(L.e)).toBe(true);
    expect(s.days.bad).toBeUndefined();
    expect(s.days['2026-11-26'].e).toEqual([]);
    expect(stepsDone(s.days['2026-11-26'], 10000)).toBe(true);
    expect(s.days['2026-11-24'].e.map((e) => e.name)).toEqual(['Poha', 'No numbers']);
    expect(s.days['2026-11-24'].e[1].v).toEqual([]);
    expect(dayTotals('2026-11-24')[0]).toBe(250);
    expect(s.lifts.junk).toBeUndefined();
    expect(s.lifts.noex.ex).toEqual({});
    expect(Array.isArray(s.prefs.gymDays)).toBe(true);
    expect(s.used).toEqual({});
    expect(s.active).toBeNull();
  });

  it('reads how the person likes to move as gym when it is missing or makes no sense (prefs.move, added 21 December)', async () => {
    const { moveOf } = await import('../src/state');
    expect(load(broken()).prefs.move).toBeUndefined();
    expect(moveOf(load(broken()).prefs)).toBe('gym');
    expect(moveOf(load(nov25()).prefs)).toBe('gym');
    const b = broken() as Record<string, any>;
    b.prefs.move = 'walk';
    expect(load(b).prefs.move).toBe('walk');
  });
  it('has no check-in dismissed (prefs.ckSeen, added 13 December)', () => {
    expect(load(broken()).prefs.ckSeen).toBeUndefined();
  });
  it('keeps a good chosen lifts list and drops junk from it', () => {
    const b = broken() as Record<string, any>;
    b.prefs.lifts = ['bench', 'bench', 7, 'u:Curl', null, 'squat', 'a', 'b', 'c', 'd', 'e', 'f'];
    expect(load(b).prefs.lifts).toEqual(['bench', 'u:Curl', 'squat', 'a', 'b', 'c', 'd', 'e']);
    b.prefs.lifts = 'bench';
    expect(load(b).prefs.lifts).toBeUndefined();
    b.prefs.lifts = [];
    expect(load(b).prefs.lifts).toEqual([]);
    expect(load(nov25()).prefs.lifts).toBeUndefined();
  });

  it('reads numbers saved as text, and ignores values that make no sense', () => {
    const s = load(broken());
    expect(stepsShown(s.days['2026-11-27'], stepGoal(s.prefs))).toBe(7000);
    expect(waterOf(s.days['2026-11-27'])).toBe(500);
    expect(stepGoal(s.prefs)).toBe(10000);
    expect(waterGoal(s.prefs)).toBe(2000);
    expect(s.prefs.heightUnit).toBeUndefined();
  });

  it('works on the screens that read the data', () => {
    const s = load(broken());
    expect(() => logDays()).not.toThrow();
    expect(() => widgetData(s, '2026-11-27')).not.toThrow();
    expect(() => foodLogCsv(s.days)).not.toThrow();
    expect(() => toRecords(s)).not.toThrow();
    expect(() => trainedDates('2026-11-26')).not.toThrow();
    expect(planOf(S.lifts.noex).length).toBeGreaterThan(0);
  });

  it('still loads nothing at all, or something that is not a save, as a new start', () => {
    for (const raw of [null, undefined, 'x', 3, []]) expect(migrate(raw).days).toEqual({});
  });
});

describe('sync records from a phone on an older version', () => {
  it('freezes a finished workout that came without its exercise list, like a backup does', () => {
    const s = load(nov25());
    // The person has changed Upper body A on this phone since.
    s.prog = { order: ['UA'], s: { UA: { n: 'My upper', t: '', x: [['curl', 3, '10-12', 60]] } } };
    applyRecord(s, 'session', 'w9', { id: 'w9', day: 'UA', date: '2026-11-20', ex: { bench: [{ kg: 60, r: 8, ok: 1 }] }, t0: 1, t1: 2, done: 1 });
    expect(planOf(s.lifts.w9)[0][0]).toBe('bench');
    expect(sessionName(s.lifts.w9)).toBe('Upper body A');
  });
  it('ignores a workout record it cannot read', () => {
    const s = load(nov25());
    applyRecord(s, 'session', 'bad', { nonsense: true });
    expect(s.lifts.bad).toBeUndefined();
  });
  it('reads a food record whose numbers were saved as text', () => {
    const s = load(nov25());
    applyRecord(s, 'entry', 'e9', { id: 'e9', slot: 'd', name: 'Dal', fid: null, g: null, v: ['300', 'x'], t: 9, day: '2026-11-26' });
    const e = s.days['2026-11-26'].e[0];
    expect(e.v).toEqual([300, null]);
    expect(Math.round(dayTotals('2026-11-26')[0] ?? 0)).toBe(300);
  });
});

describe('estimated nutrients (Entry.est, added 29 November)', () => {
  it('travel through sync with the food, and a broken mark is dropped', () => {
    const s = load(nov25());
    applyRecord(s, 'entry', 'e10', { id: 'e10', slot: 'l', name: 'Rice bowl', fid: null, g: 375, v: [600, 30, 60, 25], t: 9, day: '2026-11-27', est: { from: 'Butter chicken', k: ['iron', 'zinc'] } });
    applyRecord(s, 'entry', 'e11', { id: 'e11', slot: 'l', name: 'Odd', fid: null, g: null, v: [100], t: 10, day: '2026-11-27', est: { k: 'iron' } });
    const [a, b] = s.days['2026-11-27'].e;
    expect(a.est).toEqual({ from: 'Butter chicken', k: ['iron', 'zinc'] });
    expect(b.est).toBeUndefined();
    const back = [...toRecords(s).values()].find((r) => r.id === 'e10')!;
    expect(back.data.est).toEqual({ from: 'Butter chicken', k: ['iron', 'zinc'] });
  });
});

describe('a meal read as one (Entry.dish, added 23 December)', () => {
  const two = () => ['Rajma', 'Rice'].map((name, i) => ({ id: `d${i}`, slot: 'l', name, fid: 9000002 + i, g: 150, v: v(200), dish: { id: 'm1', n: 'Rajma chawal' }, t: Date.parse('2026-11-25T14:00') + i }));
  const withMeal = () => {
    const raw = nov25() as { days: Record<string, { e: unknown[] }> };
    raw.days['2026-11-25'].e.push(...two());
    return raw;
  };
  it('is not in an old backup, whose foods stay lines of their own', () => {
    const s = load(nov25());
    expect(Object.values(s.days).flatMap((d) => mealLines(d.e)).map((l) => l.dish)).toEqual([null, null]);
  });
  it('loads and travels through sync', () => {
    const s = load(withMeal());
    expect(mealLines(s.days['2026-11-25'].e).map((l) => l.dish?.n)).toEqual([undefined, 'Rajma chawal']);
    const other = migrate({ days: {} });
    for (const r of toRecords(s).values()) applyRecord(other, r.kind, r.id, JSON.parse(JSON.stringify(r.data)));
    expect(other.days['2026-11-25'].e.map((e) => e.dish)).toEqual(s.days['2026-11-25'].e.map((e) => e.dish));
  });
  it('is dropped when it cannot be read, and the food is kept', () => {
    const raw = withMeal();
    Object.assign(raw.days['2026-11-25'].e[1] as object, { dish: { id: {}, n: 3 } });
    const s = load(raw);
    expect(s.days['2026-11-25'].e.map((e) => e.name)).toEqual(['Plan lunch', 'Rajma', 'Rice']);
    expect(s.days['2026-11-25'].e[1]).not.toHaveProperty('dish');
  });
});

describe('what a backup holds, shown before it is restored', () => {
  it('counts the food days, finished workouts and weigh-ins of a backup from 25 November, and its last day', () => {
    expect(backupSummary(migrate(nov25()))).toEqual({ foodDays: 2, lastDay: '2026-11-25', workouts: 1, weighIns: 2 });
  });

  it('takes the last day from whatever was logged last, a weigh-in included', () => {
    const b = nov25() as Record<string, any>;
    b.weights['2026-11-27'] = 98.8;
    expect(backupSummary(migrate(b)).lastDay).toBe('2026-11-27');
  });

  it('counts only what a damaged backup still has that can be read', () => {
    const b = nov25() as Record<string, any>;
    b.days['2026-11-26'] = { e: null };
    b.days.bad = { e: [{ name: 'x' }] };
    b.weights.later = 80;
    b.lifts.junk = 'x';
    b.lifts.odd = { id: 'odd', day: 'UB', date: 'soon', ex: {}, t0: 1, t1: 2, done: 1 };
    expect(() => backupSummary(migrate(b))).not.toThrow();
    // the workout dated "soon" cannot be shown on any day, so it is left out, and not counted either
    expect(backupSummary(migrate(b))).toEqual({ foodDays: 2, lastDay: '2026-11-25', workouts: 1, weighIns: 2 });
  });

  it('takes the day of a workout from when it started when the date itself cannot be read', () => {
    const b = nov25() as Record<string, any>;
    b.lifts.odd = { id: 'odd', day: 'UB', date: 'soon', ex: {}, t0: new Date(2026, 10, 27, 18).getTime(), t1: 2, done: 1 };
    expect(migrate(b).lifts.odd.date).toBe('2026-11-27');
  });

  it('is all zeros, without throwing, for a backup with nothing that can be read', () => {
    const b = { days: { bad: 'x', '2026-11-30': { e: null } }, weights: { '2026-11-30': 'heavy' }, lifts: { a: 'x' }, targets: null };
    expect(isValidBackup(b)).toBe(true);
    expect(backupSummary(migrate(b))).toEqual({ foodDays: 0, lastDay: null, workouts: 0, weighIns: 0 });
    expect(backupSummary({} as State)).toEqual({ foodDays: 0, lastDay: null, workouts: 0, weighIns: 0 });
  });

  it('only reads the backup it summarises, and changes nothing in it', () => {
    const s = migrate(nov25());
    const before = JSON.stringify(s);
    backupSummary(s);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('restoring a backup asks first', () => {
  // The views have no DOM tests, so these read the handlers: going back to replacing the data on pick fails here.
  const src = readFileSync('src/views/settings.ts', 'utf8');
  const from = (start: string, end: string) => {
    const i = src.indexOf(start);
    expect(i, start).toBeGreaterThan(-1);
    return src.slice(i, src.indexOf(end, i));
  };
  it('runs a picked file through migrate() into a waiting copy and asks, changing nothing yet', () => {
    const pick = from("if (t.id !== 'importf'", '\n});');
    expect(pick).toContain('restoring = migrate(d);');
    expect(pick).toContain("openSheet('restore')");
    expect(pick).not.toContain('setState(');
  });
  it('replaces the data only from Restore backup in the sheet, with the copy that was shown', () => {
    expect(from('async restoreok()', '\n  },')).toMatch(/const next = restoring;[\s\S]*replaceState\(next\)/);
  });
});

describe('the answer about error reports (welcome step 3)', () => {
  it('is a no for a save from before the question existed, until the person is asked; a given one is kept', async () => {
    const { crashWanted } = await import('../src/crash');
    const old = migrate(nov25());
    expect(old.prefs.crash).toBeUndefined();
    expect(crashWanted(old)).toBe(false);
    for (const crash of [true, false]) {
      const said = migrate({ ...(nov25() as object), prefs: { plan: true, gymDays: [0], haptics: true, currency: 'INR', crash } });
      expect([said.prefs.crash, crashWanted(said)]).toEqual([crash, crash]);
    }
  });
});

describe('check-in dismissed for a week (prefs.ckSeen, added 13 December)', () => {
  it('is undefined in old and damaged backups, kept when it is a date, dropped when it is not', () => {
    expect(load(nov25()).prefs.ckSeen).toBeUndefined();
    const withSeen = (x: unknown) => {
      const b = nov25() as Record<string, any>;
      b.prefs.ckSeen = x;
      return load(b).prefs.ckSeen;
    };
    expect(withSeen('2026-12-06')).toBe('2026-12-06');
    expect(withSeen('rubbish')).toBeUndefined();
    expect(withSeen(5)).toBeUndefined();
  });
  it('syncs with the other settings', () => {
    const s = load(nov25());
    s.prefs.ckSeen = '2026-12-06';
    const back = migrate(JSON.parse(JSON.stringify(s)));
    for (const r of toRecords(s).values()) applyRecord(back, r.kind, r.id, r.data);
    expect(back.prefs.ckSeen).toBe('2026-12-06');
  });
});
