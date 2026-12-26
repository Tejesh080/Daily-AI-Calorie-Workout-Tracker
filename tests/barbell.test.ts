import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { S, setState } from '../src/app';
import { plates } from '../src/plates';
import { defaultState, type Session, type SetRow } from '../src/state';

// The loaded barbell in three dimensions (owner, 27 December 2026: "a 3D component anywhere if it's relevant"): it shows what to put on the
// bar, so it has to be the plates that the words beside it name, and nothing may depend on it.
const css = readFileSync('src/styles.css', 'utf8');
const did = (id: string, date: string, ex: Session['ex']): Session => ({ id, day: 'UA', date, ex, t0: 1, t1: 2, done: 1 });
const set = (kg: number, r: number): SetRow => ({ kg, r, ok: 1 });

beforeEach(() => {
  setState(defaultState());
  vi.stubGlobal('WebGLRenderingContext', function () {});
});

describe('the lift the next workout begins with', () => {
  const upper: Session['plan'] = [['plank', 3, '30-45 s', 45], ['bench', 4, '5-8', 150], ['row', 4, '6-10', 120]]; // prettier-ignore
  it('is the first one with a barbell, at the weight it asks for today', async () => {
    const { firstLift } = await import('../src/views/train');
    expect(firstLift(upper!)).toEqual({ k: 'bench', kg: 20 }); // never done: the empty bar
    S.lifts = { a: did('a', '2026-12-20', { bench: [set(60, 8), set(60, 7), set(60, 7), set(60, 6)] }) };
    expect(firstLift(upper!)).toEqual({ k: 'bench', kg: 60 });
    S.lifts = { a: did('a', '2026-12-20', { bench: [set(60, 8), set(60, 8), set(60, 8), set(60, 8)] }) };
    expect(firstLift(upper!)).toEqual({ k: 'bench', kg: 62.5 }); // every set went to the top: a little more
    expect(firstLift([['plank', 3, '30-45 s', 45]])).toBeNull();
  });
  it('is said in words beside the picture, plates included', async () => {
    const { vTrain } = await import('../src/views/train');
    S.lifts = { a: { ...did('a', '2026-12-20', { bench: [set(60, 8), set(60, 7), set(60, 7), set(60, 6)] }), day: 'LB' } }; // so Upper body A is next
    const h = vTrain();
    expect(h).toMatch(/<div class="lift3"><div class="bar3" data-bar="20" data-for="bench" aria-hidden="true"><\/div>/);
    expect(h.match(/<b>Barbell bench press<\/b><small class="num">([^<]*)/)?.[1].replace(/&nbsp;|\u00a0/g, ' ')).toBe('20 kg on each side');
  });
});

describe('where it is drawn', () => {
  it('has the plates that plate maths gives, and none for the empty bar', async () => {
    const { barBox } = await import('../src/views/lift3d');
    for (const kg of [20, 42.5, 62.5, 100, 142.5]) expect(barBox('bench', kg)).toContain(`data-bar="${plates(kg)!.side.join(',')}"`);
    expect(barBox('u:My <b>row</b>', 60)).not.toContain('<b>'); // a name from a backup can hold anything
  });
  it('is left out on a phone that is short of memory or cannot draw it, and the words then stand by themselves', async () => {
    const { can3d } = await import('../src/views/lift3d');
    expect(can3d({ deviceMemory: 2 })).toBe(false);
    expect(can3d({ deviceMemory: 4 })).toBe(true);
    expect(can3d({}, false)).toBe(false);
    vi.stubGlobal('WebGLRenderingContext', undefined);
    const { vTrain } = await import('../src/views/train');
    const h = vTrain();
    expect(h).toContain('<div class="lift3 flat"><div class="l3w">');
    expect(h).not.toContain('data-bar=');
    expect(css).toMatch(/\.lift3\.flat \.l3w,\.bigtext \.l3w\{position:static;max-width:none\}/);
  });
  it('stands on the exercise to do now only, and lets the page scroll under the finger', async () => {
    const { vSession } = await import('../src/views/train');
    const plan: Session['plan'] = [['bench', 2, '5-8', 150], ['row', 2, '6-10', 120]]; // prettier-ignore
    const s: Session = { id: 's1', day: 'UA', date: '2026-12-26', ex: { bench: [{ kg: 62.5, r: '', ok: 0 }, { kg: 62.5, r: '', ok: 0 }], row: [{ kg: 50, r: '', ok: 0 }] }, plan, t0: 1 } as never;
    S.lifts.s1 = s;
    S.active = 's1';
    const h = vSession(s);
    expect(h.match(/data-bar=/g)).toHaveLength(1);
    expect(h).toContain('data-bar="20,1.25" data-for="bench"');
    expect(css).toMatch(/\.bar3\{[^}]*touch-action:pan-y/);
  });
  it('draws only while something moves', () => {
    const src = readFileSync('src/barbell3d.ts', 'utf8');
    expect(src).toContain('if (more) ask();');
    expect(src.match(/requestAnimationFrame/g)).toHaveLength(1);
  });
});
