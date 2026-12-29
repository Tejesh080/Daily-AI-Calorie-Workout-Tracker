import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';

// Every number of Train, counted a second time in the plainest way and held against what the screen says (29 December 2026, owner:
// "cross-check everything"). Two hundred made-up logs, on days where weeks, months and years turn, with everything a log can hold:
// workouts of the plan, own ones, told and imported ones, holds, sets without a weight, sets that were not ticked, walks of the phone,
// sports, and workouts logged in minutes. There is one answer to “how many workouts”, held against every place that gives one: each place was once
// right by a rule of its own, and they contradicted each other (“3 of 4” at the top, “1 of 4” below it, “5 of 4” in Progress).
standIn();
const app = await import('../src/app');
const { sinceLine, trainProgress } = await import('../src/views/trainprogress');
const { checkIn } = await import('../src/views/checkin');
const { trained30 } = await import('../src/views/patterns');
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

type Row = { id: string; date: string; /** With exercises, a workout in minutes, or a walk or sport. */ kind: 'gym' | 'work' | 'act'; done: boolean; min: number; took: number; ex: [k: string, hold: boolean, rows: SetRow[]][] };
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
        work = d(4) === 0,
        min = 1 + d(120);
      lifts[id] = { id, day: 'other', date, name: work ? (phone ? 'Strength workout' : 'Home workout') : phone ? 'Walk' : 'Badminton', min, ex: {}, t0, t1: t0, done: 1, ...(phone ? { hc: 1, km: 1.2 + d(40) / 10 } : {}) } as Session;
      rows.push({ id, date, kind: work ? 'work' : 'act', done: true, min, took: 0, ex: [] });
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
    rows.push({ id, date, kind: 'gym', done, min: 0, took, ex });
  }
  return { rows, lifts };
}
/** The Monday of a day, by counting back. */
function mondayOf(date: string) {
  const d = new Date(`${date}T12:00`);
  while (d.getDay() !== 1) d.setTime(d.getTime() - DAY);
  return isoOf(d);
}
/** How long it took: the clock where it is near what the ticked sets need (40 s and 90 s of rest each), else the sets, to the nearest five minutes. */
const lasted = (r: Row) => { const need = (ticked(r) * 130) / 60; return !need ? 0 : r.took >= need * 0.6 && r.took <= need * 1.5 && r.took ? r.took : Math.max(5, Math.round(need / 5) * 5); }; // prettier-ignore
const ticked = (r: Row) => r.ex.reduce((a, [, , x]) => a + x.filter((y) => y.ok).length, 0);
const kilos = (r: Row) => r.ex.reduce((a, [, hold, x]) => a + (hold ? 0 : x.filter((y) => y.ok).reduce((b, y) => b + (Number(y.kg) || 0) * (Number(y.r) || 0), 0)), 0);

