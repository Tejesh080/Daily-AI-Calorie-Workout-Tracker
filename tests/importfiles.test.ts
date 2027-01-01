import { describe, expect, it } from 'vitest';
import { exerciseKey } from '../src/exercises';
import { applyImport, dropImport, newIn, readImport, readWhen } from '../src/importcsv';
import { defaultState, migrate, type SetRow } from '../src/state';
import { setText, tookMinutes } from '../src/session';

// Files as the other apps really write them. Found on 22 December 2026: sets to failure, drop sets and holds were
// thrown away, pounds could be read as kilograms, "62,5" as 625, and every workout "took 60 minutes".

const STRONG = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE';
const row = (ex: string, set: string, kg: string, reps: string, o: { sec?: string; km?: string; name?: string; dur?: string; date?: string } = {}) =>
  `${o.date ?? '2026-11-20 18:30:00'},"${o.name ?? 'Push'}",${o.dur ?? '1h 5m'},${ex},${set},${kg},${reps},${o.km ?? 0},${o.sec ?? 0},,,`;
const HEVY = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"';
const strong = (...rows: string[]) => readImport([STRONG, ...rows].join('\n'), 'kg')!;
const words = (sets: SetRow[], timed = false) => sets.map((x) => setText(x, timed));

describe('a Strong file', () => {
  it('keeps sets taken to failure and drop sets; warm-ups, rests and notes are no working sets', () => {
    const s = strong(row('Bench Press (Barbell)', 'W', '20', '10'), row('Bench Press (Barbell)', '1', '60', '8'), row('Bench Press (Barbell)', 'F', '60', '6'), row('Bench Press (Barbell)', 'D', '45', '10'), row('Bench Press (Barbell)', 'Rest Timer', '0', '0', { sec: '90' }), row('Bench Press (Barbell)', 'Note', '', '')).sessions[0];
    expect(words(s.ex.bench)).toEqual(['60 kg × 8', '60 kg × 6', '45 kg × 10']);
    expect(s.plan).toEqual([['bench', 3, '6-10', 90]]); // what was done, not a made-up "8-12"
  });
  it('keeps holds, also in a workout of nothing else', () => {
    const s = strong(row('Plank', '1', '0', '0', { sec: '60', name: 'Core' }), row('Plank', '2', '0', '0', { sec: '45', name: 'Core' })).sessions[0];
    expect(words(s.ex.plank, true)).toEqual(['60 s', '45 s']);
    expect(s.plan).toEqual([['plank', 2, '45-60 s', 90]]);
  });
  it('makes a run or a ride an activity with its minutes', () => {
    const r = strong(row('Running (Treadmill)', '1', '0', '0', { sec: '1830', km: '5', name: 'Morning run' }), row('Bench Press (Barbell)', '1', '60', '8'), row('Cycling', '1', '0', '0', { sec: '900' }));
    const run = r.sessions.find((s) => s.name === 'Morning run')!,
      push = r.sessions.find((s) => s.name === 'Push')!;
    expect([run.day, run.min, run.plan, Object.keys(run.ex)]).toEqual(['other', 31, undefined, []]);
    expect(Object.keys(push.ex)).toEqual(['bench']); // the ride is not a 900 second hold
  });
  it('asks which unit the weights are in when the file does not say, showing the heaviest', () => {
    const file = [STRONG, row('Bench Press (Barbell)', '1', '135', '8'), row('Deadlift (Barbell)', '1', '315', '5')].join('\n');
    expect(readImport(file)!.ask).toEqual({ weight: 315, name: 'Deadlift (Barbell)' });
    expect(readImport(file, 'lb')!.sessions[0].ex.deadlift[0].kg).toBe(142.9);
    expect(readImport(file, 'kg')!.sessions[0].ex.deadlift[0].kg).toBe(315);
    expect(readImport(file, 'kg')!.ask).toBeUndefined();
    // Nothing to ask with no weights in it, or when it says so in the header or in a column of its own.
    expect(readImport([STRONG, row('Push Up', '1', '0', '20')].join('\n'))!.ask).toBeUndefined();
    expect(readImport([STRONG.replace('Weight', 'Weight (kg)'), row('Bench Press (Barbell)', '1', '60', '8')].join('\n'))!.ask).toBeUndefined();
    const own = 'Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes';
    const r = readImport([own, '2026-11-20 18:30:00;Push;Bench Press (Barbell);1;135;lbs;8;;;;0;;', '2026-11-20 18:30:00;Push;Bench Press (Barbell);2;60;kg;8;;;;0;;'].join('\n'))!;
    expect(r.ask).toBeUndefined();
    expect(r.sessions[0].ex.bench.map((x) => x.kg)).toEqual([61.2, 60]);
  });
  it('reads a decimal comma, and keeps quarter kilos', () => {
    const r = readImport([STRONG.replace(/,/g, ';'), '2026-11-20 18:30:00;Push;1h 5m;Bench Press (Barbell);1;62,5;8;0;0;;;', '2026-11-20 18:30:00;Push;1h 5m;Bench Press (Barbell);2;61,250;8;0;0;;;'].join('\n'), 'kg')!;
    expect(r.sessions[0].ex.bench.map((x) => x.kg)).toEqual([62.5, 61.25]);
    expect(strong(row('Bench Press (Barbell)', '1', '61.25', '8')).sessions[0].ex.bench[0].kg).toBe(61.25);
  });
  it('takes the start and the length from the file, and makes neither up', () => {
    const s = strong(row('Bench Press (Barbell)', '1', '60', '8', { dur: '35m' })).sessions[0];
    expect(new Date(s.t0).getHours() * 60 + new Date(s.t0).getMinutes()).toBe(18 * 60 + 30);
    expect(tookMinutes(s)).toBe(35);
    expect(tookMinutes(strong(row('Bench Press (Barbell)', '1', '60', '8', { dur: '1h 5m' })).sessions[0])).toBe(65);
    const none = strong(row('Bench Press (Barbell)', '1', '60', '8', { dur: '' })).sessions[0];
    expect(tookMinutes(none)).toBeNull();
    expect(none.done).toBe(1);
    const secs = readImport(['Workout #;Date;Workout Name;Duration (sec);Exercise Name;Set Order;Weight (kg);Reps;RPE;Distance (meters);Seconds;Notes;Workout Notes', '12;2026-11-20 18:30:00;Push;2700;Bench Press (Barbell);1;60;8;;;;;'].join('\n'))!;
    expect(tookMinutes(secs.sessions[0])).toBe(45);
  });
  it('keeps the ids it always gave, so a file imported before adds nothing now', () => {
    const r = strong(row('Bench Press (Barbell)', '1', '60', '8'));
    expect(r.sessions[0].id).toBe('imp-2026-11-20-push-2026-11-20-18-30-00');
  });
});

