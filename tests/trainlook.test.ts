import { readFileSync, statSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { LIB, PROG } from '../src/data/workouts';
import { SPORTS } from '../src/data/names';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, dayWord, dowOf, today } from '../src/util';

// How Train looks since 29 December 2026 (owner: "make that page look a bit interesting because all I can see is that animated man green radium
// color buttons and black and white text make it apple level classy"): the muscles of every workout on a body, a picture for every muscle and
// every sport, the week as a ring and three meters, the plates on the bar. Every picture shows what is in the log; none is there to decorate.
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const days = await import('../src/views/traindays');
const { trainProgress, sinceLine, monthCard } = await import('../src/views/trainprogress');
const { sessCard, sessRow } = await import('../src/views/pastworkout');
const { dayCard } = await import('../src/views/trainhome');
const { bodyMap, doneSets, litBy } = await import('../src/views/bodymap');
const { barPic, loadBar, sideOfBar } = await import('../src/views/barpic');
const { facts, sportIcon } = await import('../src/views/sporticons');
const { exThumb, showsAs } = await import('../src/illustrations');
const { GROUPS } = await import('../src/muscles');
const { mainMuscle, musclePic } = await import('../src/musclepics');
const { activeDays, monday, trainWeeks } = await import('../src/trainstats');
const { dial } = await import('../src/views/things');
const quick = await import('../src/views/quick');

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const T = today(),
  AGO = addDays(T, -3);
const S = () => app.S;
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event);
const set = (kg: number | '', r: number | '', ok: 0 | 1 = 1): SetRow => ({ kg, r, ok });
const gym = (id: string, date: string, ex: Session['ex'], more: Partial<Session> = {}): Session => {
  const t0 = new Date(`${date}T18:00`).getTime();
  return { id, day: 'UA', date, name: 'Upper body A', plan: Object.keys(ex).map((k) => [k, ex[k].length, '5-8', 150]), ex, t0, t1: t0 + 45 * 60000, done: 1, ...more };
};
const walk = (id: string, date: string, min = 30, name = 'Walk'): Session => ({ id, day: 'other', name, min, date, ex: {}, t0: new Date(`${date}T08:00`).getTime(), done: 1 });
const keep = (...all: Session[]) => (S().lifts = Object.fromEntries(all.map((s) => [s.id, s])));
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
/** What is lit on a side of the body: the number of the muscle in GROUPS, from 1, and how strong. */
const lit = (h: string, side: 'fr' | 'bk') => [...h.match(new RegExp(`<i class="${side}">(.*?)</i>(?=<i class="bk">|</span>)`))![1].matchAll(/--x:(\d+);--o:([\d.]+)/g)].map((m) => [GROUPS[+m[1] - 1], +m[2]] as const);

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.prefs.move = 'gym';
  s.prefs.gymDays = [0, 1, 3, 4];
  app.setState(s);
  app.closeSheet();
  days.freshTrain();
  page.clear();
});

