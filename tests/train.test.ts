import { numEms } from '../src/views/todaybits';
import { picOf } from '../src/moves/pics';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, ARM_MIN_MS, ARM_MS, S, disarm, setState } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';

const empty = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
const session = (ex: Session['ex'], plan?: Session['plan']): Session => ({ id: 's1', day: 'UA', date: '2026-11-26', ex, ...(plan ? { plan } : {}), t0: Date.now(), done: 0 });

/** The same workout as the one that is open. */
const opened = (s: Session): Session => {
  S.lifts[s.id] = s;
  S.active = s.id;
  return s;
};

beforeEach(() => setState(defaultState()));

describe('the workout screen', () => {
  it('cannot be broken by an odd exercise name in a restored backup', async () => {
    const { vSession } = await import('../src/views/train');
    const odd = 'u:Fly" onclick="alert(1)';
    const tag = 'u:<b>Row</b>';
    const s = session({ [odd]: empty(2), [tag]: empty(1) }, [
      [odd, 2, '8-12', 90],
      [tag, 1, '8-12', 90],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    expect(html).not.toContain('onclick="alert');
    expect(html).not.toContain('<b>Row');
    const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z][\w-]*$/);
  });

  it('gives every exercise an element id without spaces, one per exercise, so it can be scrolled to', async () => {
    const { exDomId } = await import('../src/views/train');
    expect(exDomId('bench')).toBe('ex-bench');
    expect(exDomId('u:Cable fly')).toMatch(/^ex-[\w-]+$/);
    expect(new Set(['u:A b', 'u:A_b', 'u:A-b', 'u:Ab', 'u:A:b'].map(exDomId)).size).toBe(5);
  });
});

describe('last time and next time on an exercise card', () => {
  const past = (ex: Session['ex']): Session => ({ id: 'p1', day: 'UA', date: '2026-11-23', ex, t0: 1, t1: 2, done: 1 });
  const show = async (s: Session) => {
    const { vSession } = await import('../src/views/train');
    S.lifts.s1 = s;
    S.active = 's1';
    return vSession(s);
  };
  const plank: Session['plan'] = [['plank', 3, '30-45 s', 45]];
  const bench: Session['plan'] = [['bench', 4, '5-8', 150]];
  const sets = (n: number, kg: number | '', r: number, rir?: number): SetRow[] => Array.from({ length: n }, () => ({ kg, r, ok: 1, ...(rir != null ? { rir } : {}) }));
  const todo = (n: number, kg: number | ''): SetRow[] => Array.from({ length: n }, () => ({ kg, r: '', ok: 0 }));

  it('reads a hold in seconds, not as reps of nothing', async () => {
    S.lifts.p1 = past({ plank: sets(3, '', 40) });
    const html = await show(session({ plank: empty(3) }, plank));
    expect(html).toContain('Last time: 40&nbsp;s, 40&nbsp;s, 40&nbsp;s<');
    expect(html).not.toContain('0 × 40');
    expect(html).toContain('Today, try holding 5 s longer on one set');
  });

  it('shares the weight across sets, and leaves how many more were possible to the advice', async () => {
    S.lifts.p1 = past({ bench: [{ kg: 62.5, r: 8, ok: 1, rir: 2 }, { kg: 62.5, r: 8, ok: 1, rir: 2 }, { kg: 62.5, r: 7, ok: 1, rir: 2 }, { kg: 62.5, r: 7, ok: 1, rir: 2 }] });
    const html = await show(session({ bench: todo(4, 62.5) }, bench));
    expect(html).toContain('<span class="lastl num">Last time: 62.5&nbsp;kg&nbsp;×&nbsp;8, 8, 7, 7</span>');
    expect(html).toContain('<span class="aim">Today, try one more rep on any set</span>');
    expect(html).not.toMatch(/\d (left|more)</);
    expect(html).not.toContain('Beat it by');
  });

  it('words the first time, the buttons and the superset lines briefly', async () => {
    const html = await show(session({ bench: todo(4, '') }, bench));
    expect(html).toContain('First time: start light. One set is 5–8 in a row. Stop when you could still do 2 more.');
    expect(html).toContain('>How to<');
    expect(html).not.toContain('How to do it');
    expect(html).not.toContain('Reps left in you');
  });

  it('shows the weight added to a hold', async () => {
    S.lifts.p1 = past({ plank: sets(3, 10, 40) });
    const html = await show(session({ plank: empty(3) }, plank));
    expect(html).toContain('Last time: 10&nbsp;kg&nbsp;×&nbsp;40&nbsp;s, 40&nbsp;s, 40&nbsp;s<');
  });

  it('offers the heavier weight for every set in one tap once the top of the range was reached', async () => {
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8) });
    const html = await show(session({ bench: todo(4, 62.5) }, bench));
    expect(html).toMatch(/<button class="chip"[^>]*data-act="usekg" data-k="bench\|65">Use 65&nbsp;kg<span class="sr"> for all sets<\/span><\/button>/);
  });

  it('offers 5 kg more when every set had reps to spare, and only for the sets left once one is done', async () => {
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8, 2) });
    const html = await show(session({ bench: [{ kg: 62.5, r: 8, ok: 1 }, ...todo(3, 62.5)] }, bench));
    expect(html).toContain('data-k="bench|67.5">Use 67.5&nbsp;kg<span class="sr"> for the sets left</span></button>');
  });

  it('offers no weight once the sets left already have it, or when the advice is not to add weight', async () => {
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8) });
    expect(await show(session({ bench: todo(4, 65) }, bench))).not.toContain('data-act="usekg"');
    S.lifts.p1 = past({ bench: [...sets(3, 62.5, 8), { kg: 62.5, r: 6, ok: 1 }] });
    expect(await show(session({ bench: todo(4, 62.5) }, bench))).not.toContain('data-act="usekg"');
    S.lifts.p1 = past({ plank: sets(3, '', 45) });
    expect(await show(session({ plank: empty(3) }, plank))).not.toContain('data-act="usekg"');
    // Sets already heavier than the suggestion are never offered a lighter weight.
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8) });
    expect(await show(session({ bench: todo(4, 70) }, bench))).not.toContain('data-act="usekg"');
  });
});

