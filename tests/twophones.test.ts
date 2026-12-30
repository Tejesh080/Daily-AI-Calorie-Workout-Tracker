import { describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type State } from '../src/state';
import { SyncEngine, emptyMeta, type SyncServer } from '../src/sync/engine';
import { FakeServer } from './fakeserver';

// Two phones of one person, each changed before it had seen what the other did (audit of 30 December 2026). Both changes stay.
standIn();
const app = await import('../src/app');
await import('../src/views/train');
const { logLine, readLine } = await import('../src/setline');
const { ownName, removeExercise } = await import('../src/session');

const profile = { sex: 'm' as const, age: 30, heightCm: 175, startKg: 80, goalKg: 72, activity: 1.375, pace: 0.5 };
const D = '2026-12-22';
const phone = (server: SyncServer, s: State = defaultState()) => ({ s, engine: new SyncEngine({ server, meta: emptyMeta(), getState: () => s }) });
type Phone = ReturnType<typeof phone>;
/** Two phones that both have what the account has, which is what `begin` puts there. */
async function two(begin: (s: State) => void = () => {}) {
  const server = new FakeServer();
  const a = phone(server);
  a.s.profile = profile;
  begin(a.s);
  await a.engine.sync();
  const b = phone(server);
  await b.engine.sync();
  return { server, a, b };
}
/** B, not up to date, sends what it changed; then both look again. */
async function send(a: Phone, b: Phone) {
  await a.engine.sync();
  await b.engine.sync();
  await a.engine.sync();
}
const tap = (p: Phone, act: string, k: string) => (app.setState(p.s), app.ACT[act](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event));
const typed = (p: Phone, line: string) => (app.setState(p.s), logLine(readLine(line)!, D));
const done = (p: Phone) => Object.values(p.s.lifts).filter((x) => x.done).flatMap((x) => Object.keys(x.ex)).sort();
const workout = (id: string, n: string) => ({ id, n, x: [['bench', 3, '8-12', 90] as [string, number, string, number]] });

describe('a workout on each of two phones on the same day', () => {
  it('both stay when they were typed', async () => {
    const { a, b } = await two();
    typed(a, 'bench 40 3x8');
    typed(b, 'squat 60 3x5');
    await send(a, b);
    expect([done(a), done(b)]).toEqual([['bench', 'squat'], ['bench', 'squat']]);
  });

  it('both stay when they are the same day of the plan', async () => {
    const { a, b } = await two();
    for (const [p, key, kg] of [[a, 'bench', 40], [b, 'row', 30]] as const) {
      tap(p, 'start', 'UA');
      const s = p.s.lifts[p.s.active!];
      s.ex[key][0] = { kg, r: 8, ok: 1 };
      s.done = 1;
      p.s.active = null;
    }
    await send(a, b);
    const kept = (p: Phone) => Object.values(p.s.lifts).filter((x) => x.done).flatMap((x) => ['bench', 'row'].filter((k) => x.ex[k]?.[0]?.ok)).sort();
    expect([kept(a), kept(b)]).toEqual([['bench', 'row'], ['bench', 'row']]);
  });

  it('a later line goes into the workout already typed that day, also one from the other phone', async () => {
    const { a, b } = await two();
    typed(a, 'bench 40 3x8');
    await send(a, b);
    typed(b, 'squat 60 3x5');
    await send(a, b);
    expect(Object.values(a.s.lifts).map((x) => Object.keys(x.ex))).toEqual([['bench', 'squat']]);
  });
});

