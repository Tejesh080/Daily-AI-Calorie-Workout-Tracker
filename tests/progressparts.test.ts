import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, migrate, type Entry, type Slot, type State } from '../src/state';
import { NKEYS, type NKey } from '../src/nutrients';
import { addDays } from '../src/util';

// Progress in four parts (25 December 2026): Overview, Body, Food and Activity, charts up to a year, what the log says
// about the days of the week and the meals, the one thing worth changing, and body measurements.
const page = standIn();
const app = await import('../src/app');
const progress = await import('../src/views/progress');
const { byMeal, byWeekday, weekFocus } = await import('../src/patterns');
const { checkIn, checkinCard } = await import('../src/views/checkin');
const { weeksOf } = await import('../src/trend');
const { applyRecord, mergeFirst, toRecords } = await import('../src/sync/records');
const { tapeOf, tapeUnit } = await import('../src/tape');

const T = '2026-12-21'; // a Monday
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
let n = 0;
const food = (slot: Slot, o: Partial<Record<NKey, number>>, name = 'Poha'): Entry => ({ id: `e${n++}`, slot, name, fid: null, g: 100, v: vec(o), t: 0 });
const read = (h: string) => h.replace(/<span aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim();
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
const eat = (back: number, ...es: Entry[]) => ((app.S.days[addDays(T, -back)] ??= { e: [] }).e.push(...es));
/** A day with enough of everything, so that only what a test changes stands out. */
const good = (back: number, o: Partial<Record<NKey, number>> = {}) => eat(back, food('b', { kcal: 500, protein: 40, fibre: 10 }), food('l', { kcal: 800, protein: 60, fibre: 12, ...o }), food('d', { kcal: 700, protein: 55, fibre: 10 }));
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
  app.closeSheet();
  tap('trange', '30');
  tap('tmetric', 'k');
  progress.showPart('over');
  page.clear();
  return () => vi.useRealTimers();
});

describe('the four parts', () => {
  const titles = () => [...progress.vProgress().matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]);
  it('open at the overview, and hold everything the one long page had', () => {
    for (let i = 0; i < 20; i++) good(i);
    expect(progress.partOnShow()).toBe('over');
    expect(titles()).toEqual(['Your week', 'For this week', 'Last 30 days']);
    tap('pgpart', 'body');
    expect(titles()).toEqual(['Weight', 'Weigh-ins', 'Body size']);
    tap('pgpart', 'food');
    expect(titles()).toEqual(['Trends', 'Your days of the week', 'Your meals']);
    tap('pgpart', 'activity');
    expect(titles()).toEqual(['Steps', 'Strength', 'Workouts']);
    tap('pgpart', 'nonsense');
    expect(progress.partOnShow()).toBe('activity');
  });
  it('lead from each row of the last 30 days to the part behind it', () => {
    app.S.weights = { [addDays(T, -20)]: 82, [T]: 80 };
    for (let i = 1; i < 10; i++) good(i);
    app.S.days[addDays(T, -1)].st = 8000;
    const h = progress.vProgress();
    expect(read(h)).toContain('Weight 80.0 kg −2.0 kg, as a 7-day average');
    expect(read(h)).toContain('Calories 2,000 kcal Average a day, target 2,000');
    for (const [k, part, says] of [['w', 'body', 'Weigh-ins'], ['p', 'food', 'data-k="p" aria-pressed="true"'], ['s', 'activity', 'Steps'], ['x', 'activity', 'Workouts']]) {
      progress.showPart('over');
      if (k !== 'x') expect(h).toContain(`data-act="pgopen" data-k="${k}"`);
      tap('pgopen', k);
      expect(progress.partOnShow()).toBe(part);
      expect(progress.vProgress()).toContain(says);
    }
  });
  it('are opened where they are meant from other screens', () => {
    for (const [f, p] of [['src/main.ts', 'body'], ['src/views/train.ts', 'activity'], ['src/views/checkin.ts', 'over']]) expect(readFileSync(f, 'utf8'), f).toContain(`openProgress('${p}')`);
  });
  it('say something true on the first day', () => {
    app.S.weights = { [T]: 82 };
    for (const p of ['over', 'body', 'food', 'activity'] as const) {
      progress.showPart(p);
      expect(read(progress.vProgress()), p).not.toMatch(/undefined|NaN|null|Infinity/);
    }
    progress.showPart('over');
    expect(read(progress.vProgress())).toContain('Once you have used the app for a week');
  });
});

