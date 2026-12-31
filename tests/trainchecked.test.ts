import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, dayWord, today } from '../src/util';

// What the walk through all of Train found on 29 December 2026 (owner: "do a deep analysis and cross-check everything ... you are not taking
// care of basic things unless i tell"). Every journey was gone through as somebody who only wants to log an exercise; each fault it
// showed has its test here.
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const days = await import('../src/views/traindays');
const { trainProgress } = await import('../src/views/trainprogress');
const { finderHtml } = await import('../src/views/exlist');
const { exerciseSheet } = await import('../src/views/exercise');
const { greyReps } = await import('../src/session');
const { inProgress } = await import('../src/logic');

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
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const times = (h: string, x: string) => h.split(x).length - 1;
const leave = () => app.leavers.forEach((f) => f('train', 'today'));

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  leave();
  page.clear();
});

describe('finding the way', () => {
  it('has the three parts in one place, whichever is on show: they stood under the week in one and on top in the others', () => {
    keep(gym('g', T, { bench: [set(60, 8)] }));
    for (const p of ['day', 'progress']) {
      tap('trpart', p);
      expect(train.vTrain(), p).toMatch(/^<section class="wrap trainw"><div class="xtop"><div class="seg" role="group" aria-label="Part of Train"/);
    }
  });
  it('goes back to the calendar from a day that was opened there, with the button and with the phone', () => {
    keep(gym('g', AGO, { bench: [set(60, 8)] }));
    for (const back of [() => tap('trcal'), () => days.trainBack()]) {
      tap('trpart', 'progress');
      tap('trday', AGO);
      expect(train.trainHead().extra).toMatch(/data-act="trcal">.*History<\/button>/);
      back();
      expect([days.trainPart(), days.trainDay(), days.fromCalendar()]).toEqual(['progress', T, false]);
    }
    tap('trpart', 'day');
    tap('trday', AGO); // from the week on top: back is today
    expect(train.trainHead().extra).toMatch(/data-act="trtoday">.*Today<\/button>/);
    days.trainBack();
    expect([days.trainPart(), days.trainDay()]).toEqual(['day', T]);
  });
  it('does not add to today’s workout what is looked for on an earlier day', () => {
    tap('start', 'UA');
    tap('traway');
    tap('trday', AGO);
    tap('picknew');
    expect(app.sheet).toBeNull();
    expect(page.message()).toContain('Finish the workout in progress first');
    expect(days.trainDay()).toBe(AGO);
    tap('trtoday');
    tap('picknew');
    expect(app.sheet).toBe('exchange');
  });
  it('begins afresh when Train was left: the search, the choices, the month and how much of a list was shown', () => {
    keep(...Array.from({ length: 14 }, (_, i) => gym(`g${i}`, addDays(T, -i * 4), { bench: [set(60, 8)] })));
    tap('trfind');
    page.type({ data: { exq: 'lib' } }, 'curl');
    tap('exmus', 'lib|Biceps');
    expect(train.vTrain()).toContain('value="curl"');
    tap('trpart', 'progress');
    const month = /id="calm">([^<]*)</.exec(train.vTrain())![1];
    tap('calmove', '-1');
    tap('pastmore');
    expect(train.vTrain()).not.toContain(`id="calm">${month}<`);
    expect(train.vTrain()).not.toContain('Show older');
    leave();
    tap('trpart', 'progress');
    expect(train.vTrain()).toContain(`id="calm">${month}<`);
    expect(train.vTrain()).toContain('Show older (4 more)');
    tap('trfind');
    expect(train.vTrain()).toContain('value=""');
    expect(train.vTrain()).toContain('By muscle');
  });
});

