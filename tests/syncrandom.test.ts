import { describe, expect, it } from 'vitest';
import { cleanOut } from '../src/leaveout';
import { defaultState, migrate, type Entry, type State } from '../src/state';
import { SyncEngine, emptyMeta, type SyncMeta, type SyncServer } from '../src/sync/engine';
import { toRecords } from '../src/sync/records';
import { FakeServer } from './fakeserver';

const { setState } = await import('../src/app');
const { logLine, readLine } = await import('../src/setline');

// Three phones of one person change whatever they like for weeks, with a signal that comes and goes, answers that get
// lost after the server has taken what was sent, and an app that is closed at any moment (26 December 2026). In the end
// all three show the same, nothing that was logged is missing, and nothing that was deleted has come back. Saved
// workouts and shopping items go up as a list each, so one can come back after a lost answer; none may go missing. A line
// typed into a day's workout is never missing and never there more often than it was typed.

/** The same "random" numbers for the same seed, so that a run that fails can be repeated. */
function dice(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number) => Math.floor(next() * n);
  return { chance: (p: number) => next() < p, upTo, one: <T>(l: readonly T[]): T => l[upTo(l.length)] };
}
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const DAYS = ['2026-12-20', '2026-12-21', '2026-12-22'];
const profile = { sex: 'f' as const, age: 34, heightCm: 160, startKg: 72, goalKg: 62, activity: 1.375, pace: 0.5, diet: 'veg' as const };

interface Phone {
  s: State;
  meta: SyncMeta;
  engine: SyncEngine;
  /** What is saved on it: the log at once, how far sync got after a round. */
  saved: SyncMeta;
  /** The food deleted last, which Undo puts back. */
  undo?: { d: string; e: Entry };
  /** What was put back since this phone last got through. */
  back: Set<string>;
}