describe('half a year and a year', () => {
  const ranges = () => [...progress.vProgress().matchAll(/data-act="trange" data-k="(\d+)"/g)].map((m) => m[1]);
  it('are offered once there is more than three months to look back on', () => {
    good(60);
    progress.showPart('food');
    expect(ranges()).toEqual(['7', '30', '90']);
    good(120);
    expect(ranges()).toEqual(['7', '30', '90', '182', '364']);
    tap('trange', '364');
    app.S.days = {};
    expect(ranges()).toEqual(['7', '30', '90']);
    expect(progress.vProgress()).toContain('data-k="90" aria-pressed="true"');
  });
  it('draw a bar for each week: the average of its logged days, without today', () => {
    const pts = Array.from({ length: 14 }, (_, i) => ({ d: addDays(T, i - 13), v: i === 13 ? 100 : i % 2 ? 2000 : null, a: null }));
    expect(weeksOf(pts, T)).toEqual([{ d: addDays(T, -13), v: 2000, a: null, n: 3 }, { d: addDays(T, -6), v: 2000, a: null, n: 3 }]);
    for (let i = 0; i < 200; i++) good(i);
    progress.showPart('food');
    tap('trange', '182');
    const h = progress.vProgress();
    expect(h).toContain('aria-label="Calories, last 6 months" aria-valuemin="0" aria-valuemax="25"');
    expect(read(h)).toContain('Drag across the chart to see a week.');
    expect(read(h)).toContain('logged 182 of 182 days');
    expect(read(progress.dayText('k', { d: '2026-12-14', v: 2100, a: null, n: 6 }))).toBe('Week of 14 Dec, 2,100 kcal a day, logged 6 of 7 days');
    expect(progress.dayButton('k', { d: '2026-12-14', v: 2100, a: null, n: 6 })).toBe('');
  });
  it('keep the line of the weight by the day', () => {
    for (let i = 0; i < 200; i += 3) app.S.weights[addDays(T, -i)] = 80 + i / 50;
    progress.showPart('body');
    tap('trange', '364');
    expect(progress.vProgress()).toContain('aria-valuemax="363"');
    expect(read(progress.vProgress())).toContain('kg since');
  });
});

it('the numbers beside a chart have the room they need: "3,000" had lost its first figure since the letters grew', async () => {
  const { axisLeft } = await import('../src/trend');
  expect(axisLeft(['0', '1,000', '2,000', '3,000'], 1)).toBeGreaterThanOrEqual(47); // 39 px of figures at 14.5 px, and the space before the bars
});

describe('what the log says', () => {
  it('about the days of the week, once there are enough of both kinds', () => {
    for (let i = 1; i <= 4; i++) good(i);
    expect(byWeekday()).toBeNull();
    app.S.days = {};
    for (let i = 1; i <= 28; i++) good(i, { kcal: [1, 2].includes(((i - 1) % 7) + 1) ? 1300 : 800 }); // yesterday was a Sunday
    expect(byWeekday()!.more).toBe(500);
    progress.showPart('food');
    expect(read(progress.vProgress())).toContain('On Saturday and Sunday you eat about 500 calories more than on other days.');
    good(0, { kcal: 9000 }); // today is still being lived
    expect(byWeekday()!.more).toBe(500);
  });
  it('about the meals, on the days each was logged', () => {
    for (let i = 1; i <= 6; i++) good(i);
    eat(1, food('s', { kcal: 210, protein: 7 }));
    expect(byMeal()).toEqual([
      { slot: 'b', days: 6, kcal: 500, protein: 40 },
      { slot: 'l', days: 6, kcal: 800, protein: 60 },
      { slot: 's', days: 1, kcal: 210, protein: 7 },
      { slot: 'd', days: 6, kcal: 700, protein: 55 },
    ]);
  });
});