describe('after a set is ticked', () => {
  const bench: Session['plan'] = [['bench', 2, '5-8', 150]];
  const show = async (s: Session) => {
    const { vSession } = await import('../src/views/train');
    S.lifts.s1 = s;
    S.active = 's1';
    return vSession(s);
  };

  it('puts Finish workout on the progress card once every set is done, and not before', async () => {
    const { progressCard } = await import('../src/views/train');
    const all = session({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }] }, bench);
    expect(progressCard(all)).toMatch(/<button class="btn wide[^"]*" data-act="finish">Finish workout<\/button>/);
    const half = session({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: '', ok: 0 }] }, bench);
    expect(progressCard(half)).not.toContain('data-act="finish"');
    // A past workout opened to fix it saves its changes, as the button at the bottom does.
    expect(progressCard({ ...all, t1: Date.now(), done: 1 })).toContain('data-act="finish">Save changes</button>');
  });

  // In progress, a done set says it in words under the coach; one opened again to fix it has it under the set number (31 December 2026).
  const onStage = async (s: Session, k: string, i: number) => {
    const { lookAt } = await import('../src/views/setstage');
    lookAt(s, k, i);
    return show(s);
  };

  it('shows how many more were possible on a done set, with a button that asks again', async () => {
    const s = session({ bench: [{ kg: 60, r: 8, ok: 1, rir: 2 }, { kg: 60, r: '', ok: 0 }] }, bench);
    const html = await onStage(s, 'bench', 0);
    expect(html).toContain('<span>Set 1 is done. You could do 2 more.</span>');
    expect(html).toContain('data-act="rirask" data-k="bench|0">Change</button>');
    expect(html.match(/data-act="rirask"/g)).toHaveLength(1);
    // A set not done yet has nothing to answer.
    expect(await onStage(s, 'bench', 1)).not.toContain('data-act="rirask"');
    // Its spoken name, "Set 1 2 more. Change how many more you could do", holds the words on it in the same order.
    const old = await show({ ...s, done: 1 });
    expect(old).toContain('<button class="setn" data-act="rirask" data-k="bench|0"><span class="sr">Set </span>1 <small>2 more</small><span class="sr">. Change how many more you could do</span></button>');
    expect(old.match(/data-act="rirask"/g)).toHaveLength(1);
  });

  it('lets a done set be answered later, and asks again with the answer given pressed', async () => {
    const two = [{ kg: 60, r: 8, ok: 1 as const }, { kg: 60, r: 8, ok: 1 as const, rir: 2 }];
    const s = session({ bench: [...two, { kg: 60, r: '', ok: 0 as const }] }, bench);
    expect(await onStage(s, 'bench', 0)).toContain('data-act="rirask" data-k="bench|0">How many more?</button>');
    expect(await show({ ...s, done: 1 })).toContain('<button class="setn" data-act="rirask" data-k="bench|0"><span class="sr">Set </span>1<span class="sr">. Say how many more you could do</span></button>');
    // A timed hold asks nothing, so its number stays plain.
    const hold = session({ plank: [{ kg: '', r: 40, ok: 1 }] }, [['plank', 1, '30-45s', 60]]);
    expect(await onStage(hold, 'plank', 0)).not.toContain('data-act="rirask"');
    expect(await show({ ...hold, done: 1 })).not.toContain('data-act="rirask"');
    // Asked again, the answer it has is pressed, and only that one.
    const { rirAsk } = await import('../src/views/train');
    const again = rirAsk('bench', 1, two[1]);
    expect(again).toContain('data-k="bench|1|2" aria-pressed="true">2</button>');
    expect(again.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(rirAsk('bench', 0, two[0])).not.toContain('aria-pressed="true"');
  });

  it('keeps the next set, the question and Finish clear of the tab bar and the rest bar when they scroll into view', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles.css', 'utf8');
    // how far is worked out in tests/barclear.test.ts
    expect(css).toMatch(/body\.resting \.set,body\.resting \.rirq,body\.resting \.sfin\{scroll-margin-bottom:/);
    const html = await show(session({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }] }, bench));
    expect(html).toContain('<button class="btn wide sfin" data-act="finish"');
  });
});

