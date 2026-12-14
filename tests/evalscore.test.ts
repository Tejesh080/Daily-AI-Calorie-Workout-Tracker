import { describe, expect, it } from 'vitest';
import { gate, score } from '../evals/score';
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
    expect(providerBody('2 rotis')).toMatchObject({ model: MODEL, temperature: 0.2, max_tokens: 4000, response_format: { type: 'json_object' } });
    // Thinking is on by default and took about 40 s for a typed meal: the meal request switches it off, photo or text.
    expect(providerBody('2 rotis')).toMatchObject({ thinking: { type: 'disabled' } });
    expect(providerBody('', 'data:image/jpeg;base64,AAAA')).toMatchObject({ thinking: { type: 'disabled' } });
    expect(providerBody('', 'data:image/jpeg;base64,AAAA')).not.toHaveProperty('response_format'); // JSON mode is not offered with images
    expect(providerBody('2 rotis').messages[1]).toEqual({ role: 'user', content: 'Meal: 2 rotis' });
  });
});
