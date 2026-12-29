import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';

// Every number of Train, counted a second time in the plainest way and held against what the screen says (29 December 2026, owner:
// "cross-check everything"). Two hundred made-up logs, on days where weeks, months and years turn, with everything a log can hold:
// workouts of the plan, own ones, told and imported ones, holds, sets without a weight, sets that were not ticked, walks of the phone.
standIn();
const app = await import('../src/app');
const { trainProgress } = await import('../src/views/trainprogress');
const { dayDone, trainStrip } = await import('../src/views/traindays');
const { trainedLine } = await import('../src/logic');
const { PROG, LIB } = await import('../src/data/workouts');

const DAY = 864e5;
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const back = (n: number) => { const d = new Date(); return isoOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)); }; // prettier-ignore
const plain = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const comma = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');

/** The same "random" numbers in every run. */
function dice(seed: number) {
  let x = seed * 2654435761 + 1;
  return (n: number) => ((x = (x * 1103515245 + 12345) & 0x7fffffff), Math.floor((x / 0x7fffffff) * n) % n);
}

type Row = { id: string; date: string; kind: 'gym' | 'act'; done: boolean; phone: boolean; min: number; took: number; ex: [k: string, hold: boolean, rows: SetRow[]][] };
const HOLD = ['plank', 'sideplank', 'hollow'].filter((k) => k in LIB);
const LIFT = ['bench', 'squat', 'deadlift', 'row', 'ohp', 'curl'].filter((k) => k in LIB);
const BODY = ['pushup', 'pullup', 'chairsquat'].filter((k) => k in LIB);

function someLog(seed: number): { rows: Row[]; lifts: Record<string, Session> } {
  const d = dice(seed),
    rows: Row[] = [],
    lifts: Record<string, Session> = {},
    n = d(45);
  for (let i = 0; i < n; i++) {
    const date = back(d(75)),
      act = d(3) === 0,
      id = `${date}-${i}`,
      t0 = new Date(`${date}T07:00`).getTime() + i * 60000;
    if (act) {
      const phone = d(2) === 0,
        min = 1 + d(120);
      lifts[id] = { id, day: 'other', date, name: phone ? 'Walk' : 'Badminton', min, ex: {}, t0, t1: t0, done: 1, ...(phone ? { hc: `x${i}`, km: 1.2 + d(40) / 10 } : {}) } as Session;
      rows.push({ id, date, kind: 'act', done: true, phone, min, took: 0, ex: [] });
      continue;
    }
    const day = ['UA', 'LA', 'UB', 'LB', 'own', 'told', 'import'][d(7)],
      done = d(8) !== 0,
      ex: Row['ex'] = [];
    for (const k of new Set([LIFT[d(LIFT.length)], LIFT[d(LIFT.length)], BODY[d(BODY.length)], ...(d(2) ? [HOLD[d(HOLD.length)]] : [])])) {
      const hold = HOLD.includes(k),
        sets = Array.from({ length: 1 + d(5) }, (): SetRow => ({ kg: BODY.includes(k) && d(3) ? '' : Math.round((2.5 + d(400) / 4) * 100) / 100, r: hold ? 20 + d(60) : d(12) ? 1 + d(20) : '', ok: d(5) ? 1 : 0 }));
      ex.push([k, hold, sets]);
    }
    const took = d(4) ? 10 + d(90) : 0; // not every workout says when it was over
    lifts[id] = { id, day, date, name: `Workout ${i}`, plan: ex.map(([k, hold, x]) => [k, x.length, hold ? '30-45 s' : '5-8', 90]), ex: Object.fromEntries(ex.map(([k, , x]) => [k, x])), t0, ...(took ? { t1: t0 + took * 60000 } : {}), done: done ? 1 : 0 } as Session;
    rows.push({ id, date, kind: 'gym', done, phone: false, min: 0, took, ex });
  }
  return { rows, lifts };
}
/** The Monday of a day, by counting back. */
function mondayOf(date: string) {
  const d = new Date(`${date}T12:00`);
  while (d.getDay() !== 1) d.setTime(d.getTime() - DAY);
  return isoOf(d);
}
const ticked = (r: Row) => r.ex.reduce((a, [, , x]) => a + x.filter((y) => y.ok).length, 0);
const kilos = (r: Row) => r.ex.reduce((a, [, hold, x]) => a + (hold ? 0 : x.filter((y) => y.ok).reduce((b, y) => b + (Number(y.kg) || 0) * (Number(y.r) || 0), 0)), 0);