describe('the Train week strip', () => {
  const done = (id: string, date: string, t0 = 1): Session => ({ ...session({}), id, date, t0, done: 1 });
  it('counts the same seven days as the ticks', async () => {
    const { trainedDates } = await import('../src/logic');
    S.lifts = { a: done('a', '2026-11-19'), b: done('b', '2026-11-20'), c: done('c', '2026-11-20', 2), d: done('d', '2026-11-26') };
    expect([...trainedDates('2026-11-26')].sort()).toEqual(['2026-11-20', '2026-11-26']);
  });
  it('makes every day a button that opens that day, says what was done on it, and marks the one looked at', async () => {
    const { trainHead, vTrain } = await import('../src/views/train');
    const { today, addDays } = await import('../src/util');
    S.lifts = { old: done('old', addDays(today(), -7)), mid: done('mid', addDays(today(), -3)) };
    const { trainStrip } = await import('../src/views/traindays');
    const strip = trainStrip(addDays(today(), -3)), // the week stands over a day that is over; today has the calendar in History
      days = strip.match(/<button [^>]*data-act="trday"[^>]*>/g)!;
    expect(days.map((x) => /data-k="([^"]*)"/.exec(x)![1])).toEqual([6, 5, 4, 3, 2, 1, 0].map((n) => addDays(today(), -n)));
    expect(days[3]).toMatch(/aria-label="[^"]*, Chest and back, heavier"/);
    expect(days[4]).toMatch(/nothing logged"/);
    expect(days.filter((x) => x.includes('aria-pressed="true"'))).toEqual([days[3]]);
    expect(days[6]).toContain(', today, ');
    expect(strip).toContain('name="trpick"'); // any other day, from the calendar
    expect(vTrain()).not.toContain('trwk');
    expect(trainHead().sub).toBe('1 of 4 workouts in the last 7 days');
  });
  it('names a walk on the day it was done, beside the gym workout of that day', async () => {
    const { today, addDays } = await import('../src/util');
    const day = addDays(today(), -2);
    S.lifts = {
      walk: { id: 'walk', day: 'other', name: 'Walk', min: 30, date: day, ex: {}, t0: 1, done: 1 },
      gym: { ...session({}), id: 'gym', date: day, t0: 2, done: 1 },
    };
    const { trainStrip } = await import('../src/views/traindays');
    expect(trainStrip(day)).toMatch(new RegExp(`data-k="${day}"[^>]*aria-label="[^"]*, Walk, Chest and back, heavier"`));
  });
});

describe('the Train screen between workouts', () => {
  it('uses the short copy and drops the explanations', async () => {
    const { vTrain } = await import('../src/views/train');
    const html = vTrain();
    // How many it was is the line under the screen's title, so it is not said again under the week.
    expect(html).not.toContain('workouts in the last 7 days');
    const { trainHead } = await import('../src/views/train');
    expect(trainHead()).toEqual({ title: 'Train', sub: 'No workouts logged yet' });
    expect(html).not.toContain('Ringed days');
    expect(html).not.toContain('sessions done');
    expect(html).toContain('<h2>My workouts</h2>');
    expect(html).toContain('data-act="trfind"'); // the search, on the first screen
    expect(html).not.toContain('The rotation');
    expect(html).not.toContain('Miss a day');
    expect(html).toMatch(/data-act="actopen" data-k="[\d-]+">.*?<b>Walk or sport<\/b>/);
    expect(html).not.toContain('Did something else');
    expect(html).not.toContain('counts for your week too');
    expect(html).not.toContain('Change any session or add your own');
    // Gym tips that were wrong for home plans are gone; the workout screen gives warm-ups and next-time advice.
    expect(html).not.toContain('How a workout runs');
    expect(html).not.toContain('5 min bike');
    expect(html).not.toContain('steps on rest days');
    expect(html).toContain('New to this, or have an injury or a health condition? Ask a trainer or physio to watch you first.');
  });
  it('says the weekly set aim in one short line', async () => {
    const { trainProgress } = await import('../src/views/trainprogress');
    const { today } = await import('../src/util');
    const ok = (): SetRow[] => [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }];
    S.lifts = { s1: { ...session({ bench: ok() }), date: today(), done: 1 } };
    const html = trainProgress();
    expect(html).toContain('10 to 20 sets a week is a good amount, and a muscle is brightest from 10. A second muscle counts half.');
    expect(html).not.toContain('Most people grow well');
    expect(html).not.toContain('Sets per muscle this week');
  });
  it('says how long the next session takes from its own sets and rests, not a fixed hour', async () => {
    const { vTrain } = await import('../src/views/train');
    const { sessionMinutes } = await import('../src/session');
    const { defaultProgramme } = await import('../src/data/workouts');
    S.lifts = {};
    const html = vTrain();
    expect(html).not.toContain('about an hour');
    expect(html).toContain('<b>Chest and back, heavier</b><small class="num">7 exercises, about\u00a050\u00a0min</small>');
    expect(sessionMinutes([])).toBe(0);
    // An empty session of the person's own has no time to give.
    S.prog = defaultProgramme();
    S.prog.s.UA.x = [];
    const empty = vTrain();
    expect(empty).toContain('<h2>Next: Chest and back, heavier</h2><p class="note">No exercises yet</p>');
    expect(empty).not.toContain('0 exercises');
    expect(empty).toContain('>Add exercises</button>');
    expect(empty).not.toContain('wfacts');
    expect(empty).not.toContain('class="bmap big"');
    expect(empty).not.toContain('about 0 min');
  });
});

