import { describe, expect, it } from 'vitest';
import { retarget, setTargets } from '../src/checkin';
import { defaultState, migrate, type State } from '../src/state';
import { applyRecord, diffRecords, toRecords } from '../src/sync/records';
import { SyncEngine, emptyMeta, type SyncServer } from '../src/sync/engine';
import { FakeServer } from './fakeserver';
import { buildRecipe } from '../src/recipe';

const entry = (id: string, kcal: number, g = 100) => ({ id, slot: 'b' as const, name: 'Dal', fid: 'i-1', g, v: [kcal, 5], t: 1 });

function sampleState(): State {
  const s = defaultState();
  s.profile = { sex: 'f', age: 34, heightCm: 160, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 1500, protein: 120, carbs: 150, fat: 42, fibre: 25 };
  s.days['2026-11-24'] = { e: [entry('a1', 300), entry('a2', 150)], hide: { s: 1 } };
  s.days['2026-11-25'] = { e: [entry('b1', 420)], steps: 1 };
  s.weights = { '2026-11-24': 71.6, '2026-11-25': 71.4 };
  s.lifts = {
    w1: { id: 'w1', day: 'A', date: '2026-11-24', ex: { squat: [{ kg: 40, r: 8, ok: 1 }] }, t0: 1, t1: 2, done: 1 },
    w2: { id: 'w2', day: 'B', date: '2026-11-25', ex: {}, t0: 3, done: 0 },
  };
  s.active = 'w2';
  s.myFoods = [{ id: 'u-1', name: 'Mum\'s poha', src: 'u', v: [180, 4], portions: [] }];
  s.shop = { items: [{ id: 'atta', name: 'Atta', qty: '5 kg', store: 'DMart', product: 'Whole wheat atta', pack: 250, use: 0.25 }], have: { atta: 1 }, trim: false, checked: '2026-11-24' };
  s.prep = { '2026-11-23': { 0: 1, 2: 1 } };
  return s;
}

/** A phone: its own state plus an engine talking to the shared server. */
function phone(server: SyncServer, s: State = defaultState(), pageSize?: number) {
  const meta = emptyMeta();
  const engine = new SyncEngine({ server, meta, getState: () => s, pageSize });
  return { s, meta, engine };
}

describe('sync records', () => {
  it('turns the whole save into records and back without losing anything', () => {
    const s = sampleState();
    const recs = toRecords(s);
    const copy = defaultState();
    for (const r of recs.values()) applyRecord(copy, r.kind, r.id, r.data);
    expect(toRecords(copy)).toEqual(recs);
    expect(copy.days).toEqual(s.days);
    expect(copy.weights).toEqual(s.weights);
    expect(copy.profile).toEqual(s.profile);
    expect(copy.myFoods).toEqual(s.myFoods);
    expect(copy.prep).toEqual(s.prep);
  });

  it('carries water on its own day record, both ways, and removes it when the day is emptied', () => {
    const s = defaultState();
    s.days['2026-11-28'] = { e: [], w: 1250 };
    const key = [...toRecords(s).keys()].find((k) => k.includes('2026-11-28'));
    const rec = key ? toRecords(s).get(key) : undefined;
    expect(rec?.data).toMatchObject({ w: 1250 });
    const copy = defaultState();
    applyRecord(copy, 'day', '2026-11-28', rec!.data);
    expect(copy.days['2026-11-28'].w).toBe(1250);
    applyRecord(copy, 'day', '2026-11-28', { steps: null, st: null, w: null, hide: null });
    expect(copy.days['2026-11-28'].w).toBeUndefined();
  });

  it('takes no harm from a record with a made-up name or value: it reads as nothing', () => {
    const s = sampleState();
    const before = JSON.stringify(s);
    for (const id of ['__proto__', 'constructor', 'x']) {
      applyRecord(s, 'day', id, { st: 100, w: 250, hide: { b: 1 } });
      applyRecord(s, 'weight', id, { kg: 80 });
      applyRecord(s, 'entry', 'e1', { ...entry('e1', 100), day: id });
    }
    applyRecord(s, 'session', '__proto__', { day: 'other', date: '2026-12-20', ex: {}, done: 1, t0: 1 });
    applyRecord(s, 'prep', '__proto__', { done: { 0: 1 } });
    applyRecord(s, 'prep', '2026-12-21', { done: 5 });
    expect(JSON.stringify(s)).toBe(before);
    expect(({} as { st?: number }).st).toBeUndefined();
    expect([Object.getPrototypeOf(s.lifts), Object.getPrototypeOf(s.prep)]).toEqual([Object.prototype, Object.prototype]);
    applyRecord(s, 'day', '2026-12-20', { steps: 'x', st: -5, typed: 1, w: 'x', hide: 3 });
    expect(s.days['2026-12-20']).toEqual({ e: [] });
  });

  it('keeps the workout in progress and recent foods on this phone only', () => {
    const keys = [...toRecords(sampleState()).keys()];
    expect(keys).toContain('session/w1');
    expect(keys).not.toContain('session/w2');
    expect(keys.some((k) => k.startsWith('recent'))).toBe(false);
  });

  it('finds added, changed and deleted records', () => {
    const before = toRecords(sampleState());
    const s = sampleState();
    s.days['2026-11-24'].e[0].g = 150;
    s.days['2026-11-24'].e.splice(1, 1);
    s.weights['2026-11-26'] = 71.1;
    const ops = diffRecords(before, toRecords(s));
    expect(ops.map((o) => `${o.kind}/${o.id}${o.deleted ? ' deleted' : ''}`).sort()).toEqual(['entry/a1', 'entry/a2 deleted', 'weight/2026-11-26']);
  });
});

