import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, S, setState, toast } from '../src/app';
import { defaultState } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { logFood, peekDay } from '../src/logic';
import { addWater } from '../src/water';
import { logged, undoable } from '../src/feedback';
import { recKey, toRecords } from '../src/sync/records';
import type { Food } from '../src/foods';

// Drawing the page needs a browser; the Undo only has to call these.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (k === 'render' || k === 'renderSheet' || k === 'save' ? none : t[k as string]) });
});

// An Undo on the bottom message after a one-tap action (docs/PLAN.md section 8).
const css = readFileSync('src/styles.css', 'utf8');
const box = { innerHTML: '', firstElementChild: null as unknown };
const oats: Food = { id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] };
const D = '2026-12-01';

beforeEach(() => {
  setState(defaultState());
  box.innerHTML = '';
  vi.stubGlobal('document', { querySelector: (q: string) => (q === '#toastbox' ? box : null), querySelectorAll: () => [], getElementById: () => null, activeElement: null, addEventListener: () => {} });
  vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => {}, addEventListener: () => {} });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  return () => vi.unstubAllGlobals();
});
const tapUndo = () => ACT.undo('', {} as HTMLElement, {} as Event);

describe('undo', () => {
  it('puts the day and the use counts back after an add', () => {
    const before = structuredClone({ day: S.days[D], used: S.used });
    logged(D, () => logFood(D, 'b', oats, 40), 'Oats logged', { undo: true });
    expect(peekDay(D)!.e).toHaveLength(1);
    expect(Object.keys(S.used)).toContain('u-oats');
    expect(box.innerHTML).toContain('data-act="undo"');
    expect(box.innerHTML).toContain('Undo<span class="sr">: Oats logged</span>');
    tapUndo();
    expect(S.days[D]).toEqual(before.day);
    expect(S.used).toEqual(before.used);
    expect(box.innerHTML).toContain('Undone');
    expect(box.innerHTML).not.toContain('data-act="undo"');
  });

  it('works in a phone browser from before 2022, which has no structuredClone: the food is logged and can be undone', () => {
    vi.stubGlobal('structuredClone', undefined);
    S.days[D] = { e: [], w: 250 };
    logged(D, () => logFood(D, 'b', oats, 40), 'Oats logged', { undo: true });
    expect(peekDay(D)!.e).toHaveLength(1);
    tapUndo();
    expect(S.days[D]).toEqual({ e: [], w: 250 });
    // Nothing in the app calls it straight: every copy goes through copyOf().
    const files = readdirSync('src', { recursive: true }).map(String).filter((f) => f.endsWith('.ts') && !f.endsWith('util.ts'));
    for (const f of files) expect(readFileSync('src/' + f, 'utf8'), f).not.toMatch(/structuredClone\(/);
  });

  it('keeps what was there before, and runs only once', () => {
    S.days[D] = { e: [] };
    logFood(D, 'b', oats, 40);
    const before = structuredClone(S.days[D]);
    undoable(D, () => addWater(S.days[D], 250), 'Added 250 ml');
    expect(S.days[D].w).toBe(250);
    tapUndo();
    expect(S.days[D]).toEqual(before);
    S.days[D].w = 500;
    tapUndo(); // nothing to undo any more: the button is gone
    expect(S.days[D].w).toBe(500);
  });

  it('drops the old undo when a new message shows', () => {
    undoable(D, () => addWater((S.days[D] ??= { e: [] }), 250), 'Added 250 ml');
    toast('Something else');
    expect(box.innerHTML).not.toContain('data-act="undo"');
    tapUndo();
    expect(S.days[D].w).toBe(250);
  });

  it('shows nothing when the action did nothing', () => {
    undoable(D, () => {}, () => '');
    expect(box.innerHTML).toBe('');
  });

  it('leaves no ghost in sync: the undone entry is gone from the records', () => {
    const was = toRecords(S);
    logged(D, () => logFood(D, 'b', oats, 40), 'Oats logged', { undo: true });
    const id = S.days[D].e[0].id;
    expect(toRecords(S).has(recKey('entry', id))).toBe(true);
    tapUndo();
    const now = toRecords(S);
    expect(now.has(recKey('entry', id))).toBe(false);
    expect([...now.keys()].sort()).toEqual([...was.keys()].sort());
  });

  it('gives only the Undo button pointer events', () => {
    expect(css.match(/\.toast\{[^}]*\}/)![0]).toContain('pointer-events:none');
    const btn = css.match(/\n\.toast-undo\{[^}]*\}/)![0];
    expect(btn).toContain('pointer-events:auto');
    expect(btn).toMatch(/min-height:44px/); // and 48 px to tap, with every other button (tests/tap.test.ts)
    expect(css).toMatch(/\.toast\.out \.toast-undo\{pointer-events:none\}/);
  });

  it('stays at least 5 seconds with Undo', () => {
    const set = vi.fn((_f: unknown, _ms: number) => 0);
    vi.stubGlobal('window', { setTimeout: set, clearTimeout: () => {}, addEventListener: () => {} });
    toast('Short', { undo: () => {} });
    expect(set.mock.calls[0][1]).toBeGreaterThanOrEqual(5000);
    toast('Short');
    expect(set.mock.calls[1][1]).toBe(3200);
  });
});

// 26 December 2026, on a slow test phone: nothing was drawn for two seconds after a tap on Delete, and the message's five
// seconds ran all the same. Undo was gone almost as soon as it could be seen.
describe('how long a message stays', () => {
  const frames: (() => void)[] = [],
    timers: { f: () => void; ms: number }[] = [];
  const draw = () => frames.splice(0).forEach((f) => f());
  beforeEach(() => {
    frames.length = timers.length = 0;
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
    vi.stubGlobal('window', { setTimeout: (f: () => void, ms: number) => timers.push({ f, ms }), addEventListener: () => {} });
    vi.stubGlobal('clearTimeout', (n: number) => timers[n - 1] && (timers[n - 1]!.ms = -1)); // or one of the test before
  });
  const running = () => timers.map((t) => t.ms).filter((ms) => ms > 0);

  it('is counted from when it can be seen', () => {
    toast('Deleted Dosa', { undo: () => {} });
    draw(); // the frame it is put into
    expect(running()).toEqual([]);
    draw(); // that frame is on the screen
    expect(running()).toEqual([5000]);
  });

  it('is counted for the message on screen only', () => {
    toast('Deleted Dosa', { undo: () => {} });
    draw();
    toast('Undone');
    draw();
    draw();
    expect(running()).toEqual([3200]);
  });
});
