import { beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, type Session } from '../src/state';
import { deleteSession, finishSession, logActivity, nextDay, reopenSession, sessionName, sessions } from '../src/logic';

const gym = (id: string, day: string, date: string, t0: number): Session => ({ id, day, date, ex: { bench: [{ kg: 60, r: 8, ok: 1 }] }, t0, t1: t0 + 3600000, done: 1 });

beforeEach(() => setState(defaultState()));

describe('logging another activity', () => {
  it('saves a walk as a finished session with its name and minutes', () => {
    const a = logActivity('2026-11-26', 'Walk', 45, 1000);
    expect(a).toMatchObject({ day: 'other', name: 'Walk', min: 45, date: '2026-11-26', done: 1 });
    expect(S.lifts[a!.id]).toBe(a);
    expect(sessions().filter((s) => s.done)).toHaveLength(1); // so it counts for the week like any session
  });

  it('refuses an empty name, silly minutes and unsafe characters', () => {
    expect(logActivity('2026-11-26', '   ', 30)).toBeNull();
    expect(logActivity('2026-11-26', 'Run', 0)).toBeNull();
    expect(logActivity('2026-11-26', 'Run', 601)).toBeNull();
    expect(logActivity('2026-11-26', '<b>Cricket</b>', 90)!.name).toBe('BCricket/b');
    expect(Object.keys(S.lifts)).toHaveLength(1);
  });

  it('keeps two activities on the same day apart', () => {
    const a = logActivity('2026-11-26', 'Walk', 30, 1);
    const b = logActivity('2026-11-26', 'Badminton', 60, 2);
    expect(a!.id).not.toBe(b!.id);
    expect(Object.keys(S.lifts)).toHaveLength(2);
  });

  it('does not move the gym rotation on', () => {
    S.lifts.g = gym('g', 'UA', '2026-11-24', 1);
    expect(nextDay()).toBe('LA');
    logActivity('2026-11-26', 'Cricket', 120, 9e12);
    expect(nextDay()).toBe('LA');
  });

  it('names a gym session from the programme and an activity by what was typed', () => {
    expect(sessionName(gym('g', 'UB', '2026-11-24', 1))).toBe('Chest and back, lighter');
    expect(sessionName(logActivity('2026-11-26', 'Yoga', 40)!)).toBe('Yoga');
  });
});

describe('fixing or deleting a past workout', () => {
  it('deletes a workout', () => {
    S.lifts.g = gym('g', 'UA', '2026-11-24', 1);
    expect(deleteSession('g')).toBe(true);
    expect(S.lifts.g).toBeUndefined();
    expect(deleteSession('nope')).toBe(false);
  });

  it('opens a finished gym workout again, and saving it keeps when it really ended', () => {
    S.lifts.g = gym('g', 'UA', '2026-11-24', 1000);
    expect(reopenSession('g')).toBe(true);
    expect(S.active).toBe('g');
    expect(S.lifts.g.done).toBe(1); // finished all along, so Progress and the account keep it
    finishSession(S.lifts.g, 9e12);
    expect(S.lifts.g.done).toBe(1);
    expect(S.lifts.g.t1).toBe(1000 + 3600000);
    expect(S.active).toBeNull();
  });

  it('stamps the end time when a workout is finished for the first time', () => {
    const s: Session = { id: 'n', day: 'LA', date: '2026-11-26', ex: {}, t0: 5, done: 0 };
    S.lifts.n = s;
    S.active = 'n';
    finishSession(s, 777);
    expect(s.t1).toBe(777);
  });

  it('will not open one while another workout is in progress, and never opens an activity', () => {
    S.lifts.g = gym('g', 'UA', '2026-11-24', 1);
    S.lifts.h = { id: 'h', day: 'LA', date: '2026-11-26', ex: {}, t0: 5, done: 0 };
    S.active = 'h';
    expect(reopenSession('g')).toBe(false);
    S.active = null;
    const a = logActivity('2026-11-26', 'Walk', 30)!;
    expect(reopenSession(a.id)).toBe(false);
  });
});

