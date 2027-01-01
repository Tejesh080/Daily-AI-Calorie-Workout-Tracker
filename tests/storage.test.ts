import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { State } from '../src/state';
import { standIn } from './page';

// The person's data must outlive a database that fails to open, a phone that is full, and a second tab (bug hunt,
// 21 December 2026). Each case below lost everything, or the newest part of it, before.

const ls = new Map<string, string>();
const profile = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' as const };

/** A fresh copy of the modules, as after closing and opening the app. The stores stay. */
async function start() {
  vi.resetModules();
  const state = await import('../src/state');
  const app = await import('../src/app');
  return { ...state, app };
}
const broken = (name: string, message: string) =>
  ({
    open: () => {
      const q: { onerror?: () => void; error: Error } = { error: Object.assign(new Error(message), { name }) };
      setTimeout(() => q.onerror?.(), 0);
      return q;
    },
  }) as never;

beforeEach(() => {
  ls.clear();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) });
});

describe('a database that will not open', () => {
  it('never shows an empty app, and never saves over the data that is still there', async () => {
    const a = await start();
    const real: State = { ...a.defaultState(), profile, weights: { '2026-12-01': 91.4 } };
    await a.writeState(real);

    const good = globalThis.indexedDB;
    globalThis.indexedDB = broken('UnknownError', 'Internal error opening backing store for indexedDB.open.');
    const b = await start();
    await expect(b.loadState([0, 0])).rejects.toThrow(b.StoreError);
    // the app is put in the background: nothing was loaded, so nothing may be written
    globalThis.indexedDB = good;
    expect(await b.app.flushSave()).toBe(true);

    const c = await start();
    expect((await c.loadState()).weights).toEqual({ '2026-12-01': 91.4 });
  });

  it('tries again first: a database that opens the second time is just read', async () => {
    const a = await start();
    await a.writeState({ ...a.defaultState(), profile, weights: { '2026-12-01': 91.4 } });
    const good = globalThis.indexedDB;
    let n = 0;
    const bad = broken('UnknownError', 'Internal error') as unknown as IDBFactory;
    globalThis.indexedDB = { open: (...x: [string, number]) => (n++ ? good.open(...x) : bad.open(...x)) } as never;
    const b = await start();
    expect((await b.loadState([0, 0])).weights).toEqual({ '2026-12-01': 91.4 });
  });

  it('does not wait for ever on a database that never answers', async () => {
    globalThis.indexedDB = { open: () => ({}) } as never;
    const a = await start();
    await expect(a.loadState([], 20)).rejects.toThrow(a.StoreError);
  });

  // Newer data than the database's can be at hand in localStorage while the database itself never answers.
  it('starts with the newer copy, without waiting for ever for the database', async () => {
    const a = await start();
    ls.set('cutto90.fallback', JSON.stringify({ rev: 7, v: { ...a.defaultState(), profile, weights: { '2026-12-02': 91 } } }));
    globalThis.indexedDB = { open: () => ({}) } as never;
    const b = await start();
    expect((await b.loadState([], 20)).weights).toEqual({ '2026-12-02': 91 });
  });

  it('keeps what is logged when the database stops answering in the middle of the day', async () => {
    const a = await start();
    const s: State = { ...a.defaultState(), profile, weights: { '2026-12-01': 91.4 } };
    await a.writeState(s);
    globalThis.indexedDB = { open: () => ({}) } as never;
    s.weights['2026-12-02'] = 91;
    expect(await a.writeState(s, undefined, 20)).toBe(true);
    const b = await start();
    expect((await b.loadState([], 20)).weights).toEqual({ '2026-12-01': 91.4, '2026-12-02': 91 });
  });

  it('still works in a browser that has no database at all, on localStorage', async () => {
    for (const idb of [undefined, broken('SecurityError', 'The operation is insecure.')]) {
      ls.clear();
      globalThis.indexedDB = idb as never;
      const a = await start();
      expect((await a.loadState([0])).profile).toBeNull();
      expect(await a.writeState({ ...a.defaultState(), profile })).toBe(true);
      const b = await start();
      expect((await b.loadState([0])).profile).toEqual(profile);
    }
  });
});

