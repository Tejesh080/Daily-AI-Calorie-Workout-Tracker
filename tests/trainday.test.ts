import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { planProgramme } from '../src/data/workouts';
import { cleanSession, defaultState, type Session, type SetRow } from '../src/state';
import { addDays, iso, today } from '../src/util';

// Train, made again on 29 December 2026. The owner: "why does it feel so hard to find a workout search for a workout and then log it
// properly", "We can't go to previous days and see what's happening there", "if you have done walking, it's only showing walking on
// the previous days". These hold what was asked for: find an exercise, log it, for any day, and see all of a day again.
// A first workout is counted however it was logged (src/tally.ts).
const counted: string[] = [];
vi.mock('../src/tally', async (orig) => ({ ...(await orig<Record<string, unknown>>()), countOnce: (e: string) => void counted.push(e) }));
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const days = await import('../src/views/traindays');
const { trainProgress } = await import('../src/views/trainprogress');
const { finishSession, inProgress, lastSets, moveSession, programme } = await import('../src/logic');
const { loggedBack, ownName } = await import('../src/session');
const { monday, trainWeeks, trainedDays } = await import('../src/trainstats');
const { findMoves } = await import('../src/exsearch');

const T = today(),
  AGO = addDays(T, -3);
const S = () => app.S;
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event);
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const gym = (id: string, date: string, ex: Session['ex'], more: Partial<Session> = {}): Session => {
  const t0 = new Date(`${date}T18:00`).getTime();
  return { id, day: 'UA', date, name: 'Upper body A', plan: Object.keys(ex).map((k) => [k, ex[k].length, '5-8', 150]), ex, t0, t1: t0 + 45 * 60000, done: 1, ...more };
};
const walk = (id: string, date: string, min = 30): Session => ({ id, day: 'other', name: 'Walk', min, date, ex: {}, t0: new Date(`${date}T08:00`).getTime(), done: 1 });
const keep = (...all: Session[]) => (S().lifts = Object.fromEntries(all.map((s) => [s.id, s])));
const cur = () => S().lifts[S().active!];

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  days.freshTrain();
  page.clear();
});

describe('a day that is over', () => {
  it('opens from the week and shows the workout with its sets, the walk and the steps of that day', () => {
    keep(gym('g', AGO, { bench: [set(60, 8), set(60, 7)] }), walk('w', AGO), gym('now', T, { squat: [set(80, 5)] }));
    S().days[AGO] = { e: [], st: 8421 };
    tap('trday', AGO);
    const h = train.vTrain();
    expect(h).toContain('<h2>Chest and back, heavier</h2>');
    expect(h).toContain('Barbell bench press');
    expect(h).toContain('60&nbsp;kg&nbsp;×&nbsp;8, 7');
    expect(h).toContain('<h2>Walks and sport</h2>');
    expect(h).toContain('data-act="pastw" data-k="w"');
    expect(h).toContain('8,421');
    expect(h).not.toContain('Barbell back squat'); // that was today
    expect(train.trainHead().title).toBe('3 days ago');
    tap('trtoday');
    expect(train.vTrain()).toContain('Done today: Chest and back, heavier</b>');
    tap('daydone', T);
    expect(page.html()).toContain('Barbell back squat');
    app.closeSheet();
    expect(train.trainHead().title).toBe('Train');
  });
  it('says when nothing was logged, and offers every way to add something to that day', () => {
    tap('trday', AGO);
    const h = train.vTrain();
    expect(h).toContain('Nothing logged on ');
    expect(h).toContain('data-act="picknew"');
    expect(h).toContain(`data-act="actopen" data-k="${AGO}"`);
    expect(h.match(/data-act="sess"/g)).toHaveLength(4);
  });
  it('opens from the calendar of the progress part, and a day still to come is no day', () => {
    keep(gym('g', AGO, { bench: [set(60, 8)] }));
    tap('trpart', 'progress');
    if (AGO.slice(0, 7) !== T.slice(0, 7)) tap('calmove', '-1');
    expect(train.vTrain()).toContain(`data-act="trday" data-k="${AGO}"`);
    tap('trday', AGO);
    expect(days.trainPart()).toBe('day');
    expect(days.trainDay()).toBe(AGO);
    tap('trday', addDays(T, 2));
    expect(days.trainDay()).toBe(T);
  });
  it('is today again after another part, and after a tap on the tab that is lit', () => {
    tap('trday', AGO);
    tap('trfind');
    expect(days.trainDay()).toBe(T); // what is logged from the exercises is for today
    tap('trpart', 'day');
    tap('trday', AGO);
    days.trainTapped();
    expect(days.trainDay()).toBe(T);
  });
});

