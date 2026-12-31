import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { cleanProgramme, defaultState, migrate, type Session } from '../src/state';
import { ORDER, PROG, defaultProgramme, sameAsDefault, type Programme } from '../src/data/workouts';
import {
  keepSessionPlan,
  nextDay,
  progAddExercise,
  progAddSession,
  progMoveExercise,
  progMoveSession,
  progRemoveExercise,
  progRemoveSession,
  progRename,
  progSetPrescription,
  progSuperset,
  progSwapExercise,
  programme,
  reopenSession,
  resetProgramme,
  sessionName,
} from '../src/logic';
import { customKey, pairedNext, pairedPrev, planOf, swapExercise } from '../src/session';
import { applyRecord, toRecords } from '../src/sync/records';

beforeEach(() => setState(defaultState()));

/** A finished workout as startSession() makes one now: it carries its own name and exercise list. */
const stamped = (id: string, day = 'UA'): Session => ({
  id,
  day,
  date: '2026-11-20',
  ex: {},
  name: PROG[day]?.n ?? 'Session',
  plan: (PROG[day]?.x ?? []).map((x) => [...x]),
  t0: 0,
  t1: 1,
  done: 1,
});

describe('the person’s own programme', () => {
  it('starts as a copy of the built-in programme and editing the copy leaves PROG alone', () => {
    const p = programme();
    expect(p.order).toEqual(ORDER);
    expect(p.s.UA.n).toBe('Upper body A');
    expect(p.s.UA.x).toEqual(PROG.UA.x);
    expect(progRename('UA', 'Push day')).toBe(true);
    expect(programme().s.UA.n).toBe('Push day');
    expect(PROG.UA.n).toBe('Upper body A');
    progRemoveExercise('UA', 'curl');
    expect(PROG.UA.x.map((x) => x[0])).toContain('curl');
  });

  it('knows when it is still the default programme', () => {
    expect(sameAsDefault(S.prog)).toBe(true);
    programme();
    expect(sameAsDefault(S.prog)).toBe(true); // a materialised copy is still the default
    progRename('UA', 'Push');
    expect(sameAsDefault(programme())).toBe(false);
    resetProgramme();
    expect(sameAsDefault(S.prog)).toBe(true);
    expect(programme().s.UA.n).toBe('Upper body A');
  });
});

