import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { asSaid, sanitizeReply, type AiReply } from '../supabase/functions/ai-food/sanitize';
import { merge } from '../src/merge';
import { defaultState, migrate, type Entry, type State } from '../src/state';
import { SyncEngine, emptyMeta, type PushedRow } from '../src/sync/engine';
import type { Op } from '../src/sync/records';
import { tapeIssue, tapeRange, toCm, TAPE } from '../src/tape';
import { trendSeries } from '../src/trend';
import { val } from '../src/nutrients';

// What a second reader found on 25 December 2026, each checked and proven before it was fixed on the 26th.
standIn();
const app = await import('../src/app');
const { weekSummary, nutrientSeries } = await import('../src/foodlog');
const { dayTotals } = await import('../src/logic');
const { checkIn } = await import('../src/views/checkin');
const { trained30 } = await import('../src/views/patterns');
const T = '2026-12-23';
const food = (id: string, kcal: number, g = 100): Entry => ({ id, slot: 'b', name: id, fid: 1, g, v: [kcal, 10, 5, 2], t: 1 }) as Entry;
const json = <X>(x: X): X => JSON.parse(JSON.stringify(x));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T19:40:00`), toFake: ['Date'] });
  app.setState(defaultState());
  app.S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
});

describe('a number the person says of a food', () => {
  const said = (kcal: number, protein: number, text: string) => asSaid(sanitizeReply({ items: [{ name: 'Egg white omelette', search: 'egg white', portion: '1', grams: 100, kcal, protein, carbs: 1, fat: 0, satfat: 0, sugar: 0, fibre: 0, sodium: 100, from: 'estimate', packaged: false, confidence: 'medium' }], note: '' }) as AiReply, text).items[0];
  it('never makes its calories negative: 5 g of protein in place of 20 g came to -10', () => {
    expect(said(50, 20, 'egg white omelette 5 g protein')).toMatchObject({ kcal: 24, protein: 5 });
    expect(said(90, 20, 'egg white omelette 5 g protein')).toMatchObject({ kcal: 30, protein: 5 });
    for (let k = 0; k < 200; k += 7) for (const p of [0, 5, 18, 24]) expect(said(k, p, 'eggs, 2 g protein')?.kcal ?? 0, `${k} ${p}`).toBeGreaterThanOrEqual(0);
  });
});

describe('two windows of the website', () => {
  const a = { waist: 90 },
    b = { waist: 88 };
  it('keep the day one of them added while the other took out the only one there was', () => {
    const was = { tape: { '2026-12-01': a } },
      more = { tape: { '2026-12-01': a, '2026-12-20': b } };
    expect(merge(was, {}, more)).toEqual({ tape: { '2026-12-20': b } });
    expect(merge(was, more, {})).toEqual({ tape: { '2026-12-20': b } });
    expect(merge(was, {}, was)).toEqual({});
  });
  it('do not bring back part of a food that one deleted and the other changed', () => {
    const was = { e: [{ id: 'x', g: 1 }] };
    expect(merge(was, { e: [] }, { e: [{ id: 'x', g: 2 }] })).toEqual({ e: [] });
  });
  it('never take a name that would change every look-up', () => {
    const out = merge({}, JSON.parse('{"x":1,"__proto__":{"p":1}}'), { y: 2 }) as Record<string, unknown>;
    expect([out.p, out.x, out.y]).toEqual([undefined, 1, 2]);
  });
});

describe('a save or a backup', () => {
  it('holds no day the calendar does not have', () => {
    const s = json(defaultState()) as State;
    s.weights = { '2026-02-30': 80, '2026-02-28': 81 };
    s.days = { '2026-02-30': { e: [], w: 500 }, '9999-99-99': { e: [], w: 500 }, '2028-02-29': { e: [], w: 500 } };
    const m = migrate(s);
    expect([Object.keys(m.days), m.weights]).toEqual([['2028-02-29'], { '2026-02-28': 81 }]);
  });
  it('holds no endless number: every total of that day was one too', () => {
    const raw = JSON.stringify({ ...defaultState(), days: { '2026-12-22': { e: [food('a', 100)] } } }).replace('"v":[100,', '"v":[1e999,');
    expect(raw).toContain('1e999');
    expect(migrate(JSON.parse(raw)).days['2026-12-22'].e[0].v[0]).toBeNull();
  });
  it('ticks nothing on the shopping list by a name every object has, and hides only meals', () => {
    const s = json(defaultState()) as unknown as Record<string, Record<string, unknown>>;
    s.shop.have = JSON.parse('{"toString":1,"rice":1}');
    s.prep = JSON.parse('{"constructor":{"1":1},"2026-12-21":{"1":1}}');
    s.days = { '2026-12-22': { e: [], w: 250, hide: { s: 1, toString: 1 } } };
    const m = migrate(s);
    expect([Object.keys(m.shop.have), Object.keys(m.prep), m.days['2026-12-22'].hide]).toEqual([['rice'], ['2026-12-21'], { s: 1 }]);
  });
});

describe('a day with nothing but black coffee', () => {
  beforeEach(() => (app.S.days = { '2026-12-22': { e: [food('coffee', 0)] }, '2026-12-21': { e: [food('meals', 2000)] } }));
  it('is no day of food for any average: the food log said 1,000 calories a day and Progress 2,000', () => {
    const eaten = (d: string) => ({ kcal: val(dayTotals(d), 'kcal'), protein: val(dayTotals(d), 'protein') });
    expect(weekSummary(T)).toMatchObject({ days: 1, kcal: 2000 });
    expect(trendSeries('k', 7, '2026-12-22', {}, eaten).filter((p) => p.v != null).map((p) => p.v)).toEqual([2000]);
    expect(nutrientSeries('kcal', 7, T)).toMatchObject({ avg: 2000, logged: 1 });
    app.S.weights = { '2026-11-01': 90 };
    expect(checkIn()).toMatchObject({ logged: 1, avgKcal: 2000 });
  });
});

describe('a full account', () => {
  /** An account with room for so many records, as sync_push() has it: a batch is taken or refused whole. */
  const server = (room: number) => {
    const rows = new Map<string, PushedRow & { data: unknown }>();
    let rev = 0,
      calls = 0;
    return {
      rows,
      calls: () => calls,
      set: (n: number) => (room = n),
      async push(ops: Op[]) {
        calls++;
        const added = ops.filter((o) => !rows.has(`${o.kind}/${o.id}`)).length;
        if (added && rows.size + added > room) throw new Error('account full');
        return ops.map((o) => {
          const r = { kind: o.kind, id: o.id, rev: ++rev, deleted: !!o.deleted, data: o.deleted ? null : json(o.data) };
          rows.set(`${o.kind}/${o.id}`, r);
          return { kind: r.kind, id: r.id, rev: r.rev, deleted: r.deleted };
        });
      },
      pull: async () => [],
    };
  };
  it('still takes what was deleted and changed after something new that has no room', async () => {
    const s = defaultState(),
      srv = server(Infinity),
      e = new SyncEngine({ server: srv as never, meta: emptyMeta(), getState: () => s });
    s.days['2026-12-20'] = { e: [food('a', 100), food('b', 200)] };
    await e.sync();
    srv.set(srv.rows.size);
    s.weights['2026-12-21'] = 80; // new, and first in the line
    expect(await e.sync()).toMatchObject({ full: true });
    s.days['2026-12-20'].e = [food('a', 150)];
    const before = srv.calls();
    expect(await e.sync()).toMatchObject({ full: true });
    const live = [...srv.rows.values()].filter((r) => !r.deleted);
    expect(live.some((r) => r.id === 'b')).toBe(false);
    expect(JSON.stringify(live.find((r) => r.id === 'a')?.data)).toContain('150');
    expect(srv.calls() - before).toBeLessThan(6);
    expect(e.unsent()).toBe(true); // the weigh-in waits on the phone
    srv.set(Infinity);
    expect((await e.sync()).full).toBe(false);
    expect(e.unsent()).toBe(false);
  });
});

describe('small things that did not add up', () => {
  it('body sizes in inches: what the message allows is taken, and nothing outside it', () => {
    for (const u of ['cm', 'in'] as const)
      for (const p of TAPE) {
        const [lo, hi] = tapeRange(p, u);
        for (const n of [lo, hi]) expect(tapeIssue(p.k, toCm(n, u), u), `${p.k} ${n} ${u}`).toBe('');
        for (const n of [lo - 0.1, hi + 0.1]) expect(tapeIssue(p.k, toCm(n, u), u), `${p.k} ${n} ${u}`).toContain(`between ${lo} and ${hi}`);
      }
  });
  it('the weeks of the last 30 days add up to its workouts', () => {
    for (const [i, d] of ['2026-11-24', '2026-11-25', '2026-12-20'].entries()) app.S.lifts[`w${i}`] = { id: `w${i}`, day: 'UA', date: d, ex: {}, t0: 1, done: 1 };
    const { n, weeks } = trained30(T);
    expect([n, weeks.reduce((a, b) => a + b, 0)]).toEqual([3, 3]);
  });
  it('a rep range is text, whatever was typed into its box', () => {
    const src = readFileSync('src/views/train.ts', 'utf8');
    for (const m of src.matchAll(/\$\{([^{}]*rangeText\([^{}]*)\}/g)) expect(m[1]).toContain('esc(');
  });
});

describe('an older browser', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('has a curve it knows for everything that moves, or nothing moves at all', () => {
    const supports = '@supports (transition-timing-function:linear(0,1))';
    for (const v of ['snappy', 'bouncy', 'gentle', 'roll']) {
      const at = [...css.matchAll(new RegExp(`--${v}:(\\w[\\w-]*)\\(`, 'g'))];
      expect(at.map((m) => m[1]), v).toEqual(['cubic-bezier', 'linear']);
      expect(at[1].index).toBeGreaterThan(css.indexOf(supports));
    }
    expect(css).toMatch(/\.tabs \.ind\{[^}]*transition:left 280ms cubic-bezier[^}]*\}\n@supports \(transition-timing-function:linear\(0,1\)\)\{\.tabs \.ind\{transition:left 280ms linear\(/);
  });
  it('without inert has its focus held in the sheet, and what is behind it hidden from a screen reader', () => {
    const src = readFileSync('src/app.ts', 'utf8');
    expect(src).toMatch(/canInert = typeof HTMLElement === 'undefined' \|\| 'inert' in HTMLElement\.prototype/);
    expect(src).toContain("if (!canInert) document.addEventListener('focusin', holdFocus);");
  });
});