describe('sync engine', () => {
  it('gets the same log onto a second phone', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    const b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    expect(toRecords(b.s)).toEqual(toRecords(a.s));
    expect(b.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a1', 'a2']);
  });

  it('keeps changes made offline and sends them once the network is back, without duplicates', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    server.failNext = 1;
    await expect(a.engine.sync()).rejects.toThrow('network down');
    expect(a.meta.outbox.length).toBeGreaterThan(0);
    await a.engine.sync();
    await a.engine.sync();
    expect(a.meta.outbox).toEqual([]);
    expect(server.live()).toHaveLength(toRecords(a.s).size);
  });

  it('lets a deletion on one phone win over an edit on another, whichever arrives first', async () => {
    for (const deleteFirst of [true, false]) {
      const server = new FakeServer();
      const a = phone(server, sampleState());
      await a.engine.sync();
      const b = phone(server);
      await b.engine.sync();
      b.s.days['2026-11-24'].e = b.s.days['2026-11-24'].e.filter((e) => e.id !== 'a1');
      a.s.days['2026-11-24'].e[0].g = 250;
      if (deleteFirst) {
        await b.engine.sync();
        await a.engine.sync();
      } else {
        await a.engine.sync();
        await b.engine.sync();
        await a.engine.sync();
      }
      expect(a.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2']);
      expect(b.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2']);
    }
  });

  it('sends a change made on this phone instead of overwriting it with the server copy', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.weights['2026-11-25'] = 80;
    await b.engine.sync();
    a.s.weights['2026-11-25'] = 81;
    await a.engine.sync();
    await b.engine.sync();
    expect(a.s.weights['2026-11-25']).toBe(81);
    expect(b.s.weights['2026-11-25']).toBe(81);
  });

  it('keeps the weigh-in of one phone and the body size of another on the same day', async () => {
    // They were one record: the phone that sent last took the other one's number out, on every phone.
    const server = new FakeServer(),
      day = '2026-11-25';
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.weights[day] = 80.4;
    await b.engine.sync();
    a.s.tape = { [day]: { waist: 92 } };
    await a.engine.sync();
    await b.engine.sync();
    for (const p of [a, b]) expect([p.s.weights[day], p.s.tape]).toEqual([80.4, { [day]: { waist: 92 } }]);
    delete b.s.tape;
    await b.engine.sync();
    await a.engine.sync();
    expect([a.s.weights[day], a.s.tape]).toEqual([80.4, undefined]);
  });

  it('keeps an edit made while a download is running instead of reverting it to the server copy', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.weights['2026-11-25'] = 80;
    await b.engine.sync();
    const realPull = server.pull.bind(server);
    server.pull = async (after, limit) => {
      const rows = await realPull(after, limit); // includes phone B's 80 kg
      a.s.weights['2026-11-25'] = 70.5; // the user edits on phone A while the download is in flight
      a.engine.capture();
      return rows;
    };
    await a.engine.sync();
    expect(a.s.weights['2026-11-25']).toBe(70.5);
    server.pull = realPull;
    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.weights['2026-11-25']).toBe(70.5);
  });

  it('downloads in pages and remembers where it stopped', async () => {
    const server = new FakeServer();
    await phone(server, sampleState()).engine.sync();
    const b = phone(server, defaultState(), 2);
    await b.engine.sync();
    expect(b.meta.cursor).toBe(server.rev);
    expect(toRecords(b.s).size).toBe(server.live().length);
  });

  it('uploads a large existing log in batches of 500', async () => {
    const server = new FakeServer();
    const s = defaultState();
    s.profile = sampleState().profile;
    s.days['2026-01-01'] = { e: Array.from({ length: 1200 }, (_, i) => entry(`e${i}`, i)) };
    await phone(server, s).engine.sync();
    expect(server.pushCalls).toBe(3);
    expect(server.live()).toHaveLength(1200 + 4); // plus the profile, targets, prefs and the shopping list
  });
});

