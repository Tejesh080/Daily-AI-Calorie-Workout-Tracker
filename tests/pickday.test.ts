import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { addDays, today } from '../src/util';
import { defaultState, type Entry } from '../src/state';

const NV = (kcal: number, protein: number) => [kcal, protein, ...Array<number>(28).fill(0)];
const entry = (slot: Entry['slot'], kcal: number, protein: number): Entry => ({ id: Math.random().toString(36), slot, name: 'x', fid: null, g: null, v: NV(kcal, protein), t: 0 });

/** Today brings in the food sheet, which listens on the page as it loads: a stand-in page lets it load here. */
async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return await import('../src/views/today');
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('Pick a day on the week strip', () => {
  it('keeps no date box on the page: the chip is a button, and the picker is made only when it is tapped', async () => {
    // A date box always on Today froze the Android emulators on every run from #200 (13 December device checks).
    const { weekHtml } = await views();
    const html = weekHtml(today());
    expect(html).not.toContain('type="date"');
    expect(html).toMatch(/<button[^>]*data-act="wkpick"[^>]*>[\s\S]*Pick a day/);
  });
  it('offers days from the first day used (at most a year back) to today', async () => {
    const { pickRange } = await views();
    const t = today();
    S.days[addDays(t, -20)] = { e: [entry('b', 300, 10)] };
    expect(pickRange(t)).toEqual({ min: addDays(t, -20), max: t });
  });
  it('never reaches back more than a year', async () => {
    const { pickRange } = await views();
    const t = today();
    S.days[addDays(t, -500)] = { e: [entry('b', 300, 10)] };
    expect(pickRange(t).min).toBe(addDays(t, -366));
  });
  it('shows the picked day, and ignores an empty or out-of-range pick', async () => {
    const { pickWeekDay, viewDay, showDay } = await views();
    const t = today();
    showDay(null);
    expect(pickWeekDay(addDays(t, -21))).toBe(true);
    expect(viewDay()).toBe(addDays(t, -21));
    expect(pickWeekDay('')).toBe(false);
    expect(pickWeekDay(addDays(t, 2))).toBe(false);
    expect(viewDay()).toBe(addDays(t, -21));
    showDay(null);
  });
});