describe('the body beside a workout', () => {
  it('has the muscle that worked most at full strength, a second one at half, and leaves out what hardly worked', () => {
    // Bench press: chest, and shoulders and triceps as second muscles.
    const m = litBy([['bench', 4]]);
    expect(m.get('Chest')).toBe(1);
    expect([...m].every(([g, v]) => g === 'Chest' || v === 0.5)).toBe(true);
    expect(litBy([['bench', 12], ['curl', 1]]).has('Biceps')).toBe(false); // one set of twelve
    expect(litBy([]).size).toBe(0);
    expect(litBy([['bench', 0]]).size).toBe(0);
  });
  it('lights every muscle where the body has it: the chest and the biceps in front, the hips behind', () => {
    const all = bodyMap(new Map(GROUPS.map((g) => [g, 1])));
    const fr = lit(all, 'fr').map(([g]) => g),
      bk = lit(all, 'bk').map(([g]) => g);
    expect(new Set([...fr, ...bk])).toEqual(new Set(GROUPS));
    expect(fr).not.toContain('Hips');
    expect(bk).not.toContain('Chest');
    expect(bk).not.toContain('Biceps');
    expect(all).toMatch(/^<span class="bmap" aria-hidden="true">/); // the words beside it say it
  });
  it('is drawn from one sheet with a column for the body and one for each muscle, in the order of GROUPS', () => {
    expect(readFileSync('scripts/muscles_3d/tiles.mjs', 'utf8')).toContain('bodymap');
    // --x counts from 1: the first column is the body without anything lit.
    const step = css.match(/\.bmap i>i\{[^}]*\}/)?.[0] ?? '';
    expect(step).toContain('var(--x)');
    expect(css).toMatch(/\.bmap[^{]*\{[^}]*bodymap\.webp/);
    // A webp says its own size: 11 columns of one body each.
    const b = readFileSync('src/objects/bodymap.webp');
    const w = b.toString('latin1', 12, 16) === 'VP8X' ? 1 + b.readUIntLE(24, 3) : (b.readUInt16LE(26) & 0x3fff);
    expect(w % 11).toBe(0);
    expect(GROUPS).toHaveLength(10);
    expect(statSync('src/objects/bodymap.webp').size).toBeLessThan(60_000);
  });
  it('shows what was done, not what was planned, once a workout is over', () => {
    const s = gym('g', T, { bench: [set(60, 8)], squat: [set(80, 5, 0)] });
    expect(doneSets(s)).toEqual([['bench', 1], ['squat', 0]]);
    expect(lit(sessRow(s), 'fr').map(([g]) => g)).toContain('Chest');
    expect(lit(sessRow(s), 'fr').map(([g]) => g)).not.toContain('Thighs');
  });
  it('stands beside each workout of the plan with its own muscles, and large on the one that is next', () => {
    tap('trday', AGO); // where a workout of the plan is logged for a day that is over
    const h = train.vTrain();
    tap('trtoday');
    const rows = [...h.matchAll(/data-act="sess" data-k="(UA|LA|UB|LB)">(<span class="bmap".*?<\/span>)<span class="pwt">/g)].map((m) => [m[1], lit(m[2], 'fr').map(([g]) => g)] as const);
    expect(rows.map(([k]) => k)).toEqual(Object.keys(PROG));
    expect(rows[0][1]).toContain('Chest');
    expect(rows[1][1]).toContain('Thighs');
    expect(rows[1][1]).not.toContain('Chest');
  });
});

describe('a picture for every muscle', () => {
  it('is there, and small', () => {
    for (const g of GROUPS) {
      expect(musclePic(g), g).toMatch(new RegExp(`${g.toLowerCase()}[^/]*\\.webp`));
      expect(statSync(`src/objects/muscles/${g.toLowerCase()}.webp`).size, g).toBeLessThan(16_000);
    }
  });
  it('is on the tile that lists its exercises, and the tile says its name and how many there are', () => {
    tap('trfind');
    const h = train.vTrain();
    for (const g of GROUPS) expect(h, g).toMatch(new RegExp(`data-act="exmus" data-k="lib\\|${g}"><span><b>${g}</b><small class="num">\\d+<span class="sr"> exercises</span></small></span><img src="[^"]*${g.toLowerCase()}[^"]*" alt=""`));
  });
  // 22 exercises in a row had the same standing man.
  it('stands for an exercise the man does not show, and the man where the muscle is not known either', () => {
    const bare = Object.keys(LIB).filter((k) => !showsAs(k, (LIB as Record<string, { n: string }>)[k].n));
    expect(bare).toEqual([]); // he shows every one of the app's own
    expect(exThumb('bench', 'Barbell bench press')).not.toContain('mus');
    for (const [n, pic] of [['Clamshell', 'hips'], ['Shrug', 'back'], ['Skull crusher', 'triceps'], ['Nordic curl', 'hamstrings']]) expect(exThumb(`u:${n}`, n), n).toMatch(new RegExp(`class="exthumb mus"[^>]*><img src="[^"]*${pic}`));
    expect(exThumb('u:Wrist curl', 'Wrist curl')).toMatch(/class="exthumb" [^>]*><img src="[^"]*stand/); // the forearms are none of the ten
    expect(exThumb('u:Wobble thing', 'Wobble thing')).toMatch(/class="exthumb" [^>]*><img src="[^"]*stand/);
  });
  it('is of the first muscle an exercise names', () => {
    expect(mainMuscle('Back, biceps')).toBe('Back');
    expect(mainMuscle('Forearms')).toBeNull();
  });
});