// Found on 21 December 2026, before anyone could sign in: each of these lost data in silence.
describe('nothing is lost on the way to the account', () => {
  it('a weigh-in, water or a food made again after it was deleted reaches the account and a new phone', async () => {
    const server = new FakeServer();
    const a = phone(server);
    const day = '2026-12-21';
    a.s.weights[day] = 85;
    a.s.days[day] = { e: [entry('x1', 300)], w: 250 };
    await a.engine.sync();
    delete a.s.weights[day];
    a.s.days[day] = { e: [] };
    await a.engine.sync(); // two seconds pass, then Undo is tapped and the weight typed again
    a.s.weights[day] = 84.6;
    a.s.days[day] = { e: [entry('x1', 300)], w: 500 };
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    expect(b.s.weights).toEqual({ [day]: 84.6 });
    expect(b.s.days[day].w).toBe(500);
    expect(b.s.days[day].e.map((e) => e.id)).toEqual(['x1']);
  });

  it('still counts as made again when it is changed once more before it could be sent', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.weights['2026-12-21'] = 85;
    await a.engine.sync();
    delete a.s.weights['2026-12-21'];
    await a.engine.sync();
    a.s.weights['2026-12-21'] = 84.6;
    server.failNext = 1;
    await a.engine.sync().catch(() => {});
    a.s.weights['2026-12-21'] = 84.5;
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    expect(b.s.weights).toEqual({ '2026-12-21': 84.5 });
  });

  it('a second glass of water tapped while the first is on its way is kept, and goes up next', async () => {
    const server = new FakeServer();
    const a = phone(server);
    const b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    b.s.weights['2026-12-20'] = 85; // something from another phone, so there is an answer to apply
    await b.engine.sync();
    a.s.days['2026-12-21'] = { e: [], w: 250 };
    const real = server.pull.bind(server);
    server.pull = async (after, limit) => {
      const rows = await real(after, limit);
      a.s.days['2026-12-21'].w = 500;
      return rows;
    };
    await a.engine.sync();
    server.pull = real;
    expect(a.s.days['2026-12-21'].w).toBe(500);
    expect(a.s.weights['2026-12-20']).toBe(85);
    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.days['2026-12-21'].w).toBe(500);
  });

  it('does not take the phone\'s own upload for news, so the screen is not drawn again under someone typing', async () => {
    const server = new FakeServer();
    const a = phone(server);
    await a.engine.sync();
    const entries = a.s.days;
    a.s.weights['2026-12-21'] = 84.6;
    a.s.days['2026-12-21'] = { e: [entry('x1', 300)] };
    const mine = a.s.days['2026-12-21'].e[0];
    expect((await a.engine.sync()).pulled).toBe(0);
    expect(a.s.days).toBe(entries);
    expect(a.s.days['2026-12-21'].e[0]).toBe(mine);
    const b = phone(server);
    await b.engine.sync();
    b.s.weights['2026-12-21'] = 84;
    await b.engine.sync();
    expect((await a.engine.sync()).pulled).toBe(1);
    expect(a.s.weights['2026-12-21']).toBe(84);
  });

  it('knows whether the account holds everything, also with no network and before the first download', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.weights['2026-12-20'] = 85;
    server.failPull = true;
    await a.engine.sync().catch(() => {});
    expect(a.engine.unsent()).toBe(true);
    server.failPull = false;
    await a.engine.sync();
    expect(a.engine.unsent()).toBe(false);
    a.s.weights['2026-12-21'] = 84.6; // logged with no network, no sync since
    expect(a.engine.unsent()).toBe(true);
  });

  it('sends everything else when one record is one the account cannot take', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.weights['2026-12-20'] = 85;
    a.s.days['2026-12-20'] = { e: [entry('i'.repeat(65), 300), { ...entry('big', 1), name: 'x'.repeat(70_000) }, entry('ok', 200)] };
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    expect(b.s.weights).toEqual({ '2026-12-20': 85 });
    expect(b.s.days['2026-12-20'].e.map((e) => e.id)).toEqual(['ok']);
    expect(a.engine.unsent()).toBe(true); // so sign-out never removes the only copy of them
  });
});