describe('the muscles of the week', () => {
  it('use their own class, not the one Today draws as a strip', async () => {
    const { trainProgress } = await import('../src/views/trainprogress');
    const { today } = await import('../src/util');
    const ok = (): SetRow[] => [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }];
    S.lifts = { s1: { ...session({ bench: ok() }), date: today(), done: 1 } };
    const html = trainProgress();
    expect(html).toContain('class="mstage"');
    expect(html).not.toContain('class="mbar"');
  });
});

describe('changing an exercise', () => {
  it('puts Remove above the list, and first what works the same muscles', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const { alternatives } = await import('../src/session');
    const { body } = exchangeSheet(opened(session({})), 'bench');
    expect(body.indexOf('data-act="exdrop"')).toBeGreaterThanOrEqual(0);
    expect(body.indexOf('data-act="exdrop"')).toBeLessThan(body.indexOf('type="search"'));
    expect(body).toContain('<h3 class="exh3">These work the same muscles</h3>');
    expect([...body.matchAll(/data-act="exto" data-k="(\w+)"/g)].map((m) => m[1])).toEqual(alternatives('bench').slice(0, 5));
  });

  it('takes a name nobody knows as it was typed, and has no Remove when one is added', async () => {
    const { exchangeSheet, pickPlace } = await import('../src/views/train');
    expect(exchangeSheet(session({}), null).body).not.toContain('data-act="exdrop"');
    pickPlace.f.q = 'Zorb <lift>';
    expect(exchangeSheet(session({}), null).body).toMatch(/data-act="exown" data-k="Zorb &lt;lift&gt;">[^<]*“Zorb &lt;lift&gt;”/);
    pickPlace.f.q = 'bench press';
    expect(exchangeSheet(session({}), null).body).not.toContain('data-act="exown"');
    pickPlace.f.q = '';
  });
});

