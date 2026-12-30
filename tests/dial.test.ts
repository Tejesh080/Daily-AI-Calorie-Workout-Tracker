import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIALS, dial, ruler } from '../src/views/dial';
import { KG_BOX } from '../src/trend';

// The numbers of the welcome that are set with a ruler (31 December 2026).
const src = readFileSync('src/welcomefx.ts', 'utf8');
describe('a ruler', () => {
  it('has every number its box takes, and no other', () => {
    expect([DIALS.start.min, DIALS.start.max, DIALS.goal.min, DIALS.goal.max]).toEqual([30, 300, 30, 300]);
    expect(KG_BOX).toMatch(/min="30" max="300"/);
    expect([DIALS.age.min, DIALS.age.max]).toEqual([18, 100]);
    expect([DIALS.height.min, DIALS.height.max]).toEqual([120, 230]);
    expect([DIALS.inch.min / 12, DIALS.inch.max / 12]).toEqual([4, 7.5]);
  });
  it('has a figure at every long mark, and stands with the needle where it begins', () => {
    const h = ruler(DIALS.age);
    expect([...h.matchAll(/<text[^>]*>([^<]+)</g)].map((m) => m[1]).slice(0, 3)).toEqual(['20', '25', '30']);
    expect(h).toContain(`translateX(${-(30 - 18) * DIALS.age.per}px)`);
    expect(ruler(DIALS.inch)).toContain('>5 ft</text>');
  });
  it('is nothing to a screen reader: the box beside it has the name and the number', () => {
    const h = dial(DIALS.age, '<label>Age<input name="age"></label>');
    expect(h).toContain('<div class="drule" aria-hidden="true">');
    expect(h).toMatch(/^<div class="wdial unset"/);
    expect(h).not.toContain('tabindex');
  });
  it('leaves scrolling the page to a finger that goes up or down', () => {
    expect(readFileSync('src/styles.css', 'utf8')).toMatch(/\.drule\{[^}]*touch-action:pan-y/);
    expect(src).toContain("rule.addEventListener('pointercancel', up)");
  });
  it('writes into the box as a hand would, so everything that listens to the box hears it', () => {
    expect(src).toMatch(/b\.value = String\(v\);\s*b\.dispatchEvent\(new Event\('input', \{ bubbles: true \}\)\)/);
  });
});
