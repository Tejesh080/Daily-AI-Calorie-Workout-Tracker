import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, iso, today } from '../src/util';

const said: string[] = [];
vi.mock('../src/feedback', async (orig) => ({ ...(await orig<Record<string, unknown>>()), refuse: (m: string) => void said.push(m) }));
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const fake: Record<string, unknown> = { render: () => {}, save: () => {}, toast: (t: string) => void said.push(t), go: () => {}, openSheet: () => {}, closeSheet: () => {} };
  return new Proxy(m, { get: (t, k) => fake[k as string] ?? t[k as string] });
});

// A set could be ticked with 99,999 reps: a slip of the finger then is a personal best nobody can beat, and a chart with
// one tall line. Found by tapping and typing at random on 22 December 2026.
let app: typeof import('../src/app'), ACT: typeof ActMap;
const heard: Record<string, ((e: Event) => void)[]> = {};
beforeAll(async () => {
  const el = { innerHTML: '', setAttribute() {}, addEventListener() {}, scrollIntoView() {}, closest: () => null, querySelector: () => null, querySelectorAll: () => [], classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: { setProperty() {} } };
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '' })); // the wall of a workout changes colour with the rest
  vi.stubGlobal('window', { addEventListener: () => {}, scrollTo() {}, setInterval: () => 0, setTimeout, clearTimeout, matchMedia: () => ({ matches: true, addEventListener() {} }) });
  vi.stubGlobal('document', { addEventListener: (k: string, f: (e: Event) => void) => void (heard[k] ??= []).push(f), querySelector: () => el, querySelectorAll: () => [], getElementById: () => null, body: { classList: el.classList, dataset: {} }, documentElement: { dataset: {}, classList: el.classList, style: el.style } });
  app = await import('../src/app');
  ACT = app.ACT;
  await import('../src/views/train');
});
beforeEach(() => {
  said.length = 0;
  app.setState(defaultState());
});
const tap = (a: string, k = '') => ACT[a](k, {} as HTMLElement, {} as Event);
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 0): SetRow => ({ kg, r, ok });
const open = (ex: Session['ex']): Session => {
  const s: Session = { id: 'now', day: 'UA', date: today(), name: 'Upper A', plan: Object.keys(ex).map((k) => [k, 2, k === 'plank' ? '30-45 s' : '5-8', 0]), t0: Date.now(), done: 0, ex };
  app.S.lifts.now = s;
  app.S.active = 'now';
  return s;
};
const later = () => vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
const type = (box: string, value: string) => heard.change.forEach((f) => f({ target: { dataset: { set: box }, value } } as unknown as Event));

describe('numbers of a set that can only be a slip of the finger', () => {
  it('are refused with words when the set is ticked, and the set stays as typed', () => {
    const s = open({ bench: [set(60, 99999), set(6250, 8)], plank: [set('', 36000)] });
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|1');
    tap('tickset', 'plank|0');
    expect(said).toEqual(['That is more than 1,000 reps. Check the number.', 'That is more than 1,000 kg. Check the weight.', 'That is more than an hour. Check the seconds.']);
    expect(s.ex).toEqual({ bench: [set(60, 99999), set(6250, 8)], plank: [set('', 36000)] });
  });
  it('are not counted by finishing the workout either, which says where they are', () => {
    const s = open({ bench: [set(60, 8, 1), set(60, 99999)] });
    tap('finish');
    expect(said).toEqual(['Barbell bench press: that is more than 1,000 reps. Check the number.']);
    expect(s.done).toBe(0);
    expect(app.S.active).toBe('now');
  });
  it('take the tick off a set that is changed to them', () => {
    const s = open({ bench: [set(60, 8, 1), set(60, 8, 1)] });
    type('bench|0|r', '80000');
    expect(said).toEqual(['That is more than 1,000 reps. Check the number.']);
    expect(s.ex.bench).toEqual([set(60, 80000), set(60, 8, 1)]);
  });
  it('are 0 reps and none at all: such a set is not done', () => {
    const s = open({ bench: [set(60, 0), set(60, 8, 1), set(60, 8, 1)], plank: [set('', 40, 1)] });
    tap('tickset', 'bench|0');
    type('bench|1|r', '0');
    type('bench|2|r', '');
    type('plank|0|r', '');
    expect(said).toEqual(['Type how many reps you did.', 'Type how many reps you did.', 'Type how many reps you did.', 'Type how many seconds it was.']);
    expect(Object.values(s.ex).flat().map((x) => x.ok)).toEqual([0, 0, 0, 0]);
    // One that was never started may keep its 0, and does not stand in the way of finishing.
    said.length = 0;
    s.ex.bench[1] = set(60, 8, 1);
    tap('finish');
    expect(said.join()).not.toMatch(/how many/);
  });
  it('takes the heaviest and the longest real sets, after asking once', () => {
    const s = open({ bench: [set(600, 12), set('', 250)], plank: [set('', 1200)] });
    for (const k of ['bench|0', 'bench|1', 'plank|0']) {
      tap('tickset', k);
      tap('tickset', k); // the second of two fast taps is no answer
      expect(Object.values(s.ex).flat().some((x) => x.ok && x === s.ex[k.split('|')[0]][+k.split('|')[1]])).toBe(false);
      later();
      tap('tickset', k);
    }
    expect([...new Set(said)]).toEqual(['600 kg is a lot for one set. If 600 kg is right, tap “Set 1 done” again.', '250 reps is a lot for one set. If 250 is right, tap “Set 2 done” again.', '1,200 seconds is a long hold. If 1200 s is right, tap “Set 1 done” again.']);
    expect(Object.values(s.ex).flat().map((x) => x.ok)).toEqual([1, 1, 1]);
  });
});