// 23 December 2026: an account has room for 50,000 records and 25 MB (supabase/migrations/20261223000000_sync_limit.sql).
describe('an account with no room left', () => {
  it('keeps what cannot go up on the phone, and sends it once there is room', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.days['2026-12-20'] = { e: [entry('e1', 300)] };
    await a.engine.sync();
    server.room = server.rows.size;
    a.s.days['2026-12-21'] = { e: [entry('e2', 200)] };
    expect(await a.engine.sync()).toMatchObject({ full: true, pushed: 0 });
    expect(a.engine.full).toBe(true);
    expect(a.engine.unsent()).toBe(true); // so nothing is removed from the phone
    expect(a.s.days['2026-12-21'].e.map((e) => e.id)).toEqual(['e2']);
    expect(server.live().map((r) => r.id)).not.toContain('e2');
    server.room = Infinity;
    expect((await a.engine.sync()).full).toBeFalsy();
    expect(a.engine.full).toBe(false);
    expect(a.engine.unsent()).toBe(false);
    expect(server.live().map((r) => r.id)).toContain('e2');
  });

  it('still brings down what another phone changed', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.days['2026-12-20'] = { e: [entry('e1', 300)] };
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    server.room = server.rows.size;
    b.s.days['2026-12-21'] = { e: [entry('e2', 200)] };
    expect((await b.engine.sync()).full).toBe(true);
    a.s.days['2026-12-20'].e = [entry('e1', 450)]; // a change of something the account has takes no new room
    expect((await a.engine.sync()).full).toBeFalsy();
    expect(await b.engine.sync()).toMatchObject({ full: true, pulled: 1 });
    expect(b.s.days['2026-12-20'].e[0].v[0]).toBe(450);
    expect(b.s.days['2026-12-21'].e.map((e) => e.id)).toEqual(['e2']);
  });

  it('lets a new phone take the account\'s data, though its own cannot go up', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    server.room = server.rows.size;
    const b = phone(server);
    b.s.weights['2026-12-22'] = 70.9; // weighed before signing in
    expect((await b.engine.sync()).full).toBe(true);
    expect(b.s.weights).toEqual({ ...a.s.weights, '2026-12-22': 70.9 });
    expect(Object.keys(b.s.days).sort()).toEqual(Object.keys(a.s.days).sort());
    expect(b.engine.unsent()).toBe(true);
  });

  it('is still an error when the account refuses for any other reason', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.weights['2026-12-20'] = 85;
    server.failNext = 1;
    await expect(a.engine.sync()).rejects.toThrow('network down');
    expect(a.engine.full).toBe(false);
  });
});

describe('two phones used one after the other', () => {
  /** The phone is closed and opened again: the save is read as at every start. */
  const again = (server: SyncServer, p: { s: State; meta: ReturnType<typeof emptyMeta> }) => {
    const s = migrate(JSON.parse(JSON.stringify(p.s)));
    return { s, meta: p.meta, engine: new SyncEngine({ server, meta: p.meta, getState: () => s }) };
  };

  // The check-in writes a target with its numbers in another order than a start reads them, which looked like a change.
  it('an old target does not come back over a newer one because the app was opened again', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    setTargets(a.s, retarget({ ...a.s.targets, kcal: 1800 }, 1650), '2026-12-01');
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    b.s.targets = { ...b.s.targets, kcal: 1700 };
    await b.engine.sync();
    const a2 = again(server, a);
    await a2.engine.sync();
    await b.engine.sync();
    expect([a2.s.targets.kcal, b.s.targets.kcal]).toEqual([1700, 1700]);
  });

  it('opening the app again sends nothing that did not change', async () => {
    const server = new FakeServer();
    const s = sampleState();
    // everything a save holds, its names in the opposite order
    const turned = <T,>(x: T): T => JSON.parse(JSON.stringify(x), (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v));
    const a = phone(server, s);
    await a.engine.sync();
    Object.assign(s, turned(s));
    expect(a.engine.unsent()).toBe(false);
    s.days['2026-11-24'].e[0].v[0] = 301;
    expect(a.engine.unsent()).toBe(true);
  });

  // The deletion came while the same food was being changed, so it was put off for the upload; the account kept the food
  // deleted, and nothing ever told this phone again.
  it('a deletion reaches a phone where the same food was being changed at that moment', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    a.s.days['2026-11-24'].e.shift();
    await a.engine.sync();
    const realPull = server.pull.bind(server);
    server.pull = async (after, limit) => {
      const rows = await realPull(after, limit);
      const mine = b.s.days['2026-11-24'].e.find((e) => e.id === 'a1');
      if (mine) mine.g = 150;
      return rows;
    };
    await b.engine.sync();
    server.pull = realPull;
    expect((await b.engine.sync()).pulled).toBe(1); // the screen is drawn again
    expect(b.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2']);
    expect(b.engine.unsent()).toBe(false);
    b.s.days['2026-11-24'].e.push(entry('a3', 90));
    await b.engine.sync();
    await a.engine.sync();
    expect(a.s.days['2026-11-24'].e.map((e) => e.id)).toEqual(['a2', 'a3']);
  });
});

