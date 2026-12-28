import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIB } from '../src/data/workouts';
import { LIKE, exThumb, movementOf, showsAs } from '../src/illustrations';
import { MOTION } from '../src/moves/motions';
import { pairOf, picOf } from '../src/moves/pics';

// The still pictures of the 3D man, drawn by scripts/moves/stills.mjs. They took the place of 22 photos on 28 December 2026.
const files = (d: string) => readdirSync(`src/moves/${d}`).map((f) => `src/moves/${d}/${f}`);

describe('the still pictures of the exercises', () => {
  it('are there for every exercise of the app, small and with both poses', () => {
    for (const k of Object.keys(LIB)) {
      expect(picOf(k), k).toBeTruthy();
      expect(pairOf(k), k).toBeTruthy();
    }
    expect(files('pics')).toHaveLength(Object.keys(LIB).length + 1); // and one of him standing
    expect(files('pairs')).toHaveLength(Object.keys(LIB).length);
  });
  it('weigh less than 1.8 MB together', () => {
    expect([...files('pics'), ...files('pairs')].reduce((a, f) => a + statSync(f).size, 0)).toBeLessThan(1.8e6);
  });
  it('show for an exercise of one’s own the one that moves like it, or him standing', () => {
    for (const k of Object.values(LIKE)) expect(LIB[k] && MOTION[k] && picOf(k), k).toBeTruthy();
    expect(showsAs('squat', '', '')).toBe('squat');
    expect(showsAs('u:Goblet squat', 'Goblet squat', 'Your exercise')).toBe(LIKE[movementOf('Goblet squat', '') as 'squat']);
    expect(showsAs('u:Zercher', 'Zercher', 'Your exercise')).toBe('');
    expect(showsAs('constructor', 'constructor', '')).toBe('');
    expect(exThumb('u:Zercher', 'Zercher', 'Your exercise')).toContain(picOf('stand'));
  });
  it('take no text of the person into the page, and wait until they are near the screen', () => {
    const h = exThumb('u:"><img src=x>', '"><img src=x>', '<i>');
    expect(h).not.toContain('src=x');
    expect(h).toContain('loading="lazy"');
    expect(h).toMatch(/^<span class="exthumb" aria-hidden="true"><img src="[^"]+" alt=""/);
  });
  it('left nothing of the old photos', () => {
    expect(existsSync('public/demos')).toBe(false);
    const src = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? src(`${d}/${f.name}`) : /\.(ts|css)$/.test(f.name) ? [`${d}/${f.name}`] : []));
    for (const f of src('src')) expect(readFileSync(f, 'utf8'), f).not.toContain('demos/');
  });
});
