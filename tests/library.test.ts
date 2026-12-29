import { describe, expect, it } from 'vitest';
import { FACTS, GEAR, factsOf } from '../src/data/moves';
import { LIB, newRow } from '../src/data/workouts';
import { knownExercise } from '../src/exercises';
import { muscleGroups } from '../src/muscles';
import { alternatives, isBodyweight } from '../src/session';

// More exercises (owner, 28 December 2026: "make this training section better with more workout ideas").
describe('the exercises', () => {
  const keys = Object.keys(LIB);
  it('are 74, each with facts, a name nobody else has and three or four cues', () => {
    expect(keys).toHaveLength(74);
    expect(new Set(keys.map((k) => LIB[k].n.toLowerCase())).size).toBe(74);
    expect(Object.keys(FACTS).sort()).toEqual([...keys].sort());
    for (const k of keys) {
      expect(LIB[k].c.length, k).toBeGreaterThanOrEqual(3);
      expect(LIB[k].c.length, k).toBeLessThanOrEqual(4);
      expect(Object.keys(muscleGroups(LIB[k].m)).length, k).toBeGreaterThan(0);
      expect(FACTS[k].gear.every((g) => GEAR.includes(g)), k).toBe(true);
    }
  });
  it('are described in plain words', () => {
    for (const k of keys) {
      const all = `${LIB[k].m} ${LIB[k].c.join(' ')}`;
      expect(all, k).not.toMatch(/[—!]|\b(glutes?|lats?|pecs?|delts?|quads?|scapul\w*|eccentric|ROM|brace)\b/i);
    }
  });
  it('are swapped only for ones the person has the things for', () => {
    expect(alternatives('bench', ['dumbbells'])).toContain('dbfloor');
    expect(alternatives('bench', ['dumbbells'])).not.toContain('chestpress');
    expect(alternatives('bench', ['dumbbells'])[0]).toBe('pushup'); // at home, what needs nothing comes first
    expect(alternatives('bench', [])).not.toContain('dbfloor');
    expect(alternatives('bench')).toContain('chestpress');
  });
  it('of your own have plain facts, whatever they are called', () => {
    for (const k of ['u:Cable <b>', 'constructor', '__proto__']) expect(factsOf(k), k).toEqual({ gear: [], effort: 'steady', size: 'middle' });
    expect(isBodyweight('u:Dips')).toBe(false);
  });
  it('are found by their Indian and common names', () => {
    for (const [said, k] of [['hindu pushup', 'dand'], ['uthak baithak', 'baithak'], ['dumbbell press', 'dbbench'], ['leg extensions', 'legext'], ['Pull Up', 'fullpullup'], ['Pull Up (Band)', 'pullup'], ['shrugs', null]] as const) expect(knownExercise(said), said).toBe(k); // prettier-ignore
  });
  it('start with sets that make sense', () => {
    expect(newRow('sideplank', LIB.sideplank.n)[2]).toBe('30-45 s');
    expect(newRow('jack', LIB.jack.n)[2]).toBe('20-30');
    expect(newRow('burpee', LIB.burpee.n)[2]).toBe('8-12');
  });
});
