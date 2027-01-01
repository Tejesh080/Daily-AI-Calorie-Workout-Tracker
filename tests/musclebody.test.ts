import { readFileSync, statSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { CLOSE, WHOLE } from '../src/body3d';
import { SIZE, readBody } from '../src/body.worker';
import { GROUPS, weekMuscleMoves, weekMuscleSets } from '../src/muscles';
import { defaultState, type Session, type SetRow } from '../src/state';
import { LIME } from '../src/studio';
import { today } from '../src/util';
import { glow, muscleCard } from '../src/views/musclebody';

// The owner on 28 December 2026, with a picture of the ten small circles that stood here: "it doesn't have any 3d motion or anything it feels
// useless and also they are hard to identify the body parts". And of the size of the model: "it can go upto 10mb, but make sure making it to
// great quality doesn't affect app in anyway".
const file = (n: string) => `src/objects/body-${n}.bin`;
const src = (f: string) => readFileSync(`src/${f}`, 'utf8');
const sets = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: 60, r: 8, ok: 1 }));
const done = (ex: Record<string, SetRow[]>) => {
  S.lifts = { a: { id: 'a', day: 'UA', date: today(), t0: 1, ex, done: 1 } as unknown as Session };
};
beforeEach(() => setState(defaultState()));

describe('the body', () => {
  for (const [name, least] of [['light', 40_000], ['fine', 350_000]] as const) // prettier-ignore
    it(`is whole in the ${name} file: every muscle is on it, and every triangle has its points`, () => {
      const { points, faces } = readBody(new Uint8Array(readFileSync(file(name)))),
        n = points.byteLength / SIZE,
        at = new Int16Array(points),
        w = SIZE / 2,
        u8 = new Uint8Array(points),
        f = new Uint32Array(faces);
      expect(n).toBeGreaterThan(least);
      expect(f.length % 3).toBe(0);
      let top = 0, low = 0, worst = 0; // prettier-ignore
      const found = new Set<number>();
      for (const i of f) top = Math.max(top, i);
      for (let i = 0; i < n; i++) {
        low = Math.min(low, at[i * w]);
        found.add(u8[i * SIZE + 6]);
        worst = Math.max(worst, Math.abs(Math.hypot(at[i * w + 4], at[i * w + 5], at[i * w + 6]) / 32767 - 1));
      }
      expect(top).toBe(n - 1);
      expect(low).toBeGreaterThanOrEqual(-15); // one half; the other is its mirror image
      expect(worst).toBeLessThan(0.01);
      expect([...found].sort((a, b) => a - b)).toEqual([...GROUPS.map((_, i) => i), 10, 11]); // 10 is skin, 11 the cloth of the trunks
      expect(u8.length).toBe(n * SIZE);
    });
  it('stays within the 10 MB the owner allows, and the light one is a quarter of the fine one at most', () => {
    const [l, f] = ['light', 'fine'].map((n) => statSync(file(n)).size);
    expect(l + f).toBeLessThan(10_000_000);
    expect(l).toBeLessThan(f / 4);
  });
  it('comes only when the card is near: nothing the app starts with asks for it', () => {
    expect(src('views/musclebody.ts')).toMatch(/import type \{ Body \} from '\.\.\/body3d'/);
    expect(src('views/musclebody.ts')).toMatch(/await import\('\.\.\/body3d'\)/);
    for (const f of ['main.ts', 'app.ts', 'views/train.ts']) expect(src(f), f).not.toMatch(/body3d|body\.worker/);
  });
  it('is drawn when something moves and not otherwise, and is let go when Train is left', () => {
    expect(src('body3d.ts')).not.toMatch(/setInterval/);
    expect(src('body3d.ts')).toMatch(/if \(moves\.size\) ask\(\);/);
    expect(src('body3d.ts')).toMatch(/WEBGL_lose_context/);
    expect(src('views/musclebody.ts')).toMatch(/left === 'train' && leaveBody\(\)/);
  });
  it('has a place to look from for each muscle, closer than for the whole body', () => {
    expect(CLOSE).toHaveLength(GROUPS.length);
    for (const e of CLOSE) expect(e.span).toBeLessThan(WHOLE.span / 2);
  });
});