describe('one thing for the week', () => {
  const week = (f: (i: number) => void) => { for (let i = 1; i <= 7; i++) f(i); }; // prettier-ignore
  it('is nothing with little to go by, or when nothing stands out', () => {
    good(1);
    expect(weekFocus()).toBeNull();
    week((i) => (app.S.days[addDays(T, -i)] = { e: [] }));
    week(good);
    expect(weekFocus()).toBeNull();
    expect(checkinCard(checkIn()!)).not.toContain('One thing for this week');
  });
  it('is protein first, with the meal that has the least and dishes for it', () => {
    week((i) => eat(i, food('b', { kcal: 600, protein: 9, fibre: 12 }), food('l', { kcal: 700, protein: 30, fibre: 12 }), food('d', { kcal: 700, protein: 35, fibre: 12 })));
    expect(weekFocus()).toEqual({ k: 'protein', short: 7, of: 7, slot: 'b', g: 9 });
    const h = checkinCard(checkIn()!);
    expect(read(h)).toContain('Protein was short on 7 of 7 days. Breakfast gives you the least, about 9 g. See high protein breakfasts');
    expect(h).toContain('data-act="dishes" data-k="protein b"');
  });
  it('then what is over its limit and where it came from, fibre, the weekend and steps', () => {
    week((i) => good(i));
    week((i) => eat(i, food('s', { satfat: 40 }, 'Butter')));
    expect(weekFocus()).toMatchObject({ k: 'satfat', over: 7, of: 7, food: { name: 'Butter' } });
    app.S.days = {};
    week((i) => eat(i, food('l', { kcal: 2000, protein: 150, fibre: 9 })));
    expect(weekFocus()).toEqual({ k: 'fibre', g: 9, target: 30 });
    // A food that does not say how much fibre it has makes the day unknown, not low.
    week((i) => (app.S.days[addDays(T, -i)].e[0].v[NKEYS.indexOf('fibre')] = null));
    expect(weekFocus()).toBeNull();
    week((i) => Object.assign(app.S.days[addDays(T, -i)], { st: 3000 }));
    expect(weekFocus()).toMatchObject({ k: 'steps', avg: 3000 });
  });
  it('leaves the word to the calorie target when that needs changing', () => {
    week((i) => eat(i, food('l', { kcal: 2600, protein: 20 })));
    expect(checkIn()!.advice.k).toBe('over');
    expect(checkinCard(checkIn()!)).not.toContain('One thing for this week');
  });
  it('stands beside what changed against the week before', () => {
    for (let i = 1; i <= 7; i++) good(i, { kcal: 650, protein: 72 });
    for (let i = 8; i <= 14; i++) good(i);
    expect(read(checkinCard(checkIn()!))).toContain('150 calories less and 12 g protein more a day than the week before.');
    for (let i = 8; i <= 14; i++) app.S.days[addDays(T, -i)] = { ...app.S.days[addDays(T, -i + 7)] };
    expect(read(checkinCard(checkIn()!))).toContain('You ate about the same as the week before.');
  });
});

