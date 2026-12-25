import { describe, expect, it } from 'vitest';
import { STEP_GOAL, parseSteps, stepGoal, stepWeek, stepsDone, stepsOf } from '../src/steps';
import { defaultState, migrate, type DayLog } from '../src/state';
import { applyRecord, toRecords } from '../src/sync/records';

describe('steps as a number', () => {
  it('reads what a person types, with or without separators', () => {
    expect(parseSteps('7432')).toBe(7432);
    expect(parseSteps('7,432')).toBe(7432);
    expect(parseSteps(' 12 500 ')).toBe(12500);
    expect(parseSteps('0')).toBe(0);
  });

  it('refuses anything that is not a believable step count', () => {
    expect(parseSteps('')).toBeNull();
    expect(parseSteps('abc')).toBeNull();
    expect(parseSteps('-5')).toBeNull();
    expect(parseSteps('7432.5')).toBeNull();
    expect(parseSteps('250001')).toBeNull();
  });

  it('uses 10,000 as the goal until the person sets their own, within sensible limits', () => {
    expect(stepGoal({})).toBe(STEP_GOAL);
    expect(stepGoal({ stepGoal: 8000 })).toBe(8000);
    expect(stepGoal({ stepGoal: 50 })).toBe(1000);
    expect(stepGoal({ stepGoal: 999999 })).toBe(100000);
    expect(stepGoal({ stepGoal: NaN })).toBe(STEP_GOAL);
  });

  it('knows the count for a day, and that a day with no count has none', () => {
    expect(stepsOf({ e: [], st: 6400 })).toBe(6400);
    expect(stepsOf({ e: [] })).toBeNull();
    expect(stepsOf(undefined)).toBeNull();
  });

  it('counts a day as done when the count reaches the goal, and keeps old ticked days as done', () => {
    expect(stepsDone({ e: [], st: 10000 }, 10000)).toBe(true);
    expect(stepsDone({ e: [], st: 9999 }, 10000)).toBe(false);
    expect(stepsDone({ e: [], steps: 1 }, 10000)).toBe(true); // ticked before counts existed
    expect(stepsDone({ e: [], steps: 1, st: 4000 }, 10000)).toBe(false); // a real count wins over an old tick
    expect(stepsDone(undefined, 10000)).toBe(false);
  });

  it('lays out the seven days ending on a day, oldest first', () => {
    const days: Record<string, DayLog> = { '2026-11-26': { e: [], st: 12000 }, '2026-11-24': { e: [], steps: 1 }, '2026-11-20': { e: [], st: 3000 } };
    const w = stepWeek('2026-11-26', days, 10000);
    expect(w.map((d) => d.date)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']);
    expect(w.map((d) => d.n)).toEqual([3000, null, null, null, null, null, 12000]);
    expect(w.map((d) => d.done)).toEqual([false, false, false, false, true, false, true]);
  });
});

describe('saving step counts', () => {
  it('keeps counts and the goal through a save from before they existed', () => {
    const old = JSON.parse(JSON.stringify(defaultState()));
    old.days = { '2026-11-20': { e: [], steps: 1 } };
    const s = migrate(old);
    expect(s.days['2026-11-20'].steps).toBe(1);
    expect(stepGoal(s.prefs)).toBe(STEP_GOAL);
  });

  it('carries the count through sync records', () => {
    const s = defaultState();
    s.days = { '2026-11-26': { e: [], st: 7432 } };
    const back = defaultState();
    for (const r of toRecords(s).values()) applyRecord(back, r.kind, r.id, r.data);
    expect(back.days['2026-11-26'].st).toBe(7432);
  });
});

describe('steps read from the phone', () => {
  // Hour buckets as the health plugin returns them, in whatever zone the test machine uses.
  const hour = (date: string, h: number, value: number) => ({ startDate: new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).toISOString(), value });

  it('adds the hours of each day together, by the day on the phone', async () => {
    const { stepsByDay } = await import('../src/steps');
    const by = stepsByDay([hour('2026-11-25', 7, 1200), hour('2026-11-25', 23, 300.4), hour('2026-11-26', 0, 50), hour('2026-11-26', 13, 4000)]);
    expect(by).toEqual({ '2026-11-25': 1500, '2026-11-26': 4050 });
  });

  it('ignores hours with nothing, bad dates and negative values', async () => {
    const { stepsByDay } = await import('../src/steps');
    expect(stepsByDay([hour('2026-11-26', 9, 0), { startDate: 'nonsense', value: 500 }, hour('2026-11-26', 10, -4)])).toEqual({});
  });

  it('fills in the days the phone has a count for and leaves typed counts on the other days', async () => {
    const { applySteps } = await import('../src/steps');
    const days: Record<string, DayLog> = { '2026-11-24': { e: [], st: 9000 }, '2026-11-25': { e: [], st: 2000, steps: 1 } };
    const changed = applySteps(days, { '2026-11-25': 8200, '2026-11-26': 4050 });
    expect(changed).toBe(2);
    expect(days['2026-11-24'].st).toBe(9000); // the phone had nothing for this day
    expect(days['2026-11-25']).toEqual({ e: [], st: 8200 }); // the count replaces what was typed, and the old tick
    expect(days['2026-11-26']).toEqual({ e: [], st: 4050 });
  });

  it('reports no change when the counts are already the same', async () => {
    const { applySteps } = await import('../src/steps');
    const days: Record<string, DayLog> = { '2026-11-26': { e: [], st: 4050 } };
    expect(applySteps(days, { '2026-11-26': 4050 })).toBe(0);
  });
});

