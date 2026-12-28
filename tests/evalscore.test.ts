import { describe, expect, it } from 'vitest';
import { gate, score } from '../evals/score';
import { WORKOUTS, type WorkoutCase } from '../evals/workoutcases';
import { gateWorkouts, scoreWorkout } from '../evals/workoutscore';
import { MODEL, providerBody } from '../supabase/functions/ai-food/sanitize';

const got = (o: Partial<Parameters<typeof score>[0]> = {}) => ({ kcal: 536, protein: 7.8, carbs: 68, fat: 22, sodium: 140, label: true, items: 1, ...o });

describe('scoring one AI test case', () => {
  it('passes when calories are within the allowed share and the macros within a few grams', () => {
    expect(score(got({ kcal: 550, protein: 8.5 }), { kcal: 536, tol: 0.03, protein: 7.8, carbs: 68, fat: 22 })).toEqual({ pass: true, why: [] });
  });

  it('says what was wrong: calories, a macro, or a label that was not read', () => {
    const r = score(got({ kcal: 640, fat: 42, label: false }), { kcal: 536, tol: 0.03, fat: 22, label: true });
    expect(r.pass).toBe(false);
    expect(r.why).toEqual(['kcal 640, want 536 (520 to 552)', 'fat 42 g, want 22 g (20 to 24)', 'not read as a label']);
  });

  it('allows at least 2 g, or a tenth, either way on a macro', () => {
    expect(score(got({ protein: 43.6 }), { kcal: 536, tol: 0.1, protein: 41.4 }).pass).toBe(true); // 41.4 ± 4.1
    expect(score(got({ protein: 3.9 }), { kcal: 536, tol: 0.1, protein: 7.8 }).pass).toBe(false); // 7.8 ± 2
  });
});

describe('sodium', () => {
  it('is scored when a case gives it, so a g for mg or salt for sodium mix-up fails', () => {
    expect(score(got({ sodium: 70 }), { kcal: 536, tol: 0.03, sodium: 140 }).why).toEqual(['sodium 70 mg, want 140 mg (120 to 160)']);
    expect(score(got({ sodium: 150 }), { kcal: 536, tol: 0.03, sodium: 140 }).pass).toBe(true);
  });
});

describe('the gate for a pull request', () => {
  const r = (pass: boolean, hard = false) => ({ pass, hard });
  it('fails on any hard case, such as reading a label, however good the rest', () => {
    expect(gate([r(true, true), r(false, true), r(true), r(true)]).ok).toBe(false);
  });
  it('needs 70% of all cases right', () => {
    expect(gate([r(true, true), r(true), r(true), r(false)]).ok).toBe(true); // 3 of 4
    expect(gate([r(true, true), r(false), r(false), r(true)]).ok).toBe(false); // 2 of 4
  });
});

describe('what the server sends to the AI provider', () => {
  it('is one shared request, so the test set checks exactly what the app gets', () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    // Thinking is on by default and took about 40 s for a typed meal with an earlier model: it is off, photo or text.
    for (const b of [providerBody('2 rotis'), providerBody('', photo)]) expect(b).toMatchObject({ model: MODEL, reasoning_effort: 'none', max_completion_tokens: 4000, response_format: { type: 'json_object' } });
    expect(providerBody('2 rotis', undefined, 'gpt-b').model).toBe('gpt-b');
    expect(providerBody('2 rotis').messages[1]).toEqual({ role: 'user', content: 'Meal: 2 rotis' });
  });
});

describe('scoring a workout told in one’s own words', () => {
  const bench: WorkoutCase = { id: 'x', text: 'Bench 40 kg 2x8, then a walk of 20 min', moves: [{ name: 'Barbell bench press', sets: [[40, 8], [40, 8]] }], others: [[/walk/i, 20]] };
  const told = (kg: number | null, r = 8, n = 2) => ({ moves: [{ name: 'Barbell bench press', timed: false, sets: Array.from({ length: n }, () => ({ kg, r })) }], others: [{ name: 'Walk', min: 20 }], note: '' });
  it('passes only what came out exactly as said', () => {
    expect(scoreWorkout(told(40), bench)).toEqual({ pass: true, silent: false, why: [], asks: [] });
    expect(scoreWorkout(told(40, 8, 3), bench).why).toEqual(['Barbell bench press: 3 sets, want 2']);
    expect(scoreWorkout({ moves: [], others: [], note: '' }, bench).why).toEqual(['no Barbell bench press', 'no /walk/i']);
  });
  it('tells a wrong weight the app asks about from one nobody would notice', () => {
    expect(scoreWorkout(told(45), bench)).toMatchObject({ pass: false, silent: false, asks: ['45 kg right?'] }); // 45 is not in the words: the app doubts it
    expect(scoreWorkout(told(20), bench)).toMatchObject({ pass: false, silent: true }); // 20 is, but it was the walk
    expect(scoreWorkout(told(null), bench)).toMatchObject({ pass: false, silent: false, asks: ['Barbell bench press: weight?'] }); // asked for
  });
  it('lets nothing in with one unseen wrong weight, or with fewer than nine of ten right', () => {
    const ok = { pass: true, silent: false };
    expect(gateWorkouts([...Array(9).fill(ok), { pass: false, silent: false }]).ok).toBe(true);
    expect(gateWorkouts([...Array(9).fill(ok), { pass: false, silent: true }]).ok).toBe(false);
    expect(gateWorkouts([...Array(8).fill(ok), { pass: false, silent: false }, { pass: false, silent: false }]).ok).toBe(false);
  });
  it('has a different name for every case, and words the app would send whole', () => {
    expect(new Set(WORKOUTS.map((c) => c.id)).size).toBe(WORKOUTS.length);
    for (const c of WORKOUTS) expect(c.text.length, c.id).toBeLessThanOrEqual(500);
  });
});