describe('a drawing for every sport', () => {
  it('has one for each the app knows, by any of its names, and the heart for the rest', () => {
    const of = (n: string) => sportIcon(n).match(/data-i="(\w+)"/)![1];
    for (const [name, ...words] of SPORTS) for (const w of words) expect(of(w), `${w} as ${name}`).toBe(of(name));
    expect([of('Walk'), of('Treadmill'), of('Run'), of('Cycle'), of('Badminton'), of('Cricket'), of('Swim'), of('Yoga'), of('Stairs')]).toEqual(['walk', 'walk', 'run', 'bike', 'racquet', 'cricket', 'swim', 'yoga', 'stairs']);
    expect(of('Evening walk with Amma')).toBe('walk');
    expect(of('Kho kho')).toBe('heart');
    expect(sportIcon('"><b>x')).not.toContain('<b>');
  });
  it('is not read out, and its licence is in the app', () => {
    expect(sportIcon('Walk')).toMatch(/^<span class="spi" aria-hidden="true"/);
    // A workout logged in minutes has the dumbbell and the green of a workout, as it is counted; the walk of the + menu is the one of Train.
    for (const n of ['Home workout', 'Strength workout', 'Morning gym']) expect(sportIcon(n), n).toMatch(/^<span class="spi wk" aria-hidden="true" data-i="(home|sets)"/);
    expect(quick.QUICK.find((x) => x.act === 'qactivity')).toMatchObject({ icon: sportIcon('Walk'), c: 'water' });
    expect(facts({ sets: '4 sets' })).toMatch(/<svg[^>]*aria-hidden="true"/);
    const licence = readFileSync('public/licences.html', 'utf8');
    expect(licence).toContain('Phosphor Icons');
    expect(licence).toMatch(/Copyright \(c\) 2023 Phosphor Icons/);
  });
});