describe('the typed workout of a day, added to on two phones', () => {
  /** Each finished workout of a phone as how many sets it has of each exercise. */
  const sets = (p: Phone) => Object.values(p.s.lifts).filter((x) => x.done).map((x) => Object.fromEntries(Object.entries(x.ex).map(([k, r]) => [k, r.length])));
  const bothHave = (a: Phone, b: Phone, n: Record<string, number>) => expect([sets(a), sets(b)]).toEqual([[n], [n]]);
  /** Two phones that both have the day's typed workout with one line in it. */
  async function begun() {
    const t = await two();
    typed(t.a, 'bench 40 3x8');
    await send(t.a, t.b);
    return t;
  }

  it('keeps the line each of them added, and names every exercise', async () => {
    const { a, b } = await begun();
    typed(a, 'squat 60 3x5');
    typed(b, 'deadlift 80 2x5');
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 3, deadlift: 2 });
    for (const p of [a, b]) {
      app.setState(p.s);
      const [w] = Object.values(p.s.lifts);
      expect(w.plan!.map((x) => [x[0], x[1]]).sort()).toEqual([['bench', 3], ['deadlift', 2], ['squat', 3]]);
      expect(w.name).toBe(ownName(w.plan!));
    }
  });

  it('counts a line typed on both once', async () => {
    const { a, b } = await begun();
    typed(a, 'squat 60 3x5');
    typed(b, 'squat 60 3x5');
    typed(b, 'deadlift 80 2x5');
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 3, deadlift: 2 });
  });

  it('is one workout also when each of them started it, with a line typed on both once', async () => {
    const { a, b } = await two();
    typed(a, 'bench 40 3x8');
    typed(b, 'bench 40 3x8');
    typed(b, 'squat 60 3x5');
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 3 });
  });

  it('counts a line as often as the phone that typed it most often', async () => {
    const { a, b } = await two();
    typed(a, 'bench 40 3x8');
    typed(a, 'bench 40 3x8');
    typed(b, 'bench 40 3x8');
    await send(a, b);
    bothHave(a, b, { bench: 6 });
  });

  it('keeps two different lines of one exercise, also when one says a part of the other', async () => {
    const { a, b } = await begun();
    typed(a, 'squat 60 3x5');
    typed(b, 'squat 60 1x5');
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 4 });
  });

  it('doubles nothing after an answer that got lost', async () => {
    const { server, a, b } = await begun();
    typed(a, 'squat 60 3x5');
    const push = server.push.bind(server);
    let lose = true;
    server.push = async (ops) => {
      const r = await push(ops);
      if (lose) {
        lose = false;
        throw new Error('the answer got lost');
      }
      return r;
    };
    await expect(a.engine.sync()).rejects.toThrow();
    await b.engine.sync();
    typed(b, 'deadlift 80 2x5');
    await b.engine.sync();
    typed(a, 'bench 50 1x5');
    await send(a, b);
    bothHave(a, b, { bench: 4, squat: 3, deadlift: 2 });
  });

  it('takes back only its own line with Undo, also after the other phone\'s came in', async () => {
    const { a, b } = await begun();
    typed(b, 'squat 60 3x5');
    await b.engine.sync();
    const mine = typed(a, 'deadlift 80 2x5');
    await a.engine.sync();
    app.setState(a.s);
    mine.undo();
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 3 });
  });

  it('keeps an exercise taken out on one phone taken out', async () => {
    const { a, b } = await begun();
    typed(a, 'squat 60 3x5');
    await send(a, b);
    app.setState(a.s);
    removeExercise(Object.values(a.s.lifts)[0], 'bench');
    typed(b, 'deadlift 80 2x5');
    await send(a, b);
    bothHave(a, b, { squat: 3, deadlift: 2 });
  });

  it('keeps one typed on a phone that never saw the one the other phone deleted', async () => {
    const { a, b } = await two();
    typed(b, 'squat 60 3x5');
    typed(a, 'bench 40 3x8');
    await a.engine.sync();
    delete a.s.lifts[Object.keys(a.s.lifts)[0]];
    await a.engine.sync();
    await b.engine.sync();
    await a.engine.sync();
    bothHave(a, b, { squat: 3 });
  });

  it('takes in what a phone had typed before it first signed in', async () => {
    const { server, a } = await two();
    typed(a, 'bench 40 3x8');
    await a.engine.sync();
    const b = phone(server);
    typed(b, 'bench 40 3x8');
    typed(b, 'squat 60 3x5');
    await b.engine.sync();
    await a.engine.sync();
    bothHave(a, b, { bench: 3, squat: 3 });
  });

  it('puts together one typed before sets said which line they came from', async () => {
    const set = { kg: 40, r: 8, ok: 1 as const };
    const { a, b } = await two((s) => {
      s.lifts[`${D}-line`] = { id: `${D}-line`, day: 'own', date: D, ex: { bench: [{ ...set }, { ...set }, { ...set }] }, name: 'Bench press', plan: [['bench', 3, '8-12', 90]], t0: 1, done: 1 };
    });
    typed(a, 'squat 60 3x5');
    typed(b, 'deadlift 80 2x5');
    await send(a, b);
    bothHave(a, b, { bench: 3, squat: 3, deadlift: 2 });
  });

  it('does not write over one that was moved to another day', () => {
    const p = phone(new FakeServer());
    typed(p, 'bench 40 3x8');
    Object.values(p.s.lifts)[0].date = '2026-12-21';
    typed(p, 'squat 60 3x5');
    expect(Object.values(p.s.lifts).map((x) => [x.date, Object.keys(x.ex)])).toEqual([['2026-12-21', ['bench']], [D, ['squat']]]);
  });
});

