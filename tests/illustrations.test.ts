import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { EX } from '../src/data/workouts';
import { today } from '../src/util';
import { EMPTY_KINDS, POSES, emptyArt, emptyState, exVisual, movementOf, poseArt } from '../src/illustrations';
import { progressAll } from './progressall';

/** Drawn in the app's style: theme colours only (so light and dark both work), hidden from screen readers, nothing fetched. */
function expectOwnSvg(svg: string) {
  expect(svg.startsWith('<svg')).toBe(true);
  expect(svg).toContain('aria-hidden="true"');
  expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|hsl\(/i);
  expect(svg).not.toMatch(/<image|href=|url\(/i);
  expect(svg).not.toContain('NaN');
  expect(svg).not.toContain('undefined');
}

describe('exercise visuals', () => {
  it('every built-in exercise has its demo photo, so only the others need a drawing', () => {
    for (const k of Object.keys(EX)) expect(existsSync(`public/demos/${k}.jpg`), k).toBe(true);
    for (const k of Object.keys(EX)) expect(exVisual(k, EX[k].n, EX[k].m)).toBe('');
  });

  it('draws an exercise of your own, by how it moves', () => {
    const v = exVisual('u:Goblet squat', 'Goblet squat', 'Your exercise');
    expect(v).toContain('class="exart"');
    expect(v).toContain('data-pose="squat"');
  });

  it('reads the movement from the name', () => {
    const cases: Record<string, string> = {
      'Goblet squat': 'squat',
      'Hack squat': 'squat',
      'Leg extension': 'squat',
      'Bulgarian split squat': 'lunge',
      'Walking lunge': 'lunge',
      'Step up': 'lunge',
      'Sumo deadlift': 'hinge',
      'Kettlebell swing': 'hinge',
      'Seated leg curl': 'hinge',
      'Glute bridge': 'bridge',
      'Barbell hip thrust': 'thrust',
      'Cable chest fly': 'bench',
      'Machine chest press': 'bench',
      'Dips': 'dip',
      'Push up': 'pushup',
      'Push-ups': 'pushup',
      'Arnold press': 'ohp',
      'Military press': 'ohp',
      'Chin up': 'vpull',
      'Close grip pulldown': 'vpull',
      'T-bar row': 'row',
      'Reverse fly': 'row',
      'Rear delt fly': 'row',
      'Preacher curl': 'curl',
      'Overhead triceps extension': 'triceps',
      'Skull crusher': 'triceps',
      'Front raise': 'raise',
      'Shrugs': 'raise',
      'Cable crunch': 'core',
      'Hanging leg raise': 'core',
      'Side plank': 'plank',
      'Seated calf raise': 'calf',
      'Treadmill': 'cardio',
      'Cycling': 'cardio',
      'Rowing machine': 'cardio',
      "Farmer's carry": 'stand',
    };
    for (const [name, pose] of Object.entries(cases)) expect(movementOf(name, ''), name).toBe(pose);
  });

  it('falls back on the muscles, then on a standing figure', () => {
    expect(movementOf('Machine thing', 'Chest')).toBe('bench');
    expect(movementOf('Machine thing', 'Hamstrings')).toBe('hinge');
    expect(movementOf('Machine thing', 'Lats, upper back')).toBe('row');
    expect(movementOf('Zercher', 'Your exercise')).toBe('stand');
  });

  it('draws every pose cleanly', () => {
    for (const p of POSES) expectOwnSvg(poseArt(p));
  });

  it('escapes nothing it should not: the name never goes into the drawing', () => {
    const v = exVisual('u:<b>x</b> squat', '<b>x</b> squat', '<i>');
    expect(v).not.toContain('<b>');
    expect(v).not.toContain('<i>');
  });
});

describe('empty states', () => {
  it('has a drawing for no food, no workouts, no weigh-ins, no list, no lifts, no search match and a chart of one point', () => {
    expect([...EMPTY_KINDS].sort()).toEqual(['bag', 'food', 'rack', 'search', 'trend', 'weight', 'workout']);
    for (const k of EMPTY_KINDS) expectOwnSvg(emptyArt(k));
  });
  it('puts the drawing above the message', () => {
    const h = emptyState('workout', 'No finished workouts yet.');
    expect(h).toMatch(/^<div class="emptyart"><svg[^]*<\/svg><p class="empty">No finished workouts yet\.<\/p><\/div>$/);
  });
  it('draws one quiet button under the message when given an action, and none without', () => {
    const h = emptyState('workout', 'No workouts yet.', { label: 'Log a walk or sport', act: 'actopen' });
    expect(h).toContain('<button class="ghost" data-act="actopen">Log a walk or sport</button>');
    expect(h.indexOf('No workouts yet.')).toBeLessThan(h.indexOf('<button'));
    expect(h).not.toContain('aria-label');
    expect(emptyState('food', 'x', { label: 'Go', act: 'a', k: 'b' })).toContain('data-act="a" data-k="b"');
    expect(emptyState('food', 'x')).not.toContain('<button');
  });
  it('gives the food log, Strength and Workouts empty states their button', async () => {
    vi.stubGlobal('document', { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const st = defaultState();
    st.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
    setState(st);
    const { foodLogSheet } = await import('../src/views/foodlog');
    const fl = foodLogSheet().body;
    expect(fl).toContain('<button class="ghost" data-act="fllog">Log food</button>');
    const progress = await import('../src/views/progress');
    const pr = progressAll(progress);
    expect(pr).toContain('<button class="ghost" data-act="goTrain">Go to Train</button>');
    expect(pr).toContain('<button class="ghost" data-act="actopen">Log a walk or sport</button>');
  });
  it('shows the new drawings, hidden from screen readers, in the four empty places', async () => {
    vi.stubGlobal('document', { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
    const { noMatchHtml } = await import('../src/views/food');
    const nm = noMatchHtml('xyz', true);
    expect(nm).toContain('class="emptyart"');
    expect(nm).toContain('aria-hidden="true"');
    expect(nm).toContain('No match. Try fewer words.');
    expect(nm).toContain('data-act="fmode"');
    expect(nm.indexOf('<svg')).toBeLessThan(nm.indexOf('data-act="fmode"'));

    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const s = defaultState();
    s.prefs.currency = 'INR';
    s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
    s.mealplan = { from: '2026-12-01' };
    setState(s);
    const { vShop } = await import('../src/views/shop');
    const shop = vShop();
    expect(shop).toContain('class="emptyart"');
    expect(shop).toContain('data-act="splan"');
    expect(shop).toContain('A week of groceries for your veg plan');

    const progress = await import('../src/views/progress');
    const pr = progressAll(progress);
    expect(pr).toContain('Finish a workout to start tracking your main lifts.');
    expect(pr).toMatch(/class="emptyart">[^]*?Finish a workout to start tracking/);

    s.weights = { [today()]: 88 };
    setState(s);
    const one = progressAll(progress);
    expect(one).toContain('Your trend starts with your second weigh-in');
    // the chart of the weight is not drawn from one weigh-in; those of food and steps say what they wait for
    expect(one.slice(one.indexOf('<h2>Weight</h2>'), one.indexOf('<h2>Weigh-ins</h2>'))).not.toContain('id="tchart"');
  });
});