async function run(seed: number, steps: number) {
  const { chance, upTo, one } = dice(seed),
    server = new FakeServer();
  let bad = 0.25;
  const signal: SyncServer = {
    async push(ops) {
      if (chance(bad)) throw new Error('network down');
      const r = await server.push(ops);
      if (chance(bad / 2)) throw new Error('the answer got lost');
      return r;
    },
    async pull(after, limit) {
      if (chance(bad)) throw new Error('network down');
      return server.pull(after, limit);
    },
  };
  const open = (s: State, meta: SyncMeta): Phone => {
    const p = { s, meta, saved: copy(meta), back: new Set() as Set<string> } as Phone;
    p.engine = new SyncEngine({ server: signal, meta, getState: () => p.s, pageSize: 7 });
    return p;
  };
  // The first is in use. Each of the others is either new, or was used for itself before its first sign-in.
  const phones = [0, 1, 2].map((i) => open(i === 0 || chance(0.5) ? { ...defaultState(), profile } : defaultState(), emptyMeta()));
  const sync = async (p: Phone) => {
    await p.engine.sync().then(
      () => p.back.clear(),
      () => {},
    );
    p.saved = copy(p.meta);
  };
  let n = 0;
  const made = new Set<string>();
  /** The lines typed into a day's workout, by day, exercise, weight and reps: how many sets each says, once per time typed. */
  const typed = new Map<string, number[]>();
  /** Whether "Delete all my data" took workouts away, with whatever another phone had typed into them. */
  let wiped = false;
  /** Who has deleted something, by its id. Put back by the one who did, it is as if nothing had happened. */
  const gone = new Map<string, Set<Phone>>();
  /** Deleted on one phone while another was putting it back: either may have been last, so either is right. */
  const unsure = new Set<string>();
  const drop = (id: string, p: Phone) => {
    gone.set(id, (gone.get(id) ?? new Set()).add(p));
    if (phones.some((q) => q !== p && q.back.has(id))) unsure.add(id);
  };
  const foods = (s: State) => DAYS.flatMap((d) => (s.days[d]?.e ?? []).map((e) => ({ d, e })));
  /** One thing a person does. */
  const act = (p: Phone) => {
    const s = p.s,
      d = one(DAYS),
      day = (s.days[d] ??= { e: [] }),
      any = foods(s);
    switch (upTo(23)) {
      case 0: case 1: case 2: {
        const id = `e${++n}`;
        made.add(id);
        return void day.e.push({ id, slot: 'b', name: `Food ${n}`, fid: null, g: 100, v: [n], t: n });
      }
      case 3: return void (any.length && Object.assign(one(any).e, { g: 1 + upTo(500), v: [upTo(900)] }));
      case 4: {
        if (!any.length) return;
        const x = one(any);
        s.days[x.d].e = s.days[x.d].e.filter((e) => e !== x.e);
        p.undo = x;
        return drop(x.e.id, p);
      }
      case 5: {
        if (!any.length) return;
        const x = one(any);
        s.days[x.d].e = s.days[x.d].e.filter((e) => e !== x.e);
        return void (s.days[d] ??= { e: [] }).e.push(x.e); // moved to another day
      }
      case 6: return void (day.w = chance(0.2) ? undefined : 250 * (1 + upTo(8)));
      case 7: return void (chance(0.3) ? delete s.weights[d] : (s.weights[d] = 60 + upTo(200) / 10));
      case 8: return void (s.tape = { ...s.tape, [d]: { waist: 70 + upTo(30) } });
      case 9: {
        const id = `u-${++n}`;
        made.add(id);
        return void s.myFoods.push({ id, name: `Recipe ${n}`, src: 'u', v: [n, 4], portions: [] });
      }
      case 10: {
        const f = s.myFoods.length && one(s.myFoods);
        if (!f) return;
        s.myFoods = s.myFoods.filter((x) => x !== f);
        return drop(String(f.id), p);
      }
      case 13: {
        const x = p.undo;
        p.undo = undefined;
        if (!x || any.some((y) => y.e.id === x.e.id)) return;
        (s.days[x.d] ??= { e: [] }).e.push(x.e);
        const by = gone.get(x.e.id)!;
        by.delete(p);
        if (!by.size) gone.delete(x.e.id);
        else unsure.add(x.e.id);
        p.back.add(x.e.id);
        return;
      }
      case 11: return void (s.targets = { ...s.targets, kcal: 1500 + upTo(900) });
      case 12: return void (s.prefs = { ...s.prefs, currency: one(['INR', 'AUD'] as const) });
      case 15: {
        // A note on an exercise is written, or emptied.
        const { [d]: _was, ...rest } = s.prefs.notes ?? {};
        s.prefs = { ...s.prefs, notes: chance(0.3) ? rest : { ...rest, [d]: `Note ${++n}` } };
        return void (Object.keys(s.prefs.notes!).length || delete s.prefs.notes);
      }
      case 17: {
        const id = `myw${++n}`;
        made.add(id);
        return void (s.prefs = { ...s.prefs, mine: [...(s.prefs.mine ?? []), { id, n: `Workout ${n}`, x: [['bench', 3, '8-12', 90]] }] });
      }
      case 18: {
        const m = s.prefs.mine?.length && one(s.prefs.mine);
        if (!m) return;
        const { mine, ...rest } = s.prefs,
          left = mine!.filter((x) => x !== m);
        s.prefs = { ...rest, ...(left.length && { mine: left }) };
        return drop(m.id, p);
      }
      case 19: {
        const k = one(['egg', 'fish', 'nuts']),
          { out = [], ...rest } = s.prefs,
          now = cleanOut(out.includes(k) ? out.filter((x) => x !== k) : [...out, k]); // in the order the app keeps them
        return void (s.prefs = { ...rest, ...(now && { out: now }) });
      }
      case 20: {
        const id = `item${++n}`;
        made.add(id);
        return void (s.shop = { ...s.shop, items: [...s.shop.items, { id, name: id, qty: '', store: '', product: id, pack: null, use: 1 }] });
      }
      case 14: {
        if (chance(0.9)) return;
        // "Delete all my data": all of it goes, here and in the account, and the form is shown again.
        for (const { e } of any) drop(e.id, p);
        for (const f of s.myFoods) drop(String(f.id), p);
        for (const m of s.prefs.mine ?? []) drop(m.id, p);
        for (const i of s.shop.items) drop(i.id, p);
        p.s = defaultState();
        wiped = true;
        return void (p.undo = undefined);
      }
      case 21: case 22: {
        // Few weights and reps, so that two phones often type the very same line.
        const k = one(['bench', 'squat']),
          kg = one([40, 50]),
          sets = one([1, 3]),
          reps = one([5, 8]),
          at = `${d} ${k} ${kg} ${reps}`;
        setState(s);
        logLine(readLine(`${k} ${kg} ${sets}x${reps}`)!, d);
        return void typed.set(at, [...(typed.get(at) ?? []), sets]);
      }
      default: return void (s.shop.have = chance(0.5) ? {} : { atta: 1 });
    }
  };
  for (let i = 0; i < steps; i++) {
    const at = upTo(3),
      p = phones[at];
    // On a phone nobody has set up, the app shows the form and nothing can be logged.
    if (p.s.profile) act(p);
    else if (chance(0.1)) p.s.profile = { ...profile, age: 20 + upTo(50) };
    if (chance(0.3)) await sync(p);
    // The app is closed and opened again: the log as it is, sync as it was noted last.
    if (chance(0.05)) {
      phones[at] = Object.assign(open(migrate(copy(p.s)), copy(p.saved)), { back: p.back });
      for (const by of gone.values()) if (by.delete(p)) by.add(phones[at]);
    }
  }
  bad = 0;
  for (let i = 0; i < 3; i++) for (const p of phones) await sync(p);
  return { phones, server, made, gone, unsure, typed: wiped ? new Map<string, number[]>() : typed };
}