describe('settings changed on two phones', () => {
  it('keep the workouts saved and the foods left out on one, when the other changes something else', async () => {
    const { a, b } = await two();
    a.s.prefs = { ...a.s.prefs, mine: [workout('my1', 'Push day')], out: ['peanuts'] };
    await a.engine.sync();
    b.s.prefs = { ...b.s.prefs, waterGoal: 3000 };
    await b.engine.sync();
    await a.engine.sync();
    for (const p of [a, b]) expect([p.s.prefs.mine?.map((m) => m.n), p.s.prefs.out, p.s.prefs.waterGoal]).toEqual([['Push day'], ['peanuts'], 3000]);
  });

  it('keep a workout saved on each, and a food left out on each', async () => {
    const { a, b } = await two();
    a.s.prefs = { ...a.s.prefs, mine: [workout('my1', 'Push day')], out: ['peanuts'] };
    b.s.prefs = { ...b.s.prefs, mine: [workout('my2', 'Legs day')], out: ['egg'] };
    await send(a, b);
    for (const p of [a, b]) expect([p.s.prefs.mine?.map((m) => m.n).sort(), [...(p.s.prefs.out ?? [])].sort()]).toEqual([['Legs day', 'Push day'], ['egg', 'peanuts']]);
  });

  it('leave away what one of them took away', async () => {
    const { a, b } = await two((s) => (s.prefs = { ...s.prefs, mine: [workout('my1', 'Push day'), workout('my2', 'Legs day')], out: ['egg'] }));
    a.s.prefs = { ...a.s.prefs, mine: [workout('my2', 'Legs day')] };
    delete a.s.prefs.out;
    await a.engine.sync();
    b.s.prefs = { ...b.s.prefs, waterGoal: 3000 };
    await b.engine.sync();
    await a.engine.sync();
    for (const p of [a, b]) expect([p.s.prefs.mine?.map((m) => m.n), p.s.prefs.out, p.s.prefs.waterGoal]).toEqual([['Legs day'], undefined, 3000]);
  });

  it('do not bring back what was taken away after an answer that got lost', async () => {
    const server = new FakeServer();
    let lose = false;
    const patchy: SyncServer = {
      pull: (after, limit) => server.pull(after, limit),
      async push(ops) {
        const r = await server.push(ops);
        if (lose) throw new Error('the answer got lost');
        return r;
      },
    };
    const a = phone(patchy);
    a.s.profile = profile;
    await a.engine.sync();
    a.s.prefs = { ...a.s.prefs, mine: [workout('my1', 'Push day')] };
    lose = true;
    await expect(a.engine.sync()).rejects.toThrow();
    lose = false;
    delete a.s.prefs.mine;
    await a.engine.sync();
    expect(a.s.prefs.mine).toBeUndefined();
    expect((server.rows.get('profile/prefs')!.data!.value as State['prefs']).mine).toBeUndefined();
  });

  it('keep a workout added while the settings were on their way', async () => {
    const server = new FakeServer();
    let during = () => {};
    const slow: SyncServer = {
      pull: (after, limit) => server.pull(after, limit),
      async push(ops) {
        const r = await server.push(ops);
        during();
        return r;
      },
    };
    const a = phone(slow);
    a.s.profile = profile;
    a.s.prefs = { ...a.s.prefs, mine: [workout('my1', 'Push day')] };
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    a.s.prefs = { ...a.s.prefs, waterGoal: 3000 };
    during = () => void a.s.prefs.mine!.push(workout('my2', 'Legs day')); // added to the list itself
    await a.engine.sync();
    during = () => {};
    b.s.prefs = { ...b.s.prefs, stepGoal: 9000 };
    await b.engine.sync();
    await a.engine.sync();
    expect(a.s.prefs.mine?.map((m) => m.n)).toEqual(['Push day', 'Legs day']);
  });

  it('keep every saved workout when two phones together have more than one can save', async () => {
    const many = (from: number, n: number) => Array.from({ length: n }, (_, i) => workout(`my${from + i}`, `Workout ${from + i}`));
    const { server } = await two((s) => (s.prefs = { ...s.prefs, mine: many(0, 30) }));
    const c = phone(server);
    c.s.profile = profile;
    c.s.prefs = { ...c.s.prefs, mine: many(100, 15) };
    await c.engine.sync();
    expect(c.s.prefs.mine).toHaveLength(45);
    expect((server.rows.get('profile/prefs')!.data!.value as State['prefs']).mine).toHaveLength(45);
  });

  it('bring a removed workout back with Undo, also when there are more than one can save', () => {
    const c = phone(new FakeServer());
    c.s.profile = profile;
    c.s.prefs = { ...c.s.prefs, mine: Array.from({ length: 45 }, (_, i) => workout(`my${i}`, `Workout ${i}`)) };
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    tap(c, 'wkdrop', 'my3');
    clock.mockReturnValue(2000); // a second tap, not the same one twice
    tap(c, 'wkdrop', 'my3');
    clock.mockRestore();
    expect(c.s.prefs.mine).toHaveLength(44);
    tap(c, 'undo', '');
    expect(c.s.prefs.mine?.map((m) => m.id).sort()).toEqual(Array.from({ length: 45 }, (_, i) => `my${i}`).sort());
  });

  it('do not bring back what another phone took away while a first download was broken off', async () => {
    const { server, a } = await two((s) => {
      s.prefs = { ...s.prefs, mine: [workout('my1', 'Push day'), workout('my2', 'Legs day')] };
      s.days[D] = { e: [], w: 500 };
    });
    let cut = true;
    const patchy: SyncServer = {
      async pull(after, limit) {
        const rows = await server.pull(after, limit);
        if (cut && !rows.length) throw new Error('the connection broke off');
        return rows;
      },
      push: (ops) => server.push(ops),
    };
    const s = defaultState();
    const c = { s, engine: new SyncEngine({ server: patchy, meta: emptyMeta(), getState: () => s, pageSize: 1 }) };
    await expect(c.engine.sync()).rejects.toThrow(); // everything came, but it was not told that was all
    cut = false;
    a.s.prefs = { ...a.s.prefs, mine: [workout('my2', 'Legs day')] };
    delete a.s.days[D].w;
    await a.engine.sync();
    await c.engine.sync();
    await a.engine.sync();
    for (const p of [a, c]) expect([p.s.prefs.mine?.map((m) => m.n), p.s.days[D]?.w]).toEqual([['Legs day'], undefined]);
  });

  it('keep the workouts and left-out foods a phone had before it first signed in', async () => {
    const { server } = await two((s) => (s.prefs = { ...s.prefs, mine: [workout('my1', 'Push day')], out: ['peanuts'], waterGoal: 3000 }));
    const c = phone(server);
    c.s.profile = profile;
    c.s.prefs = { ...c.s.prefs, mine: [workout('my3', 'Run day')], out: ['egg'], waterGoal: 2000 };
    await c.engine.sync();
    expect([c.s.prefs.mine?.map((m) => m.n).sort(), [...(c.s.prefs.out ?? [])].sort(), c.s.prefs.waterGoal]).toEqual([['Push day', 'Run day'], ['egg', 'peanuts'], 3000]);
    expect((server.rows.get('profile/prefs')!.data!.value as State['prefs']).mine).toHaveLength(2);
  });
});