describe('measurements', () => {
  const send = (v: Record<string, string>) => {
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; }); // prettier-ignore
    app.FORMS.tape({ dataset: {} } as never);
  };
  const body = () => (progress.showPart('body'), read(progress.vProgress()));
  it('are logged for a day, any of them, and the card says what changed', () => {
    expect(body()).toContain('A tape can show a change that the scale does not.');
    tap('tapeopen');
    send({ date: '2026-11-01', waist: '96', hips: '104' });
    tap('tapeopen');
    send({ date: T, waist: '92,5' });
    expect(app.S.tape).toEqual({ '2026-11-01': { waist: 96, hips: 104 }, [T]: { waist: 92.5 } });
    expect(body()).toContain('Waist 92.5 cm −3.5 cm since 1 Nov');
    expect(body()).toContain('All days (2)');
    // The same day again adds to it.
    tap('tapeopen');
    send({ date: T, arm: '33' });
    expect(app.S.tape![T]).toEqual({ waist: 92.5, arm: 33 });
  });
  it('are kept in cm and shown in the unit the person likes', () => {
    expect(tapeUnit(app.S.prefs)).toBe('cm');
    app.S.prefs.heightUnit = 'ftin';
    expect(tapeUnit(app.S.prefs)).toBe('in');
    tap('tapeopen');
    send({ date: T, waist: '36.5' });
    expect(app.S.tape![T].waist).toBe(92.7);
    expect(body()).toContain('Waist 36.5 in');
    tap('tapeunit', 'cm');
    expect(app.S.prefs.tape).toBe('cm');
    expect(body()).toContain('Waist 92.7 cm');
  });
  it('refuse what cannot be one, with words, and keep nothing of it', () => {
    tap('tapeopen');
    send({ date: T, waist: '9' });
    expect(page.message()).toContain('Enter your waist between 40 and 200 cm');
    send({ date: T });
    expect(page.message()).toContain('Enter at least one size');
    send({ date: '2027-01-01', waist: '90' });
    expect(page.message()).toContain('Pick a day');
    expect(app.S.tape).toBeUndefined();
  });
  it('can be changed and deleted, in two taps', () => {
    app.S.tape = { [T]: { waist: 92.5, arm: 33 } };
    tap('tapeopen', T);
    expect(read(page.html())).toContain('Change body size');
    send({ waist: '92' });
    expect(app.S.tape).toEqual({ [T]: { waist: 92 } });
    tap('tapeopen', T);
    tap('tapedel');
    expect(app.S.tape).toBeDefined();
    const later = performance.now() + 1000;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    tap('tapedel');
    vi.restoreAllMocks();
    expect(app.S.tape).toBeUndefined();
  });
  it('are safe in a save, and go through the account beside the weigh-in of the day', () => {
    const s = migrate({ ...defaultState(), tape: { '2026-11-01': { waist: 96, hips: 'x', chest: 9000 }, nonsense: { waist: 90 }, '2026-11-02': { waist: null }, '2026-11-03': 7 } } as unknown as State);
    expect(s.tape).toEqual({ '2026-11-01': { waist: 96 } });
    expect(migrate({ ...defaultState(), tape: [] } as unknown as State).tape).toBeUndefined();
    s.weights = { '2026-11-01': 82, '2026-11-05': 81 };
    s.tape!['2026-12-01'] = { arm: 33 };
    const recs = [...toRecords(s).values()].filter((r) => r.kind === 'weight');
    expect(recs.map((r) => [r.id, r.data])).toEqual([['2026-11-01', { kg: 82, tape: { waist: 96 } }], ['2026-11-05', { kg: 81 }], ['2026-12-01', { tape: { arm: 33 } }]]);
    const other = defaultState();
    for (const r of recs) applyRecord(other, r.kind, r.id, r.data);
    expect([other.weights, other.tape]).toEqual([s.weights, s.tape]);
    // Taken out on the other phone: here too, and only that.
    applyRecord(other, 'weight', '2026-11-01', { kg: 82 });
    applyRecord(other, 'weight', '2026-12-01', null);
    expect(other.tape).toBeUndefined();
    expect(other.weights).toEqual(s.weights);
    applyRecord(other, 'weight', '2026-11-05', { kg: 'heavy' });
    expect(other.weights['2026-11-05']).toBe(81);
    // The first sign-in of a phone that has the one, where the account has the other.
    expect(mergeFirst(s, 'weight', '2026-11-01', { kg: 83 })).toEqual({ kg: 83, tape: { waist: 96 } });
    expect(tapeOf(s.tape, 'waist')).toEqual([{ d: '2026-11-01', cm: 96 }]);
  });
});