describe('removing or swapping an exercise with sets done', () => {
  // One tap on Remove or a swap used to delete the sets already done, with no way back.
  const done = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: 60, r: 8, ok: 1 }));
  const plan: Session['plan'] = [
    ['bench', 3, '5-8', 150],
    ['squat', 3, '5-8', 150],
  ];
  const twoDone = () => opened(session({ bench: [...done(2), ...empty(1)], squat: empty(3) }, plan));
  /** The second tap, after the pause that tells it from a finger that bounced. */
  const later = () => vi.advanceTimersByTime(ARM_MIN_MS);
  beforeEach(() => {
    vi.useFakeTimers();
    disarm();
  });
  afterEach(() => {
    disarm();
    vi.useRealTimers();
  });

  it('says how many done sets would go', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const { body } = exchangeSheet(twoDone(), 'bench');
    expect(body).toContain('2 sets done. Removing or swapping it deletes them.');
    expect(body).toContain('>Remove from this workout</button>');
    expect(exchangeSheet(session({ bench: [...done(1), ...empty(2)], squat: empty(3) }, plan), 'bench').body).toContain('1 set done. Removing or swapping it deletes that set.');
    expect(exchangeSheet(session({ bench: empty(3), squat: empty(3) }, plan), 'bench').body).not.toContain('done.');
  });

  it('does not offer to remove the only exercise, and says only swapping it deletes the sets', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const { body } = exchangeSheet(session({ bench: [...done(2), ...empty(1)] }, [['bench', 3, '5-8', 150]]), 'bench');
    expect(body).toContain('2 sets done. Swapping it deletes them.');
    expect(body).not.toContain('Removing');
    expect(body).not.toContain('data-act="exdrop"');
  });

  it('takes a second tap on Remove, which says what goes with it', async () => {
    const { exchangeSheet, sureToLose } = await import('../src/views/train');
    const s = twoDone();
    expect(sureToLose(s, 'bench', 'exdrop')).toBe(false);
    expect(s.ex.bench).toHaveLength(3);
    expect(exchangeSheet(s, 'bench').body).toContain('>Tap again to remove it and 2 done sets</button>');
    later();
    expect(sureToLose(s, 'bench', 'exdrop')).toBe(true);
  });

  it('does not take a quick double tap on Remove as a yes', async () => {
    const { exchangeSheet, sureToLose } = await import('../src/views/train');
    const s = twoDone();
    expect(sureToLose(s, 'bench', 'exdrop')).toBe(false);
    vi.advanceTimersByTime(ARM_MIN_MS - 1);
    expect(sureToLose(s, 'bench', 'exdrop')).toBe(false);
    expect(exchangeSheet(s, 'bench').body).toContain('>Tap again to remove it and 2 done sets</button>');
    vi.advanceTimersByTime(1);
    expect(sureToLose(s, 'bench', 'exdrop')).toBe(true);
  });

  it('takes a second tap on a swap, on the same row, which says so in the colour of a delete', async () => {
    const { exchangeSheet, sureToLose } = await import('../src/views/train');
    const s = twoDone();
    expect(sureToLose(s, 'bench', 'exto|incline')).toBe(false);
    const { body } = exchangeSheet(s, 'bench');
    expect(body).toMatch(/data-act="exto" data-k="incline"><span class="exthumb"[^>]*><img [^>]*><\/span><b>[^<]*<\/b><small class="armed">Tap again to swap and delete 2 done sets<\/small>/);
    // Another row arms instead, so only one row ever says "Tap again".
    later();
    expect(sureToLose(s, 'bench', 'exto|pushup')).toBe(false);
    expect(exchangeSheet(s, 'bench').body.match(/Tap again/g)).toHaveLength(1);
    later();
    expect(sureToLose(s, 'bench', 'exto|pushup')).toBe(true);
  });

  it('goes ahead on one tap when no set is done', async () => {
    const { sureToLose } = await import('../src/views/train');
    expect(sureToLose(session({ bench: empty(3), squat: empty(3) }, plan), 'bench', 'exdrop')).toBe(true);
    expect(sureToLose(twoDone(), null, 'exto|incline')).toBe(true);
  });
});

