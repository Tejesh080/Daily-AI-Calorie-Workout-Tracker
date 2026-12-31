import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ACT as ActMap } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';
import { restAlert } from '../src/session';

// The buttons of a workout, on a page with only the rest bar in it. Drawing the screen, saving and moving around are
// left out.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  const none = () => {};
  return new Proxy(m, { get: (t, k) => (['render', 'renderSheet', 'save', 'toast', 'openSheet', 'closeSheet', 'go'].includes(k as string) ? none : t[k as string]) });
});
const buzz = vi.hoisted(() => vi.fn());
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: buzz }));

let app: typeof import('../src/app'), train: typeof import('../src/views/train'), ACT: typeof ActMap;
const bar = { innerHTML: '', querySelector: () => null };
beforeAll(async () => {
  app = await import('../src/app');
  ACT = app.ACT;
  train = await import('../src/views/train');
});
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-21T18:00:00'));
  buzz.mockClear();
  bar.innerHTML = '';
  vi.stubGlobal('document', { body: { classList: { toggle: () => {} } }, activeElement: null, querySelector: (q: string) => (q === '#restbar' ? bar : null), querySelectorAll: () => [], getElementById: () => null });
  vi.stubGlobal('window', { setInterval: (f: () => void, ms: number) => setInterval(f, ms), setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), scrollTo: () => {} });
  vi.stubGlobal('CSS', { escape: (x: string) => x });
  app.setState(defaultState());
  return () => {
    ACT.restskip('', {} as HTMLElement, {} as Event);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  };
});
const tap = (a: string, k = '') => ACT[a](k, {} as HTMLElement, {} as Event);
const todo = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
const open = (id: string, plan: NonNullable<Session['plan']>) => {
  app.S.lifts[id] = { id, day: 'UA', date: '2026-12-21', name: 'Upper A', plan, ex: Object.fromEntries(plan.map(([k, n]) => [k, todo(n)])), t0: Date.now(), done: 0 };
  app.S.active = id;
  return app.S.lifts[id];
};

describe('how many more could you do', () => {
  it('belongs to the workout it was asked in, not to the next one, under a set nobody did', () => {
    const plan: Session['plan'] = [['curl', 2, '10-15', 60]];
    open('one', plan);
    tap('tickset', 'curl|0');
    tap('tickset', 'curl|1'); // the last set: the page goes on to Finish and the question may stay unanswered
    expect(train.vSession(app.S.lifts.one)).toContain('class="rirq"');
    tap('finish');
    expect(train.vSession(open('two', plan))).not.toContain('class="rirq"');
  });
  // A workout in progress shows one set at a time and folds nothing (31 December 2026): one opened again to fix it has the cards.
  it('lets Close fold the exercise while it is open', () => {
    const s = open('one', [['curl', 1, '10-15', 60], ['row', 1, '6-10', 120]]);
    s.done = 1;
    tap('tickset', 'curl|0');
    expect(train.vSession(s)).toContain('data-act="exopen" data-k="curl">Close<span class="sr"> Dumbbell biceps curl</span></button>');
    tap('exopen', 'curl');
    expect(train.vSession(s)).toContain('ex fin fold');
    expect(train.vSession(s)).not.toContain('class="rirq"');
    tap('exopen', 'curl'); // and it opens again
    expect(train.vSession(s)).not.toContain('ex fin fold');
  });
});

