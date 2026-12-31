import { beforeAll, describe, expect, it } from 'vitest';
import { standIn } from './page';

// Feet and inches in Settings (31 December 2026): "5.3" typed into the feet box beside inches that stood there was no
// height at all there, though the welcome took it as 5 ft 3.
const page = standIn();
beforeAll(async () => {
  await import('../src/views/settings');
});

describe('the feet box of the profile', () => {
  const box = (id: string, value: string) => ({ id, value });
  const profile = (ft: string, inch: string) => {
    const boxes: Record<string, { id: string; value: string }> = { '#hft': box('hft', ft), '#hin': box('hin', inch), 'input[name=height]': box('', '') };
    const f = { dataset: { form: 'profile' }, querySelector: (q: string) => boxes[q] ?? null };
    const type = (q: '#hft' | '#hin', v: string) => {
      boxes[q].value = v;
      page.fire('input', { target: Object.assign(boxes[q], { closest: () => f }) });
    };
    return { type, height: () => boxes['input[name=height]'].value, inches: () => boxes['#hin'].value };
  };
  it('takes "5.3" as 5 ft 3, whatever inches stand beside it', () => {
    const p = profile('5', '7');
    p.type('#hft', '5.3');
    expect([p.inches(), p.height()]).toEqual(['', '160']);
    p.type('#hft', '5,11');
    expect(p.height()).toBe('180.3');
  });
  it('has both boxes of the welcome as wide as what is in them once "5.3" is two numbers', () => {
    const wide: Record<string, string> = {},
      boxes = Object.fromEntries(['hft', 'hin'].map((id) => [id, { ...box(id, id === 'hft' ? '5.3' : ''), closest: () => ({ style: { setProperty: (_: string, v: string) => (wide[id] = v) } }) }])),
      form = { dataset: { form: 'welcome' }, querySelector: () => null, querySelectorAll: () => Object.values(boxes) };
    const q = page.doc.querySelector;
    page.doc.querySelector = ((s: string) => (s === '#hin' ? boxes.hin : q(s))) as never;
    page.fire('change', { target: Object.assign(boxes.hft, { form }) });
    page.doc.querySelector = q;
    expect([boxes.hft.value, boxes.hin.value]).toEqual(['5', '3']);
    expect(+wide.hft).toBeCloseTo(+wide.hin, 1); // one figure each
    expect(+wide.hft).toBeGreaterThan(0.5);
  });
  it('still adds the inches to whole feet', () => {
    const p = profile('5', '7');
    p.type('#hft', '6');
    expect([p.inches(), p.height()]).toEqual(['7', '200.7']);
    p.type('#hin', '1');
    expect(p.height()).toBe('185.4');
  });
});

describe('the goal in the profile, where none can be healthy', () => {
  it('is answered with that, whatever stands in its box', async () => {
    const { goalIssue, lowestGoal } = await import('../src/views/settings');
    const d = (goal: string, start = '50') => ({ get: (k: string) => ({ goal, start, height: '180' })[k] ?? null }) as unknown as FormData;
    for (const goal of ['', '49', '55', 'abc']) expect(goalIssue(d(goal), 'start'), `goal ${goal}`).toBe('For your height there is no healthy goal below 50 kg. Check your height and weight.');
    expect(lowestGoal(180)).toBe(60);
    expect(goalIssue(d('60', '61'), 'start')).toBe('');
    expect(goalIssue(d('59', '61'), 'start')).toBe('That goal is below a healthy weight for your height. Choose a higher one.');
  });
});
