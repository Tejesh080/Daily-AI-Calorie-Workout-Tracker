import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

// One line of what somebody did, typed into the search of Train: “bench 40 3x8”. Found on 29 December 2026, the day it came: 400 for 40 was logged
// without a word, “bench 40” on the way to a whole line said “No exercise”, and for an earlier day the line was not read at all.
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const days = await import('../src/views/traindays');
const { foundSays } = await import('../src/views/exlist');
const { inProgress, nextDay } = await import('../src/logic');
const { readLine } = await import('../src/setline');
const { trainWeeks } = await import('../src/trainstats');

const T = today(),
  AGO = addDays(T, -3);
const S = () => app.S;
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event);
const set = (kg: number | '', r: number): SetRow => ({ kg, r, ok: 1 });
const gym = (id: string, date: string, ex: Session['ex']): Session => ({ id, day: 'UA', date, name: 'Upper body A', plan: Object.keys(ex).map((k) => [k, ex[k].length, '5-8', 150]), ex, t0: new Date(`${date}T08:00`).getTime(), done: 1 });
const keep = (...all: Session[]) => (S().lifts = Object.fromEntries(all.map((s) => [s.id, s])));
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** What the list under the box shows for these words: on the search page, or in the list an earlier day opens. */
const typed = (q: string, id: 'lib' | 'pick' = 'lib') => {
  page.type({ data: { exq: id } }, q);
  return id === 'lib' ? train.vTrain() : train.newSheet().body;
};
/** A tap on the button of the line, as it stands there. */
const log = (h: string) => tap('linelog', /data-act="linelog" data-k="([^"]*)"/.exec(h)?.[1] ?? 'no button');
const lines = () => Object.values(S().lifts).filter((s) => s.id.includes('-line-'));

let now = 1e6;
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  days.freshTrain();
  page.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  tap('trfind');
});

describe('a number that looks like a slip', () => {
  beforeEach(() => keep(gym('g', addDays(T, -2), { bench: [set(42.5, 8), set(42.5, 8)] })));
  it('is asked about, and logged with a second tap', () => {
    const h = typed('bench 400 3x8');
    expect(read(h)).toContain('Log 3 sets');
    log(h);
    expect(lines()).toEqual([]);
    const asked = train.vTrain();
    expect(read(asked)).toContain('Last time it was 42.5 kg. Is 400 kg right? Log it anyway');
    log(asked); // the finger bounced
    expect(lines()).toEqual([]);
    now += 1000;
    log(asked);
    expect(lines().map((s) => s.ex.bench)).toMatchObject([[set(400, 8), set(400, 8), set(400, 8)]]);
    expect(page.message()).toContain('Logged Barbell bench press, 3 sets');
    tap('undo');
    expect(lines()).toEqual([]);
  });
  it('is none for a normal step up, which is logged with the first tap, once', () => {
    log(typed('bench 45 3x8'));
    expect(lines().map((s) => s.ex.bench.length)).toEqual([3]);
    expect(days.trainPart()).toBe('day'); // the button is gone for a second fast tap
  });
  it('is forgotten when something else is typed', () => {
    log(typed('bench 400 3x8'));
    typed('bench 40 3x8');
    now += 5000;
    const h = typed('bench 400 3x8');
    expect(read(h)).not.toContain('Is 400 kg right?');
    log(h);
    expect(lines()).toEqual([]);
  });
  it('is one in the reps too, and against what was typed before on that day', () => {
    log(typed('bench 40 8 8 88'));
    expect(read(train.vTrain())).toContain('88 reps is a lot for one set. Is 88 right?');
    keep(gym('g', addDays(T, -2), { curl: [set(10, 12)] }));
    log(typed('curl 12 3x12'));
    tap('trfind');
    log(typed('curl 120 3x12'));
    expect(lines()[0].ex.curl).toHaveLength(3);
    expect(read(train.vTrain())).toContain('The most today was 12 kg. Is 120 kg right?');
  });
  it('is one without a history only where nobody lifts it', () => {
    keep();
    log(typed('squat 180 3x5'));
    expect(lines()).toHaveLength(1);
    keep();
    tap('trfind');
    log(typed('squat 400 3x5'));
    expect(lines()).toEqual([]);
    expect(read(train.vTrain())).toContain('400 kg is a lot for one set. Is 400 kg right?');
    log(typed('pushups 15 12 10'));
    expect(lines()).toHaveLength(1);
  });
});

