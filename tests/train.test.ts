import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACT, ARM_MIN_MS, ARM_MS, S, disarm, setState } from '../src/app';
import { defaultState, type Session, type SetRow } from '../src/state';

const empty = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: '', r: '', ok: 0 }));
const session = (ex: Session['ex'], plan?: Session['plan']): Session => ({ id: 's1', day: 'UA', date: '2026-11-26', ex, ...(plan ? { plan } : {}), t0: Date.now(), done: 0 });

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

  it('draws your own exercise, which has no demo photo, and leaves the built-in ones to their photos', async () => {
    const { vSession } = await import('../src/views/train');
    const s = session({ 'u:Goblet squat': empty(2), bench: empty(1) }, [
      ['u:Goblet squat', 2, '8-12', 90],
      ['bench', 1, '5-8', 150],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    expect(html.match(/class="exart"/g)).toHaveLength(1);
    expect(html).toContain('data-pose="squat"');
  });

  it('gives every exercise an element id without spaces, one per exercise, so it can be scrolled to', async () => {
    const { exDomId } = await import('../src/views/train');
    expect(exDomId('bench')).toBe('ex-bench');
    expect(exDomId('u:Cable fly')).toMatch(/^ex-[\w-]+$/);
    expect(new Set(['u:A b', 'u:A_b', 'u:A-b', 'u:Ab', 'u:A:b'].map(exDomId)).size).toBe(5);
  });
});