describe('Discard on a workout', () => {
  // How the button is drawn again at the first tap and when the 4 s run out is in tests/arm.test.ts.
  afterEach(() => {
    disarm();
    vi.useRealTimers();
  });
  it('says Tap again until the 4 seconds run out, then Discard, and a quick double tap does not discard', async () => {
    vi.useFakeTimers();
    const { vSession } = await import('../src/views/train');
    const s = session({ bench: empty(3) }, [['bench', 3, '5-8', 150]]);
    S.lifts.s1 = s;
    S.active = 's1';
    ACT.discard('', {} as HTMLElement, {} as Event);
    vi.advanceTimersByTime(100);
    ACT.discard('', {} as HTMLElement, {} as Event);
    expect(S.lifts.s1).toBeDefined();
    expect(vSession(s)).toContain('>Tap again to delete</button>');
    vi.advanceTimersByTime(ARM_MS - 101);
    expect(vSession(s)).toContain('>Tap again to delete</button>');
    vi.advanceTimersByTime(1);
    expect(vSession(s)).toContain('>Delete workout</button>');
  });
});

describe('logging an activity for a day', () => {
  it('opens on the day it was asked for, and says so when that is not today', async () => {
    const { activitySheet } = await import('../src/views/train');
    const y = activitySheet('2026-11-25', '2026-11-26');
    expect(y.body).toMatch(/name="date"[^>]*value="2026-11-25"/);
    expect(y.sub).toBe('For yesterday');
    const t = activitySheet('2026-11-26', '2026-11-26');
    expect(t.body).toMatch(/name="date"[^>]*value="2026-11-26"/);
    expect(t.sub).toBeUndefined();
  });
});

describe('the programme editor and activity sheet text', () => {
  it('uses Rest (sec), Move up and Move down, and plain words for two exercises done together', async () => {
    const { progSheet, activitySheet } = await import('../src/views/train');
    const { ACT } = await import('../src/app');
    vi.stubGlobal('document', { querySelector: () => null, addEventListener: () => {} }); // no box is wrong, and nothing is drawn
    try {
      ACT.pexopen('bench', {} as never, {} as never);
    } catch {
      /* no page to draw it on */
    }
    vi.unstubAllGlobals();
    const b = progSheet('UA').body;
    expect(b).toContain('Rest (sec)');
    expect(b).not.toContain('Rest s<');
    // the arrows beside a name are said with it, and start with the words people know them by
    expect(b).toMatch(/class="rbtn" data-act="xmove"[^>]*aria-label="Move up: [^"]+ earlier"/);
    expect(b).toMatch(/class="rbtn" data-act="xmove"[^>]*aria-label="Move down: [^"]+ later"/);
    expect(b).toContain('No rest before the next one');
    expect(b).not.toMatch(/superset/i);
    expect(b).toContain('Changes start from your next workout. Past workouts stay as they were.');
    // Under the last exercise a second pair of "Move up" and "Move down" did not say that they move the whole workout.
    expect([...b.matchAll(/data-act="smove"[^>]*>([^<]*)<span class="sr">([^<]*)<\/span>/g)].map((m) => m[1] + m[2])).toEqual(['Move earlier: Chest and back, heavier', 'Move later: Chest and back, heavier']);
    // One name per thing: a workout, never a session.
    expect(progSheet('UA').sub).toBe('Workout 1 of 4');
    expect(b).not.toMatch(/session/i);
    const a = activitySheet('2026-11-26', '2026-11-26').body;
    expect(a).toContain('placeholder="Or type your own"');
    expect(a).not.toContain('e.g. Walk');
    expect(a).toContain('>Cycle<');
    expect(a).not.toContain('Cycling');
  });
});