describe('other records that hold several things', () => {
  it('keep the water logged on one phone and the steps of the other', async () => {
    const { a, b } = await two();
    a.s.days[D] = { e: [], w: 500 };
    b.s.days[D] = { e: [], st: 4000 };
    await send(a, b);
    for (const p of [a, b]) expect([p.s.days[D].w, p.s.days[D].st]).toEqual([500, 4000]);
  });

  it('keep the steps added on one when the other has taken its water away', async () => {
    const { a, b } = await two((s) => (s.days[D] = { e: [], w: 500 }));
    delete a.s.days[D].w;
    b.s.days[D].st = 4000;
    await send(a, b);
    for (const p of [a, b]) expect([p.s.days[D]?.w, p.s.days[D]?.st]).toEqual([undefined, 4000]);
  });

  it('keep what was put on the shopping list on each', async () => {
    const item = (id: string) => ({ id, name: id, qty: '1 kg', store: '', product: id, pack: null, use: 1 });
    const { a, b } = await two((s) => (s.shop = { ...s.shop, items: [item('atta')] }));
    a.s.shop = { ...a.s.shop, items: [...a.s.shop.items, item('milk')] };
    b.s.shop = { ...b.s.shop, items: [...b.s.shop.items, item('eggs')], have: { atta: 1 } };
    await send(a, b);
    for (const p of [a, b]) expect([p.s.shop.items.map((i) => i.id).sort(), p.s.shop.have]).toEqual([['atta', 'eggs', 'milk'], { atta: 1 }]);
  });

  it('keep both of two days of the plan that were changed', async () => {
    const { a, b } = await two((s) => (s.prog = { order: ['A', 'B'], s: { A: { n: 'Push', t: '', x: [['bench', 3, '8-12', 90]] }, B: { n: 'Legs', t: '', x: [['squat', 3, '8-12', 120]] } } }));
    a.s.prog = { order: ['A', 'B'], s: { ...a.s.prog!.s, A: { n: 'Push', t: '', x: [['bench', 5, '5', 180]] } } };
    b.s.prog = { order: ['A', 'B'], s: { ...b.s.prog!.s, B: { n: 'Legs', t: '', x: [['squat', 5, '5', 180]] } } };
    await send(a, b);
    for (const p of [a, b]) expect([p.s.prog!.s.A.x[0][1], p.s.prog!.s.B.x[0][1]]).toEqual([5, 5]);
  });

  it('keep the waist measured on one and the hips measured on the other', async () => {
    const { a, b } = await two();
    a.s.tape = { [D]: { waist: 80 } };
    b.s.tape = { [D]: { hips: 95 } };
    await send(a, b);
    for (const p of [a, b]) expect(p.s.tape![D]).toEqual({ waist: 80, hips: 95 });
  });
});

describe('a record this version cannot read', () => {
  it('leaves the food on the phone as it is', async () => {
    const { server, a } = await two((s) => (s.days[D] = { e: [{ id: 'e1', slot: 'l', name: 'Dal', fid: null, g: 100, v: [120], t: 1 }] }));
    server.rows.set('entry/e1', { kind: 'entry', id: 'e1', data: { id: 'e1', day: '2026-13-45' }, rev: ++server.rev, deleted: false });
    await a.engine.sync();
    expect(a.s.days[D].e.map((e) => e.name)).toEqual(['Dal']);
  });
});