describe('sets, time and calories of a workout', () => {
  it('leaves out what is not known', () => {
    expect(read(facts({ sets: '4 sets', time: '', fire: '90 to 170 kcal' }))).toBe('4 sets 90 to 170 kcal');
    expect(read(facts({}))).toBe('');
  });
  it('says “about” for calories that were worked out, on a day with one workout as on a day with two', () => {
    // One said “20 kcal” beside “about 5 min”, two said “about 40 kcal”.
    const one = gym('g', T, { bench: [set(60, 8), set(60, 7)] }),
      two = gym('h', T, { row: [set(40, 8)] });
    expect(read(sessCard(one))).toMatch(/\babout \d+ kcal\b/);
    expect(read(sessCard({ ...one, kcal: 132 }))).toMatch(/(?<!about )\b132 kcal\b/); // measured by a watch
    app.S.lifts = { g: one, h: two };
    expect(read(dayCard(T))).toMatch(/\babout \d+ kcal\b/);
  });
  it('is on the card of the day, once', () => {
    const h = read(sessCard(gym('g', T, { bench: [set(60, 8), set(60, 7)] })));
    expect(h).toMatch(/^Chest and back, heavier Edit Chest and back, heavier 2 sets about 5 min about \d+ kcal Barbell bench press 60 kg × 8, 7 Do it again/);
  });
  it('is drawn workout by workout on a day with more than one, each with its own Edit, sets and time', () => {
    // Everything done stood in one list, with “Edit Arms” and “Edit Chest and back, heavier” under it (owner, 30 December 2026).
    app.S.lifts = {
      g: gym('g', T, { bench: [set(60, 8), set(60, 7)], row: [set(40, 10)] }),
      h: { ...gym('h', T, { curl: [set(10, 12)], bench: [set(50, 8)] }, { day: 'own', name: 'Arms' }), t0: new Date(`${T}T20:00`).getTime() },
    };
    const h = dayCard(T),
      says = read(h),
      parts = h.split('<div class="dwk">').slice(1).map(read);
    expect(says).toMatch(/^Upper body 5 sets, about \d+ min, about \d+ kcal /); // all of the day together
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatch(/^Chest and back, heavier 3 sets, about \d+ min Edit Chest and back, heavier Barbell bench press 60 kg × 8, 7 Bent over barbell row 40 kg × 10$/);
    expect(parts[1]).toMatch(/^Arms 2 sets, about \d+ min Edit Arms Dumbbell biceps curl 10 kg × 12 Barbell bench press 50 kg × 8$/);
    expect(h.match(/data-act="pastw" data-k="[gh]"/g)).toHaveLength(2);
    expect(h.match(/<h3>/g)).toHaveLength(2);
    expect(h).not.toContain('dparts');
    // A tap on an exercise opens its page, on a day with one workout as on a day with two.
    expect(h.match(/data-act="exshow"/g)).toHaveLength(4);
    expect(h.match(/<button class="pwx pwb"/g)).toHaveLength(4); // the sets small and grey under the name, as in every list
    expect(sessCard(app.S.lifts.g).match(/data-act="exshow"/g)).toHaveLength(2);
  });
  it('says so on a day with two when one of them has no ticked set', () => {
    app.S.lifts = { g: gym('g', T, { bench: [set(60, 8)] }), h: gym('h', T, { curl: [set(10, 12, 0)] }, { name: 'Arms' }) };
    expect(read(dayCard(T))).toContain('Arms 0 sets Edit Arms No sets were ticked.');
  });
  it('arrives on the first page when something was just logged: a typed line, or a workout once its sheet is closed', () => {
    const home = readFileSync('src/views/trainhome.ts', 'utf8');
    expect(home).toContain("const arrive = () => flash(document.querySelector('#view .tdone'));");
    expect(home).toContain("sheetClosers.push((was) => void (was === 'done' && arrive()));");
    expect(home).toMatch(/openTrain\('day'\);\s*arrive\(\);/);
    expect(css).toContain('.tdone.just{animation:arrive 240ms var(--out)}');
    expect(css).toContain('@keyframes arrive{from{background-color:var(--jar)}}');
    expect(css).toMatch(/\.tdone\.just \.tdk svg path\{stroke-dasharray:26;animation:tickDraw 240ms var\(--out\)\}/);
  });
  it('keeps the name of a workout and its Edit on one row, 48 px high, with a line between two workouts', () => {
    expect(css).toMatch(/\.dwh\{[^}]*display:flex/);
    expect(css).toMatch(/\.dwh \.ghost\{[^}]*min-height:48px/);
    expect(css).toMatch(/\.dwk\{[^}]*border-top:1px solid var\(--rule\)/);
    expect(css).toMatch(/\.hugetext \.dwh\{flex-wrap:wrap\}/);
  });
});

describe('the bar with its plates', () => {
  it('has the plates of the weight, the heaviest inside, for a barbell and nothing else', () => {
    expect(sideOfBar('bench', 100)).toEqual([25, 15]);
    expect(sideOfBar('bench', 20)).toEqual([]);
    expect(sideOfBar('bench', 15)).toBeNull(); // less than the bar weighs
    expect(sideOfBar('curl', 40)).toBeNull();
    const h = barPic([25, 15]);
    expect(h).toMatch(/^<span class="barp" aria-hidden="true" data-side="25,15">/);
    expect(h.match(/class="pl"/g)).toHaveLength(2);
    expect(h.indexOf('height:100%')).toBeLessThan(h.indexOf('height:90%'));
    expect(barPic(null)).toContain(' hidden>');
  });
  it('is beside the line that says the same in words', () => {
    S().lifts.a = { id: 'a', day: 'UA', date: T, name: 'Upper body A', plan: [['bench', 2, '5-8', 150]], ex: { bench: [set(60, '', 0), set(60, '', 0)] }, t0: Date.now(), done: 0 };
    S().active = 'a';
    const h = train.vTrain();
    expect(h).toMatch(/class="barrow"><p class="plates\s+num" aria-live="polite" data-l="Each side">20\u00a0kg, on a 20\u00a0kg\u00a0bar<\/p><span class="barp" aria-hidden="true" data-side="20">/);
  });
});