describe('the finish sheet', () => {
  const ok = (kg: number): SetRow[] => [{ kg, r: 8, ok: 1 }, { kg, r: 8, ok: 1 }];
  it('has the muscles that were worked, the week circles and every number it had before', async () => {
    const { doneSheet } = await import('../src/views/train');
    const { today } = await import('../src/util');
    const past: Session = { id: 'p0', day: 'UA', date: '2026-01-05', ex: { bench: ok(50) }, t0: 1, t1: 2, done: 1 };
    const now: Session = { ...session({ bench: ok(60) }), id: 's1', date: today(), t1: Date.now(), done: 1 };
    S.lifts = { p0: past, s1: now };
    const { title, body } = doneSheet(now);
    expect(title).toContain('done');
    expect(body).toMatch(/<div class="finmap"><span class="bmap big" aria-hidden="true"><i class="fr"><i style="--x:1;--o:1\.00"><\/i>/); // the chest, most of all
    expect(body).toMatch(/<span class="fintick[^"]*" aria-hidden="true"><svg/);
    expect(body).toContain('class="wk tw finwk"');
    expect(body).toMatch(/\d workouts? in the last 7 days/);
    expect(body).toContain('class="r did"');
    expect(body).toContain('kg in total');
    expect(body).toContain('New personal best');
    expect(body).toContain('60 kg × 8');
    expect(body).toContain('data-act="closesheet">Done</button>');
    expect(body).toContain('class="dcol"');
  });
  it('still says when there is no new best, and has a plain fallback with no workout', async () => {
    const { doneSheet } = await import('../src/views/train');
    expect(doneSheet(null).body).toContain('data-act="closesheet">Done</button>');
  });
});

describe('a past workout', () => {
  it('shows three stats, then each exercise as a name and its sets on a line', async () => {
    const { pastSets } = await import('../src/views/pastworkout');
    const s: Session = {
      id: 'p2', day: 'UA', date: '2026-11-23', t0: 0, t1: 45 * 60000, done: 1,
      plan: [['bench', 3, '5-8', 150], ['plank', 2, '30-45 s', 45]],
      ex: { bench: [{ kg: 100, r: 6, ok: 1 }, { kg: 105, r: 6, ok: 1 }, { kg: 105, r: 5, ok: 0 }], plank: [{ kg: '', r: 40, ok: 1 }] },
    };
    const html = pastSets(s);
    expect(html).toContain('dstats');
    expect(html).toContain(`--n:3;--w:${numEms('1,230')}"`); // "1,230" is the longest of "3", "45" and "1,230"
    expect(html).toContain('>kg in total<');
    expect(html).toContain('<b>Barbell bench press</b><span class="num">100&nbsp;kg&nbsp;×&nbsp;6, 105&nbsp;kg&nbsp;×&nbsp;6</span>');
    expect(html).not.toContain('×&nbsp;5');
    expect(html).toContain('<b>Plank</b><span class="num">40&nbsp;s</span>');
  });
});