// A missed dot, 425 for 42.5, was the record, the chart and next time's weights without a word (27 December 2026).
describe('a weight that looks like a slip', () => {
  const before = (kg: number) => (app.S.lifts.old = { id: 'old', day: 'UA', date: addDays(today(), -3), name: 'Upper A', plan: [['bench', 2, '5-8', 0]], ex: { bench: [set(kg, 8, 1)] }, t0: Date.now() - 3 * 864e5, done: 1 });
  const focus = (box: string) => heard.focusin.forEach((f) => f({ target: { dataset: { set: box } } } as unknown as Event));
  const typed = (box: string, v: string) => (focus(box), type(box, v));
  it('is asked about, kept to its own set, and right with a second tick', () => {
    before(42.5);
    const s = open({ bench: [set(42.5, ''), set(42.5, ''), set(42.5, '')] });
    typed('bench|0|kg', '425');
    expect(said).toEqual(['Last time it was 42.5 kg. Is 425 kg right?']);
    expect(s.ex.bench.map((x) => x.kg)).toEqual([425, 42.5, 42.5]);
    typed('bench|0|r', '8');
    tap('tickset', 'bench|0');
    expect(said.at(-1)).toBe('Last time it was 42.5 kg. If 425 kg is right, tap “Set 1 done” again.');
    expect(s.ex.bench[0].ok).toBe(0);
    later();
    tap('tickset', 'bench|0');
    expect(s.ex.bench).toEqual([set(425, 8, 1), set(425, ''), set(425, '')]);
    // The next sets at that weight are not asked about again.
    said.length = 0;
    tap('tickset', 'bench|1');
    expect([said, s.ex.bench[1].ok]).toEqual([[], 1]);
  });
  it('typed right the second time goes on to the later sets, as any other', () => {
    before(42.5);
    const s = open({ bench: [set(42.5, ''), set(42.5, '')] });
    typed('bench|0|kg', '450');
    typed('bench|0|kg', '45');
    expect(s.ex.bench.map((x) => x.kg)).toEqual([45, 45]);
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0].ok).toBe(1);
  });
  it('takes the tick off a set changed to it, and the reps of a right one do not ask about it again', () => {
    before(42.5);
    const s = open({ bench: [set(45, 8, 1), set(45, '')] });
    typed('bench|0|kg', '450');
    expect(s.ex.bench[0].ok).toBe(0);
    expect(said).toEqual(['Last time it was 42.5 kg. Is 450 kg right? Then tap “Set 1 done” again.']);
    tap('tickset', 'bench|0');
    later();
    tap('tickset', 'bench|0');
    typed('bench|0|r', '7');
    expect(s.ex.bench[0]).toEqual(set(450, 7, 1));
  });
  it('is not counted by finishing the workout before it was ticked', () => {
    before(42.5);
    const s = open({ bench: [set(425, 8), set(42.5, 8, 1)] });
    tap('finish');
    expect(said).toEqual(['Barbell bench press: last time it was 42.5 kg. If 425 kg is right, tap “Set 1 done” first.']);
    expect(s.done).toBe(0);
  });
  it('is none for a normal step up, the first time, or light dumbbells', () => {
    before(20);
    const s = open({ bench: [set(60, 8), set(65, 8)] });
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|1');
    delete app.S.lifts.old;
    const first = open({ bench: [set(20, 8), set(140, 5)] });
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|1');
    before(2);
    open({ bench: [set(10, 8)] });
    tap('tickset', 'bench|0');
    expect(said).toEqual([]);
    expect([...s.ex.bench, ...first.ex.bench].map((x) => x.ok)).toEqual([1, 1, 1, 1]);
  });
});

describe('two fast taps on a tick', () => {
  it('are one: the set stays done', () => {
    const s = open({ bench: [set(60, 8), set(60, '')] });
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0].ok).toBe(1);
    later();
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0].ok).toBe(0);
    tap('tickset', 'bench|0');
    expect(s.ex.bench[0].ok).toBe(1);
  });
});

// Every set typed in the evening and none of them ticked, then "Finish workout" the next morning: it was filed under that
// morning, one minute long.
describe('the day of a workout that was typed in, not ticked', () => {
  const H = 3600e3;
  /** A workout opened this long ago, its sets still empty. */
  const opened = (hours: number) => Object.assign(open({ bench: [set(60, ''), set(60, '')] }), { t0: Date.now() - hours * H, date: iso(new Date(Date.now() - hours * H)) });
  const reps = (box: string, value: string) => heard.input.forEach((f) => f({ target: { dataset: { set: box }, value, closest: () => null } } as unknown as Event));
  it('is the day it was opened, when it is finished the morning after', () => {
    const s = opened(14),
      was = [s.date, s.t0];
    Object.assign(s.ex.bench[0], { r: 8 });
    tap('finish');
    expect([s.date, s.t0]).toEqual(was);
    expect([s.done, s.ex.bench[0].ok]).toEqual([1, 1]);
  });
  it('is the day of its first reps, when it had been opened by mistake days before', () => {
    const s = opened(72);
    reps('bench|0|kg', '70'); // the weight alone is no set yet
    expect(s.date).not.toBe(today());
    reps('bench|0|r', '8');
    expect(s.date).toBe(today());
    tap('finish');
    expect([s.date, s.done]).toEqual([today(), 1]);
  });
});