describe('plates that go on and off', () => {
  /** A bar in the page: its plates move only when they are told to. */
  const bar = (side: string) => {
    let html = '',
      plates: { animate: ReturnType<typeof vi.fn> }[] = [];
    return {
      dataset: { side } as Record<string, string>, hidden: false, isConnected: true,
      set innerHTML(v: string) { html = v; plates = [...v.matchAll(/class="pl"/g)].map(() => ({ animate: vi.fn() })); },
      get innerHTML() { return html; },
      querySelectorAll: () => plates,
      moved: () => plates.map((p) => p.animate.mock.calls.length),
    }; // prettier-ignore
  };
  const put = (b: ReturnType<typeof bar>, side: number[] | null, at = 0) => loadBar(b as unknown as HTMLElement, side, at);
  beforeEach(() => void vi.stubGlobal('matchMedia', () => ({ matches: false })));
  afterEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.useRealTimers();
  });
  it('slides the new ones on, and leaves the ones that stay where they are', () => {
    const b = bar('20');
    put(b, [20, 2.5]);
    expect(b.dataset.side).toBe('20,2.5');
    expect(b.moved()).toEqual([0, 1]);
    put(b, [20, 2.5]);
    expect(b.moved()).toEqual([0, 1]); // nothing is drawn again for the same weight
    put(b, [25]);
    expect(b.moved()).toEqual([1]);
  });
  it('is gone for a weight below the bar, and there again', () => {
    const b = bar('20');
    put(b, null);
    expect([b.hidden, b.innerHTML]).toEqual([true, '']);
    put(b, []);
    expect(b.hidden).toBe(false);
  });
  it('waits until a weight stands: "100" is not 1, 10 and 100', () => {
    vi.useFakeTimers();
    const b = bar('20');
    put(b, null, 260);
    vi.advanceTimersByTime(100);
    put(b, [25, 15], 260);
    vi.advanceTimersByTime(200);
    expect(b.dataset.side).toBe('20');
    vi.advanceTimersByTime(100);
    expect(b.dataset.side).toBe('25,15');
  });
});

