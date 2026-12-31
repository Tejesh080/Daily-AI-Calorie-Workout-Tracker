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
  it('still adds the inches to whole feet', () => {
    const p = profile('5', '7');
    p.type('#hft', '6');
    expect([p.inches(), p.height()]).toEqual(['7', '200.7']);
    p.type('#hin', '1');
    expect(p.height()).toBe('185.4');
  });
});