describe('a line on the way', () => {
  it('finds its exercise, says what is missing, and offers no exercise of one’s own', () => {
    for (const q of ['bench 40', 'bench 40 kg', 'bench 40 3x', 'bench 40 3 x', 'bench 40 3 sets', 'bench 40 3 sets of', '40 kg bench']) {
      const h = typed(q);
      expect(h, q).toContain('data-act="exshow" data-k="bench"');
      expect(read(h), q).toContain('Add sets and reps, like 3x8');
      expect(read(h), q).not.toMatch(/No exercise|as your own exercise/);
    }
  });
  it('is one exercise at a time', () => {
    for (const q of ['bench 40 3x8 and squat 50 3x5', 'bench 40 3x8 squat 50 3x5', 'bench 40 3x8, squat 50 3x5', 'bench and squat 3x5']) {
      const h = typed(q);
      expect(read(h), q).toContain('One exercise at a time');
      expect(h, q).toContain('data-act="exshow" data-k="bench"');
      expect(h, q).not.toMatch(/linelog|as your own exercise/);
    }
  });
  it('asks for seconds where an exercise is held', () => {
    expect(read(typed('plank 3x'))).toContain('Add sets and seconds, like 3x45');
    expect(read(typed('plank 3x45'))).toContain('Log 3 sets');
  });
  it('is one exercise when what follows only says how it was done, or has “and” in its name', () => {
    expect(readLine('bench 40 3x8 close grip')?.k).toBe('closegrip');
    expect(readLine('clean and jerk 40 3x5')?.reps).toEqual([5, 5, 5]);
    expect(readLine('squat 50 3x5 squats')?.k).toBe('squat');
  });
  it('that is all there and still not clear shows how to type it', () => {
    for (const q of ['bench 40 50 3x8', 'bench 5000 3x8', 'bench 40 3x8 easy']) {
      expect(read(typed(q)), q).toContain('Type it like bench 40 3x8');
      expect(read(typed(q)), q).not.toContain('as your own exercise');
    }
  });
  it('keeps the offer where nothing has that name, also for one with a number in it', () => {
    expect(read(typed('xyzzy 40'))).toContain('Log “xyzzy 40” as your own exercise');
    expect(read(typed('21s'))).toContain('Log “21s” as your own exercise');
    keep(gym('g', T, { 'u:Press 21': [set(20, 8)] }));
    const h = typed('press 21');
    expect(h).toContain('data-k="u:Press 21"');
    expect(read(h)).not.toContain('Add sets and reps');
  });
  it('knows an exercise of one’s own that has “and” in its name, and lets one be made', () => {
    // Without a number it is a name, not a line with two exercises in it.
    expect(read(typed('squat and press'))).toContain('Log “squat and press” as your own exercise');
    expect(read(typed('squat and press'))).not.toContain('One exercise at a time');
    keep(gym('g', addDays(T, -2), { 'u:Squat and press': [set(20, 8)] }));
    expect(readLine('squat and press 20 3x8')).toEqual({ k: 'u:Squat and press', kg: 20, reps: [8, 8, 8], timed: false });
    expect(read(typed('squat and press 20'))).toContain('Add sets and reps, like 3x8');
    log(typed('squat and press 200 3x8'));
    expect(lines()).toEqual([]); // and its own history is what it is measured by
  });
  it('is not a set of 3 when only “3 sets” is there', () => {
    for (const q of ['bench 40 3 sets', 'bench 40 8 reps 3 sets', 'pushups 3 sets']) expect(readLine(q), q).toBeNull();
    expect(readLine('bench 40 3 sets of 8')?.reps).toEqual([8, 8, 8]);
    expect(readLine('bench 40 3 sets 8 reps')?.reps).toEqual([8, 8, 8]);
  });
  it('takes sets with commas between them, and half a kilo with one', () => {
    const says = (q: string) => { const l = readLine(q); return l && [l.k, l.kg, l.reps]; }; // prettier-ignore
    expect(says('bench 40 8,8,6')).toEqual(['bench', 40, [8, 8, 6]]);
    expect(says('bench 40 8, 8, 6')).toEqual(['bench', 40, [8, 8, 6]]);
    expect(says('pushups 15,12')).toEqual(['pushup', '', [15, 12]]);
    expect(says('bench 42,5 kg 3x8')).toEqual(['bench', 42.5, [8, 8, 8]]);
    expect(says('bench 42,5 3x8')).toEqual(['bench', 42.5, [8, 8, 8]]);
    expect(says('bench 42,5 8 8 6')).toEqual(['bench', 42.5, [8, 8, 6]]);
    expect(says('bench 40,5,5,5')).toEqual(['bench', 40, [5, 5, 5]]);
    expect(says('bench 40,5 5 5')).toEqual(['bench', 40, [5, 5, 5]]);
  });
  it('says no more than it can do: a list for a workout of one’s own only finds', () => {
    tap('wknew');
    page.type({ data: { exq: 'make' } }, 'bench 40 3x8');
    app.renderSheet();
    const h = page.html();
    expect(h).toContain('data-act="wkpick" data-k="bench"');
    expect(read(h)).not.toMatch(/No exercise|as your own exercise|Add sets and reps|Log 3 sets/);
  });
  it('is read out as it stands there', () => {
    const list = (parts: Record<string, string>) => ({ querySelector: (q: string) => (parts[q] ? { textContent: parts[q] } : null) }) as unknown as Element;
    expect(foundSays(list({ '.wline b': 'Barbell bench press', '.wline small': '40 kg × 8, 8, 8, for today' }))).toBe('Barbell bench press, 40 kg × 8, 8, 8, for today');
    expect(foundSays(list({ '.exhint': 'Add sets and reps, like 3x8', '.exn': '19 exercises' }))).toBe('Add sets and reps, like 3x8. 19 exercises');
    expect(foundSays(list({ '.exsport b': 'Run' }))).toBe('Run, logged in minutes');
    expect(foundSays(list({}))).toBe('No exercise found');
  });
});