describe('this week', () => {
  const week = () => read(trainProgress()).replace(/^.*?(?=This week)/, '').split(/Sets a week|Minutes a week|Strength|All workouts|January|February|March|April|May|June|July|August|September|October|November|December/)[0].trim();
  const MON = monday(T),
    left = 7 - dowOf(T),
    days2 = `${left} ${left === 1 ? 'day' : 'days'} left`;
  it('for someone who trains: how many of the workouts that were planned, the days that are left, and three meters', () => {
    keep(gym('g', T, { bench: [set(60, 8), set(60, 8)] }), walk('w', T, 40), gym('b', addDays(MON, -5), { bench: [set(60, 8)] }), walk('v', addDays(MON, -5), 25));
    expect(week()).toBe(`This week 1 of 4 workouts 960 kg lifted in all ${days2} 2 Sets last week 1 5 min Workouts last week 5 40 min Walk or sport last week 25`);
  });
  it('says none before there are any, and leaves out what never was', () => {
    keep(gym('b', addDays(MON, -5), { pushup: [set('', 12)] }));
    expect(week()).toBe(`This week 0 of 4 workouts ${days2} 0 Sets last week 1 0 min Workouts last week 5`);
  });
  it('is a tick once all of them are done, and says it plainly when there were more', () => {
    const now = T;
    vi.setSystemTime(new Date(`${addDays(MON, 5)}T18:00`)); // Saturday
    keep(...[0, 1, 2, 3].map((i) => gym(`g${i}`, addDays(MON, i), { bench: [set(60, 8)] })));
    expect(week()).toMatch(/^This week 4 of 4 workouts 1,920 kg lifted in all 4 Sets/);
    expect(trainProgress()).toMatch(/<span class="c done"><svg/);
    keep(...[0, 1, 2, 3, 4].map((i) => gym(`g${i}`, addDays(MON, i), { bench: [set(60, 8)] })));
    expect(week()).toMatch(/^This week 5 workouts, 4 planned /);
    // Two on one day are one of the four days that were planned.
    keep(...[0, 0, 1].map((n, i) => gym(`g${i}`, addDays(MON, n), { bench: [set(60, 8)] })));
    expect(week()).toMatch(/^This week 2 of 4 workouts 1,440 kg lifted in all /);
    vi.setSystemTime(new Date(`${now}T18:00`));
  });
  it('has no ring where no workout is planned', () => {
    S().prefs.gymDays = [];
    keep(gym('g', T, { bench: [set(60, 8)] }));
    expect(week()).toMatch(/^This week 1 workout 480 kg lifted in all 1 Sets/);
    expect(trainProgress()).not.toContain('wk-gym');
  });
  it('for someone who only walks: the minutes, and on how many days', () => {
    S().prefs.move = 'walk';
    keep(walk('a', T, 30), walk('b', T, 20), walk('c', addDays(MON, -2), 60), walk('d', addDays(MON, -3), 45));
    expect(week()).toBe('This week 50 min of walks and sport 1 day Last week: 2 times, 105 min');
    expect(activeDays(T)).toBe(1);
    expect(read(trainProgress())).toContain('Minutes a week');
    // One workout, some weeks ago: the walks stayed away and "0 workouts" stood there for the next eight weeks (29 December 2026).
    keep(walk('a', T, 30), walk('b', T, 20), gym('g', addDays(MON, -20), { bench: [set(60, 8)] }));
    expect(week()).toBe('This week 50 min of walks and sport 1 day');
    expect(sinceLine(T)).toBe('2 walks and sports so far');
    keep(gym('g', T, { bench: [set(60, 8)] }));
    expect(week()).toMatch(/^This week 1 workout 480 kg lifted in all 1 Sets/);
    expect(sinceLine(T)).toBe('1 workout so far');
  });
  it('is one ring in as many parts as there are workouts to do', () => {
    expect((dial('x', 0.5, 'var(--pro)', '', 4).match(/<path transform="rotate/g) ?? []).length).toBe(4);
    expect(dial('x', 0.5, 'var(--pro)', '')).not.toContain('rcut');
    expect(dial('x', 0.5, 'var(--pro)', '', 1)).not.toContain('rcut'); // one part has no cut
  });
  it('knows how long the workouts took, where that is known', () => {
    keep(gym('g', T, { bench: [set(60, 8)] }), gym('h', T, { bench: [set(60, 8)] }, { t1: undefined }));
    expect(trainWeeks(T, 1)[0]).toMatchObject({ gym: 1, sets: 2, took: 10 });
  });
  it('has the weeks beside each other from the second one on: before that there is nothing to compare', () => {
    keep(gym('g', T, { bench: [set(60, 8)] }));
    expect(trainProgress()).not.toContain('Sets a week');
    keep(gym('g', T, { bench: [set(60, 8)] }), gym('b', addDays(MON, -5), { bench: [set(60, 8), set(60, 8)] }));
    const h = trainProgress();
    expect(h).toContain('Sets a week');
    // The column of a week is as high as its sets, and a week without any has none. The best one leaves room for its surface.
    const high = (x: string) => [...x.matchAll(/<i style="height:(\d+)%"><\/i>/g)].map((m) => +m[1]);
    expect(high(h)).toEqual([94, 47]);
    expect(h).toContain('<div class="w8" aria-hidden="true">');
    // A week without a set is a thin line at the bottom, not an empty black tube as tall as a full one (owner, 30 December 2026).
    const weeks = [...h.slice(h.indexOf('<div class="w8"')).split('</div>')[0].matchAll(/<span(?: class="([^"]*)")?><b class="num">(\d*)<\/b>/g)].map((m) => [(m[1] ?? '').includes('none'), m[2] === '']);
    expect(weeks).toHaveLength(8);
    for (const [none, empty] of weeks) expect(none).toBe(empty);
    expect(weeks.some(([none]) => none)).toBe(true);
    expect(css).toMatch(/\.w8 \.none \.w8t\{height:8px;background:var\(--track\)\}/);
    // Minutes of walks are in the colour of walks.
    S().prefs.move = 'walk';
    keep(walk('a', T, 30), walk('b', addDays(MON, -5), 60));
    expect(high(trainProgress())).toEqual([94, 47]);
    expect(trainProgress()).toContain('<div class="w8 sea" aria-hidden="true">');
  });
});

describe('the marks of the days', () => {
  it('are the same in the week and in the month: a disc for a workout, a ring for a walk or sport, both for both', () => {
    const [a, b] = [T, addDays(T, -1)];
    keep(gym('g', a, { bench: [set(60, 8)] }), walk('w', a), walk('v', b));
    const strip = days.trainStrip(T),
      cell = (d: string) => strip.match(new RegExp(`data-k="${d}"[^>]*>.*?<span class="r ([^"]*)"`))![1];
    expect(cell(a)).toBe('did act');
    expect(cell(b)).toMatch(/act$/);
    expect(cell(addDays(T, -2))).not.toContain('act');
    const m = monthCard(T);
    expect(m).toMatch(new RegExp(`class="cday gym act tdy" data-act="trday" data-k="${a}" aria-label="[^"]*, workout and walk or sport"`));
    if (b.slice(0, 7) === a.slice(0, 7)) expect(m).toMatch(new RegExp(`class="cday act" data-act="trday" data-k="${b}"`));
    expect(m).toMatch(/<i class="kg"><\/i>Workout, 1 day<.*?<i class="ka"><\/i>Walk or sport, [12] days?</);
  });
  it('are drawn with a border and a ground, never a shadow, and the ring of a walk is in the colour of water', () => {
    expect(css).toMatch(/\.trwk \.r\.act\{[^}]*border-color:var\(--water\)/);
    expect(css).toMatch(/\.cday\.act i\{[^}]*var\(--water\)/);
    expect(css).toMatch(/\.trwk \.r\.did\.act\{[^}]*background-clip:content-box/);
    expect(css).toMatch(/\.cday\.gym\.act i\{[^}]*background-clip:content-box/);
  });
});

describe('the rest between sets', () => {
  it('is counted in the colour of time, and in lime for its last seconds', () => {
    expect(css).toMatch(/\.prog,\.rest,\.dial\{[^}]*--fat:#9EA8FF/);
    expect(css).toMatch(/\.rbar\{[^}]*background-color:var\(--fat\)/);
    expect(css).toMatch(/\.rest\.soon \.rbar\{background-color:var\(--pro\)\}/);
  });
});

describe('the line under the title', () => {
  const sub = () => train.trainHead().sub;
  it('belongs to the part that is on show', () => {
    keep(gym('g', AGO, { bench: [set(60, 8)] }), gym('h', addDays(T, -9), { bench: [set(60, 8)] }));
    expect(sub()).toBe('1 of 4 workouts in the last 7 days');
    tap('trpart', 'progress');
    expect(sub()).toMatch(/^2 workouts since \d+\s\w+/);
    tap('trfind');
    expect(sub()).toBe('Exercises, workouts, or what you did');
    tap('trday', AGO);
    expect(train.trainHead().title).toBe('3 days ago');
  });
  it('counts workouts, and walks only where there are no workouts', () => {
    expect(sinceLine(T)).toBe('Nothing logged yet');
    keep(gym('g', T, { bench: [set(60, 8)] }), walk('w', addDays(T, -5)));
    expect(sinceLine(T)).toBe('1 workout so far');
    keep(walk('w', T));
    expect(sinceLine(T)).toBe('1 walk or sport so far');
    keep(walk('w', T), walk('v', addDays(T, -5)));
    expect(sinceLine(T)).toMatch(/^2 walks and sports since /);
    keep({ ...gym('n', T, { bench: [set(60, 8)] }), done: 0 });
    expect(sinceLine(T)).toBe('Nothing logged yet'); // one that is not over
  });
});

describe('a row of a workout', () => {
  // "Yester-day", "Sat 26 De-c" and "Count-ed by your phone" at 320 px.
  it('never cuts a word in two: both sides keep their longest word whole', () => {
    expect(css).toMatch(/\.pwt[^{]*\{[^}]*min-width:min-content/);
    expect(css).toMatch(/\.pwr[^{]*\{[^}]*min-width:min-content/);
  });
  it('says the day in a list of many days, and what it burned on its own day', () => {
    const s = gym('g', AGO, { bench: [set(60, 8)] });
    expect(read(sessRow(s))).not.toContain('kcal');
    expect(read(sessRow(s, false))).toMatch(/kcal/);
    expect(read(sessRow(walk('w', AGO, 25)))).toMatch(/^Walk .* 25 min \. See or fix it$/);
    expect(dayWord(AGO)).toBeTruthy();
  });
});

vi.setConfig({ testTimeout: 10000 });