describe('the round + during a workout', () => {
  // It sits over the tick column, so a tap meant for a set opened Quick add instead.
  it('is hidden on Train only while a workout is open', async () => {
    const { fabHidden } = await import('../src/app');
    expect(fabHidden('train', '2026-12-10-UA')).toBe(true);
    expect(fabHidden('train', null)).toBe(false);
    expect(fabHidden('today', 'x')).toBe(false);
    expect(fabHidden('meals', '2026-12-10-UA')).toBe(false);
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
    expect(html).toContain('Last: 40 s, 40 s, 40 s.');
    expect(html.match(/class="sch( best)?"/g)).toHaveLength(3);
    expect(html).not.toContain('0 × 40');
    expect(html).toContain('Today, try holding 5 s longer on one set');
  });

  it('shares the weight across sets and says reps left once', async () => {
    S.lifts.p1 = past({ bench: [{ kg: 62.5, r: 8, ok: 1, rir: 2 }, { kg: 62.5, r: 8, ok: 1, rir: 2 }, { kg: 62.5, r: 7, ok: 1, rir: 2 }, { kg: 62.5, r: 7, ok: 1, rir: 2 }] });
    const html = await show(session({ bench: todo(4, 62.5) }, bench));
    expect(html).toContain('Last: 62.5 kg × 8, 8, 7, 7 (2 reps left).');
    expect(html).toContain('<span class="aim">Today, try one more rep on any set</span>');
    expect(html).toContain('>Last time<');
    expect(html).toContain('<span class="sch best">62.5 kg × 8 <small>2 left</small></span>');
    expect(html).toContain('<span class="sch">62.5 kg × 7 <small>2 left</small></span>');
    expect(html).not.toContain('Beat it by');
  });

  it('keeps reps left beside each set when they differ', async () => {
    S.lifts.p1 = past({ bench: [{ kg: 60, r: 8, ok: 1, rir: 2 }, { kg: 60, r: 7, ok: 1, rir: 0 }] });
    const html = await show(session({ bench: todo(2, 60) }, bench));
    expect(html).toContain('Last: 60 kg × 8 (2 left), 7 (0 left)');
    expect(html).toContain('60 kg × 7 <small>0 left</small>');
  });

  it('words the first time, the buttons and the superset lines briefly', async () => {
    const html = await show(session({ bench: todo(4, '') }, bench));
    expect(html).toContain('First time: go light enough to have 2 reps left.');
    expect(html).toContain('>How to<');
    expect(html).not.toContain('How to do it');
    expect(html).not.toContain('Reps left in you');
  });

  it('shows the weight added to a hold', async () => {
    S.lifts.p1 = past({ plank: sets(3, 10, 40) });
    const html = await show(session({ plank: empty(3) }, plank));
    expect(html).toContain('Last: 10 kg × 40 s, 40 s, 40 s.');
    expect(html).toContain('<span class="sch best">10 kg × 40 s</span>');
  });

  it('offers the heavier weight for every set in one tap once the top of the range was reached', async () => {
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8) });
    const html = await show(session({ bench: todo(4, 62.5) }, bench));
    expect(html).toMatch(/<button class="chip"[^>]*data-act="usekg" data-k="bench\|65">Use 65&nbsp;kg for all sets<\/button>/);
  });

  it('offers 5 kg more when every set had reps to spare, and only for the sets left once one is done', async () => {
    S.lifts.p1 = past({ bench: sets(4, 62.5, 8, 2) });
    const html = await show(session({ bench: [{ kg: 62.5, r: 8, ok: 1 }, ...todo(3, 62.5)] }, bench));
    expect(html).toContain('data-k="bench|67.5">Use 67.5&nbsp;kg for the sets left</button>');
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

  it('shows an answered reps left under the set number, as a button that asks again', async () => {
    const html = await show(session({ bench: [{ kg: 60, r: 8, ok: 1, rir: 2 }, { kg: 60, r: '', ok: 0 }] }, bench));
    // Its spoken name, "Set 1 2 left. Change reps left", holds the words on it in the same order.
    expect(html).toContain('<button class="setn" data-act="rirask" data-k="bench|0"><span class="sr">Set </span>1 <small>2 left</small><span class="sr">. Change reps left</span></button>');
    // A set not done yet has nothing to answer.
    expect(html.match(/data-act="rirask"/g)).toHaveLength(1);
  });

  it('lets a done set with no reps left answered be answered later, and asks again with the answer given pressed', async () => {
    const two = [{ kg: 60, r: 8, ok: 1 as const }, { kg: 60, r: 8, ok: 1 as const, rir: 2 }];
    const html = await show(session({ bench: [...two, { kg: 60, r: '', ok: 0 as const }] }, bench));
    expect(html).toContain('<button class="setn" data-act="rirask" data-k="bench|0"><span class="sr">Set </span>1<span class="sr">. Add reps left</span></button>');
    // A timed hold asks nothing, so its number stays plain.
    const plank = await show(session({ plank: [{ kg: '', r: 40, ok: 1 }] }, [['plank', 1, '30-45s', 60]]));
    expect(plank).not.toContain('data-act="rirask"');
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
    expect(css).toContain('.set,.rirq,.sfin{scroll-margin-bottom:calc(var(--tab-h) + 18px + var(--safe-b))}');
    expect(css).toContain('body.resting :is(.set,.rirq,.sfin){scroll-margin-bottom:calc(var(--rest-top) + 16px + var(--safe-b))}');
    const html = await show(session({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }] }, bench));
    expect(html).toContain('<div class="row sfin"');
  });
});

