import { describe, expect, it } from 'vitest';
import { defaultState, migrate } from '../src/state';
import { applyImport, parseCsv, readImport } from '../src/importcsv';
import { brokenNumbers } from '../src/datacheck';

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight (kg),Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-11-20 18:30:00,"Push day",1h 5m,Bench Press (Barbell),1,60,8,0,0,,,
2026-11-20 18:30:00,"Push day",1h 5m,Bench Press (Barbell),2,62.5,6,0,0,,,8
2026-11-20 18:30:00,"Push day",1h 5m,"Cable Fly, Low",1,15,12,0,0,,,
2026-11-20 18:30:00,"Push day",1h 5m,Bench Press (Barbell),Rest Timer,0,0,0,90,,,
2026-11-22 09:00:00,"Legs",50m,Squat (Barbell),1,80,5,0,0,,,`;

const STRONG_LB = `Date;Workout Name;Duration;Exercise Name;Set Order;Weight (lbs);Reps;Distance;Seconds;Notes;Workout Notes;RPE
2026-11-20 18:30:00;Push;1h;Bench Press (Barbell);1;135;8;0;0;;;`;

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Upper","28 Nov 2026, 07:15","28 Nov 2026, 08:20","","Lat Pulldown (Cable)",,"",0,"warmup",20,12,,,
"Upper","28 Nov 2026, 07:15","28 Nov 2026, 08:20","","Lat Pulldown (Cable)",,"",1,"normal",50,10,,,
"Upper","28 Nov 2026, 07:15","28 Nov 2026, 08:20","","Lat Pulldown (Cable)",,"",2,"normal",50,9,,,`;

const MFP = `Date,Meal,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Monounsaturated Fat,Trans Fat,Cholesterol,Sodium (mg),Potassium,Carbohydrates (g),Fiber,Sugar,Protein (g),Note
2026-11-20,Breakfast,420,12,3,0,0,0,0,300,0,55,6,10,20,
2026-11-20,Snacks,150.5,5,1,0,0,0,0,80,0,20,2,8,4,`;

describe('reading CSV', () => {
  it('handles quotes, commas inside quotes and semicolons', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi"""\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('importing from other apps', () => {
  it('reads a Strong export into finished workouts, skipping rest timer rows', () => {
    const r = readImport(STRONG)!;
    expect(r.kind).toBe('Strong');
    expect(r.sessions.length).toBe(2);
    const push = r.sessions.find((s) => s.name === 'Push day')!;
    expect(push.date).toBe('2026-11-20');
    expect(push.ex.bench).toEqual([{ kg: 60, r: 8, ok: 1 }, { kg: 62.5, r: 6, ok: 1 }]);
    expect(push.ex['u:Cable Fly, Low']).toEqual([{ kg: 15, r: 12, ok: 1 }]);
    expect(push.done).toBe(1);
    expect(push.plan!.map((x) => x[0])).toEqual(['bench', 'u:Cable Fly, Low']);
  });
  it('turns pounds into kilograms', () => {
    expect(readImport(STRONG_LB)!.sessions[0].ex.bench[0].kg).toBe(61.2);
  });
  it('reads a Hevy export and leaves warm-up sets out', () => {
    const r = readImport(HEVY)!;
    expect(r.kind).toBe('Hevy');
    expect(r.sessions[0].date).toBe('2026-11-28');
    expect(r.sessions[0].ex.pulldown).toEqual([{ kg: 50, r: 10, ok: 1 }, { kg: 50, r: 9, ok: 1 }]);
  });
  it('reads a MyFitnessPal nutrition export into one entry per meal', () => {
    const r = readImport(MFP)!;
    expect(r.kind).toBe('MyFitnessPal');
    expect(r.entries.length).toBe(2);
    const b = r.entries[0];
    expect(b.date).toBe('2026-11-20');
    expect(b.e.slot).toBe('b');
    expect(b.e.name).toBe('Breakfast from MyFitnessPal');
    expect(b.e.v.slice(0, 4)).toEqual([420, 20, 55, 12]);
    expect(r.entries[1].e.slot).toBe('s');
  });
  it('leaves out protein, carbs and fat that cannot be, and keeps the calories', () => {
    const [head, ...rows] = MFP.split('\n');
    const r = readImport([head, rows[0].replace(',10,20,', ',10,20000,'), ...rows.slice(1)].join('\n'))!;
    expect(r.entries[0].e.v.slice(0, 4)).toEqual([420, null, null, null]);
    expect(r.entries[1].e.v[1]).not.toBeNull();
  });
  it('says nothing for a file it does not know', () => {
    expect(readImport('foo,bar\n1,2')).toBeNull();
  });
  it('adds an import once, so importing the same file again changes nothing', () => {
    const s = defaultState();
    const r = readImport(STRONG)!;
    expect(applyImport(s, r)).toEqual({ added: 2, skipped: 0 });
    expect(applyImport(s, readImport(STRONG)!)).toEqual({ added: 0, skipped: 2 });
    expect(brokenNumbers(s)).toEqual([]);
    const m = readImport(MFP)!;
    expect(applyImport(s, m)).toEqual({ added: 2, skipped: 0 });
    expect(brokenNumbers(s)).toEqual([]);
    expect(applyImport(s, m)).toEqual({ added: 0, skipped: 2 });
    expect(s.days['2026-11-20'].e.length).toBe(2);
  });
});

describe('a workout with a long name', () => {
  const LONG = STRONG.replaceAll('"Push day"', '"Push day: chest, shoulders and triceps"');
  it('gets an id the account can take, the same one each time', () => {
    const [push] = readImport(LONG)!.sessions;
    expect(push.id.length).toBeLessThanOrEqual(64);
    expect(readImport(LONG)!.sessions[0].id).toBe(push.id);
    const other = readImport(LONG.replaceAll('triceps', 'tricepses'))!.sessions[0];
    expect(other.id).not.toBe(push.id);
  });
  it('imported before ids were kept short is still found, so importing it again adds nothing', () => {
    const r = readImport(LONG)!;
    const old = 'imp-2026-11-20-push-day-chest-shoulders-and-triceps-2026-11-20-18-30-00';
    expect(old.length).toBeGreaterThan(64);
    const raw = JSON.parse(JSON.stringify({ ...defaultState(), lifts: { [old]: { ...r.sessions[0], id: old } } }));
    const s = migrate(raw);
    expect(Object.keys(s.lifts)).toEqual([r.sessions[0].id]);
    expect(s.lifts[r.sessions[0].id].id).toBe(r.sessions[0].id);
    expect(applyImport(s, r)).toEqual({ added: 1, skipped: 1 }); // only the legs workout is new
  });
});