describe('the first sign-in on a phone that already has data', () => {
  it('keeps this phone\'s weigh-in, water and shopping list beside the account\'s, whatever the account once deleted', async () => {
    const server = new FakeServer();
    const a = phone(server);
    a.s.weights['2026-12-19'] = 85;
    a.s.days['2026-12-19'] = { e: [], w: 1000 };
    a.s.days['2026-12-20'] = { e: [], st: 8000 };
    a.s.shop.items = [{ id: 'i-a', name: 'Atta' } as never];
    a.s.shop.have = { 'i-a': 1 };
    await a.engine.sync();
    delete a.s.weights['2026-12-19'];
    await a.engine.sync();

    const s = defaultState();
    s.weights['2026-12-19'] = 90;
    s.days['2026-12-19'] = { e: [], st: 4000 };
    s.days['2026-12-20'] = { e: [], w: 500 };
    s.shop.items = [{ id: 'i-b', name: 'Besan' } as never];
    const b = phone(server, s);
    await b.engine.sync();
    expect(b.s.weights).toEqual({ '2026-12-19': 90 });
    expect(b.s.days['2026-12-19']).toMatchObject({ w: 1000, st: 4000 });
    expect(b.s.days['2026-12-20']).toMatchObject({ w: 500, st: 8000 });
    expect(b.s.shop.items.map((i) => i.id)).toEqual(['i-a', 'i-b']);
    expect(b.s.shop.have).toEqual({ 'i-a': 1 });
    // and the combined data reaches the other phone
    await a.engine.sync();
    expect(a.s.weights).toEqual({ '2026-12-19': 90 });
    expect(a.s.days['2026-12-19']).toMatchObject({ w: 1000, st: 4000 });
    expect(a.s.shop.items.map((i) => i.id)).toEqual(['i-a', 'i-b']);
  });
});

describe('records from another phone are made safe like a backup', () => {
  it('ignores details that cannot be read, and never lets targets go under the lowest calories', () => {
    const s = sampleState();
    applyRecord(s, 'profile', 'profile', { value: { sex: 'x' } });
    expect(s.profile).toEqual(sampleState().profile);
    applyRecord(s, 'profile', 'targets', { value: { kcal: 700, protein: 'x' } });
    expect(s.targets.kcal).toBe(1200);
    expect(s.targets.protein).toBe(160);
    applyRecord(s, 'profile', 'prefs', { value: { currency: 'USD', gymDays: 'x' } });
    expect(s.prefs.currency).toBe('INR');
    expect(s.prefs.gymDays).toEqual([0, 1, 3, 4]);
    applyRecord(s, 'food', 'u-9', { id: 'u-9' });
    expect(s.myFoods.map((f) => f.id)).toEqual(['u-1']);
    applyRecord(s, 'shop', 'shop', { items: [null, { id: 'a', name: 'Atta' }] });
    expect(s.shop.items.map((i) => i.id)).toEqual(['a']);
    applyRecord(s, 'weight', '2026-12-21', { kg: 'heavy' });
    expect(s.weights['2026-12-21']).toBeUndefined();
  });
  it('keeps the calorie floor when the person\'s details change on another phone, in whatever order they come', () => {
    const man = { ...sampleState().profile!, sex: 'm' as const };
    const s = sampleState();
    applyRecord(s, 'profile', 'targets', { value: { ...s.targets, kcal: 1250 } });
    expect(s.targets.kcal).toBe(1250);
    applyRecord(s, 'profile', 'profile', { value: man });
    expect(s.targets.kcal).toBe(1500);
    const fresh = defaultState();
    applyRecord(fresh, 'profile', 'targets', { value: { ...s.targets, kcal: 1250 } });
    applyRecord(fresh, 'profile', 'profile', { value: man });
    expect(fresh.targets.kcal).toBe(1500);
  });
});

// Since 26 December 2026 the welcome has "Sign in with Google", so an account can be made on a phone nobody has set up.
describe('an account made on a new phone, before its form was filled in', () => {
  it('holds nothing of that phone, so the phone with the real targets and settings keeps them', async () => {
    const server = new FakeServer();
    const blank = phone(server);
    await blank.engine.sync();
    expect(server.live()).toEqual([]);
    // Nothing of the person's waits on it either: signing out may take everything off.
    expect(blank.engine.unsent()).toBe(false);
    const s = sampleState();
    s.prefs = { ...s.prefs, currency: 'AUD', gymDays: [2] };
    const was = structuredClone(s);
    const real = phone(server, s);
    await real.engine.sync();
    expect([real.s.targets, real.s.prefs, real.s.shop]).toEqual([was.targets, was.prefs, was.shop]);
    await blank.engine.sync();
    expect([blank.s.profile, blank.s.targets, blank.s.prefs, blank.s.shop]).toEqual([was.profile, was.targets, was.prefs, was.shop]);
  });

  it('gets its targets and settings as soon as the form is filled in', async () => {
    const server = new FakeServer();
    const p = phone(server);
    await p.engine.sync();
    Object.assign(p.s, { profile: sampleState().profile, targets: sampleState().targets });
    await p.engine.sync();
    expect(server.live().map((r) => r.id).sort()).toEqual(['prefs', 'profile', 'shop', 'targets']);
  });

  it('is told when everything on a phone is deleted, the shopping list and the targets too', async () => {
    const server = new FakeServer();
    let s = sampleState();
    const engine = new SyncEngine({ server, meta: emptyMeta(), getState: () => s });
    await engine.sync();
    s = defaultState();
    await engine.sync();
    const left = server.live();
    expect(left.map((r) => r.id).sort()).toEqual(['prefs', 'shop', 'targets']);
    expect(JSON.stringify(left)).not.toMatch(/Atta|1500/);
  });

  it('is sent whatever a phone without a form does hold', async () => {
    const server = new FakeServer();
    const s = defaultState();
    s.weights = { '2026-11-24': 71.6 };
    s.shop.items = sampleState().shop.items;
    await phone(server, s).engine.sync();
    expect(server.live().map((r) => r.id).sort()).toEqual(['2026-11-24', 'shop']);
  });
});