describe('a phone that is full', () => {
  it('brings back what was logged while only the fallback could be written', async () => {
    const a = await start();
    const s: State = { ...a.defaultState(), profile, weights: { '2026-12-01': 91.4 } };
    await a.writeState(s);
    const good = globalThis.indexedDB;
    globalThis.indexedDB = broken('QuotaExceededError', 'Encountered full disk while opening backing store.');
    s.weights['2026-12-02'] = 91;
    expect(await a.writeState(s)).toBe(true);

    // the app starts again: the fallback is newer than the database, whether the database opens or not
    const b = await start();
    expect((await b.loadState([0])).weights).toEqual({ '2026-12-01': 91.4, '2026-12-02': 91 });
    globalThis.indexedDB = good;
    const c = await start();
    const t = await c.loadState();
    expect(t.weights).toEqual({ '2026-12-01': 91.4, '2026-12-02': 91 });

    // space again: the next save goes to the database and the old fallback copy no longer counts
    t.weights['2026-12-03'] = 90.8;
    await c.writeState(t);
    expect([...ls.keys()]).toEqual([]);
    const d = await start();
    expect(Object.keys((await d.loadState()).weights)).toHaveLength(3);
  });

  it('ignores a fallback copy left behind by an older version, which says nothing about its age', async () => {
    const a = await start();
    ls.set('cutto90.state', JSON.stringify({ ...a.defaultState(), profile, weights: { '2026-11-20': 99 } }));
    // nothing in the database yet: the old copy is all there is
    expect((await a.loadState()).weights).toEqual({ '2026-11-20': 99 });
    const real: State = { ...a.defaultState(), profile, weights: { '2026-12-01': 91.4 } };
    await a.kvPut('state', real);
    ls.set('cutto90.state', JSON.stringify({ ...a.defaultState(), profile, weights: { '2026-11-20': 99 } }));
    const b = await start();
    expect((await b.loadState()).weights).toEqual({ '2026-12-01': 91.4 });
  });
});

describe('a second tab of the website', () => {
  it('writes nothing when it is hidden without a change, so it never puts back older data', async () => {
    const one = await start();
    await one.writeState({ ...one.defaultState(), profile });
    one.app.setState(await one.loadState());
    one.app.markSaved();
    const two = await start();
    two.app.setState(await two.loadState());
    two.app.markSaved();

    one.app.S.weights['2026-12-21'] = 84.6;
    await one.app.flushSave();
    await two.app.flushSave(); // tab two was only looked at
    const later = await start();
    expect((await later.loadState()).weights).toEqual({ '2026-12-21': 84.6 });
  });

  it('knows when the other tab has saved, and reads that before going on', async () => {
    const one = await start();
    await one.writeState({ ...one.defaultState(), profile });
    one.app.setState(await one.loadState());
    one.app.markSaved();
    const two = await start();
    two.app.setState(await two.loadState());
    two.app.markSaved();
    expect(await two.app.takeNewer()).toBe(false);

    one.app.S.weights['2026-12-21'] = 84.6;
    await one.app.flushSave();
    expect(await two.app.takeNewer()).toBe(true);
    expect(two.app.S.weights).toEqual({ '2026-12-21': 84.6 });
    expect(await two.app.takeNewer()).toBe(false);
    // its own change now builds on the newer data
    two.app.S.weights['2026-12-22'] = 84.4;
    await two.app.flushSave();
    const later = await start();
    expect(Object.keys((await later.loadState()).weights)).toHaveLength(2);
  });

  it('keeps a change of its own that is not saved yet instead of taking the newer data over it', async () => {
    const one = await start();
    await one.writeState({ ...one.defaultState(), profile });
    one.app.setState(await one.loadState());
    one.app.markSaved();
    const two = await start();
    two.app.setState(await two.loadState());
    two.app.markSaved();
    one.app.S.weights['2026-12-21'] = 84.6;
    await one.app.flushSave();
    two.app.S.weights['2026-12-22'] = 84.4;
    expect(await two.app.takeNewer()).toBe(false);
    expect(two.app.S.weights).toEqual({ '2026-12-22': 84.4 });
  });
});