describe('the Back button of the phone', () => {
  it('goes from another day or part to today, and out of a workout to the day it is on, without ending it', () => {
    expect(days.trainInside()).toBe(false);
    for (const [a, k] of [['trday', AGO], ['trpart', 'progress'], ['trfind', '']]) {
      tap(a, k);
      expect(days.trainInside(), k).toBe(true);
      days.trainBack();
      expect(days.trainInside(), k).toBe(false);
    }
    tap('start', 'UA');
    expect(days.trainInside()).toBe(true);
    days.trainBack();
    expect([days.trainInside(), !!inProgress()]).toEqual([false, true]);
  });
});

describe('a workout typed in for an earlier day', () => {
  it('stands on that day, has no clock, no rest and no advice, and is saved, not finished', () => {
    keep(gym('old', addDays(T, -9), { bench: [set(50, 8), set(50, 8)] }), gym('later', addDays(T, -1), { bench: [set(70, 8), set(70, 8)] }));
    tap('trday', AGO);
    tap('start', 'UA');
    const s = cur();
    expect([s.date, s.back, s.done]).toEqual([AGO, 1, 0]);
    expect(loggedBack(s)).toBe(true);
    expect(s.ex.bench[0].kg).toBe(50); // the weight of the time before that day, not of yesterday
    expect(lastSets('bench', s)?.[0].kg).toBe(50);
    const h = train.vTrain();
    expect(h).toContain('>Save workout</button>');
    expect(h).not.toContain('Finish workout');
    expect(h).not.toMatch(/Today, try|First time|rest \d|Rest /);
    expect(h).not.toContain('id="spmin"');
    s.ex.bench[0] = set(52.5, 8);
    counted.length = 0;
    tap('finish');
    expect(counted).toEqual(['first_workout']);
    expect(S().active).toBeNull();
    const saved = S().lifts[s.id];
    expect([saved.done, saved.back, saved.t1, iso(new Date(saved.t0))]).toEqual([1, undefined, undefined, AGO]);
    expect(days.trainDay()).toBe(AGO); // back on the day, where it can be seen
    expect(train.vTrain()).toContain('52.5&nbsp;kg&nbsp;×&nbsp;8');
  });
  it('keeps being one when the app was closed in between, and one that is done never is', () => {
    const raw = { ...gym('b', AGO, { bench: [set(60, '', 0)] }), done: 0, t1: undefined, back: 1 };
    expect(cleanSession('b', raw)!.back).toBe(1);
    expect(cleanSession('b', { ...raw, done: 1 })!.back).toBeUndefined();
    expect(cleanSession('b', { ...raw, back: 'yes' })!.back).toBeUndefined();
  });
  it('is not what a workout begun before midnight is: that one has its clock', () => {
    const s = { ...gym('m', addDays(T, -1), { bench: [set(60, '', 0)] }), done: 0 as const, t1: undefined };
    expect(loggedBack(s)).toBe(false);
    finishSession(s, 5);
    expect(s.t1).toBe(5);
  });
  it('can move to another day once it is saved, with its hours', () => {
    const s = gym('g', AGO, { bench: [set(60, 8)] }),
      len = s.t1! - s.t0;
    expect(moveSession(s, addDays(T, -5))).toBe(true);
    expect([s.date, iso(new Date(s.t0)), s.t1! - s.t0]).toEqual([addDays(T, -5), addDays(T, -5), len]);
    expect(moveSession(s, addDays(T, -5))).toBe(false);
  });
});

