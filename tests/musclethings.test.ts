import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { relaxMuscles, tenseMuscles } from '../src/effects';
import { GROUPS } from '../src/muscles';
import { muscleRing } from '../src/views/emblems';
import { MUSCLE_FRAMES } from '../src/views/things';

// The owner on 28 December 2026, with a picture of the card "Muscles this week": "Just create a 3d component for each of the muscle trained
// clearly with subtle animation".
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const file = (g: string) => `src/objects/muscle-${g.toLowerCase()}.webp`;

describe('the picture of a muscle', () => {
  it('is there for every group, a strip of square pictures, and light enough to come with the app', () => {
    let all = 0;
    for (const g of GROUPS) {
      expect(existsSync(file(g)), g).toBe(true);
      const b = readFileSync(file(g));
      expect(b.toString('latin1', 12, 16), g).toBe('VP8 '); // the studio is in the picture, so it is the same in dark and in light
      const w = b.readUInt16LE(26) & 0x3fff,
        h = b.readUInt16LE(28) & 0x3fff;
      expect(w, g).toBe(h * MUSCLE_FRAMES);
      expect(h, g).toBeGreaterThanOrEqual(224);
      all += statSync(file(g)).size;
    }
    expect(all).toBeLessThan(700_000);
    expect(readFileSync('scripts/muscles_3d/groups.py', 'utf8')).toMatch(new RegExp(`FRAMES,SIZE_PX,TURN=${MUSCLE_FRAMES},`));
  });
  it('stands on its last picture, the lit one, while nothing plays', () => {
    expect(css).toContain(`.mthing img{display:block;width:${MUSCLE_FRAMES * 100}%;height:100%;max-width:none;transform:translateX(-${100 - 100 / MUSCLE_FRAMES}%)}`);
  });
  it('has its name and its sets beside it in words, and is not read out itself', () => {
    const words = (s: number) => muscleRing('Chest', s).replace(/<[^>]*>/g, '');
    expect(words(2)).toBe('Chest 2 sets');
    expect(words(1)).toBe('Chest 1 set');
    expect(words(1.5)).toBe('Chest 1.5 sets');
    expect(muscleRing('Chest', 2)).toMatch(/<i class="mthing" aria-hidden="true"><img src="[^"]*muscle-chest[^"]*" alt=""/);
  });
});

describe('the muscles tense', () => {
  afterEach(() => (vi.unstubAllGlobals(), relaxMuscles()));
  /** A card with two muscles, and what its pictures were asked to do. */
  function page(less = false) {
    const plays: { ms: number; paused: boolean; played: boolean }[] = [];
    const animate = (_: unknown, o: { duration: number; delay: number }) => {
      const p = { ms: o.duration + o.delay, paused: false, played: false };
      plays.push(p);
      return { pause: () => (p.paused = true), play: () => (p.played = true) };
    };
    const ring = () => ({ animate, querySelector: () => ({ animate }), querySelectorAll: () => [{ animate, style: { strokeDashoffset: '80' } }] });
    const list = { animate, querySelectorAll: () => [ring(), ring()] };
    let see = (_: { isIntersecting: boolean }[]) => {};
    vi.stubGlobal('document', { querySelector: () => list });
    vi.stubGlobal('matchMedia', () => ({ matches: less }));
    vi.stubGlobal('IntersectionObserver', class { constructor(f: typeof see) { see = f; } observe() {} disconnect() {} }); // prettier-ignore
    return { plays, see: (on: boolean) => see([{ isIntersecting: on }]) };
  }
  it('once, when the card comes into sight, and not again until Train is opened anew', () => {
    const p = page();
    tenseMuscles();
    expect(p.plays).toHaveLength(6);
    p.see(false);
    expect(p.plays.every((x) => x.paused && !x.played)).toBe(true);
    p.see(true);
    expect(p.plays.every((x) => x.played)).toBe(true);
    tenseMuscles(); // the screen was drawn again
    expect(p.plays).toHaveLength(6);
    relaxMuscles();
    tenseMuscles();
    expect(p.plays).toHaveLength(12);
  });
  it('not at all for someone who asked for less motion', () => {
    const p = page(true);
    tenseMuscles();
    expect(p.plays).toHaveLength(0);
  });
  it('is over within a second with all ten of them, and never loops', () => {
    const src = readFileSync('src/effects.ts', 'utf8');
    const [tense, next, fx] = [/TENSE = (\d+)/, /NEXT = (\d+)/, /FX_MS = (\d+)/].map((r) => +src.match(r)![1]);
    expect(tense + next * (GROUPS.length - 1)).toBeLessThanOrEqual(fx);
    expect(src).not.toMatch(/iterations/);
  });
});