// Side by side neither window is ever hidden, so neither looked again, and the second to save wrote its older data over
// the first one's.
describe('two windows of the website side by side', () => {
  const food = (id: string, kcal = 300, o = {}) => ({ id, slot: 'l' as const, name: id, fid: null, g: 100, v: [kcal], t: 1, ...o });
  const D = '2026-12-22';
  /** Two windows that both opened with the same data. */
  const both = async (s: Partial<State> = {}) => {
    standIn();
    const one = await start();
    await one.writeState({ ...one.defaultState(), profile, ...s });
    one.app.setState(await one.loadState());
    one.app.markSaved();
    const two = await start();
    two.app.setState(await two.loadState());
    two.app.markSaved();
    return [one.app, two.app] as const;
  };
  const stored = async () => (await start()).loadState();

  it('keep a workout saved in one when the other took away the only one it knew, and the foods left out in both', async () => {
    const mine = (id: string, n: string) => ({ id, n, x: [['bench', 3, '8-12', 90] as [string, number, string, number]] });
    const [one, two] = await both({ prefs: { plan: true, gymDays: [1, 2, 4, 5], haptics: true, currency: 'INR', mine: [mine('my1', 'Push day')] } });
    one.S.prefs.mine = [...one.S.prefs.mine!, mine('my2', 'Legs day')];
    one.S.prefs.out = ['peanuts'];
    await one.flushSave();
    delete two.S.prefs.mine;
    two.S.prefs.out = ['egg'];
    expect(await two.flushSave()).toBe(true);
    const end = await stored();
    expect([end.prefs.mine?.map((m) => m.n), [...(end.prefs.out ?? [])].sort()]).toEqual([['Legs day'], ['egg', 'peanuts']]);
  });

  it('keep what was logged in either of them, on the same day too', async () => {
    const [one, two] = await both({ days: { [D]: { e: [food('dal'), food('roti'), food('rice')] } } });
    one.S.days[D].e.push(food('curd'));
    one.S.days[D].e.splice(0, 1); // the dal is taken out
    one.S.weights[D] = 84.6;
    await one.flushSave();
    two.S.days[D].e.push(food('papad'));
    two.S.days[D].w = 250;
    two.S.days[D].e[1].g = 150;
    expect(await two.flushSave()).toBe(true);
    const end = await stored();
    expect(end.days[D].e.map((e) => `${e.id} ${e.g}`).sort()).toEqual(['curd 100', 'papad 100', 'rice 100', 'roti 150']);
    expect([end.weights[D], end.days[D].w]).toEqual([84.6, 250]);
    // the second window has it all, and the first once it looks again
    expect(two.S.days[D].e).toHaveLength(4);
    expect(await one.takeNewer()).toBe(true);
    expect(one.S.days[D].e).toHaveLength(4);
  });

  it('keep the workout one of them is in, and the settings changed in the other', async () => {
    const [one, two] = await both();
    one.S.lifts.w = { id: 'w', day: 'UA', date: D, ex: { bench: [{ kg: 60, r: 8, ok: 1 }] }, t0: 5, done: 0 };
    one.S.active = 'w';
    await one.flushSave();
    two.S.prefs.currency = 'AUD';
    two.S.targets = { ...two.S.targets, kcal: 1900 };
    await two.flushSave();
    const end = await stored();
    expect([end.active, end.lifts.w.ex.bench[0].r, end.prefs.currency, end.targets.kcal]).toEqual(['w', 8, 'AUD', 1900]);
  });

  it('go on when they saved many times, one after the other', async () => {
    const [one, two] = await both();
    for (let i = 1; i <= 6; i++) {
      const w = i % 2 ? one : two;
      w.S.weights[`2026-12-0${i}`] = 80 + i;
      await w.flushSave();
    }
    expect(Object.keys((await stored()).weights)).toHaveLength(6);
  });

  // On Today a meal that got food opens. Food that came with the other window's save was not logged here.
  it.each(['is put together with this one’s', 'is taken as this one is looked at'])('open a meal on Today only for food logged here, when the other one’s save %s', async (how) => {
    const [one, two] = await both({ days: { [D]: { e: [food('dal', 300, { slot: 'd' })] } } });
    const today = await import('../src/views/today'); // the second window's, the last to start
    const isOpen = (meal: string) => (today.vToday().split('<li>').find((p) => p.includes(`>${meal}</span>`)) ?? '').includes('aria-expanded="true"');
    today.seeDiary(); // as at start-up
    today.showDay(D);
    expect(isOpen('Dinner')).toBe(false); // no meal is open until its plate is tapped or it gets food
    one.S.days[D].e.push(food('rice', 200, { slot: 'l' }));
    await one.flushSave();
    if (how === 'is taken as this one is looked at') expect(await two.takeNewer()).toBe(true);
    two.S.days[D].e.push(food('poha', 250, { slot: 'b', t: 2 })); // logged from another screen, before Today is drawn again
    expect(await two.flushSave()).toBe(true);
    expect([isOpen('Breakfast'), isOpen('Lunch')]).toEqual([true, false]);
  });

  it('go on when one of them saves twice at once, as when it is hidden right after a tap', async () => {
    const [one, two] = await both();
    one.S.weights[D] = 84.6;
    await one.flushSave();
    two.S.prefs.currency = 'AUD';
    const first = two.flushSave();
    two.S.prefs.waterGoal = 3000;
    await Promise.all([first, two.flushSave()]);
    const end = await stored();
    expect([end.weights[D], end.prefs.currency, end.prefs.waterGoal]).toEqual([84.6, 'AUD', 3000]);
  });

  it('can save again when the database has a number and no data to go with it', async () => {
    const a = await start();
    await a.kvPut('stateRev', 7);
    a.app.setState(await a.loadState());
    a.app.markSaved();
    a.app.S.weights[D] = 84.6;
    expect(await a.app.flushSave()).toBe(true);
    expect((await stored()).weights).toEqual({ [D]: 84.6 });
  });

  it('tell each other at once, with no need to be hidden first', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/new BroadcastChannel\(/);
    expect(main).toMatch(/onmessage = lookAgain/);
    expect(main.slice(main.indexOf('setAfterSave(('))).toMatch(/^[^}]*postMessage\(/);
  });
});