describe('editing a session', () => {
  it('renames it only with a usable name', () => {
    expect(progRename('UA', '  push   day ')).toBe(true);
    expect(programme().s.UA.n).toBe('Push day');
    expect(progRename('UA', '   ')).toBe(false);
    expect(progRename('UA', '<>?')).toBe(false); // nothing usable left after cleaning
    expect(progRename('nope', 'X')).toBe(false);
    expect(programme().s.UA.n).toBe('Push day');
  });

  it('swaps, adds and removes exercises, keeping sets, reps and rest', () => {
    expect(progSwapExercise('UA', 'bench', 'incline')).toBe(true);
    expect(programme().s.UA.x[0]).toEqual(['incline', 4, '5-8', 150]);
    expect(progSwapExercise('UA', 'incline', 'row')).toBe(false); // already in the session
    expect(progSwapExercise('UA', 'squat', 'legpress')).toBe(false); // not in the session
    expect(progAddExercise('UA', 'facepull')).toBe(true);
    expect(programme().s.UA.x.at(-1)).toEqual(['facepull', 3, '8-12', 90]);
    expect(progAddExercise('UA', 'facepull')).toBe(false);
    expect(progRemoveExercise('UA', 'facepull')).toBe(true);
    expect(programme().s.UA.x.some((x) => x[0] === 'facepull')).toBe(false);
  });

  it('never removes the last exercise of a session', () => {
    for (const k of ['row', 'ohp', 'pulldown', 'lateral', 'pushdown', 'curl']) expect(progRemoveExercise('UA', k)).toBe(true);
    expect(programme().s.UA.x.map((x) => x[0])).toEqual(['bench']);
    expect(progRemoveExercise('UA', 'bench')).toBe(false);
  });

  it('moves an exercise up and down, no further at the ends', () => {
    expect(progMoveExercise('UA', 'row', -1)).toBe(true);
    expect(programme().s.UA.x.slice(0, 2).map((x) => x[0])).toEqual(['row', 'bench']);
    expect(progMoveExercise('UA', 'row', -1)).toBe(false); // already first
    expect(progMoveExercise('UA', 'row', 1)).toBe(true);
    expect(progMoveExercise('UA', 'nope', 1)).toBe(false);
    const last = programme().s.UA.x.at(-1)![0];
    expect(progMoveExercise('UA', last, 1)).toBe(false); // already last
  });

  it('changes sets, reps and rest within limits', () => {
    expect(progSetPrescription('UA', 'bench', 5, '3-5', 200)).toBe(true);
    expect(programme().s.UA.x[0]).toEqual(['bench', 5, '3-5', 200]);
    expect(progSetPrescription('UA', 'bench', 0, '3-5', 200)).toBe(false);
    expect(progSetPrescription('UA', 'bench', 21, '3-5', 200)).toBe(false);
    expect(progSetPrescription('UA', 'bench', 4, '', 90)).toBe(false);
    expect(progSetPrescription('UA', 'bench', 4, '8-12', 601)).toBe(false);
    expect(progSetPrescription('UA', 'bench', 4, '8-12', -1)).toBe(false);
    expect(programme().s.UA.x[0]).toEqual(['bench', 5, '3-5', 200]);
  });

  it('takes an exercise of your own by name', () => {
    const k = customKey('cable fly')!;
    expect(progAddExercise('UA', k)).toBe(true);
    expect(programme().s.UA.x.at(-1)![0]).toBe('u:Cable fly');
  });
});

describe('editing the rotation', () => {
  it('adds a session at the end and removes one, but keeps the last', () => {
    const k = progAddSession();
    expect(programme().order.at(-1)).toBe(k);
    expect(programme().s[k]).toEqual({ n: 'Workout 5', t: 'Your own workout', x: [] });
    const named = progAddSession('  full body  ');
    expect(programme().s[named].n).toBe('Full body');
    expect(progRemoveSession(k)).toBe(true);
    expect(programme().order).not.toContain(k);
    expect(programme().s[k]).toBeUndefined();
    expect(progRemoveSession(named)).toBe(true);
    while (programme().order.length > 1) expect(progRemoveSession(programme().order.at(-1)!)).toBe(true);
    expect(progRemoveSession(programme().order[0])).toBe(false);
    expect(programme().order).toHaveLength(1);
  });

  it('does not remove a session with a workout in progress', () => {
    S.lifts.w = { id: 'w', day: 'UA', date: '2026-11-27', ex: {}, t0: 0, done: 0 };
    S.active = 'w';
    expect(progRemoveSession('UA')).toBe(false);
    expect(programme().s.UA).toBeDefined();
  });

  it('moves sessions earlier and later in the rotation, no further at the ends', () => {
    expect(progMoveSession('LB', -1)).toBe(true);
    expect(programme().order).toEqual(['UA', 'LA', 'LB', 'UB']);
    expect(progMoveSession('LB', 1)).toBe(true);
    expect(programme().order).toEqual(ORDER);
    expect(progMoveSession('UA', -1)).toBe(false);
    expect(progMoveSession('LB', 1)).toBe(false);
    expect(progMoveSession('nope', 1)).toBe(false);
  });

  // "Move earlier" on the next workout put it before the one just done, and so at the back of the order (27 December 2026).
  it('keep what is next when it trades places with the one done last', () => {
    S.lifts.a = stamped('a', 'UA');
    progMoveSession('LA', -1);
    expect([programme().order, nextDay()]).toEqual([['LA', 'UA', 'UB', 'LB'], 'LA']);
    // It holds in a saved plan, a backup and on the other phone.
    expect(cleanProgramme(JSON.parse(JSON.stringify(S.prog)))).toEqual(S.prog);
    expect(migrate(JSON.parse(JSON.stringify(S))).prog).toEqual(S.prog);
    // One without it, or with one that cannot be, loads without.
    const { next: _, ...older } = S.prog!;
    expect(migrate({ ...defaultState(), prog: older }).prog).toEqual(older);
    for (const next of [null, 'LA', { k: 'gone', after: 'a' }, { k: 'LA' }]) expect(cleanProgramme({ ...older, next })).toEqual(older);
    progMoveSession('LA', 1);
    expect([programme().order, nextDay(), S.prog?.next]).toEqual([ORDER, 'LA', undefined]);
    progMoveSession('UA', 1); // the same places, moved the other way
    expect(nextDay()).toBe('LA');
    // Once it is done, the order of the person goes on.
    S.lifts.b = { ...stamped('b', 'LA'), t0: Date.now() + 1000, date: '2027-01-01' };
    expect(nextDay()).toBe('UA');
  });
  it('let another workout go before the next one when it is moved there', () => {
    S.lifts.a = stamped('a', 'UA');
    progMoveSession('UB', -1);
    expect(nextDay()).toBe('UB');
    delete S.lifts.a;
    S.prog = undefined;
    progMoveSession('LA', -1); // nothing done yet: the first of the order is the first
    expect(nextDay()).toBe('LA');
  });

  it('rotates to the next session of the person’s own programme', () => {
    const k = progAddSession('Fifth');
    S.lifts.a = stamped('a', 'LB');
    expect(nextDay()).toBe(k); // after Lower body B comes the new last session
    delete S.lifts.a;
    expect(nextDay()).toBe('UA'); // nothing done: the rotation starts at the first session
    S.lifts.b = stamped('b', 'UA');
    expect(nextDay()).toBe('LA');
  });
});