describe('the Train week strip', () => {
  const done = (id: string, date: string, t0 = 1): Session => ({ ...session({}), id, date, t0, done: 1 });
  it('counts the same seven days as the ticks', async () => {
    const { trainedDates } = await import('../src/logic');
    S.lifts = { a: done('a', '2026-11-19'), b: done('b', '2026-11-20'), c: done('c', '2026-11-20', 2), d: done('d', '2026-11-26') };
    expect([...trainedDates('2026-11-26')].sort()).toEqual(['2026-11-20', '2026-11-26']);
  });
  it('makes only done days of the last seven days buttons that open that workout, and the line agrees', async () => {
    const { vTrain } = await import('../src/views/train');
    const { today, addDays } = await import('../src/util');
    S.lifts = { old: done('old', addDays(today(), -7)), mid: done('mid', addDays(today(), -3)) };
    const html = vTrain();
    const strip = html.slice(html.indexOf('role="list"'), html.indexOf('<h2 class="sr">Your plan</h2>'));
    expect(strip.match(/<button/g)).toHaveLength(1);
    expect(strip).toContain('data-act="pastw" data-k="mid"');
    expect(strip).not.toContain('data-k="old"');
    expect(strip).toContain('done: open it"');
    expect(strip.match(/role="listitem"/g)).toHaveLength(7);
    const { trainHead } = await import('../src/views/train');
    expect(trainHead().sub).toBe('1 workout in the last 7 days');
  });
  it('ends the strip on today', async () => {
    const { vTrain } = await import('../src/views/train');
    const { today } = await import('../src/util');
    S.lifts = { t: done('t', today()) };
    const items = vTrain().match(/<div role="listitem"[^>]*>|<div role="listitem" class="[^"]*">/g)!;
    expect(items[6]).toContain('now');
  });
  it('opens the gym workout when a day also has an activity, else the first by time', async () => {
    const { vTrain } = await import('../src/views/train');
    const { today, addDays } = await import('../src/util');
    const day = addDays(today(), -2);
    S.lifts = {
      walk: { id: 'walk', day: 'other', name: 'Walk', min: 30, date: day, ex: {}, t0: 1, done: 1 },
      gym: { ...session({}), id: 'gym', date: day, t0: 2, done: 1 },
    };
    const html = vTrain();
    expect(html).toContain('data-act="pastw" data-k="gym"');
    expect(html).not.toContain('data-k="walk"');
    S.lifts = {
      b: { id: 'b', day: 'other', name: 'Run', min: 20, date: day, ex: {}, t0: 5, done: 1 },
      a: { id: 'a', day: 'other', name: 'Walk', min: 30, date: day, ex: {}, t0: 1, done: 1 },
    };
    expect(vTrain()).toContain('data-act="pastw" data-k="a"');
  });
});

describe('the Train screen between workouts', () => {
  it('uses the short copy and drops the explanations', async () => {
    const { vTrain } = await import('../src/views/train');
    const html = vTrain();
    // How many it was is the line under the screen's title, so it is not said again under the week.
    expect(html).not.toContain('workouts in the last 7 days');
    const { trainHead } = await import('../src/views/train');
    expect(trainHead()).toEqual({ title: 'Train', sub: '0 workouts in the last 7 days' });
    expect(html).not.toContain('Ringed days');
    expect(html).not.toContain('sessions done');
    expect(html).toContain('<h2>Coming up</h2>');
    expect(html).not.toContain('The rotation');
    expect(html).not.toContain('Miss a day');
    expect(html).toContain('<h2>Other activity</h2>');
    expect(html).toContain('Log a walk or sport');
    expect(html).not.toContain('Did something else');
    expect(html).not.toContain('counts for your week too');
    expect(html).not.toContain('Change any session or add your own');
    // Gym tips that were wrong for home plans are gone; the workout screen gives warm-ups and next-time advice.
    expect(html).not.toContain('How a workout runs');
    expect(html).not.toContain('5 min bike');
    expect(html).not.toContain('steps on rest days');
    expect(html).toContain('New to lifting, injured or have a health condition? Ask a trainer or physio to check your form first.');
  });
  it('says the weekly set aim in one short line', async () => {
    const { vTrain } = await import('../src/views/train');
    const { today } = await import('../src/util');
    const ok = (): SetRow[] => [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }];
    S.lifts = { s1: { ...session({ bench: ok() }), date: today(), done: 1 } };
    const html = vTrain();
    expect(html).toContain('Sets for each muscle. 10 to 20 a week is a good amount; the line marks 10. An exercise counts half for the second muscle it works.');
    expect(html).not.toContain('Most people grow well');
    // The next workout and its Start button come before the muscle card.
    expect(html.indexOf('<h2>Up next</h2>')).toBeLessThan(html.indexOf('<h2>Muscles this week</h2>'));
    expect(html).not.toContain('Sets per muscle this week');
  });
  it('says how long the next session takes from its own sets and rests, not a fixed hour', async () => {
    const { vTrain } = await import('../src/views/train');
    const { sessionMinutes } = await import('../src/session');
    const { defaultProgramme } = await import('../src/data/workouts');
    const html = vTrain();
    expect(html).not.toContain('about an hour');
    expect(html).toContain('Strength · 7 exercises · about 50 min</p>');
    expect(sessionMinutes([])).toBe(0);
    // An empty session of the person's own has no time to give.
    S.prog = defaultProgramme();
    S.prog.s.UA.x = [];
    const empty = vTrain();
    expect(empty).toContain('Strength · 0 exercises</p>');
    expect(empty).not.toContain('about 0 min');
  });
});