describe('a round that breaks off', () => {
  it('says how much had come down by then, once', async () => {
    const server = new FakeServer();
    await phone(server, sampleState()).engine.sync();
    const p = phone(server, defaultState(), 4);
    let asked = 0;
    const pull = server.pull.bind(server);
    server.pull = async (a, n) => {
      if (++asked === 3) throw new Error('network down');
      return pull(a, n);
    };
    await expect(p.engine.sync()).rejects.toThrow('network down');
    expect(p.engine.took()).toBe(8);
    expect(p.engine.took()).toBe(0);
    const { pulled } = await p.engine.sync();
    expect(pulled).toBe(server.live().length - 8);
    expect(p.engine.took()).toBe(0);
    expect(p.s.days).toEqual(sampleState().days);
  });

  // What has come of the first download is on the screen (src/sync/account.ts), so it can be changed before the rest is there.
  it('takes what is deleted or changed on a new phone meanwhile for what it is', async () => {
    const server = new FakeServer();
    const old = phone(server, sampleState());
    await old.engine.sync();
    const p = phone(server);
    const pull = server.pull.bind(server);
    let asked = 0;
    server.pull = async (a, n) => {
      if (++asked === 2) throw new Error('network down');
      return pull(a, n);
    };
    p.engine = new SyncEngine({ server, meta: p.meta, getState: () => p.s, pageSize: server.rows.size });
    await expect(p.engine.sync()).rejects.toThrow('network down');
    const [first, second] = p.s.days['2026-11-24'].e;
    p.s.days['2026-11-24'].e = [Object.assign(first, { g: 150 })];
    // At the same time the old phone changes both.
    old.s.days['2026-11-24'].e[0].g = 90;
    old.s.days['2026-11-24'].e[1].g = 80;
    await old.engine.sync();
    await p.engine.sync();
    await old.engine.sync();
    expect(second.id).toBe('a2');
    for (const s of [p.s, old.s]) expect(s.days['2026-11-24'].e.map((e) => [e.id, e.g])).toEqual([['a1', 150]]);
  });

  it('hears of a day that was deleted while the first download was coming, and keeps what a phone had logged itself', async () => {
    const server = new FakeServer();
    const old = phone(server, sampleState());
    old.s.days['2026-11-25'].w = 1000;
    await old.engine.sync();
    const own = defaultState();
    own.weights['2026-11-20'] = 73; // logged here before the account was ever heard of
    own.days['2026-11-24'] = { e: [], w: 500 };
    const p = phone(server, own, server.rows.size);
    const pull = server.pull.bind(server);
    let asked = 0;
    server.pull = async (a, n) => {
      if (++asked === 2) throw new Error('network down');
      return pull(a, n);
    };
    await expect(p.engine.sync()).rejects.toThrow('network down');
    expect(p.s.days['2026-11-25'].w).toBe(1000);
    delete old.s.days['2026-11-25'].w;
    delete old.s.days['2026-11-25'].steps;
    delete old.s.days['2026-11-24'].hide;
    delete old.s.weights['2026-11-25'];
    old.s.weights['2026-11-20'] = 74;
    await old.engine.sync();
    delete old.s.weights['2026-11-20'];
    await old.engine.sync();
    await p.engine.sync();
    await old.engine.sync();
    for (const s of [p.s, old.s]) {
      expect(s.days['2026-11-25'].w).toBeUndefined();
      expect(s.weights).toEqual({ '2026-11-20': 73, '2026-11-24': 71.6 });
      expect(s.days['2026-11-24'].w).toBe(500);
    }
  });
});