describe('a Hevy file', () => {
  const hevy = (...rows: string[]) => readImport([HEVY, ...rows].join('\n'))!;
  it('keeps every working set, holds too, and leaves warm-ups and cool-downs out', () => {
    const at = '"Upper","28 Nov 2026, 07:15","28 Nov 2026, 08:50",""';
    const s = hevy(`${at},"Lat Pulldown (Cable)",,"",0,"warmup",20,12,,,`, `${at},"Lat Pulldown (Cable)",,"",1,"normal",50,10,,,`, `${at},"Lat Pulldown (Cable)",,"",2,"failure",50,7,,,`, `${at},"Lat Pulldown (Cable)",,"",3,"dropset",35,9,,,`, `${at},"Lat Pulldown (Cable)",,"",4,"cooldown",10,20,,,`, `${at},"Plank",,"",0,"normal",,,,60,`).sessions[0];
    expect(words(s.ex.pulldown)).toEqual(['50 kg × 10', '50 kg × 7', '35 kg × 9']);
    expect(words(s.ex.plank, true)).toEqual(['60 s']);
    expect(tookMinutes(s)).toBe(95);
    expect(new Date(s.t0).getHours()).toBe(7);
  });
});

describe('dates', () => {
  const day = (s: string, us = false) => readWhen(s, us)?.date ?? null;
  it('are read as the apps and Excel write them', () => {
    expect(day('2026-11-20 18:30:00')).toBe('2026-11-20');
    expect(day('28 Nov 2026, 07:15')).toBe('2026-11-28');
    expect(day('Nov 5, 2026, 7:15 PM')).toBe('2026-11-05');
    expect(new Date(readWhen('Nov 5, 2026, 7:15 PM')!.at!).getHours()).toBe(19);
    expect(new Date(readWhen('5 Nov 2026, 12:05 am')!.at!).getHours()).toBe(0);
    expect(day('5/11/2026 18:30')).toBe('2026-11-05');
    expect(day('5/11/2026 18:30', true)).toBe('2026-05-11');
    expect(day('20.11.26')).toBe('2026-11-20');
  });
  it('that cannot be are left out', () => {
    for (const s of ['', 'yesterday', '2026-13-45', '31/02/2026', '0000-00-00', '12:30']) expect(day(s), s).toBeNull();
  });
  it('like 5/11 are day first, unless the file has one that can only be month first', () => {
    const r = (d: string[]) => strong(...d.map((x) => row('Bench Press (Barbell)', '1', '60', '8', { date: x }))).sessions.map((s) => s.date);
    expect(r(['5/11/2026 18:30', '6/11/2026 18:30'])).toEqual(['2026-11-05', '2026-11-06']);
    expect(r(['11/5/2026 18:30', '11/20/2026 18:30'])).toEqual(['2026-11-05', '2026-11-20']);
  });
});