describe('the sets per muscle bars', () => {
  it('use their own class, not the one Today draws as a strip', async () => {
    const { vTrain } = await import('../src/views/train');
    const { today } = await import('../src/util');
    const ok = (): SetRow[] => [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: 8, ok: 1 }];
    S.lifts = { s1: { ...session({ bench: ok() }), date: today(), done: 1 } };
    const html = vTrain();
    expect(html).toContain('class="msbar"');
    expect(html).not.toContain('class="mbar"');
  });
});

describe('changing an exercise', () => {
  it('puts your own exercise and Remove above the long list of everything else', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const s = session({});
    const { body } = exchangeSheet(s, 'bench');
    const at = (x: string) => {
      const i = body.indexOf(x);
      expect(i, x).toBeGreaterThanOrEqual(0);
      return i;
    };
    expect(at('Works the same muscles')).toBeLessThan(at('data-form="exown"'));
    expect(at('data-form="exown"')).toBeLessThan(at('Everything else'));
    expect(at('data-act="exdrop"')).toBeLessThan(at('Everything else'));
  });

  it('when adding, offers your own exercise before the list to pick from', async () => {
    const { exchangeSheet } = await import('../src/views/train');
    const { body } = exchangeSheet(session({}), null);
    expect(body.indexOf('data-form="exown"')).toBeGreaterThanOrEqual(0);
    expect(body.indexOf('data-form="exown"')).toBeLessThan(body.indexOf('data-act="exto"'));
    expect(body).not.toContain('data-act="exdrop"');
  });
});

describe('removing or swapping an exercise with sets done', () => {
  // One tap on Remove or a swap used to delete the sets already done, with no way back.
  const done = (n: number): SetRow[] => Array.from({ length: n }, () => ({ kg: 60, r: 8, ok: 1 }));
  const plan: Session['plan'] = [
    ['bench', 3, '5-8', 150],
    ['squat', 3, '5-8', 150],
  ];
  const twoDone = () => session({ bench: [...done(2), ...empty(1)], squat: empty(3) }, plan);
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
    expect(body).toMatch(/data-act="exto" data-k="incline"><b>[^<]*<\/b><small class="armed">Tap again to swap and delete 2 done sets<\/small>/);
    // Another row arms instead, so only one row ever says "Tap again".
    later();
    expect(sureToLose(s, 'bench', 'exto|pushdown')).toBe(false);
    expect(exchangeSheet(s, 'bench').body.match(/Tap again/g)).toHaveLength(1);
    later();
    expect(sureToLose(s, 'bench', 'exto|pushdown')).toBe(true);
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
    expect(vSession(s)).toContain('>Tap again to discard</button>');
    vi.advanceTimersByTime(ARM_MS - 101);
    expect(vSession(s)).toContain('>Tap again to discard</button>');
    vi.advanceTimersByTime(1);
    expect(vSession(s)).toContain('>Discard</button>');
  });
});

describe('logging an activity for a day', () => {
  it('opens on the day it was asked for, and says so when that is not today', async () => {
    const { activitySheet } = await import('../src/views/train');
    const y = activitySheet('2026-11-25', '2026-11-26');
    expect(y.body).toMatch(/name="date"[^>]*value="2026-11-25"/);
    expect(y.sub).toBe('For yesterday · It counts for your week');
    const t = activitySheet('2026-11-26', '2026-11-26');
    expect(t.body).toMatch(/name="date"[^>]*value="2026-11-26"/);
    expect(t.sub).toBe('It counts for your week');
  });
});