describe('a walk or a sport', () => {
  it('has one name, whatever opens it', async () => {
    const { extras } = await import('../src/views/quick');
    expect(extras()).toContain('<b>Log a walk or sport</b>');
    tap('actopen', T);
    expect(page.html()).toContain('Log a walk or sport');
    keep(walk('w', T));
    expect(read(train.vTrain())).toContain('Walk or sport');
    tap('pastw', 'w');
    expect(read(page.html())).not.toMatch(/activity/i);
    tap('pastdel');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    tap('pastdel');
    expect(page.message()).toContain('Walk deleted');
    expect(S().lifts).toEqual({});
  });
  it('is found by its name among the exercises, and logged from there with the name filled in', () => {
    const found = (id: 'lib' | 'pick' | 'plan', q: string) => {
      const f = { lib: train.vTrain, pick: () => finderHtml(train.pickPlace), plan: () => '' }[id];
      page.type({ data: { exq: id } }, q);
      return f();
    };
    tap('trfind');
    const run = found('lib', 'running');
    expect(run).toMatch(/data-act="actfor" data-k="Run"/);
    expect(read(run)).toContain('Run Walk or sport, logged in minutes');
    expect(run).not.toContain('No exercise with');
    expect(run).not.toContain('as your own exercise');
    expect(found('lib', 'bench')).not.toContain('actfor');
    expect(found('pick', 'yoga')).toContain('data-act="actfor" data-k="Yoga"');
    tap('actfor', 'Badminton');
    expect(app.sheet).toBe('activity');
    expect(page.html()).toMatch(/name="name"[^>]*value="Badminton"/);
    expect(page.html()).toMatch(/data-k="Badminton" aria-pressed="true"/);
    app.closeSheet();
    tap('actopen', T); // the next one begins empty
    expect(page.html()).toMatch(/name="name"[^>]*value=""/);
  });
  it('counts in the week of somebody who lifts too: it was left out', () => {
    keep(gym('g', T, { bench: [set(60, 8)] }), walk('w', T, 40), walk('v', T, 25));
    expect(read(trainProgress())).toContain('65 min Walk or sport');
    keep(gym('g', T, { bench: [set(60, 8)] }));
    expect(read(trainProgress())).not.toContain('min Walk or sport');
  });
  it('says the steps of a walker’s day once', () => {
    S().prefs.move = 'walk';
    S().days[T] = { e: [], st: 6543 };
    keep(walk('w', T));
    expect(times(train.vTrain(), '6,543')).toBe(1);
    S().prefs.move = 'gym';
    expect(times(train.vTrain(), '6,543')).toBe(0); // one tap away, with what was done today
    tap('daydone', T);
    expect(times(page.html(), '6,543')).toBe(1);
  });
});

describe('what a screen says', () => {
  it('has a word for a workout in progress that was deleted: it was gone without one', () => {
    tap('start', 'UA');
    tap('discard');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    tap('discard');
    expect(inProgress()).toBeNull();
    expect(page.message()).toContain('Workout deleted');
  });
  it('makes up no time for a workout that was typed in later', () => {
    const later = gym('b', AGO, { bench: [set(60, 8)] }, { t0: new Date(`${AGO}T12:00`).getTime(), t1: undefined });
    keep(later, gym('g', addDays(T, -2), { bench: [set(60, 8)] }));
    tap('pastfix', 'b');
    expect(train.trainHead().sub).not.toMatch(/started|12:00/);
    expect(train.trainHead().sub!.toLowerCase()).toBe(dayWord(AGO).toLowerCase());
    tap('traway');
    tap('pastfix', 'g');
    expect(train.trainHead().sub).toMatch(/, started 6:00/);
  });
  it('says the name of a workout with one exercise once', () => {
    keep(gym('one', T, { bench: [set(60, 8)] }, { name: 'Barbell bench press' }));
    expect(times(days.dayDone(T), '>Barbell bench press<')).toBe(1);
    keep(gym('two', T, { bench: [set(60, 8)], curl: [set(10, 8)] }, { name: 'Barbell bench press' }));
    expect(days.dayDone(T)).toContain('Dumbbell biceps curl');
  });
  it('is not steady after one workout, and offers nothing to tap where there is nothing', () => {
    expect(read(trainProgress())).toContain('Heaviest you could lift once.');
    expect(trainProgress()).not.toContain('Tap one to see how it went');
    keep(gym('g', AGO, { bench: [set(60, 8)] }));
    expect(read(trainProgress())).toContain('1 workout so far');
    expect(trainProgress()).toContain('Tap one to see how it went');
    keep(gym('g', AGO, { bench: [set(60, 8)] }), gym('h', T, { bench: [set(60, 8)] }));
    expect(read(trainProgress())).toContain('steady');
  });
  it('does not say that nothing was logged on a day whose workout is still in progress', () => {
    const y = addDays(T, -1);
    keep({ ...gym('m', y, { bench: [set(60, '', 0)] }), done: 0, t1: undefined });
    S().active = 'm';
    tap('traway');
    tap('trday', y);
    expect(train.vTrain()).toContain('In progress: ');
    expect(train.vTrain()).not.toContain('Nothing logged');
    tap('trday', AGO);
    expect(train.vTrain()).toContain('Nothing logged');
  });
  it('says what an exercise without a how-to works, and what to do instead', () => {
    expect(read(exerciseSheet('u:Preacher curl').body)).toContain('Works your biceps');
    expect(read(exerciseSheet('u:My cable shoulder raise').body)).toContain('Its sets count for your shoulders.');
    expect(exerciseSheet('u:Preacher curl').body).toContain('data-act="exalt" data-k="curl"');
    expect(read(exerciseSheet('u:Something odd').body)).not.toMatch(/Works your|count for/);
  });
});