describe('a save the database refuses, for an error report', () => {
  const run = async () => {
    const a = await start();
    const crash = await import('../src/crash');
    return { ...a, told: vi.spyOn(crash, 'noteFault') };
  };
  const full = () => { throw new DOMException('no room', 'QuotaExceededError'); }; // prettier-ignore
  it('says whether the data went to the spare place or nowhere, and why', async () => {
    const a = await run();
    globalThis.indexedDB = broken('UnknownError', 'Internal error');
    expect(await a.writeState(a.defaultState())).toBe(true);
    expect(a.told.mock.calls).toEqual([['save-spare', expect.objectContaining({ name: 'UnknownError' })]]);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: full, removeItem: () => {} });
    expect(await a.writeState(a.defaultState())).toBe(false);
    expect(a.told).toHaveBeenLastCalledWith('save-lost', expect.objectContaining({ name: 'UnknownError' }));
  });
  it('says nothing where the browser has no database to use, or when all is well', async () => {
    const a = await run();
    await a.writeState(a.defaultState());
    globalThis.indexedDB = broken('SecurityError', 'blocked');
    await a.writeState(a.defaultState());
    expect(a.told).not.toHaveBeenCalled();
  });
  it('gives the room of waiting reports to the data', async () => {
    const a = await run();
    globalThis.indexedDB = broken('UnknownError', 'Internal error');
    ls.set('cutto90.waiting', '[1]');
    const put = (k: string, v: string) => (ls.has('cutto90.waiting') ? full() : void ls.set(k, v));
    vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: put, removeItem: (k: string) => void ls.delete(k) });
    expect(await a.writeState(a.defaultState())).toBe(true);
    expect([...ls.keys()]).toEqual(['cutto90.fallback']);
  });
  it('carries why the data did not open', async () => {
    const a = await run();
    globalThis.indexedDB = broken('UnknownError', 'Internal error');
    await expect(a.loadState([])).rejects.toMatchObject({ name: 'StoreError', cause: { name: 'UnknownError' } });
  });
});

describe('start-up', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  it('stops with a plain message and a way to try again when the data cannot be read, before anything can save', () => {
    const at = main.indexOf('await loadState()');
    expect(main.slice(at, at + 400)).toMatch(/catch \(e\) \{\s*storeFailed\(\);\s*void hideSplash\(\);\s*idle\(\(\) => noteClosed\(e, [^;]*\);\s*return;/);
    expect(main.indexOf('markSaved()')).toBeGreaterThan(main.indexOf('prune('));
  });
});

describe('old food logs', () => {
  it('go after 13 months, but the latest 400 days with a log stay even when the phone\'s clock is years ahead', async () => {
    const a = await start();
    const { prune } = await import('../src/logic');
    const day = (n: number) => new Date(Date.UTC(2026, 11, 21) - n * 864e5).toISOString().slice(0, 10);
    const s = a.defaultState();
    for (let i = 0; i < 450; i++) s.days[day(i)] = { e: [{ id: `e${i}`, slot: 'b', name: 'Dal', fid: null, g: null, v: [300], t: 1 }] };
    a.app.setState(s);
    expect(prune('2031-01-01')).toHaveLength(50);
    expect(Object.keys(a.app.S.days)).toHaveLength(400);
    expect(a.app.S.days[day(0)]).toBeTruthy();
    // someone who logs now and then keeps what is within the 13 months, and no more than that needs
    const t = a.defaultState();
    for (const n of [10, 300, 399, 500]) t.days[day(n)] = { e: [] };
    a.app.setState(t);
    prune('2026-12-21');
    expect(Object.keys(a.app.S.days)).toHaveLength(4);
  });
});