describe('a workout put together from the search', () => {
  it('is there only once Start is tapped, with the sets and weights of last time, and is called after its muscles', () => {
    keep(gym('old', AGO, { bench: [set(60, 8), set(60, 8), set(60, 6), set(60, 5), set(60, 5)] }));
    tap('picknew');
    expect(page.html()).toContain('type="search"');
    expect(page.html()).toContain('>Tick an exercise</button>');
    tap('exto', 'bench');
    tap('exto', 'curl');
    tap('exto', 'squat');
    tap('exto', 'squat'); // out again
    expect(S().active).toBeNull();
    expect(train.newSheet().body).toContain('Start with 2 exercises');
    tap('startown');
    const s = cur();
    expect([s.day, s.date, s.name]).toEqual(['own', T, ownName(s.plan!)]);
    expect(s.plan!.map((x) => x[0])).toEqual(['bench', 'curl']);
    expect(s.ex.bench.map((x) => [x.kg, x.r, x.ok])).toEqual(Array.from({ length: 5 }, () => [60, '', 0]));
  });
  it('does not move the plan on, and a second one of the same day does not touch the first', () => {
    tap('exlog', 'curl');
    const a = cur();
    expect(a.name).toBe('Dumbbell biceps curl');
    a.ex.curl[0] = set(10, 12);
    tap('finish');
    tap('exlog', 'plank');
    expect(cur().id).not.toBe(a.id);
    expect(S().lifts[a.id].ex.curl[0]).toEqual(set(10, 12));
    S().active = null;
    expect(train.vTrain()).toContain(`<small>Next in your plan</small><b>${programme().s.UA.t}</b>`);
  });
  it('is for the day that is looked at', () => {
    tap('trday', AGO);
    tap('picknew');
    expect(train.newSheet().sub).toMatch(/^For /);
    tap('exto', 'bench');
    expect(train.newSheet().body).toContain('Log 1 exercise for ');
    tap('startown');
    expect(cur().date).toBe(AGO);
  });
  it('goes on from an exercise’s own page: added to the workout that is open, or shown in it', () => {
    tap('exlog', 'bench');
    tap('exlog', 'curl');
    expect(cur().plan!.map((x) => x[0])).toEqual(['bench', 'curl']);
    tap('exlog', 'curl');
    expect(cur().plan).toHaveLength(2);
  });
  it('is called after what is in it', () => {
    const of = (...ks: string[]) => ownName(ks.map((k) => [k, 3, '8-12', 90]));
    expect(of('bench')).toBe('Barbell bench press');
    expect(of('squat', 'rdl')).toMatch(/^[A-Z][a-z]+( and [a-z]+)?$|^Lower body$/);
    expect(of('bench', 'row', 'squat', 'curl')).toBe('Full body');
  });
});

describe('Do it again', () => {
  it('opens the exercises that were done, today, with the weights of then and nothing ticked', () => {
    keep(gym('g', AGO, { bench: [set(60, 8), set(60, 7)], row: [set(50, '', 0)] }));
    tap('again', 'g');
    const s = cur();
    expect([s.date, s.done]).toEqual([T, 0]);
    expect(s.plan!.map((x) => [x[0], x[1]])).toEqual([['bench', 2]]);
    expect(s.ex.bench).toEqual([set(60, '', 0), set(60, '', 0)]);
    expect(S().lifts.g.ex.bench).toEqual([set(60, 8), set(60, 7)]);
  });
  it('waits for the workout in progress', () => {
    keep(gym('g', AGO, { bench: [set(60, 8)] }));
    tap('exlog', 'curl');
    const id = S().active;
    tap('again', 'g');
    expect(S().active).toBe(id);
    expect(page.message()).toContain('Finish the workout in progress first');
  });
});

describe('an open workout', () => {
  it('can be left to look at the rest of Train, and says how to go back to it', () => {
    tap('exlog', 'bench');
    expect(train.vTrain()).toContain('class="card hero sprog"');
    tap('traway');
    const h = train.vTrain();
    expect(h).toContain('In progress: ');
    expect(h).toContain('data-act="trback">Go back to it</button>');
    expect(inProgress()).not.toBeNull();
    tap('trback');
    expect(train.vTrain()).toContain('class="card hero sprog"');
  });
});