describe('a day ticked before counts existed', () => {
  it('shows the goal as its number, the same on Today and in the steps sheet', async () => {
    const { stepsShown } = await import('../src/steps');
    expect(stepsShown({ e: [], steps: 1 }, 8000)).toBe(8000);
    expect(stepsShown({ e: [], st: 4200, steps: 1 }, 8000)).toBe(4200); // a real count wins
    expect(stepsShown({ e: [] }, 8000)).toBe(0);
    expect(stepsShown(undefined, 8000)).toBe(0);
  });
  it('is cleared along with any count, so the day stops showing as done', async () => {
    const { clearSteps } = await import('../src/steps');
    const ticked: DayLog = { e: [], steps: 1 };
    clearSteps(ticked);
    expect(stepsDone(ticked, STEP_GOAL)).toBe(false);
    expect(ticked).toEqual({ e: [] });
    const counted: DayLog = { e: [], st: 12000, hide: { b: 1 } };
    clearSteps(counted);
    expect(counted).toEqual({ e: [], hide: { b: 1 } });
    expect(() => clearSteps(undefined)).not.toThrow();
  });
});

describe('Health Connect is a choice on this phone', () => {
  it('is not sent with the synced preferences', () => {
    const s = defaultState();
    s.prefs.health = true;
    s.prefs.stepGoal = 9000;
    const prefs = toRecords(s).get('profile/prefs')!.data.value as Record<string, unknown>;
    expect(prefs.stepGoal).toBe(9000);
    expect('health' in prefs).toBe(false);
    expect(s.prefs.health).toBe(true); // the save itself is untouched
  });
  it('stays as it is on this phone when preferences arrive from another one', () => {
    const on = defaultState();
    on.prefs.health = true;
    applyRecord(on, 'profile', 'prefs', { value: { ...defaultState().prefs, stepGoal: 7000 } });
    expect(on.prefs.health).toBe(true);
    expect(on.prefs.stepGoal).toBe(7000);
    const off = defaultState();
    applyRecord(off, 'profile', 'prefs', { value: { ...defaultState().prefs, health: true } }); // from an older app version
    expect(off.prefs.health).toBeUndefined();
  });
  it('and so is the part of Meals used last: a look at Saved sends no settings to the other phone', () => {
    const s = defaultState(),
      sent = () => JSON.stringify(toRecords(s).get('profile/prefs')!.data);
    const before = sent();
    s.prefs.meals = 'saved';
    expect(sent()).toBe(before);
    applyRecord(s, 'profile', 'prefs', { value: { ...defaultState().prefs, stepGoal: 7000, meals: 'plan' } });
    expect([s.prefs.meals, s.prefs.stepGoal]).toEqual(['saved', 7000]);
  });
});
