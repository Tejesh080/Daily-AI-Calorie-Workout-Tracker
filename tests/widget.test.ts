import { describe, expect, it } from 'vitest';
import { defaultState } from '../src/state';
import { widgetData } from '../src/widget';

const food = (kcal: number, protein: number) => ({ id: String(kcal), slot: 'b', name: 'x', g: 100, v: [kcal, protein, 0, 0, 0] }) as never;

describe('home screen widget data', () => {
  it('shows what is left today, protein and water', () => {
    const s = defaultState();
    s.targets = { ...s.targets, kcal: 2200, protein: 160 };
    s.days['2026-11-29'] = { e: [food(900, 60)], w: 750 };
    const w = widgetData(s, '2026-11-29');
    expect(w.date).toBe('2026-11-29');
    expect(w.kcal).toBe('1,300 kcal left');
    expect(w.protein).toBe('60 of 160 g protein');
    expect(w.water).toBe('750 ml of 2 L water');
    expect(w.pct).toBe(41);
  });
  it('says how far over when the day is over target, and caps the bar', () => {
    const s = defaultState();
    s.targets = { ...s.targets, kcal: 2000 };
    s.days['2026-11-29'] = { e: [food(2300, 100)] };
    const w = widgetData(s, '2026-11-29');
    expect(w.kcal).toBe('300 kcal over');
    expect(w.pct).toBe(100);
  });
  it('carries an empty day for when the date has moved on before the app is opened', () => {
    const s = defaultState();
    s.targets = { ...s.targets, kcal: 2200, protein: 160 };
    s.prefs.waterGoal = 3000;
    const w = widgetData(s, '2026-11-29');
    expect([w.emptyKcal, w.emptyProtein, w.emptyWater]).toEqual(['2,200 kcal left', '0 of 160 g protein', '0 ml of 3 L water']);
  });
});