describe('past workouts never change', () => {
  it('a finished workout keeps its own name and exercises after the session is renamed, edited or removed', () => {
    const s = stamped('w1');
    S.lifts.w1 = s;
    progRename('UA', 'Push day');
    progRemoveExercise('UA', 'curl');
    progSwapExercise('UA', 'bench', 'incline');
    expect(sessionName(s)).toBe('Chest and back, heavier');
    expect(planOf(s).map((x) => x[0])).toEqual(PROG.UA.x.map((x) => x[0]));
    expect(progRemoveSession('UA')).toBe(true);
    expect(sessionName(s)).toBe('Chest and back, heavier');
    expect(planOf(s)).toHaveLength(PROG.UA.x.length);
  });

  it('a past workout can still be opened to fix after its session left the programme', () => {
    S.lifts.w1 = stamped('w1');
    progRemoveSession('UA');
    expect(reopenSession('w1')).toBe(true);
    expect(S.active).toBe('w1');
  });

  it('an activity keeps the name that was typed for it', () => {
    const s = stamped('w2');
    s.day = 'other';
    s.name = 'Walk';
    s.plan = undefined;
    delete s.t1;
    s.min = 45;
    expect(sessionName(s)).toBe('Walk');
    expect(reopenSession('w2')).toBe(false);
  });
});

describe('keeping a change for next time', () => {
  it('writes the changed workout into the programme', () => {
    const s: Session = { id: 'w', day: 'UA', date: '2026-11-27', ex: {}, t0: 0, done: 0 };
    S.lifts.w = s;
    S.active = 'w';
    expect(swapExercise(s, 'bench', 'incline')).toBe(true);
    expect(programme().s.UA.x[0][0]).toBe('bench'); // not yet kept
    expect(keepSessionPlan(s)).toBe(true);
    expect(programme().s.UA.x[0]).toEqual(['incline', 4, '5-8', 150]);
    // the programme gets its own copy: changing the workout again does not touch it
    swapExercise(s, 'incline', 'bench');
    expect(programme().s.UA.x[0][0]).toBe('incline');
  });

  it('cannot keep a change for a session that was removed from the programme', () => {
    const s: Session = { id: 'w', day: 'UA', date: '2026-11-27', ex: {}, plan: PROG.UA.x.map((x) => [...x]), t0: 0, done: 0 };
    progRemoveSession('UA');
    expect(keepSessionPlan(s)).toBe(false);
  });
});