describe('the exercise demo button', () => {
  it('starts its spoken name with the words shown on it', async () => {
    const { playerText } = await import('../src/views/train');
    for (const [photo, online] of [[false, true], [false, false], [true, true]] as const) {
      const t = playerText('Barbell bench press', photo, online);
      expect((t.shown + t.sr).startsWith(t.shown)).toBe(true);
      expect(t.sr).toContain('Barbell bench press');
    }
    expect(playerText('Squat', false, true).shown).toBe('Play video');
    expect(playerText('Squat', true, true).shown).toBe('Start position');
  });
});

describe('the programme editor and activity sheet text', () => {
  it('uses Rest (s), Move up and Move down, and the short superset and note lines', async () => {
    const { progSheet, activitySheet } = await import('../src/views/train');
    const b = progSheet('UA').body;
    expect(b).toContain('Rest (s)');
    expect(b).not.toContain('Rest s<');
    expect(b).toContain('>Move up</button>');
    expect(b).toContain('>Move down</button>');
    expect(b).not.toContain('Move earlier');
    expect(b).not.toContain('Move later');
    expect(b).toContain('Superset with next');
    expect(b).not.toContain('Do as a superset');
    expect(b).toContain('Changes start from your next workout. Past workouts stay as they were.');
    for (const m of b.matchAll(/data-act="[xs]move"[^>]*aria-label="([^"]*)">([^<]*)</g)) expect(m[1].startsWith(m[2])).toBe(true);
    // The workout's own Move up and Move down name the workout, so they differ from the exercises' buttons.
    expect([...b.matchAll(/data-act="smove"[^>]*aria-label="([^"]*)"/g)].map((m) => m[1])).toEqual(['Move up: Upper A earlier in the order', 'Move down: Upper A later in the order']);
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
  it('has a hidden drawing, the week circles and every number it had before', async () => {
    const { doneSheet } = await import('../src/views/train');
    const { today } = await import('../src/util');
    const past: Session = { id: 'p0', day: 'UA', date: '2026-01-05', ex: { bench: ok(50) }, t0: 1, t1: 2, done: 1 };
    const now: Session = { ...session({ bench: ok(60) }), id: 's1', date: today(), t1: Date.now(), done: 1 };
    S.lifts = { p0: past, s1: now };
    const { title, body } = doneSheet(now);
    expect(title).toContain('done');
    expect(body).toMatch(/<div class="finart"[^>]*aria-hidden="true">/);
    expect(body).toContain('class="wk tw finwk"');
    expect(body).toMatch(/\d workouts? in the last 7 days/);
    expect(body).toContain('class="r did"');
    expect(body).toContain('kg lifted');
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

describe('sets as chips in a past workout', () => {
  it('shows three stats, then each exercise as a name and one chip per set', async () => {
    const { pastSets } = await import('../src/views/progress');
    const s: Session = {
      id: 'p2', day: 'UA', date: '2026-11-23', t0: 0, t1: 45 * 60000, done: 1,
      plan: [['bench', 3, '5-8', 150], ['plank', 2, '30-45 s', 45]],
      ex: { bench: [{ kg: 100, r: 6, ok: 1 }, { kg: 105, r: 6, ok: 1 }, { kg: 105, r: 5, ok: 0 }], plank: [{ kg: '', r: 40, ok: 1 }] },
    };
    const html = pastSets(s);
    expect(html).toContain('dstats');
    expect(html).toContain('>kg lifted<');
    expect(html).toContain('<span class="sch">100 kg × 6</span><span class="sch best">105 kg × 6</span>');
    expect(html).not.toContain('105 kg × 5');
    expect(html).toContain('<span class="sch">40 s</span>');
    expect(html).toContain('<span class="sr">100 kg × 6, 105 kg × 6</span>');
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
    const s = session(ex, plan);
    S.lifts.s1 = s;
    S.active = 's1';
    return { html: vSession(s), s };
  };
  const cardOf = (html: string, id: string) => html.slice(html.indexOf(`id="${id}"`)).split(/<div class="ex( cur| fin|")[^h]/)[0];

  it('shows a finished exercise as one button with its sets as chips and no inputs', async () => {
    const { exDomId } = await import('../src/views/train');
    const { html } = await card({ bench: done(2), squat: empty(2) });
    const c = cardOf(html, exDomId('bench'));
    expect(c).toContain('data-act="exopen" data-k="bench"');
    expect(c).toContain('aria-label="Barbell bench press, done, 2 sets: open to change"');
    expect(c).toContain('class="sch best"');
    expect(c).not.toContain('<input');
    expect(c).not.toContain('data-act="tickset"');
    expect(c).not.toContain('class="exart"');
    expect(c).not.toContain('>Add set<');
    expect(c).not.toContain('<button class="ghost"');
    expect(c).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*<button/);
  });

  it('opens back to full size with a Fold link, and folds again', async () => {
    const { exDomId } = await import('../src/views/train');
    const { s } = await card({ bench: done(2), squat: empty(2) });
    const { vSession, toggleFold } = await import('../src/views/train');
    expect(toggleFold(s, 'bench')).toBe(true);
    const c = cardOf(vSession(s), exDomId('bench'));
    expect(c).toContain('<input');
    expect(c).toContain('data-act="exopen" data-k="bench">Fold<');
    expect(toggleFold(s, 'bench')).toBe(false);
    expect(cardOf(vSession(s), exDomId('bench'))).not.toContain('<input');
  });

  it('leaves an unfinished exercise as it was, and waits for the reps left question', async () => {
    const { exDomId } = await import('../src/views/train');
    const { html } = await card({ bench: [{ kg: 60, r: 8, ok: 1 }, { kg: 60, r: '', ok: 0 }], squat: empty(2) });
    const c = cardOf(html, exDomId('bench'));
    expect(c).toContain('<input');
    expect(c).not.toContain('exopen');
    expect(c).not.toContain('>Fold<');
  });
});

describe('exercise photos in warm black and white', () => {
  it('tones the photo layers with one class and leaves the video iframe in colour', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles.css', 'utf8');
    const rule = css.match(/\.player i,\.exthumb i\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/filter:grayscale\(1\)/);
    expect(rule).toMatch(/contrast\(/);
    expect(css).not.toMatch(/\.player iframe\{[^}]*filter/);
    expect(css).toMatch(/\.player\{[^}]*border-radius:var\(--rm\)/);
  });

  it('puts a hidden 44 px thumbnail beside the name of an open exercise card', async () => {
    const { vSession } = await import('../src/views/train');
    const s = session({ bench: empty(1), 'u:Goblet squat': empty(1) }, [
      ['bench', 1, '5-8', 150],
      ['u:Goblet squat', 1, '8-12', 90],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    const thumbs = html.match(/<span class="exthumb"[^>]*>/g) ?? [];
    expect(thumbs).toHaveLength(2);
    for (const t of thumbs) expect(t).toContain('aria-hidden="true"');
    expect(html).toContain('<span class="exthumb" aria-hidden="true"><i style="background-image:url(demos/bench.jpg)"></i></span>');
    expect(html).toMatch(/<span class="exthumb" aria-hidden="true"><svg[^>]*data-pose="squat"/);
  });

  it('keeps a folded finished card compact, without a thumbnail', async () => {
    const { vSession } = await import('../src/views/train');
    const s = session({ bench: [{ kg: 60, r: 8, ok: 1 }], squat: empty(1) }, [
      ['bench', 1, '5-8', 150],
      ['squat', 1, '5-8', 150],
    ]);
    S.lifts.s1 = s;
    S.active = 's1';
    const html = vSession(s);
    const fold = html.match(/<div class="ex fin fold[\s\S]*?<\/button><\/div>/)?.[0] ?? '';
    expect(fold).toContain('data-act="exopen"');
    expect(fold).not.toContain('exthumb');
  });
});