describe('a line for an earlier day', () => {
  const pick = () => (tap('trday', AGO), tap('picknew'));
  it('is logged on that day, at noon and without an end, and the plan stays where it is', () => {
    const next = nextDay(),
      sets = () => trainWeeks(AGO, 1)[0].sets,
      before = sets();
    pick();
    const h = typed('squat 50 3x5', 'pick');
    expect(read(h)).toMatch(/Barbell back squat 50 kg × 5, 5, 5, for (?!today)\S/);
    log(h);
    const s = lines().find((x) => x.date === AGO)!;
    expect([s.date, s.done, s.day, s.t1, s.back, new Date(s.t0).getHours()]).toEqual([AGO, 1, 'own', undefined, undefined, 12]);
    expect(s.ex.squat).toMatchObject([set(50, 5), set(50, 5), set(50, 5)]);
    expect(lines().filter((x) => x.date === T)).toEqual([]);
    expect([inProgress(), nextDay(), sets()]).toEqual([null, next, before + 3]);
    // The day it was logged on is on show, with it.
    expect([app.sheet, days.trainPart(), days.trainDay()]).toEqual([null, 'day', AGO]);
    expect(train.vTrain()).toContain('Barbell back squat');
    expect(read(page.message())).toMatch(/^Logged Barbell back squat, 3 sets, for (?!today)\S/);
    tap('undo');
    expect(S().lifts).toEqual({});
  });
  it('keeps the list open, with what was ticked, when there is something ticked', () => {
    pick();
    tap('exto', 'row');
    log(typed('squat 50 3x5', 'pick'));
    expect(lines()).toHaveLength(1);
    expect(app.sheet).toBe('exchange');
    expect(read(page.html())).toMatch(/Bent over barbell row Log 1 exercise for/);
    expect(page.html()).toContain('data-exq="pick" value=""');
  });
  it('is measured by what was lifted before that day, not after it', () => {
    keep(gym('old', addDays(T, -9), { bench: [set(40, 8)] }), gym('new', T, { bench: [set(140, 8)] }));
    pick();
    log(typed('bench 130 3x8', 'pick'));
    expect(lines()).toEqual([]);
    expect(read(train.newSheet().body)).toContain('Last time it was 40 kg. Is 130 kg right? Log it anyway');
  });
  it('is not offered while exercises are added to an open workout: there they only are found', () => {
    tap('trtoday');
    tap('start', 'UA');
    tap('exadd');
    page.type({ data: { exq: 'pick' } }, 'squat 50 3x5');
    app.renderSheet();
    expect(page.html()).toContain('data-act="exto" data-k="squat"');
    expect(page.html()).not.toContain('linelog');
  });
});
