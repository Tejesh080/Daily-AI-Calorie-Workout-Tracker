import { beforeAll, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../src/state';
import { saveDailyGoals, waterBox } from '../src/goals';

describe('Daily goals form logic', () => {
  it('saves valid water (litres) and steps', () => {
    const prefs = defaultState().prefs;
    expect(saveDailyGoals(prefs, '3', '8,000')).toBeNull();
    expect(prefs.waterGoal).toBe(3000);
    expect(prefs.stepGoal).toBe(8000);
    expect(saveDailyGoals(prefs, '2.25', '12000')).toBeNull();
    expect(prefs.waterGoal).toBe(2250);
  });
  it('leaves a water goal set to the millilitre alone when only the steps change', () => {
    const prefs = { ...defaultState().prefs, waterGoal: 2205 };
    expect(saveDailyGoals(prefs, waterBox(prefs), '9000')).toBeNull();
    expect(prefs).toMatchObject({ waterGoal: 2205, stepGoal: 9000 });
    expect(saveDailyGoals(prefs, '2,5', '9000')).toBeNull();
    expect(prefs.waterGoal).toBe(2500);
  });
  it('refuses out-of-range or unreadable values and changes nothing', () => {
    const prefs = defaultState().prefs;
    saveDailyGoals(prefs, '2', '9000');
    for (const [w, s, msg] of [
      ['0.2', '9000', 'Set a goal between 500 and 6,000 ml'],
      ['7', '9000', 'Set a goal between 500 and 6,000 ml'],
      ['abc', '9000', 'Set a goal between 500 and 6,000 ml'],
      ['2', '500', 'Set a goal between 1,000 and 100,000 steps'],
      ['2', '150000', 'Set a goal between 1,000 and 100,000 steps'],
      ['2', '', 'Set a goal between 1,000 and 100,000 steps'],
    ] as const) {
      expect(saveDailyGoals(prefs, w, s)).toBe(msg);
      expect(prefs.waterGoal).toBe(2000);
      expect(prefs.stepGoal).toBe(9000);
    }
  });
});

describe('Settings Daily goals card', () => {
  let vSettings: () => string;
  let setState: (s: ReturnType<typeof defaultState>) => void;
  beforeAll(async () => {
    vi.stubGlobal('document', { addEventListener: () => {} });
    vi.stubGlobal('window', { addEventListener: () => {} });
    ({ setState } = await import('../src/app'));
    ({ settingsAll: vSettings } = await import('../src/views/settings'));
  });
  it('sits between your own targets and meals, with both boxes filled with the current goals', () => {
    const s = defaultState();
    s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
    s.prefs.waterGoal = 2500;
    s.prefs.stepGoal = 7000;
    setState(s);
    const h = vSettings();
    const a = h.indexOf('data-form="targets" class="card form tgrid"'), b = h.indexOf('data-form="goals" class="card form"'), c = h.indexOf('id="dietl"');
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
    const card = h.slice(b, c);
    expect(card).toContain('data-form="goals"');
    expect(card).toMatch(/name="water"[^>]*value="2\.5"/);
    expect(card).toMatch(/name="steps"[^>]*value="7000"/);
    expect(card).toContain('Save goals');
    expect(card).not.toContain('Calories and protein are set above.');
  });
});
