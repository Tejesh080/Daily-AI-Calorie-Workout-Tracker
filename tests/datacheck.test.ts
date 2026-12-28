import { describe, expect, it, vi } from 'vitest';
import { brokenNumbers, lookAtNumbers } from '../src/datacheck';
import * as crash from '../src/crash';
import { cleanReport, type Moment } from '../src/crash-clean';
import { NKEYS } from '../src/nutrients';
import { defaultState, migrate, type Entry, type State } from '../src/state';

const v = (kcal: number | null) => NKEYS.map((k) => (k === 'kcal' ? kcal : null));
const food = (over: Partial<Entry> = {}): Entry => ({ id: 'a', slot: 'b', name: 'Poha', fid: 1, g: 150, v: v(250), t: Date.parse('2026-11-24T08:00'), ...over });
/** A save with something of everything that is looked at, with `change` made to it in memory, as a fault of the app would. */
function save(change: (s: State) => void = () => {}): State {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.days['2026-11-24'] = { e: [food(), food({ id: 'b', slot: 'l', g: null, fid: null, v: v(600) })], st: 4000, w: 750 };
  s.weights['2026-11-24'] = 99.4;
  s.lifts.x = { id: 'x', day: 'A', date: '2026-11-24', ex: { squat: [{ kg: 40, r: 8, ok: 1 }, { kg: '', r: '', ok: 0 }] }, t0: 1, done: 0 };
  change(s);
  return s;
}
const day = (s: State) => s.days['2026-11-24'];

describe('numbers that cannot be right', () => {
  it('are none in a save that is whole', () => {
    expect(brokenNumbers(save())).toEqual([]);
    expect(brokenNumbers(migrate(JSON.parse(JSON.stringify(save()))))).toEqual([]);
    expect(brokenNumbers(defaultState())).toEqual([]);
  });
  it('are none where a nutrient is unknown, a row is short, a sum is rounded or a number is a hair under 0', () => {
    expect(
      brokenNumbers(
        save((s) => {
          day(s).e[0].v = [0.1, 0.2];
          day(s).e[1].v = v(null);
          day(s).e.push(food({ id: 'c', v: v(0.1 + 0.2 - 0.3 - 1e-12), g: 0 }), food({ id: 'd', slot: 's', v: v(33.333333) }));
        }),
      ),
    ).toEqual([]);
  });
  // The day adds up the whole calories its rows show since 27 December 2026. This look still added the unrounded ones, and reported
  // three times in a day that a total was wrong where nothing was.
  it('are none where the calories of the rows are not whole: the day adds up what they show', () => {
    for (const kcal of [100.4, 99.6, 33.333333]) {
      const s = save((s) => (day(s).e = [1, 2, 3, 4, 5, 6].map((n) => food({ id: `f${n}`, slot: n % 2 ? 'b' : 'd', v: v(kcal) }))));
      expect(brokenNumbers(s), String(kcal)).toEqual([]);
    }
  });
  const faults: [string, string, (s: State) => void][] = [
    ['calories that are not a number', 'food-number', (s) => (day(s).e[0].v[0] = NaN)],
    ['negative protein', 'food-number', (s) => (day(s).e[0].v[1] = -4)],
    ['a nutrient written as text', 'food-number', (s) => ((day(s).e[0].v as unknown[])[0] = '250')],
    ['an endless amount', 'food-number', (s) => (day(s).e[0].g = Infinity)],
    ['a food of one’s own with negative calories', 'food-number', (s) => s.myFoods.push({ id: 'm', name: 'x', src: 'u', v: v(-1), portions: [] })],
    ['a recent food with no number', 'food-number', (s) => s.recent.push({ id: 'm', name: 'x', src: 'u', v: v(NaN), portions: [] })],
    ['a target that is not a number', 'target-number', (s) => (s.targets.protein = NaN)],
    ['an endless target', 'target-number', (s) => (s.targets.kcal = Infinity)],
    ['a negative water goal', 'target-number', (s) => (s.prefs.waterGoal = -250)],
    ['negative water', 'day-number', (s) => (day(s).w = -250)],
    ['steps that are not a number', 'day-number', (s) => (day(s).st = NaN)],
    ['a weigh-in of 0', 'weight-number', (s) => (s.weights['2026-11-24'] = 0)],
    ['a negative goal weight', 'weight-number', (s) => (s.profile!.goalKg = -1)],
    ['a negative weight lifted', 'weight-number', (s) => (s.lifts.x.ex.squat[0].kg = -5)],
    // It counts in the day's total, and no meal on Today shows it.
    ['a food that is in no meal', 'total', (s) => (day(s).e[0].slot = 'z' as never)],
  ];
  it.each(faults)('are seen: %s', (_, what, change) => {
    expect(brokenNumbers(save(change))).toEqual([what]);
  });
  it('are told once of each kind, and changed nowhere', () => {
    const s = save((s) => ((day(s).e[0].v[0] = -1), (day(s).e[1].v[0] = NaN), (day(s).w = -1)));
    const was = structuredClone(s);
    expect(brokenNumbers(s)).toEqual(['food-number', 'day-number']);
    expect(s).toEqual(was);
  });
});

