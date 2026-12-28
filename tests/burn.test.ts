import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { burnAhead, burnOf, burnText, SPORT_MET, weightOn } from '../src/burn';
import { calcTargets } from '../src/nutrients';
import { defaultState, type Session } from '../src/state';
import type { Prescription } from '../src/data/workouts';

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 80, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});
const REST: Record<string, number> = { bench: 150, squat: 180, row: 90 };
const gym = ({ min, sets }: { min: number | null; sets: Record<string, number> }): Session => ({
  id: 's', day: 'x', date: '2026-12-20', t0: 0, ...(min == null ? {} : { t1: min * 60000 }), done: 1,
  plan: Object.entries(sets).map(([k, n]): Prescription => [k, n, '5-8', REST[k] ?? 90]),
  ex: Object.fromEntries(Object.entries(sets).map(([k, n]) => [k, Array.from({ length: n }, () => ({ kg: 60, r: 8, ok: 1 as const }))])),
}); // prettier-ignore
const activity = (name: string, min: number, kcal?: number): Session => ({ id: 'a', day: 'other', name, date: '2026-12-20', min, t0: 0, done: 1, ex: {}, ...(kcal ? { kcal } : {}) });

describe('roughly what a workout burned', () => {
  it('gives a range: 70 kg, 45 minutes, all steady', () => expect(burnOf(gym({ min: 45, sets: { bench: 9, row: 9 } }), 70)).toEqual({ lo: 90, hi: 170 }));
  it('counts legs for more', () => expect((burnOf(gym({ min: 45, sets: { squat: 18 } }), 70) as { hi: number }).hi).toBe(270));
  it('does not count the hours a workout was left open', () => {
    expect(burnOf(gym({ min: 200, sets: { bench: 6 } }), 70)).toEqual(burnOf(gym({ min: 30, sets: { bench: 6 } }), 70));
  });
  it('says what a watch measured, and nothing else', () => expect(burnText(burnOf(activity('Walk', 40, 132), 70))).toBe('132 kcal burned'));
  it('has no number for a sport it does not know, for no time and for no ticked set', () => {
    for (const s of [activity('Kabaddi', 40), activity('constructor', 40), activity('Walk', 0), gym({ min: null, sets: { bench: 6 } }), gym({ min: 45, sets: {} })]) expect(burnOf(s, 70)).toBeNull();
    expect(burnText(null)).toBe('');
  });
  it('knows every activity of the sheet, however it was typed', async () => {
    const { activitySheet } = await import('../src/views/train');
    const chips = [...activitySheet('2026-12-20', '2026-12-20').body.matchAll(/data-act="actpick" data-k="([^"]+)"/g)].map((m) => m[1]);
    expect(chips).toContain('Surya namaskar');
    expect(chips.sort()).toEqual(Object.keys(SPORT_MET).sort());
    expect(burnOf(activity(' walk ', 40), 70)).toEqual(burnOf(activity('Walk', 40), 70));
    expect(burnText(burnOf(activity('Walk', 40), 70))).toBe('About 90 to 170 kcal burned');
  });
  it('knows the five that people type in another form, and guesses nothing else', () => {
    for (const [typed, chip] of [['Walking', 'Walk'], ['running', 'Run'], ['Jogging', 'Run'], ['Cycling', 'Cycle'], [' SWIMMING ', 'Swim']]) expect(burnOf(activity(typed, 30), 70), typed).toEqual(burnOf(activity(chip, 30), 70)); // prettier-ignore
    for (const typed of ['Walking the dog', 'Sleepwalking', 'Dancing', 'Kabaddi']) expect(burnOf(activity(typed, 30), 70), typed).toBeNull();
  });
  it('uses the weight of that time', () => {
    S.weights = { '2026-12-01': 80, '2026-12-20': 76 };
    expect(weightOn('2026-12-10')).toBe(80);
    expect(weightOn('2026-12-20')).toBe(76);
    expect(weightOn('2026-11-01')).toBe(100);
  });
  it('says it for a workout still to come, and says little of a minute', () => {
    expect(burnText(burnAhead([['bench', 9, '5-8', 90], ['row', 9, '8-12', 90]], 70), true)).toMatch(/^about \d+ to \d+ kcal$/);
    expect(burnAhead([], 70)).toBeNull();
    expect(burnText(burnOf(activity('Walk', 1), 70))).toBe('Up to 10 kcal burned');
  });
  it('stands after a workout with how it was worked out, and not at all where there is no number', async () => {
    const { doneSheet } = await import('../src/views/train');
    const body = doneSheet(gym({ min: 45, sets: { bench: 9, row: 9 } })).body;
    expect(body).toMatch(/<summary><span>About [\d,]+ to [\d,]+ kcal burned<small>How is this worked out\?/);
    expect(body).toContain('Your food target already counts your training.');
    expect(doneSheet(gym({ min: null, sets: { bench: 6 } })).body).not.toContain('kcal');
  });
  it('never touches the food target', () => {
    const before = calcTargets(S.profile!, true).kcal;
    burnOf(gym({ min: 45, sets: { bench: 9 } }), 70);
    expect(calcTargets(S.profile!, true).kcal).toBe(before);
  });
});