describe('the card', () => {
  const words = (h: string) => h.replace(/<\/(?:b|p|h2|h3|li|button|span)>/g, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  it('is not there before the first finished workout of the week', () => {
    expect(muscleCard()).toBe('');
  });
  it('names all ten muscles with their sets, and says which are not trained yet', () => {
    done({ bench: sets(4) });
    const t = words(muscleCard());
    for (const g of GROUPS) expect(t).toContain(g);
    expect(t).toContain('Chest 4 sets');
    expect(t).toContain('Triceps 2 sets');
    expect(t).toContain('Biceps Not yet');
    expect(t).toContain('Not trained yet: Back, Biceps, Thighs, Hamstrings, Hips, Calves, Core');
  });
  it('writes one set and half a set as they are said', () => {
    done({ bench: sets(1) });
    expect(words(muscleCard())).toContain('Chest 1 set ');
    expect(words(muscleCard())).toContain('Triceps 0.5 sets');
  });
  it('has buttons for the names and the sides, in groups with a name, and a picture that is not read out', () => {
    done({ bench: sets(4) });
    const h = muscleCard();
    expect(h.match(/<button class="mtag/g)).toHaveLength(10);
    expect(h).toContain('role="group" aria-label="Muscles"');
    expect(h).toContain('role="group" aria-label="Side of the body"');
    expect(h).toContain('<div class="mview" aria-hidden="true">');
    expect(h).toContain('aria-live="polite"');
  });
  it('lights a muscle from its first set, a little more with each, brightest from ten', () => {
    expect(glow(0)).toBe(0);
    // How bright the eye finds it, of the brightest: Thighs with 15 sets and Core with 1 looked the same until 28 December 2026.
    const seen = (sets: number) => {
      const [r, g, b] = LIME.least.map((x, i) => x + (LIME.most[i] - x) * glow(sets));
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) ** 0.4545;
    };
    expect(seen(1) / seen(10)).toBeLessThan(0.6);
    expect(seen(5) / seen(1)).toBeGreaterThan(1.25);
    expect(seen(10) / seen(5)).toBeGreaterThan(1.2);
    expect(LIME.least[1]).toBeGreaterThan(LIME.least[2] * 2); // and it is still green beside a muscle that did nothing
    expect(glow(10)).toBe(1);
    expect(glow(24)).toBe(1);
  });
});

describe('where the sets of a muscle came from', () => {
  it('names the exercises, those that count half last, and adds up to the number on the card', () => {
    done({ curl: sets(3), row: sets(4), bench: sets(2) });
    const all = Object.values(S.lifts);
    expect(weekMuscleMoves(all, today(), 'Biceps')).toEqual([
      { n: 'Dumbbell biceps curl', sets: 3, half: false },
      { n: 'Bent over barbell row', sets: 4, half: true },
    ]);
    for (const { m, sets: n } of weekMuscleSets(all, today())) expect(weekMuscleMoves(all, today(), m).reduce((t, x) => t + x.sets * (x.half ? 0.5 : 1), 0), m).toBe(n);
    expect(weekMuscleMoves(all, today(), 'Calves')).toEqual([]);
  });
});

describe('its styles', () => {
  const css = src('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  it('give a name 48 px to tap and let one finger scroll the page over the body', () => {
    expect(css).toMatch(/\.mtag\{[^}]*min-height:48px/);
    expect(css).toMatch(/\.mview\{[^}]*touch-action:pan-y/);
  });
  it('put the names under the body in rows at large text, and without it where the phone cannot draw it', () => {
    expect(css).toMatch(/\.bigtext \.mtags,\.flat \.mtags\{display:grid/);
    expect(css).toMatch(/\.bigtext \.mstage \.mtag,\.mstage\.flat \.mtag\{position:static[^}]*visibility:visible/);
    expect(css).toMatch(/\.flat \.mview[^{]*\{display:none\}/);
  });
});