const TODAYS = ['2026-12-28T09:00', '2027-01-03T21:00', '2027-01-01T08:00', '2026-11-30T23:30', '2027-02-28T12:00', '2026-12-29T18:20', '2027-03-01T00:10', '2026-10-31T10:00'];

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the numbers of Train', () => {
  it.each(TODAYS.flatMap((at) => [[at, 'gym'], [at, 'walk']] as const))('are the ones of the log, on %s, for someone who likes the %s', (at, move) => {
    vi.setSystemTime(new Date(at));
    for (let seed = 1; seed <= 25; seed++) {
      const { rows, lifts } = someLog(seed + TODAYS.indexOf(at) * 1000),
        walker = move === 'walk',
        s = defaultState(),
        t = back(0),
        here = `${at}, log ${seed}`;
      if (walker) for (const r of rows) if (r.kind === 'work') r.kind = 'act'; // for them all that is logged in minutes stands together
      s.prefs.move = move;
      s.prefs.gymDays = [0, 1, 3, 4];
      s.lifts = lifts;
      s.profile = { sex: 'f', age: 30, heightCm: 160, startKg: 70, goalKg: 60, activity: 1.4, pace: 0.5, diet: 'veg' } as never;
      s.weights[back(60)] = 70; // Progress has its week once there is something before it
      app.setState(s);
      const done = rows.filter((r) => r.done),
        between = (from: string, to: string, ok: (r: Row) => boolean) => new Set(done.filter((r) => ok(r) && r.date >= from && r.date <= to).map((r) => r.date)).size,
        /** The days between two others with a workout: the only answer there is to how many there were. */
        workouts = (from: string, to: string) => between(from, to, (r) => r.kind !== 'act'),
        /** The days that count for this person: someone who walks set out to do anything at all. */
        counts = (from: string, to: string) => between(from, to, (r) => walker || r.kind !== 'act'),
        html = trainProgress(),
        says = plain(html);
      if (!done.length) {
        expect(says, here).not.toContain('This week');
        continue;
      }
      // This week and the last, from Monday.
      const mons = Array.from({ length: 8 }, (_, i) => { const d = new Date(`${mondayOf(t)}T12:00`); d.setDate(d.getDate() - 7 * (7 - i)); return isoOf(d); }), // prettier-ignore
        inWeek = (i: number, ...kinds: Row['kind'][]) => done.filter((r) => kinds.includes(r.kind) && r.date <= t && mondayOf(r.date) === mons[i]),
        sets = mons.map((_, i) => inWeek(i, 'gym').reduce((a, r) => a + ticked(r), 0)),
        kg = mons.map((_, i) => inWeek(i, 'gym').reduce((a, r) => a + kilos(r), 0)),
        mins = mons.map((_, i) => inWeek(i, 'act').reduce((a, r) => a + r.min, 0)),
        took = mons.map((_, i) => inWeek(i, 'gym', 'work').reduce((a, r) => a + lasted(r) + r.min, 0)),
        anyGym = mons.some((_, i) => inWeek(i, 'gym', 'work').length) && !(walker && mons.some((_, i) => inWeek(i, 'act').length));
      const card = says.slice(says.indexOf('This week'));
      /** A meter of the week: the number, its name, and last week's where there was one. None at all where no week has any. */
      const meter = (name: string, n: number[], unit = '') => (n.some(Boolean) ? `${comma(n[7])}${unit} ${name}${n[6] ? ` last week ${comma(n[6])}` : ''}` : '');
      if (anyGym) {
        const g = workouts(mons[7], t),
          left = 7 - ((new Date(`${t}T12:00`).getDay() + 6) % 7);
        expect(card, here).toContain(
          ['This week', walker ? `${g} ${g === 1 ? 'workout' : 'workouts'}` : g <= 4 ? `${g} of 4 workouts` : `${g} workouts, 4 planned`, kg[7] ? `${comma(kg[7])} kg lifted in all` : '', walker || g >= 4 ? '' : `${left} ${left === 1 ? 'day' : 'days'} left`, meter('Sets', sets), meter('Workouts', took, ' min'), meter('Walk or sport', mins, ' min')].filter(Boolean).join(' '),
        );
        if (sets.slice(0, 7).some(Boolean)) expect(card, here).toContain(`Sets in each of the last 8 weeks: ${sets.map(comma).join(', ')}.`);
        else expect(card, here).not.toContain('Sets a week');
        if (!sets.some(Boolean) && mins.slice(0, 7).some((m, i) => m || took[i])) expect(card, here).toContain(`Minutes in each of the last 8 weeks: ${mins.map((m, i) => comma(m + took[i])).join(', ')}.`);
      } else {
        const days = between(mons[7], t, () => true);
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
        expect([cell.includes('gym'), cell.includes(' act')], `${here}, ${day}`).toEqual([kinds.some((k) => k !== 'act'), kinds.includes('act')]);
      }
      const gymDays = workouts(`${month}-01`, t),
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
        // One card for the workouts of a day, with the sets of all of them, and a way to each.
        const gyms = of.filter((r) => r.kind === 'gym'),
          n = gyms.reduce((a, r) => a + ticked(r), 0);
        expect((h.match(/data-act="pastfix"/g) ?? []).length + (h.match(/>Edit Workout/g) ?? []).length, `${here}, ${day}`).toBe(gyms.length);
        expect((h.match(/data-act="pastw"/g) ?? []).length, `${here}, ${day}`).toBe(of.filter((r) => r.kind !== 'gym').length + (gyms.length > 1 ? gyms.length : 0));
        if (gyms.length) expect(words, `${here}, ${day}`).toContain(`${n} ${n === 1 ? 'set' : 'sets'}`);
        const mark = strip.match(new RegExp(`data-k="${day}"[^>]*>.*?<span class="r ([^"]*)"`))?.[1] ?? 'none';
        expect([mark.includes('did'), mark.includes(' act')], `${here}, ${day} in the week`).toEqual([of.some((r) => r.kind !== 'act'), of.some((r) => r.kind === 'act')]);
      }
      // The lines under the title, and Progress: the same days again.
      const trained = counts(back(6), t),
        ever = counts('2020-01-01', t),
        what = walker ? 'walk or sport' : 'workouts';
      expect(trainedLine(t), here).toBe(!ever ? `No ${what} logged yet` : !trained ? `No ${what} in the last 7 days` : walker ? `Walk or sport on ${trained} of the last 7 days` : `${trained}${trained <= 4 ? ' of 4' : ''} workouts in the last 7 days`);
      const acts = done.filter((r) => r.kind === 'act').length,
        gyms = workouts('2020-01-01', t);
      expect(sinceLine(t), here).toMatch(gyms && !(walker && acts) ? new RegExp(`^${gyms} workouts? `) : new RegExp(acts === 1 ? '^1 walk or sport ' : `^${acts} walks and sports `));
      expect(checkIn()?.workouts, `${here}, the week in Progress`).toBe(counts(back(7), back(1)));
      const month30 = trained30(t);
      expect([month30.n, month30.weeks.reduce((a, b) => a + b, 0)], `${here}, the 30 days in Progress`).toEqual([counts(back(29), t), counts(back(29), t)]);
    }
  });
  it('are of the exercises there are', () => {
    expect([LIFT.length, BODY.length, HOLD.length].every((n) => n > 0)).toBe(true);
    expect(Object.keys(PROG)).toEqual(['UA', 'LA', 'UB', 'LB']);
  });
});