const TODAYS = ['2026-12-28T09:00', '2027-01-03T21:00', '2027-01-01T08:00', '2026-11-30T23:30', '2027-02-28T12:00', '2026-12-29T18:20', '2027-03-01T00:10', '2026-10-31T10:00'];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the numbers of Train', () => {
  it.each(TODAYS)('are the ones of the log, on %s', (at) => {
    vi.setSystemTime(new Date(at));
    for (let seed = 1; seed <= 25; seed++) {
      const { rows, lifts } = someLog(seed + TODAYS.indexOf(at) * 1000),
        s = defaultState(),
        t = back(0),
        here = `${at}, log ${seed}`;
      s.prefs.move = 'gym';
      s.prefs.gymDays = [0, 1, 3, 4];
      s.lifts = lifts;
      app.setState(s);
      const done = rows.filter((r) => r.done),
        html = trainProgress(),
        says = plain(html);
      if (!done.length) {
        expect(says, here).not.toContain('This week');
        continue;
      }
      // This week and the last, from Monday.
      const mons = Array.from({ length: 8 }, (_, i) => { const d = new Date(`${mondayOf(t)}T12:00`); d.setDate(d.getDate() - 7 * (7 - i)); return isoOf(d); }), // prettier-ignore
        inWeek = (i: number, kind: Row['kind']) => done.filter((r) => r.kind === kind && r.date <= t && mondayOf(r.date) === mons[i]),
        sets = mons.map((_, i) => inWeek(i, 'gym').reduce((a, r) => a + ticked(r), 0)),
        kg = mons.map((_, i) => inWeek(i, 'gym').reduce((a, r) => a + kilos(r), 0)),
        mins = mons.map((_, i) => inWeek(i, 'act').reduce((a, r) => a + r.min, 0)),
        took = mons.map((_, i) => inWeek(i, 'gym').reduce((a, r) => a + r.took, 0)),
        anyGym = mons.some((_, i) => inWeek(i, 'gym').length);
      const card = says.slice(says.indexOf('This week'), says.search(/January|February|March|April|May|June|July|August|September|October|November|December/));
      /** A meter of the week: the number, its name, and last week's where there was one. None at all where no week has any. */
      const meter = (name: string, n: number[], unit = '') => (n.some(Boolean) ? `${comma(n[7])}${unit} ${name}${n[6] ? ` last week ${comma(n[6])}` : ''}` : '');
      if (anyGym) {
        const g = inWeek(7, 'gym').length,
          left = 7 - ((new Date(`${t}T12:00`).getDay() + 6) % 7);
        expect(card, here).toContain(
          ['This week', g <= 4 ? `${g} of 4 workouts` : `${g} workouts, 4 planned`, kg[7] ? `${comma(kg[7])} kg lifted in all` : '', g >= 4 ? '' : `${left} ${left === 1 ? 'day' : 'days'} left`, meter('Sets', sets), meter('Workouts', took, ' min'), meter('Walk or sport', mins, ' min')].filter(Boolean).join(' '),
        );
        if (sets.slice(0, 7).some(Boolean)) expect(card, here).toContain(`Sets in each of the last 8 weeks: ${sets.map(comma).join(', ')}.`);
        else expect(card, here).not.toContain('Sets a week');
      } else {
        const days = new Set(mons.slice(7).flatMap((_, i) => inWeek(7 + i, 'act')).map((r) => r.date)).size;
        expect(card, here).toContain(`This week ${comma(mins[7])} min of walks and sport ${days} ${days === 1 ? 'day' : 'days'}`);
        if (mins.slice(0, 7).some(Boolean)) expect(card, here).toContain(`Minutes in each of the last 8 weeks: ${mins.map(comma).join(', ')}.`);
      }
      // The calendar: every day of this month with what was done on it, and how many there were.
      const month = t.slice(0, 7),
        days = [...new Set(done.filter((r) => r.date.startsWith(month)).map((r) => r.date))];
      for (let i = 1; i <= Number(t.slice(8)); i++) {
        const day = `${month}-${String(i).padStart(2, '0')}`,
          cell = html.match(new RegExp(`<button class="([^"]*)" data-act="trday" data-k="${day}"`))?.[1] ?? 'none',
          kinds = done.filter((r) => r.date === day).map((r) => r.kind);
        expect([cell.includes('gym'), cell.includes(' act')], `${here}, ${day}`).toEqual([kinds.includes('gym'), kinds.includes('act')]);
      }
      const gymDays = days.filter((x) => done.some((r) => r.date === x && r.kind === 'gym')).length,
        actDays = days.filter((x) => done.some((r) => r.date === x && r.kind === 'act')).length;
      if (gymDays) expect(says, here).toContain(`Workout, ${gymDays} day`);
      if (actDays) expect(says, here).toContain(`Walk or sport, ${actDays} day`);
      // The list of everything: as many as there are, the newest first.
      expect((html.match(/data-act="pastw"/g) ?? []).length + Number(html.match(/Show older \((\d+) more\)/)?.[1] ?? 0), here).toBe(done.length);
      // Each of the last seven days: a card for every workout with its sets, a row for every walk and sport, and its mark in the week.
      const strip = trainStrip(t);
      for (let i = 0; i < 7; i++) {
        const day = back(i),
          of = done.filter((r) => r.date === day),
          h = dayDone(day),
          words = plain(h);
        expect((h.match(/data-act="pastfix"/g) ?? []).length, `${here}, ${day}`).toBe(of.filter((r) => r.kind === 'gym').length);
        expect((h.match(/data-act="pastw"/g) ?? []).length, `${here}, ${day}`).toBe(of.filter((r) => r.kind === 'act').length);
        for (const r of of.filter((x) => x.kind === 'gym')) expect(words, `${here}, ${day}`).toContain(`${lifts[r.id].name} ${ticked(r)} ${ticked(r) === 1 ? 'set' : 'sets'}`);
        const mark = strip.match(new RegExp(`data-k="${day}"[^>]*>.*?<span class="r ([^"]*)"`))?.[1] ?? 'none';
        expect(mark.includes('did'), `${here}, ${day} in the week`).toBe(of.some((r) => !r.phone));
      }
      // The line under the title: days, not workouts, and a walk the phone counted by itself is none.
      const trained = new Set(done.filter((r) => !r.phone && r.date > back(7) && r.date <= t).map((r) => r.date)).size;
      expect(trainedLine(t), here).toBe(!trained ? 'No workouts in the last 7 days' : `${trained}${trained <= 4 ? ' of 4' : ''} workouts in the last 7 days`);
    }
  });
  it('are of the exercises there are', () => {
    expect([LIFT.length, BODY.length, HOLD.length].every((n) => n > 0)).toBe(true);
    expect(Object.keys(PROG)).toEqual(['UA', 'LA', 'UB', 'LB']);
  });
});
