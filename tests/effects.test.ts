import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as app from '../src/app';
import { defaultState, type Entry } from '../src/state';
import { addDays, today } from '../src/util';

// What moves because something was done (owner, 27 December 2026: "keep improving after existing design to ultra premium with cool effects and
// animations"). Each says something, none is waited for, and nothing depends on one.
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const src = readFileSync('src/effects.ts', 'utf8');

const food = (id: string, slot: Entry['slot'], kcal: number): Entry => ({ id, slot, t: 1, fid: 'x', name: 'Dal', g: 100, v: [kcal] }) as never;
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});
afterEach(() => vi.unstubAllGlobals());

describe('what flies, opens and goes out', () => {
  it('takes no tap and is gone within a second', async () => {
    const { FX_MS } = await import('../src/effects');
    expect(FX_MS).toBeLessThanOrEqual(900);
    expect(css).toMatch(/\.fxfood,\.fxring\{[^}]*pointer-events:none/);
    for (const [, ms] of src.matchAll(/duration: (\d+)/g)) expect(+ms).toBeLessThanOrEqual(420);
    for (const [, k, ms] of src.matchAll(/\b(FLY|GLIDE) = (\d+)/g)) expect(+ms, k).toBeLessThanOrEqual(520);
  });
  it('does nothing for someone who asked for less motion, nor where the browser cannot move it', async () => {
    const { land, noteFood, places, unroll } = await import('../src/effects');
    const add = vi.fn();
    vi.stubGlobal('document', { body: { classList: { add, remove() {} }, animate() {} }, querySelector: () => null });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('innerHeight', 800);
    noteFood({ getBoundingClientRect: () => ({ width: 40, top: 10, bottom: 50, left: 0, height: 40 }) } as never);
    land();
    expect(add).not.toHaveBeenCalled();
    expect(places({ querySelectorAll: () => [] } as never).size).toBe(0);
    expect(() => unroll({} as never)).not.toThrow();
  });
  it('holds the numbers of the day back only while the food is on its way', () => {
    expect(css).toMatch(/\.late \.cring circle,\.late \.hero \.dstack,\.late \.hero \.track i\{transition-delay:430ms\}/);
    expect(src).toMatch(/classList\.add\('late'\);\s+setTimeout\(\(\) => document\.body\.classList\.remove\('late'\), FLY\)/);
  });
});

// The owner on 27 December 2026: "What is shimmering effect doing here? Remove it", and of the + "there's a green light shade that is hurting my eyes".
describe('what the owner had taken out', () => {
  it('is no light that wanders over a card, and no flash of lime as the + opens', () => {
    expect(css).not.toMatch(/sheen linear|animation-timeline|\.hero::after|fxpour/);
    expect(src + readFileSync('src/app.ts', 'utf8')).not.toMatch(/\bpour\(/);
  });
});

describe('a sheet that closes', () => {
  it('slides down also when it was drawn again meanwhile: its “no animation” is taken off', () => {
    const f = readFileSync('src/app.ts', 'utf8');
    const close = f.slice(f.indexOf('export function closeSheet()'), f.indexOf('// ---------- two-tap buttons'));
    expect(close.indexOf("removeProperty?.('animation')")).toBeGreaterThan(0);
    expect(close.indexOf("removeProperty?.('animation')")).toBeLessThan(close.indexOf("classList.add('out')"));
  });
});

describe('the day beside the one on screen', () => {
  it('is drawn at rest, and the screen remembers its own numbers', async () => {
    const { atRest, resetTweens, tw, twAttr } = await import('../src/motion');
    resetTweens();
    tw('a', 'width', '40%');
    const o = atRest(() => `<i ${twAttr('a')} style="${tw('a', 'width', '90%', '0%')}"></i>`);
    expect(o.html).toBe('<i style="width:90%"></i>'); // at its end, and settle() does not find it
    expect(tw('a', 'width', '40%')).toBe('width:40%'); // the one on screen stays
    o.keep();
    expect(tw('a', 'width', '90%')).toBe('width:90%'); // it took its place: nothing runs a second time
  });
  it('is one that the week strip leads to as well, never tomorrow', async () => {
    const t = readFileSync('src/views/today.ts', 'utf8');
    expect(t).toMatch(/const canTurn = [\s\S]*?return to <= t && to >= /);
    expect(css).toMatch(/\.hero\[data-days\]\{touch-action:pan-y/); // up and down still scrolls the page
  });
});

describe('what is left of the day, in the header', () => {
  it('says the same as the card, is silent for a screen reader and out of the way of the keyboard', async () => {
    const { headToday, showDay } = await import('../src/views/today');
    const { fmt } = await import('../src/util');
    app.S.days[today()] = { e: [food('a', 'l', 600)] };
    vi.stubGlobal('window', { innerWidth: 390 });
    const small = headToday().extra!;
    expect(small).toContain(`${fmt(1400)}&nbsp;left`);
    expect(small).toMatch(/data-act="totop" tabindex="-1" aria-hidden="true" style="visibility:hidden"/);
    app.S.days[today()] = { e: [food('a', 'l', 2300)] };
    expect(headToday().extra).toContain('300&nbsp;over');
    showDay(addDays(today(), -1));
    expect(headToday().extra).toContain('data-act="daytoday"'); // another day has its way back there
    showDay(null);
  });
});