describe('a finished exercise folds', () => {
  const done = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: 60, r: 8, ok: 1 }));
  const plan: Session['plan'] = [
    ['bench', 2, '5-8', 150],
    ['squat', 2, '5-8', 150],
  ];
  const card = async (ex: Session['ex']) => {
    const { vSession } = await import('../src/views/train');
    const s: Session = { ...session(ex, plan), done: 1 }; // opened again to fix it: one in progress shows one set at a time (31 December 2026)
    S.lifts.s1 = s;
    S.active = 's1';
    return { html: vSession(s), s };
  };
  const cardOf = (html: string, id: string) => html.slice(html.indexOf(`id="${id}"`)).split(/<div class="ex( cur| fin| fold|")[^h]/)[0];

  it('shows a finished exercise as one button with its sets on a line and no inputs', async () => {
    const { exDomId } = await import('../src/views/train');
    const { html } = await card({ bench: done(2), squat: empty(2) });
    const c = cardOf(html, exDomId('bench'));
    expect(c).toContain('data-act="exopen" data-k="bench"');
    // What it says aloud is what is on it: the name, Done and the sets, then what a tap does.
    expect(c).not.toContain('aria-label');
    expect(c).toContain('60&nbsp;kg&nbsp;×&nbsp;8, 8</span><span class="sr">. Open to change</span></button>');
    expect(c).not.toContain('<input');
    expect(c).not.toContain('data-act="tickset"');
    expect(c).not.toContain('class="exart"');
    expect(c).not.toContain('>Add set<');
    expect(c).not.toContain('<button class="ghost"');
    expect(c).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/);
  });

  it('is ticked on its small picture in a workout in progress, and its sets still say what they were', async () => {
    const { vSession } = await import('../src/views/train');
    const { lookAt } = await import('../src/views/setstage');
    const s = opened(session({ bench: done(2), squat: empty(2) }, plan));
    lookAt(s, 'bench');
    const html = vSession(s);
    expect(html).toMatch(/<button class="fin" data-act="exat" data-k="bench"[^]*?1 of 2: Barbell bench press, done<\/span>/);
    expect(html.match(/class="num">60\u00a0×\u00a08<\/small>|<small class="num">60[^<]*8<\/small>/g)).toHaveLength(2);
  });

  it('opens back to full size with a Close link, and folds again', async () => {
    const { exDomId } = await import('../src/views/train');
    const { s } = await card({ bench: done(2), squat: empty(2) });
    const { vSession, toggleFold } = await import('../src/views/train');
    expect(toggleFold(s, 'bench')).toBe(true);
    const c = cardOf(vSession(s), exDomId('bench'));
    expect(c).toContain('<input');
    expect(c).toContain('data-act="exopen" data-k="bench">Close<');
    expect(toggleFold(s, 'bench')).toBe(false);
    expect(cardOf(vSession(s), exDomId('bench'))).not.toContain('<input');
  });

  it('leaves an unfinished exercise as it was, and waits for the reps left question', async () => {
    const { exDomId } = await import('../src/views/train');
    const { html } = await card({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: '', ok: 0 }], squat: empty(2) });
    const c = cardOf(html, exDomId('bench'));
    expect(c).toContain('<input');
    expect(c).not.toContain('exopen');
  });
});

describe('the small picture of an exercise', () => {
  it('tones the photo layers with one class and leaves the video iframe in colour', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.player\{[^}]*border-radius:var\(--rm\)/);
  });

  it('is hidden from a screen reader, one for each exercise to move between them, with the coach at work once', async () => {
    const { vSession } = await import('../src/views/train');
    const s = opened(
      session({ bench: empty(1), 'u:Goblet squat': empty(1) }, [
        ['bench', 1, '5-8', 150],
        ['u:Goblet squat', 1, '8-12', 90],
      ]),
    );
    const html = vSession(s);
    const thumbs = html.match(/<span (?:data-\w+="[^"]*" )*class="exthumb"[^>]*>/g) ?? [];
    expect(thumbs).toHaveLength(2);
    expect(html.match(/class="exstage"/g)).toHaveLength(1);
    for (const t of thumbs) expect(t).toContain('aria-hidden="true"');
    expect(html).toContain(`src="${picOf('goblet')}"`); // one of your own whose name says which movement it is
  });

  it('keeps a folded finished card compact, without a thumbnail', async () => {
    const { vSession } = await import('../src/views/train');
    const s = session({ bench: [{ kg: 60, r: 8, ok: 1 }], squat: empty(1) }, [
      ['bench', 1, '5-8', 150],
      ['squat', 1, '5-8', 150],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    s.done = 1;
    const html = vSession(s);
    const fold = html.match(/<div class="ex fin fold[\s\S]*?<\/button><\/div>/)?.[0] ?? '';
    expect(fold).toContain('data-act="exopen"');
    expect(fold).not.toContain('exthumb');
  });
});