/** The same in one order of its names, without what says nothing. */
const inOrder = (x: unknown): unknown =>
  Array.isArray(x) ? x.map(inOrder) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v != null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, inOrder(v)])) : x;
/** What a phone shows, as text: the records it has. */
const shows = (p: Phone) => [...toRecords(p.s)].map(([k, r]) => `${k} ${JSON.stringify(inOrder(r.data))}`).sort();

describe('three phones on one account, with a bad signal', () => {
  // Many more by hand after a change to the engine: SYNC_RUNS=10000 SYNC_FROM=1 npx vitest run tests/syncrandom.test.ts --testTimeout 200000
  const RUNS = Number(process.env.SYNC_RUNS ?? 40),
    FROM = Number(process.env.SYNC_FROM ?? 1);
  it('end up the same, with everything that was logged and nothing that was deleted', async () => {
    for (let seed = FROM; seed < FROM + RUNS; seed++) {
      const { phones, server, made, gone, unsure, typed } = await run(seed, 120);
      const [a, b, c] = phones.map(shows);
      expect(b, `run ${seed}`).toEqual(a);
      expect(c, `run ${seed}`).toEqual(a);
      const here = new Set([...Object.values(phones[0].s.days).flatMap((d) => d.e.map((e) => e.id)), ...phones[0].s.myFoods.map((f) => String(f.id)), ...(phones[0].s.prefs.mine ?? []).map((m) => m.id), ...phones[0].s.shop.items.map((i) => i.id)]);
      expect([...made].filter((id) => !gone.has(id) && !here.has(id)), `lost in run ${seed}`).toEqual([]);
      expect([...gone.keys()].filter((id) => here.has(id) && !unsure.has(id) && !/^(myw|item)/.test(id)), `back from the dead in run ${seed}`).toEqual([]);
      expect(phones.map((p) => p.engine.unsent()), `waiting in run ${seed}`).toEqual([false, false, false]);
      expect(server.live()).toHaveLength(a.length);
      // Every different line is there, and no line more often than it was typed.
      const wrong = [...typed].filter(([at, lines]) => {
        const [d, k, kg, reps] = at.split(' ');
        const sets = Object.values(phones[0].s.lifts).filter((x) => x.date === d).flatMap((x) => x.ex[k] ?? []).filter((r) => r.kg === Number(kg) && r.r === Number(reps)).length;
        const least = [...new Set(lines)].reduce((n, x) => n + x, 0),
          most = lines.reduce((n, x) => n + x, 0);
        return sets < least || sets > most;
      });
      expect(wrong, `typed lines in run ${seed}`).toEqual([]);
    }
  });
});