describe('the rest bar', () => {
  it('counts down after a set and buzzes once at the end', () => {
    open('one', [['bench', 2, '5-8', 150]]);
    tap('tickset', 'bench|0');
    expect(bar.innerHTML).toContain('2:30');
    expect(bar.innerHTML).toContain('Next: Barbell bench press');
    buzz.mockClear();
    vi.advanceTimersByTime(150_500);
    expect(bar.innerHTML).toContain('Rest over. Next: Barbell bench press.');
    vi.advanceTimersByTime(10_000);
    expect(buzz.mock.calls).toEqual([['alert']]);
    vi.advanceTimersByTime(12_000);
    expect(bar.innerHTML).toBe('');
  });
  it('goes from the colour of time to lime for the last ten seconds, so a look at it is enough', () => {
    open('one', [['bench', 2, '5-8', 150]]);
    tap('tickset', 'bench|0');
    const now = () => bar.innerHTML.match(/<div class="(rest[^"]*)"/)![1];
    expect(now()).toBe('rest');
    vi.advanceTimersByTime(138_000);
    expect(now()).toBe('rest');
    vi.advanceTimersByTime(3_000);
    expect(now()).toBe('rest soon');
    tap('restadd'); // 30 seconds more
    expect(now()).toBe('rest');
  });
  // 27 December 2026: a minute after the app was closed in a rest, the workout was back and its clock was not.
  it('goes on where it was when the app was closed and opened again', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const s = open('one', [['bench', 2, '5-8', 180]]);
    tap('tickset', 'bench|0');
    const note = kept.get('cutto90.rest')!;
    tap('restskip');
    expect(kept.size).toBe(0);
    vi.advanceTimersByTime(60_000);
    kept.set('cutto90.rest', note);
    expect(train.resumeRest()).toBe(true);
    expect(bar.innerHTML).toContain('2:00');
    expect(bar.innerHTML).toContain('Next: Barbell bench press');
    tap('restskip');
    // Not one that is over, of another workout, or that cannot be read. What is left of it goes.
    for (const bad of [note.replace(/"end":\d+/, `"end":${Date.now() - 1000}`), note.replace('"one"', '"two"'), '{', 'null']) {
      kept.set('cutto90.rest', bad);
      expect(train.resumeRest()).toBe(false);
      expect(kept.size).toBe(0);
    }
    // Nor one whose set was unticked, or whose workout is finished or deleted.
    const none = () => (kept.set('cutto90.rest', note), train.resumeRest());
    s.ex.bench[0].ok = 0;
    expect(none()).toBe(false);
    s.ex.bench[0].ok = 1;
    s.done = 1;
    expect(none()).toBe(false);
    s.done = 0;
    delete app.S.lifts.one;
    expect([none(), train.restNow()]).toEqual([false, null]);
  });
  it('leaves nothing behind when it ends, the set is unticked, the workout is deleted or the person signs out', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const begin = () => {
      open('one', [['bench', 2, '5-8', 180]]);
      tap('tickset', 'bench|0');
      expect(kept.size).toBe(1);
    };
    begin();
    vi.advanceTimersByTime(180_500);
    expect([kept.size, bar.innerHTML.includes('Rest over')]).toEqual([0, true]);
    begin();
    vi.advanceTimersByTime(1000);
    tap('tickset', 'bench|0');
    expect(kept.size).toBe(0);
    begin();
    tap('discard');
    vi.advanceTimersByTime(1000);
    tap('discard');
    expect([kept.size, app.S.lifts.one]).toEqual([0, undefined]);
    begin();
    app.replaceState(defaultState());
    expect([kept.size, train.restNow(), bar.innerHTML]).toEqual([0, null, '']);
  });
  it('stops when the next set of a superset is done before the rest ran out', () => {
    open('one', [['bench', 2, '5-8', 150, 1], ['row', 2, '6-10', 120]]);
    tap('tickset', 'bench|0');
    tap('tickset', 'row|0');
    expect(train.restNow()?.name).toBe('Barbell bench press');
    vi.advanceTimersByTime(60_000);
    tap('tickset', 'bench|1'); // straight on to the row, no rest
    expect(train.restNow()).toBeNull();
    expect(bar.innerHTML).toBe('');
  });
  it('stops when the set it follows is unticked, and only then', () => {
    open('one', [['bench', 3, '5-8', 150]]);
    tap('tickset', 'bench|0');
    tap('tickset', 'bench|1');
    tap('tickset', 'bench|0');
    expect(train.restNow()).not.toBeNull();
    tap('tickset', 'bench|1');
    expect(train.restNow()).toBeNull();
  });
  it('does not start, or buzz "Rest over", for an exercise with no rest', () => {
    open('one', [['bench', 2, '5-8', 0]]);
    tap('tickset', 'bench|0');
    expect(bar.innerHTML).toBe('');
    expect(buzz.mock.calls.map((c) => c[0])).not.toContain('alert');
  });
  it('leads to the walk after the last set at the gym, and to nothing at home', () => {
    open('one', [['bench', 1, '5-8', 150]]);
    tap('tickset', 'bench|0');
    expect(bar.innerHTML).toContain('Next: the walk');
    app.S.prefs.move = 'home';
    open('two', [['pushup', 1, '5-15', 60]]);
    tap('tickset', 'pushup|0');
    expect(bar.innerHTML).toBe('');
    expect(restAlert(train.restNow(), Date.now())).toBeNull();
  });
  it('does not start for a workout from last week opened to fix it', () => {
    const s = open('one', [['bench', 2, '5-8', 150]]);
    Object.assign(s, { date: '2026-12-14', t0: Date.now() - 7 * 864e5, t1: Date.now() - 7 * 864e5 + 3e6, done: 1 });
    tap('tickset', 'bench|0');
    expect(train.restNow()).toBeNull();
  });
  it('is gone once its workout is gone (Delete all my data, Restore backup)', () => {
    open('one', [['bench', 2, '5-8', 150]]);
    tap('tickset', 'bench|0');
    app.setState(defaultState());
    vi.advanceTimersByTime(500);
    expect(train.restNow()).toBeNull();
    expect(bar.innerHTML).toBe('');
  });
  it('says what really comes next after the next exercise was removed or a set added', () => {
    open('one', [['bench', 1, '5-8', 150], ['row', 1, '6-10', 120], ['curl', 1, '10-15', 60]]);
    tap('tickset', 'bench|0');
    expect(bar.innerHTML).toContain('Next: Bent over barbell row');
    tap('exchg', 'row');
    tap('exdrop');
    expect(bar.innerHTML).toContain('Next: Dumbbell biceps curl');
    tap('addset', 'bench');
    expect(bar.innerHTML).toContain('Next: Barbell bench press');
  });
  it('does not buzz for a rest that ended long before the app was opened again', () => {
    open('one', [['bench', 2, '5-8', 150]]);
    tap('tickset', 'bench|0');
    buzz.mockClear();
    vi.setSystemTime(Date.now() + 10 * 60_000); // the phone was locked: its own alert said so then
    vi.advanceTimersByTime(300);
    expect(buzz).not.toHaveBeenCalled();
    expect(train.restNow()).toBeNull();
  });
});

describe('a workout left open', () => {
  it('and done three days later is saved on the day it was done', () => {
    const s = open('2026-12-18-UA', [['bench', 1, '5-8', 150]]);
    Object.assign(s, { date: '2026-12-18', t0: Date.now() - 3 * 864e5 }); // started by mistake on Friday
    tap('tickset', 'bench|0');
    tap('finish');
    expect(s.date).toBe('2026-12-21');
  });
});