const MONTH_NOW = new Date(`${T}T12:00`).toLocaleDateString('en-GB', { month: 'long' }); // the way to an earlier day, also before anything was logged
describe('the progress part', () => {
  it('adds up each week from Monday: workouts, sets, kilos, minutes, and walks apart', () => {
    const wed = '2026-12-23';
    keep(
      gym('a', '2026-12-21', { bench: [set(60, 10), set(60, 5)] }),
      gym('b', '2026-12-20', { bench: [set(50, 10)] }), // the Sunday before
      walk('c', '2026-12-22', 40),
      { ...gym('d', wed, { bench: [set(60, 10)] }), done: 0 }, // not finished
    );
    expect(trainWeeks(wed, 2)).toEqual([
      { mon: '2026-12-14', gym: 1, sets: 1, kg: 500, took: 5, acts: 0, min: 0 },
      { mon: '2026-12-21', gym: 1, sets: 2, kg: 900, took: 5, acts: 1, min: 40 },
    ]);
    expect([...trainedDays('2026-12')].sort()).toEqual([['2026-12-20', { gym: true, act: false }], ['2026-12-21', { gym: true, act: false }], ['2026-12-22', { gym: false, act: true }]]);
  });
  it('has the week, the month, the strength and every workout, and no empty charts before the first', () => {
    const titles = () => [...trainProgress().matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(titles()).toEqual([MONTH_NOW, 'Strength', 'All workouts']);
    keep(gym('g', AGO, { bench: [set(60, 8)] }), walk('w', AGO), gym('n', T, { bench: [set(60, 8)] }));
    // The weeks beside each other come from the second one on, and between them and the strength stands the month.
    const weeks = AGO < monday(T) ? ['Sets a week'] : [];
    expect(titles().filter((x) => !/^(January|February|March|April|May|June|July|August|September|October|November|December)/.test(x))).toEqual(['This week', ...weeks, 'Strength', 'Muscles this week', 'All workouts']);
    expect(titles()).toHaveLength(5 + weeks.length);
    const h = trainProgress();
    if (AGO.slice(0, 7) === T.slice(0, 7)) expect(h).toContain(`data-k="${AGO}" aria-label="`);
    expect(h).toMatch(/data-act="pastw" data-k="g"/);
    expect(h).toMatch(/data-act="pastw" data-k="w"/);
  });
  it('rounds the kilometres a phone counted', () => {
    keep({ ...walk('w', AGO), km: 4.199999999999999 });
    expect(trainProgress()).toContain('4.2&nbsp;km');
  });
  it('never goes past this month, or before the first day there is', () => {
    keep(gym('g', AGO, { bench: [set(60, 8)] }));
    expect(trainProgress()).toMatch(/aria-label="The month after" disabled/);
    tap('calmove', '1');
    expect(trainProgress()).toMatch(/aria-label="The month after" disabled/);
  });
});

describe('the exercises part', () => {
  it('is left with the button at the top, and begins empty the next time', () => {
    tap('trfind');
    page.type({ data: { exq: 'lib' } }, 'bench 40 3x8');
    expect(train.trainHead().extra).toContain('data-act="trtoday"');
    tap('trtoday');
    expect(days.trainPart()).toBe('day');
    tap('trfind');
    expect(train.vTrain()).toContain('value=""');
  });
  it('logs a line that says what was done, and shows it on the first page', () => {
    tap('trfind');
    page.type({ data: { exq: 'lib' } }, 'bench 40 3x8');
    counted.length = 0;
    tap('linelog', /data-act="linelog" data-k="([^"]*)"/.exec(train.vTrain())![1]);
    expect(days.trainPart()).toBe('day');
    expect(train.vTrain()).toContain('Done today: Barbell bench press');
    expect(page.message()).toContain('Logged Barbell bench press, 3 sets');
    expect(counted).toEqual(['first_workout']);
  });
  it('counts another activity, such as a walk, as a first workout too', () => {
    counted.length = 0;
    const realForm = FormData;
    vi.stubGlobal('FormData', class { constructor(private f: Record<string, string>) {} get(k: string) { return this.f[k] ?? null; } }); // prettier-ignore
    app.FORMS.actsave({ date: today(), name: 'Walk', min: '30' } as never);
    vi.stubGlobal('FormData', realForm);
    expect(counted).toEqual(['first_workout']);
  });
  it('has the search, and a tap opens the exercise with a way to log it', () => {
    tap('trfind');
    expect(train.vTrain()).toContain('data-exq="lib"');
    tap('exmus', 'lib|Chest');
    const h = train.vTrain();
    expect(h).toContain('data-act="exshow" data-k="bench"');
    expect(h).not.toContain('data-act="exshow" data-k="squat"');
    tap('exclear', 'lib');
    tap('exshow', 'bench');
    expect(page.html()).toContain('data-act="exlog" data-k="bench"');
  });
  it('finds every exercise of every plan by its name', () => {
    for (const id of ['gym4', 'gym3', 'home'] as const)
      for (const w of Object.values(planProgramme(id).s))
        for (const [k] of w.x) expect(findMoves({ q: train.exDomId(k) && nameOf(k), g: '', gear: '' })[0], k).toBe(k);
  });
});
const { LIB } = await import('../src/data/workouts');
const nameOf = (k: string) => (LIB as Record<string, { n: string }>)[k].n;
vi.setConfig({ testTimeout: 10000 });