describe('exercise names from other apps', () => {
  it('become the exercise they are, and never one that is done with something else', () => {
    const k = (n: string) => exerciseKey(n);
    expect(k('Incline Bench Press (Barbell)')).toBe('u:Incline barbell press'); // the name the search has for it
    expect(k('Incline Bench Press (Dumbbell)')).toBe('incline');
    expect(['Hammer Curl (Dumbbell)', 'Face Pull (Cable)', 'Seated Row (Cable)', 'Seated Cable Row - V Grip (Cable)', 'Push Up', 'Squat (Bodyweight)', 'Bench Dip', 'Leg Press', 'Seated Overhead Press (Dumbbell)', 'Triceps Pushdown', 'Glute Bridge', 'Pull Up (Band)'].map(k)).toEqual(['hammer', 'facepull', 'cablerow', 'cablerow', 'pushup', 'bwsquat', 'chairdip', 'legpress', 'ohp', 'pushdown', 'bridge', 'pullup']);
    expect(k('Pull Up (Assisted)')).toBe('u:Assisted pull-up machine'); // its weight is taken off, not added
    expect(k('Bench Press (Dumbbell)')).toBe('dbbench');
    expect(k('Bench Press (Smith Machine)')).toBe('u:Smith machine bench press');
  });
});

describe('a MyFitnessPal file', () => {
  it('leaves what it does not say as not known, never as none', () => {
    const r = readImport('Date,Meal,Calories,Fat (g),Saturated Fat,Cholesterol,Sodium (mg),Carbohydrates (g),Fiber,Sugar,Protein (g),Note\n2026-11-20,Lunch,"1,240",12,,,300,55,,10,20,')!;
    const v = r.entries[0].e.v;
    expect(v[0]).toBe(1240);
    expect([v[4], v[6]]).toEqual([null, null]); // saturated fat, fibre
    expect(r.entries[0].date).toBe('2026-11-20');
  });
});

describe('undoing an import', () => {
  it('takes away what it added and nothing else', () => {
    const s = defaultState();
    applyImport(s, strong(row('Bench Press (Barbell)', '1', '60', '8')));
    s.days['2026-11-20'] = { e: [{ id: 'mine', slot: 'b', name: 'Idli', fid: null, g: null, v: [100], t: 1 }] };
    const before = structuredClone(s);
    const two = strong(row('Bench Press (Barbell)', '1', '60', '8'), row('Squat (Barbell)', '1', '80', '5', { name: 'Legs' }));
    const mfp = readImport('Date,Meal,Calories\n2026-11-20,Lunch,500\n2026-11-21,Lunch,600')!;
    for (const r of [two, mfp]) {
      const fresh = newIn(s, r);
      expect(applyImport(s, r).added).toBe(fresh.sessions.length + fresh.entries.length);
      dropImport(s, fresh);
    }
    expect(s).toEqual(before);
  });
  it('leaves a food logged since on a day the import made', () => {
    const s = defaultState();
    const r = readImport('Date,Meal,Calories\n2026-11-21,Lunch,600')!;
    const fresh = newIn(s, r);
    applyImport(s, r);
    s.days['2026-11-21'].w = 500;
    dropImport(s, fresh);
    expect(s.days['2026-11-21']).toEqual({ e: [], w: 500 });
  });
});

it('an imported file is still there, unchanged, after the app starts again', () => {
  const s = defaultState();
  applyImport(s, strong(row('Plank', '1', '0', '0', { sec: '60', name: 'Core', dur: '' }), row('Running', '1', '0', '0', { sec: '1800', km: '5', name: 'Run' })));
  expect(migrate(JSON.parse(JSON.stringify(s))).lifts).toEqual(JSON.parse(JSON.stringify(s.lifts)));
});