describe('the grey number, which is what a tick without typing logs', () => {
  const last = [set(60, 9), set(60, 8), set(60, 6)];
  const grey = (rows: SetRow[], i: number, was: SetRow[] | null = last, range = '8-12') => greyReps(rows, i, was, range);
  it('is never more than was really done with that weight', () => {
    expect([0, 1, 2].map((i) => grey([set(60, '', 0), set(60, '', 0), set(60, '', 0)], i))).toEqual([9, 8, 6]); // last time's, not 12
    expect(grey([set(55, '', 0)], 0)).toBe(9); // lighter than last time
    expect(grey([set(60, 7), set(60, '', 0)], 1)).toBe(7); // the set before it today was less than last time's 8
    expect(grey([set(60, 10), set(60, '', 0)], 1)).toBe(8);
    expect(grey([set(60, 9), set(60, 9), set(60, 9), set(60, '', 0)], 3)).toBe(6); // more sets than last time: its last one
  });
  it('is the lowest of the plan for a weight that is new, and the highest the first time', () => {
    expect(grey([set(62.5, '', 0)], 0)).toBe(8);
    expect(grey([set(62.5, 9), set(62.5, '', 0)], 1)).toBe(9); // done a minute ago
    expect(grey([set(70, 9), set(62.5, '', 0)], 1)).toBe(9);
    expect(grey([set(40, '', 0)], 0, null)).toBe(12);
    expect(grey([set('', '', 0)], 0, null, '30-45 s')).toBe(45);
    expect(grey([set('', '', 0)], 0, [set('', 35)], '30-45 s')).toBe(35);
    expect(grey([set('', '', 0)], 0, [set('', 11)], 'as many as you can')).toBe(11);
    expect(grey([set('', '', 0)], 0, null, 'as many as you can')).toBeNull();
  });
  it('is logged by the tick, and goes again with it', () => {
    keep(gym('old', AGO, { bench: last }));
    tap('start', 'UA');
    const s = inProgress()!;
    expect(train.vTrain()).toMatch(/data-set="bench\|0\|r" placeholder="9"/);
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0]).toMatchObject({ kg: 60, r: 9, ok: 1 });
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0]).toMatchObject({ r: '', ok: 0 });
  });
  // The boxes went on showing last time's 9 while the tick logged the 8 that belongs to the new weight.
  it('follows the weight while it is typed, in every set of the exercise', () => {
    keep(gym('old', AGO, { bench: last }));
    tap('start', 'UA');
    const s = inProgress()!,
      boxes = new Map(s.ex.bench.map((_, i) => [`[data-set="bench|${i}|r"]`, { placeholder: '?' }])),
      find = page.doc.querySelector;
    page.doc.querySelector = ((q: string) => boxes.get(q) ?? find(q)) as typeof find;
    try {
      page.type({ data: { set: 'bench|0|kg' } }, '62.5');
      expect([...boxes.values()].map((b) => +b.placeholder)).toEqual(s.ex.bench.map((_, i) => greyReps(s.ex.bench, i, last, s.plan!.find((x) => x[0] === 'bench')![2])));
      const shown = +boxes.get('[data-set="bench|0|r"]')!.placeholder;
      expect(shown).not.toBe(9);
      tap('tickset', 'bench|0');
      expect(s.ex.bench[0]).toMatchObject({ kg: 62.5, r: shown, ok: 1 });
    } finally {
      page.doc.querySelector = find;
    }
  });
});