// Found by tests/syncrandom.test.ts on 26 December 2026.
describe('an answer that gets lost after the account has taken what was sent', () => {
  /** The next push arrives, but the phone never hears of it. */
  const deaf = (server: FakeServer) => {
    const push = server.push.bind(server);
    server.push = async (ops) => {
      server.push = push;
      await push(ops);
      throw new Error('network down');
    };
  };
  const ids = (s: State) => (s.days['2026-11-25']?.e ?? []).map((e) => e.id);

  it('does not bring back a food that another phone has deleted since', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState()),
      b = phone(server);
    await a.engine.sync();
    a.s.days['2026-11-25'].e.push(entry('b2', 200));
    deaf(server);
    await expect(a.engine.sync()).rejects.toThrow('network down');
    await b.engine.sync();
    b.s.days['2026-11-25'].e = b.s.days['2026-11-25'].e.filter((e) => e.id !== 'b2');
    await b.engine.sync();
    await a.engine.sync();
    await b.engine.sync();
    expect([ids(a.s), ids(b.s)]).toEqual([['b1'], ['b1']]);
    expect(a.engine.unsent()).toBe(false);
  });

  it('keeps a food that was deleted here and put back with Undo', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState()),
      b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    const day = a.s.days['2026-11-25'],
      was = day.e;
    day.e = [];
    deaf(server);
    await expect(a.engine.sync()).rejects.toThrow('network down');
    day.e = was;
    await a.engine.sync();
    await b.engine.sync();
    expect([ids(a.s), ids(b.s)]).toEqual([['b1'], ['b1']]);
  });

  it('knows its own deletion again after a restart, so that Undo is kept', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState()),
      b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    const day = a.s.days['2026-11-25'],
      was = day.e;
    day.e = [];
    server.failPull = true; // the deletion goes through, what comes after it does not
    await expect(a.engine.sync()).rejects.toThrow('network down');
    server.failPull = false;
    day.e = was;
    // The app is closed and opened again, and the first try fails.
    const again = new SyncEngine({ server, meta: JSON.parse(JSON.stringify(a.meta)), getState: () => a.s });
    server.failNext = 1;
    await expect(again.sync()).rejects.toThrow('network down');
    await again.sync();
    await b.engine.sync();
    expect([ids(a.s), ids(b.s)]).toEqual([['b1'], ['b1']]);
  });

  it('keeps a weigh-in of this phone, though another one deleted its own of that day', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState()),
      b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    b.s.weights['2026-11-26'] = 71.2;
    await b.engine.sync();
    delete b.s.weights['2026-11-26'];
    await b.engine.sync();
    a.s.weights['2026-11-26'] = 71;
    server.failNext = 1; // never arrived
    await expect(a.engine.sync()).rejects.toThrow('network down');
    await a.engine.sync();
    await b.engine.sync();
    expect([a.s.weights['2026-11-26'], b.s.weights['2026-11-26']]).toEqual([71, 71]);
  });

  it('sends the account nothing but what it knows', async () => {
    const server = new FakeServer();
    const a = phone(server, sampleState());
    await a.engine.sync();
    const day = a.s.days['2026-11-25'],
      was = day.e;
    day.e = [];
    server.failNext = 1;
    await expect(a.engine.sync()).rejects.toThrow('network down');
    day.e = was;
    let sent: string[] = [];
    const push = server.push.bind(server);
    server.push = async (ops) => ((sent = ops.flatMap((o) => Object.keys(o))), push(ops));
    await a.engine.sync();
    expect([...new Set(sent)].sort()).toEqual(['data', 'fresh', 'id', 'kind']);
  });
});

// Found by tapping two phones of one account at random (26 December 2026).
describe('what a phone makes, and reads again at its next start', () => {
  /** The app closed and opened again on this phone. */
  const restart = (server: SyncServer, p: ReturnType<typeof phone>) => {
    const s = migrate(JSON.parse(JSON.stringify(p.s))),
      meta = JSON.parse(JSON.stringify(p.meta));
    return { s, meta, engine: new SyncEngine({ server, meta, getState: () => s }) };
  };
  /** A recipe and a saved dish, made by the app's own code. */
  function cooked(): State {
    const s = sampleState();
    s.myFoods.unshift(buildRecipe('u-9', 'My dal', [{ f: { id: 'i-1', name: 'Dal makhani', src: 'i', v: [120, 6], portions: [] }, g: 200 }], 2, null));
    return s;
  }
  it('is no change, so a recipe that another phone has renamed since keeps its new name', async () => {
    const server = new FakeServer();
    const a = phone(server, cooked()),
      b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    b.s.myFoods.find((f) => f.id === 'u-9')!.name = 'Mum’s dal';
    await b.engine.sync();
    const again = restart(server, a);
    await again.engine.sync();
    expect(again.s.myFoods.find((f) => f.id === 'u-9')!.name).toBe('Mum’s dal');
  });
  it('is sent once and not again', async () => {
    const server = new FakeServer();
    const a = phone(server, cooked());
    await a.engine.sync();
    const calls = server.pushCalls;
    await restart(server, a).engine.sync();
    expect(server.pushCalls).toBe(calls);
  });
});