describe('old saves', () => {
  it('load without a programme and get the default one', () => {
    const old = JSON.parse(JSON.stringify(defaultState()));
    delete old.prog;
    const s = migrate(old);
    expect(s.prog).toBeUndefined();
    setState(s);
    expect(programme().order).toEqual(ORDER);
    expect(programme().s.UA.x).toEqual(PROG.UA.x);
  });

  it('keep an edited programme', () => {
    const prog = defaultProgramme();
    prog.s.UA.n = 'Push';
    prog.s.UA.x[0] = ['incline', 4, '5-8', 150];
    const s = migrate({ ...defaultState(), prog });
    expect(s.prog!.s.UA.n).toBe('Push');
    expect(s.prog!.s.UA.x[0][0]).toBe('incline');
  });

  it('drop a programme a restored backup broke', () => {
    expect(migrate({ ...defaultState(), prog: 'x' }).prog).toBeUndefined();
    expect(migrate({ ...defaultState(), prog: { order: ['UA'], s: {} } }).prog).toBeUndefined();
    expect(migrate({ ...defaultState(), prog: { order: 'UA', s: PROG } }).prog).toBeUndefined();
    // rows that are not [key, sets, reps, rest] are fixed or dropped, unknown sessions leave the order
    const junk = { order: ['UA', 'gone'], s: { UA: { n: 'Upper A', t: 'Strength', x: [['bench', 4, '5-8', 150], ['row'], null, ['ohp', 0, '8-12', 9999]] } } };
    const s = migrate({ ...defaultState(), prog: junk });
    expect(s.prog!.order).toEqual(['UA']);
    expect(s.prog!.s.UA.x).toEqual([
      ['bench', 4, '5-8', 150],
      ['row', 3, '8-12', 90],
      ['ohp', 1, '8-12', 600],
    ]);
  });
});

describe('the programme in sync', () => {
  it('is a profile record once it is edited, and not before', () => {
    expect(toRecords(defaultState()).has('profile/programme')).toBe(false);
    setState(defaultState());
    programme(); // merely materialising the default does not sync it
    expect(toRecords(S).has('profile/programme')).toBe(false);
    progRename('UA', 'Push');
    const rec = toRecords(S).get('profile/programme');
    expect(rec).toBeDefined();
    const value = rec!.data.value as Programme;
    expect(value.s.UA.n).toBe('Push');
  });

  it('applies to another phone, and a deleted record goes back to the default', () => {
    setState(defaultState());
    progRename('UA', 'Push');
    const value = toRecords(S).get('profile/programme')!.data.value;
    const other = defaultState();
    applyRecord(other, 'profile', 'programme', { value });
    expect(other.prog!.s.UA.n).toBe('Push');
    applyRecord(other, 'profile', 'programme', null);
    expect(other.prog).toBeUndefined();
    applyRecord(other, 'profile', 'programme', { value: { order: 'x' } });
    expect(other.prog).toBeUndefined(); // a broken record is ignored
  });
});