describe('days trained in the last seven', () => {
  it('counts a day once however many sessions it has, the same for Today and Train', async () => {
    const { trainedDates } = await import('../src/logic');
    S.lifts.a = gym('a', 'UA', '2026-11-26', 1000);
    S.lifts.b = gym('b', 'LA', '2026-11-26', 1500);
    logActivity('2026-11-26', 'Walk', 45, 2000);
    expect([...trainedDates('2026-11-26')]).toEqual(['2026-11-26']);
    logActivity('2026-11-24', 'Home workout', 30, 3000);
    expect([...trainedDates('2026-11-26')].sort()).toEqual(['2026-11-24', '2026-11-26']);
  });
  // It said "3 of 4 workouts" at the top of Train, "1 of 4" in the week below it and "5 of 4" in Progress, about the same days (29 December 2026).
  it('counts a walk or a sport as no workout, and all of it for someone who walks', async () => {
    const { isTraining, isWorkout, trainedDates, trainedLine } = await import('../src/logic');
    S.lifts.a = gym('a', 'UA', '2026-11-26', 1000);
    for (const [i, name] of ['Walk', 'Badminton', 'Run', 'Yoga', 'Football training'].entries()) logActivity(`2026-11-2${i + 1}`, name, 30, 3000 + i);
    expect(trainedLine('2026-11-26')).toBe('1 of 4 workouts in the last 7 days');
    S.prefs.move = 'walk';
    expect(trainedDates('2026-11-26').size).toBe(6);
    expect(trainedLine('2026-11-26')).toBe('Walk or sport on 6 of the last 7 days');
    S.prefs.move = 'home';
    // In minutes, and a workout by its name, whoever wrote it down.
    for (const name of ['Home workout', 'Strength workout', 'Workout', 'HIIT', 'Morning gym', 'Interval training', 'Boot camp', 'Weights']) expect(isWorkout({ ...gym('x', 'other', '2026-11-26', 1), ex: {}, name }), name).toBe(true);
    for (const name of ['Walk', 'Cricket', 'Surya namaskar', 'Cross trainer', 'Football training', undefined]) expect(isWorkout({ ...gym('x', 'other', '2026-11-26', 1), ex: {}, name }), String(name)).toBe(false);
    expect(isTraining({ ...gym('x', 'UA', '2026-11-26', 1), done: 0 })).toBe(false);
  });
  it('leaves out the day before those and a workout still in progress', async () => {
    const { trainedDates } = await import('../src/logic');
    S.lifts.old = gym('old', 'UA', '2026-11-19', 1000);
    S.lifts.open = { ...gym('open', 'LA', '2026-11-25', 2000), done: 0, t1: undefined };
    expect(trainedDates('2026-11-26').size).toBe(0);
  });
});

describe('fixing a logged activity', () => {
  it('changes its name, minutes and day', async () => {
    const { updateActivity } = await import('../src/logic');
    const a = logActivity('2026-11-25', 'Walk', 45, 1000)!;
    expect(updateActivity(a.id, 'Brisk walk', 50, '2026-11-26')).toBe(true);
    expect(S.lifts[a.id]).toMatchObject({ name: 'Brisk walk', min: 50, date: '2026-11-26', day: 'other', done: 1 });
  });
  it('changes nothing for an empty name, silly minutes, a gym workout or something that is gone', async () => {
    const { updateActivity } = await import('../src/logic');
    const a = logActivity('2026-11-25', 'Walk', 45, 1000)!;
    expect(updateActivity(a.id, '  ', 50, '2026-11-25')).toBe(false);
    expect(updateActivity(a.id, 'Walk', 0, '2026-11-25')).toBe(false);
    expect(updateActivity(a.id, 'Walk', 601, '2026-11-25')).toBe(false);
    expect(S.lifts[a.id]).toMatchObject({ name: 'Walk', min: 45, date: '2026-11-25' });
    S.lifts.g = gym('g', 'ua', '2026-11-24', 5);
    expect(updateActivity('g', 'Walk', 30, '2026-11-24')).toBe(false);
    expect(S.lifts.g.name).toBeUndefined();
    expect(updateActivity('nope', 'Walk', 30, '2026-11-24')).toBe(false);
  });
});