describe('lists that stand newest first', () => {
  const fav = (id: string, t: number) => ({ id, name: `Fav ${id}`, t, es: [{ name: 'Dal', fid: 'i-1', g: 100, v: [100] }] });
  const own = (id: string) => ({ id, name: id, src: 'u' as const, v: [100], portions: [] });
  it('stand in the same order on every phone', async () => {
    const server = new FakeServer();
    const s = sampleState();
    s.favs = [fav('f3', 3), fav('f2', 2), fav('f1', 1)];
    s.myFoods = [own('u-3'), own('u-2'), own('u-1')];
    const a = phone(server, s),
      b = phone(server);
    await a.engine.sync();
    await b.engine.sync();
    b.s.favs = [fav('f4', 4), ...b.s.favs!];
    b.s.myFoods.unshift(own('u-4'));
    await b.engine.sync();
    await a.engine.sync();
    for (const p of [a, b]) {
      expect(p.s.favs!.map((f) => f.id)).toEqual(['f4', 'f3', 'f2', 'f1']);
      expect(p.s.myFoods.map((f) => f.id)).toEqual(['u-4', 'u-3', 'u-2', 'u-1']);
    }
  });
});

describe('notes on exercises', () => {
  /** Two phones of one person, both with the note on the bench press. */
  async function two() {
    const server = new FakeServer(),
      a = phone(server, sampleState());
    a.s.prefs.notes = { bench: 'Seat on 4' };
    await a.engine.sync();
    const b = phone(server);
    await b.engine.sync();
    return { server, a, b };
  }
  const kept = (server: FakeServer) => server.live().filter((r) => r.id.startsWith('note:')).map((r) => [r.data!.k, r.data!.value]).sort(); // prettier-ignore

  it('are all kept when one phone writes without a signal and the other one with it', async () => {
    const { server, a, b } = await two();
    expect(b.s.prefs.notes).toEqual({ bench: 'Seat on 4' });
    a.s.prefs.notes = { ...a.s.prefs.notes, row: 'A wrote this with no signal' };
    b.s.prefs.notes = { ...b.s.prefs.notes, curl: 'B wrote this' };
    await b.engine.sync();
    await a.engine.sync();
    await b.engine.sync();
    const all = { bench: 'Seat on 4', row: 'A wrote this with no signal', curl: 'B wrote this' };
    expect(a.s.prefs.notes).toEqual(all);
    expect(b.s.prefs.notes).toEqual(all);
    expect(kept(server)).toEqual(Object.entries(all).sort());
  });
  it('stay when a setting is changed on the other phone, and the setting comes over', async () => {
    const { a, b } = await two();
    a.s.prefs.notes = { ...a.s.prefs.notes, row: 'Slow' };
    b.s.prefs.waterGoal = 3000;
    await b.engine.sync();
    await a.engine.sync();
    await b.engine.sync();
    for (const p of [a, b]) {
      expect(p.s.prefs.notes).toEqual({ bench: 'Seat on 4', row: 'Slow' });
      expect(p.s.prefs.waterGoal).toBe(3000);
    }
  });
  it('go from the other phone and the account when they are emptied', async () => {
    const { server, a, b } = await two();
    delete a.s.prefs.notes;
    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.prefs.notes).toBeUndefined();
    expect(kept(server)).toEqual([]);
  });
  it('of a phone that was used before it signed in go up beside those of the account', async () => {
    const { server, a } = await two(),
      own = { ...sampleState(), days: {}, lifts: {}, active: null } as State;
    own.prefs = { ...own.prefs, notes: { bench: 'Mine', 'u:Shrugs': 'Straps' } };
    const c = phone(server, own);
    await c.engine.sync();
    await a.engine.sync();
    for (const p of [a, c]) expect(p.s.prefs.notes).toEqual({ bench: 'Seat on 4', 'u:Shrugs': 'Straps' });
  });
  it('fit the account under any name, and nothing made up gets in', async () => {
    const { a, b } = await two(),
      long = `u:${'\u{1F4AA}'.repeat(40)}`;
    a.s.prefs.notes = { ...a.s.prefs.notes, [long]: 'Long name' };
    await a.engine.sync();
    expect(a.engine.unsent()).toBe(false);
    await b.engine.sync();
    expect(b.s.prefs.notes?.[long]).toBe('Long name');
    delete a.s.prefs.notes![long];
    await a.engine.sync();
    await b.engine.sync();
    expect(b.s.prefs.notes).toEqual({ bench: 'Seat on 4' });
    const before = JSON.stringify(b.s);
    for (const data of [{ k: '__proto__', value: 'x' }, { k: 'row', value: '  ' }, { k: 'row', value: 5 }, { value: 'x' }, { k: 'squat', value: 'of another name' }]) applyRecord(b.s, 'profile', 'note:row', data);
    expect(JSON.stringify(b.s)).toBe(before);
    applyRecord(b.s, 'profile', 'note:row', { k: 'row', value: 'y'.repeat(900) });
    expect(b.s.prefs.notes?.row).toHaveLength(200);
  });
});