describe('the Train screen', () => {
  it('shows every workout of the plan with a way to change it, Add a workout with the plans, and no Reset', async () => {
    const { plansSheet, sessSheet, vTrain } = await import('../src/views/train');
    setState(defaultState());
    let html = vTrain();
    // Every workout of the plan is one tap away, and its exercises, Start and Edit are in there.
    const keys = [...html.matchAll(/<button class="wmine" data-act="wkopen" data-k="(\w+)"/g)].map((m) => m[1]);
    expect(keys).toEqual(['UA', 'LA', 'UB', 'LB']);
    for (const k of keys) {
      const sheet = sessSheet(k);
      expect(sheet.foot).toContain(`data-act="start" data-k="${k}"`);
      expect(sheet.side).toContain(`data-act="progedit" data-k="${k}"`);
    }
    expect(plansSheet().body).toContain('data-act="progadd"');
    expect(html).not.toContain('data-act="progreset"');
    progRename('UA', 'Push day');
    html = vTrain();
    expect(html).toContain('Push day');
    expect(html).not.toContain('data-act="progreset"');
  });

  it('escapes a session name from a restored backup everywhere it is drawn', async () => {
    const { vTrain } = await import('../src/views/train');
    setState(defaultState());
    S.prog = defaultProgramme(); // as a restored backup would bring it
    S.prog.s.UA.n = 'Push" onclick="alert(1)';
    const html = vTrain();
    expect(html).not.toContain('onclick="alert');
    expect(html).toContain('Push&quot;');
  });

  it('does not offer to start a session with no exercises', async () => {
    const { vTrain } = await import('../src/views/train');
    setState(defaultState());
    progRemoveSession('UA');
    progRemoveSession('LA');
    progRemoveSession('UB');
    const k = progAddSession('Empty');
    progRemoveSession('LB');
    expect(programme().order).toEqual([k]);
    const html = vTrain();
    expect(html).not.toContain('data-act="start"');
    expect(html).toContain('Add exercises');
  });

  it('edits one session in a sheet: name, each exercise, and its place in the rotation', async () => {
    const { progSheet } = await import('../src/views/train');
    const { ACT } = await import('../src/app');
    const open = (k: string) => {
      vi.stubGlobal('document', { querySelector: () => null, addEventListener: () => {} }); // no box is wrong, and nothing is drawn
      try {
        ACT.pexopen(k, {} as never, {} as never);
      } catch {
        /* there is no page to draw it on here */
      }
      vi.unstubAllGlobals();
    };
    setState(defaultState());
    // Closed, each exercise is one line that says what it asks for: no box, no button but the line itself.
    const shut = progSheet('UA').body;
    expect((shut.match(/data-act="pexopen"/g) ?? []).length).toBe(7);
    expect(shut).not.toContain('data-prog=');
    expect(shut).not.toContain('data-act="xmove"');
    expect(shut.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ')).toContain('Barbell bench press, exercise 1 of 74 sets of 5–8, rest 2.5 min');
    open('bench');
    const sheet = progSheet('UA');
    expect(sheet.title).toBe('Chest and back, heavier');
    expect(sheet.sub).toContain('Workout 1 of 4');
    expect(sheet.body).toMatch(/data-form="prename"[^]*value="Chest and back, heavier"/);
    // opened, an exercise has its own sets, reps and rest inputs, and up, down and change buttons
    expect((sheet.body.match(/data-prog="bench\|sets"/g) ?? []).length).toBe(1);
    expect(sheet.body).toContain('data-prog="bench|reps"');
    expect(sheet.body).toContain('data-prog="bench|rest"');
    expect(sheet.body).toContain('data-act="pexchg" data-k="bench"');
    expect((sheet.body.match(/data-act="xmove"/g) ?? []).length).toBe(2);
    expect((sheet.body.match(/data-prog=/g) ?? []).length).toBe(3);
    expect(sheet.body).toContain('data-act="pexopen" data-k="bench" aria-expanded="true"');
    // one at a time, and a second tap closes it
    open('row');
    expect(progSheet('UA').body).not.toContain('data-prog="bench|sets"');
    expect(progSheet('UA').body).toContain('data-prog="row|sets"');
    open('row');
    expect(progSheet('UA').body).not.toContain('data-prog=');
    expect(sheet.body).toContain('data-act="pexadd"');
    expect(sheet.body).toContain('data-act="smove" data-k="-1"');
    expect(sheet.body).toContain('data-act="progsdel"');
    // a custom exercise key is escaped and still finds its inputs
    progAddExercise('UA', 'u:Cable fly');
    open('u:Cable fly');
    const s2 = progSheet('UA');
    expect(s2.body).toContain('Cable fly');
    expect(s2.body).toContain('data-prog="u:Cable fly|sets"');
    // the last session cannot be removed
    while (programme().order.length > 1) progRemoveSession(programme().order.at(-1)!);
    expect(progSheet(programme().order[0]).body).not.toContain('data-act="progsdel"');
  });

  it('offers a changed workout to the programme with one button', async () => {
    const { vSession } = await import('../src/views/train');
    setState(defaultState());
    const s: Session = { id: 'w', day: 'UA', date: '2026-11-27', ex: {}, plan: PROG.UA.x.map((x) => [...x]), t0: 0, done: 0 };
    S.lifts.w = s;
    S.active = 'w';
    expect(vSession(s)).not.toContain('data-act="keepplan"'); // nothing changed yet
    swapExercise(s, 'bench', 'incline');
    const html = vSession(s);
    expect(html).toContain('data-act="keepplan"');
    expect(html).toContain('Keep for next time');
    expect(html).toContain('You changed this workout');
    expect(html).not.toContain('Keep this change for next time');
  });
});

describe('the built-in programme can still improve', () => {
  it('reading the programme does not keep a copy of the default, so a later app version can change it', () => {
    programme();
    nextDay();
    sessionName({ id: 'a', day: 'other', date: '2026-11-20', ex: {}, t0: 0, done: 1 });
    expect(S.prog).toBeUndefined();
  });

  it('a failed edit keeps nothing either', () => {
    expect(progRename('UA', '   ')).toBe(false);
    expect(S.prog).toBeUndefined();
  });

  it('a saved programme that is exactly the default loads as the default', () => {
    expect(migrate({ prog: defaultProgramme() }).prog).toBeUndefined();
  });
});

describe('a new session', () => {
  it('never takes the key of a removed session that still has past workouts', () => {
    const k = progAddSession('Arms');
    S.lifts['w1'] = { ...stamped('w1', k), name: 'Arms', plan: [['curl', 3, '8-12', 60]] };
    expect(progRemoveSession(k)).toBe(true);
    const k2 = progAddSession('Legs');
    expect(k2).not.toBe(k);
  });
});

describe('supersets', () => {
  it('pairs an exercise with the next one and back again', () => {
    const k = programme().order[0];
    const [a, b] = programme().s[k].x.map((r) => r[0]);
    expect(progSuperset(k, a)).toBe(true);
    expect(programme().s[k].x[0][4]).toBe(1);
    expect(pairedNext(programme().s[k].x, a)).toBe(b);
    expect(pairedPrev(programme().s[k].x, b)).toBe(a);
    expect(progSuperset(k, a)).toBe(true);
    expect(programme().s[k].x[0][4]).toBeUndefined();
    expect(sameAsDefault(S.prog)).toBe(true); // back to the default exactly
  });
  it('cannot pair the last exercise, which has nothing after it', () => {
    const k = programme().order[0];
    const x = programme().s[k].x;
    expect(progSuperset(k, x[x.length - 1][0])).toBe(false);
  });
  it('keeps the pairing through a swap, and in a workout started from it', () => {
    const k = programme().order[0];
    const [a] = programme().s[k].x.map((r) => r[0]);
    progSuperset(k, a);
    expect(progSwapExercise(k, a, 'incline')).toBe(true);
    expect(programme().s[k].x[0]).toEqual(['incline', expect.any(Number), expect.any(String), expect.any(Number), 1]);
  });
  it('keeps only a real pairing flag when a saved programme is cleaned', () => {
    const p = defaultProgramme();
    const k = p.order[0];
    (p.s[k].x[0] as unknown[])[4] = 1;
    (p.s[k].x[1] as unknown[])[4] = 'yes';
    const c = cleanProgramme(p)!;
    expect(c.s[k].x[0][4]).toBe(1);
    expect(c.s[k].x[1].length).toBe(4);
  });
});