describe('the look through the numbers', () => {
  const run = (s: State) => {
    const told = vi.spyOn(crash, 'noteFault').mockImplementation(() => {});
    const later: (() => void)[] = [];
    const look = () => lookAtNumbers(() => s, (f) => later.push(f));
    return { told, later, look };
  };
  const bad = () => save((s) => ((s.prefs.crash = true), (day(s).w = -1)));
  it('waits for an idle moment, and several saves make one look', () => {
    const { told, later, look } = run(bad());
    look();
    look();
    expect([later.length, told.mock.calls.length]).toEqual([1, 0]);
    later.shift()!();
    expect(told.mock.calls.map(([what, e]) => [what, (e as Error).message])).toEqual([['day-number', 'value out of bounds']]);
    look();
    expect(later.length).toBe(1);
    later.shift()!();
    told.mockRestore();
  });
  it('is not made for who did not say yes', () => {
    const { later, look } = run(save((s) => (day(s).w = -1)));
    look();
    expect(later).toEqual([]);
  });
  it('does no harm when it fails itself', () => {
    const s = bad();
    (s as unknown as { targets: unknown }).targets = null;
    const { told, later, look } = run(s);
    look();
    expect(() => later.shift()!()).not.toThrow();
    expect(told).not.toHaveBeenCalled();
    expect(() => lookAtNumbers(() => s, () => { throw new Error('no idle'); })).not.toThrow(); // prettier-ignore
    told.mockRestore();
  });
  it('sends each kind as a fault of its own, with no number in it', () => {
    const at: Moment = { release: 'r', env: 'production', app: 'web', screens: ['today'], base: 'https://x/', agent: '', online: true };
    const report = (what: string) => cleanReport({ tags: { what }, exception: { values: [{ type: 'RangeError', value: 'value out of bounds' }] } }, at)!;
    expect(report('total').tags.what).toBe('total');
    expect(report('total').fingerprint).toEqual(['{{ default }}', 'total']);
    expect(report('total').exception.values[0].value).toBe('value out of bounds');
    expect(report('99.4').fingerprint).toBeUndefined();
  });
});

describe('the look after a save', () => {
  /** A fresh run of the app with 400 days saved, noting which days are read. */
  async function run() {
    vi.resetModules();
    const check = await import('../src/datacheck'),
      errors = await import('../src/crash'),
      app = await import('../src/app'),
      logic = await import('../src/logic'),
      { addDays } = await import('../src/util');
    const s = save((s) => {
      s.prefs.crash = true;
      for (let i = 0; i < 399; i++) s.days[addDays('2026-11-23', -i)] = { e: [food({ id: `p${i}` })] };
    });
    const read = new Set<string>();
    s.days = new Proxy(s.days, { get: (t, k: string) => (read.add(k), t[k]) });
    app.setState(s);
    const told = vi.spyOn(errors, 'noteFault').mockImplementation(() => {});
    const look = () => {
      read.clear();
      check.lookAtNumbers(() => s, (f) => f());
      return [...read].sort();
    };
    return { s, look, logic, told, kinds: () => told.mock.calls.map(([what]) => what) };
  }
  it('reads every day at the first look, and after that only the days written to', async () => {
    const { look, logic, kinds } = await run();
    expect(look().length).toBe(400);
    expect(look()).toEqual([]);
    logic.dayLog('2026-03-05').w = -1;
    expect(look()).toEqual(['2026-03-05']);
    expect(kinds()).toEqual(['day-number']);
    expect(look()).toEqual([]);
  });
  it('sees a target and a weigh-in without reading a day', async () => {
    const { s, look, kinds } = await run();
    look();
    s.targets.kcal = NaN;
    s.weights['2026-11-20'] = -3;
    expect(look()).toEqual([]);
    expect(kinds()).toEqual(['target-number', 'weight-number']);
  });
  it('is told of the days written to by the phone’s step count, an import and the account', async () => {
    const { s, look } = await run();
    const { applySteps } = await import('../src/steps'),
      { applyImport, dropImport } = await import('../src/importcsv'),
      { applyRecord } = await import('../src/sync/records');
    look();
    applySteps(s.days, { '2026-03-01': 5000 });
    const r = { sessions: [], entries: [{ date: '2026-03-02', e: food({ id: 'imp' }) }] };
    applyImport(s, r as never);
    applyRecord(s, 'day', '2026-03-03', { w: 250 } as never);
    expect(look()).toEqual(['2026-03-01', '2026-03-02', '2026-03-03']);
    dropImport(s, r as never);
  });
});
