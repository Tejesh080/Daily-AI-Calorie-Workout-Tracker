import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, microTargets, type NKey } from '../src/nutrients';
import { defaultState, type Entry, type Slot } from '../src/state';
import { addDays, nice } from '../src/util';

// Today as the owner approved it on 24 December 2026 (direction B, refined): the calorie card with one line on the
// nutrients, what was eaten as a quiet diary with the same round + for every meal, and water, steps and weight in one
// small card. Nothing on Today suggests or plans a meal.
const page = standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const food = await import('../src/views/food');

const T = '2026-12-24';
const PROFILE = { sex: 'm' as const, age: 30, heightCm: 178, startKg: 90, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' as const };
const v = (kcal: number, extra: Partial<Record<NKey, number>> = {}) => NKEYS.map((k) => (k === 'kcal' ? kcal : (extra[k] ?? 0)));
let n = 0;
const at = (day: string, slot: Slot, name: string, kcal: number, hour: number, extra: Partial<Record<NKey, number>> = {}): Entry => ({ id: `e${++n}`, slot, name, fid: null, g: 100, v: v(kcal, extra), t: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime() });
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
/** The part of the page that one meal is drawn in. */
const meal = (html: string, name: string) => html.split('<li class="dmeal').find((p) => p.includes(`>${name}</span>`)) ?? '';
const isOpen = (html: string, name: string) => meal(html, name).includes('aria-expanded="true"');
const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => css.split('\n').filter((l) => l.startsWith(`${sel}{`)).map((l) => l.slice(sel.length + 1, l.lastIndexOf('}'))).join(';');

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T20:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { ...PROFILE };
  s.targets = { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 };
  s.prefs.plan = true;
  app.setState(s);
  app.closeSheet();
  today.foldAll();
  today.showDay(null);
  return () => vi.useRealTimers();
});

/** Yesterday and the days before have food, today breakfast and lunch. */
function someDays() {
  for (let i = 1; i <= 5; i++) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Poha', 250, 8), at(addDays(T, -i), 'b', 'Chai', 55, 8), at(addDays(T, -i), 'd', 'Roti', 300, 20)] };
  app.S.days[T] = { e: [at(T, 'b', 'Paneer cheela', 435, 8), at(T, 'b', 'Chai', 55, 8), at(T, 'l', 'Roti', 145, 13), at(T, 'l', 'Dal tadka', 182, 13)] };
}

describe('Today without suggestions', () => {
  it('offers no meal, plan dish, workout, week card or second nutrient card', () => {
    someDays();
    app.S.prefs.move = 'gym';
    const h = today.vToday();
    for (const gone of ['data-act="idea"', 'data-act="plate"', 'data-act="plswap"', 'data-act="plhide"', 'data-act="start"', 'data-act="sameyday"', 'data-act="logrest"', 'class="nmi', 'Suggested', 'Next: ', 'Same as', 'class="card nut"', 'ckmini', 'class="card mlist"'])
      expect(h, gone).not.toContain(gone);
    expect(h).not.toMatch(/>Log (breakfast|lunch|snacks|dinner)</);
  });
});

describe('the diary', () => {
  it('has a + for every meal, and no Log button', () => {
    someDays();
    const h = today.vToday();
    for (const k of ['b', 'l', 's', 'd']) expect(h.match(new RegExp(`data-act="logslot" data-k="${k}"`, 'g')), k).toHaveLength(1);
    expect(h).toContain('aria-label="Add food to breakfast"');
    expect(meal(h, 'Dinner')).toContain('<span class="sr">, add food</span>');
  });
  it('shows the calories of each meal with food, and only the last one eaten opened', () => {
    someDays();
    const h = today.vToday();
    expect(meal(h, 'Breakfast')).toContain('490<span class="sbu"> kcal</span>');
    expect(isOpen(h, 'Lunch')).toBe(true);
    expect(meal(h, 'Lunch')).toContain('Dal tadka');
    expect(isOpen(h, 'Breakfast')).toBe(false);
    expect(meal(h, 'Breakfast')).not.toContain('Paneer cheela');
    expect(meal(h, 'Dinner')).not.toContain('aria-expanded');
  });
  it('opens and closes a meal with a tap, and leaves it that way', () => {
    someDays();
    today.vToday();
    tap('mealopen', 'b');
    let h = today.vToday();
    expect(isOpen(h, 'Breakfast')).toBe(true);
    expect(isOpen(h, 'Lunch')).toBe(true);
    tap('mealopen', 'l');
    h = today.vToday();
    expect(isOpen(h, 'Lunch')).toBe(false);
    expect(isOpen(today.vToday(), 'Lunch')).toBe(false);
  });
  it('opens a meal that food was just added to, also on a day where it is not the latest', () => {
    someDays();
    const y = addDays(T, -1);
    today.showDay(y);
    expect(isOpen(today.vToday(), 'Dinner')).toBe(true);
    app.S.days[y].e.push(at(y, 'b', 'Banana', 90, 8));
    expect(isOpen(today.vToday(), 'Breakfast')).toBe(true);
  });
  it('gives an open meal one quiet button to move, copy or save it', () => {
    someDays();
    let h = today.vToday();
    expect(meal(h, 'Lunch')).toContain('data-act="mealmore" data-k="l">Move, copy or save<span class="sr"> lunch</span>');
    app.S.days[T].e = [at(T, 'l', 'Roti', 145, 13)];
    today.foldAll();
    h = today.vToday();
    expect(meal(h, 'Lunch')).toContain('data-act="mealmove" data-k="l">Move or copy<span class="sr"> lunch</span>');
  });
  it('says what to do on the very first day, and not on a later empty one', () => {
    expect(today.vToday()).toContain('Nothing logged yet. Tap + beside a meal to add food.');
    app.S.days[addDays(T, -1)] = { e: [at(addDays(T, -1), 'b', 'Poha', 250, 8)] };
    expect(today.vToday()).not.toContain('Nothing logged yet.');
  });
});

describe('the nutrient line in the calorie card', () => {
  const limit = (key: NKey) => microTargets(PROFILE, app.S.targets).find((m) => m.key === key)!.v;
  const card = () => today.vToday().match(/<section class="card hero[\s\S]*?<\/section>/)![0];
  const eat = (extra: Partial<Record<NKey, number>>) => (app.S.days[T] = { e: [at(T, 'l', 'Food', 500, 13, extra)] });

  it('is not there before anything was eaten', () => {
    expect(card()).not.toContain('class="nfoot');
  });
  it('says what is past a limit, close to one, or that nothing is too high, and opens the nutrients', () => {
    eat({ satfat: limit('satfat') * 1.2, sodium: 100, fibre: 5 });
    expect(card()).toContain('class="nfoot over" data-act="nutri" data-k="n"><span><i class="ndot" aria-hidden="true"></i>Too much saturated fat</span>');
    today.foldAll();
    eat({ satfat: limit('satfat') * 0.95, sodium: 100, fibre: 5 });
    expect(card()).toContain('<span><i class="ndot" aria-hidden="true"></i>Saturated fat is close to its limit</span>');
    eat({ satfat: 2, sodium: 100, fibre: 5 });
    expect(card()).toContain('<span>Nutrients: nothing too high</span>');
  });
});

describe('the mark beside the nutrient words', () => {
  it('is an element inside them: an old browser cannot put space after a dot drawn by the stylesheet', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).not.toMatch(/\.nfoot[^{]*::before/);
    expect(css).toMatch(/\.ndot\{[^}]*margin-right:\d+px/);
  });
});

describe('the week’s suggestion', () => {
  /** Flat weigh-ins for 5 weeks and food on each of the last 7 days: the check-in says to lower the target. */
  function flatWeeks() {
    for (let i = 1; i <= 35; i++) app.S.weights[addDays(T, -i)] = 90;
    for (let i = 1; i <= 7; i++) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Food', 2150, 8)] };
  }
  it('is one line under the calorie card, only in a week that has one', () => {
    someDays();
    expect(today.vToday()).not.toContain('class="wkline"');
    flatWeeks();
    const h = today.vToday();
    expect(h).toContain('class="wkline" data-act="ckweek"><span>Your week has a suggestion</span>');
    expect(h.indexOf('class="wkline"')).toBeLessThan(h.indexOf('class="diary"'));
  });
  it.each([
    ['eating less', 0, 'Lower target to'],
    ['eating more', 1.6, 'Raise target to'],
  ])('is applied on Progress with one tap, %s', async (_name, drop, words) => {
    const { vProgress } = await import('../src/views/progress');
    flatWeeks();
    for (let i = 1; i <= 35; i++) app.S.weights[addDays(T, -i)] = +(100 - (drop / 7) * (35 - i)).toFixed(2);
    const k = vProgress().match(new RegExp(`data-act="ckset" data-k="(\\d+)">${words}`))?.[1];
    expect(k, words).toBeDefined();
    tap('ckset', k!);
    expect(app.S.targets.kcal).toBe(Number(k));
    expect(Number(k)).not.toBe(2240);
  });
  it('goes to Progress and is then left alone for a week', () => {
    flatWeeks();
    today.vToday();
    tap('ckweek');
    expect(location.hash).toContain('progress');
    location.hash = '#today';
    expect(today.vToday()).not.toContain('class="wkline"');
  });
});

describe('water, steps and weight', () => {
  it('stand in one small card, with a glass of water in one tap', () => {
    app.S.days[T] = { e: [], w: 750, st: 4200 };
    app.S.weights[addDays(T, -1)] = 84.5;
    const h = today.vToday();
    const box = h.match(/<section class="card habits"[\s\S]*?<\/section>/)![0];
    expect(box).toContain('data-act="h2oadd" data-k="250" aria-label="Add a glass of water, 250 ml"');
    expect(box).toContain('data-act="h2oopen"');
    expect(box).toContain('data-act="stopen"');
    expect(box).toContain('data-act="wopen"');
    expect(box).toContain('of 2\u00a0L');
    expect(box).toContain('of 10,000');
    expect(box).toContain('8.5\u00a0kg to\u00a0goal');
    expect(h).not.toContain('data-act="h2osub"');
    expect(h).not.toContain('data-k="500"');
  });
});

describe('the log sheet, now that Today suggests nothing', () => {
  it('offers the meal you usually eat at this time first, in one tap', () => {
    for (const i of [2, 4, 6]) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Poha', 250, 8), at(addDays(T, -i), 'b', 'Chai', 55, 8)] };
    app.S.days[addDays(T, -1)] = { e: [at(addDays(T, -1), 'b', 'Idli', 200, 8)] };
    food.openLog('b', T);
    const h = page.html();
    expect(h).toContain('Same again');
    expect(h).toContain('Your usual, 2&nbsp;foods, 305&nbsp;kcal');
    expect(h).toContain(`data-act="fcopy" data-k="${addDays(T, -2)}"`);
    expect(h).toContain('Same breakfast as yesterday');
    expect(h.indexOf('Same again')).toBeLessThan(h.indexOf('You eat these often') === -1 ? h.length : h.indexOf('You eat these often'));
    tap('fcopy', addDays(T, -2));
    expect(app.S.days[T].e.map((x) => x.name)).toEqual(['Poha', 'Chai']);
  });
  it('does not offer a meal eaten only once, nor the same one twice', () => {
    for (const i of [1, 3]) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Poha', 250, 8)] };
    app.S.days[addDays(T, -5)] = { e: [at(addDays(T, -5), 'b', 'Dosa', 300, 8)] };
    food.openLog('b', T);
    expect(page.html()).not.toContain('Your usual,');
  });
});

describe('the plan switch', () => {
  it('is gone from Meals and Settings, since Today shows no plan', () => {
    for (const f of ['../src/views/meals.ts', '../src/views/settings.ts']) expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toContain('plantoggle');
  });
});

// A second pass over Stage 1, on 24 December: a meal could get food and stay closed, rows of the log sheet moved under
// the finger, long names broke in two, and the water + lay over the words beside it.
describe('a meal that got food is open', () => {
  it('also when the food was moved there from another meal', () => {
    someDays();
    today.vToday();
    app.S.days[T].e.find((e) => e.name === 'Dal tadka')!.slot = 'd';
    expect(isOpen(today.vToday(), 'Dinner')).toBe(true);
  });
  it('also when it went to a day Today had not drawn yet', () => {
    someDays();
    today.vToday();
    const y = addDays(T, -1);
    app.S.days[y].e.push(at(y, 'b', 'Egg', 90, 8));
    today.showDay(y);
    expect(isOpen(today.vToday(), 'Breakfast')).toBe(true);
  });
  it('also when it was added from another screen, with the time it was eaten before', () => {
    someDays();
    today.vToday();
    today.foldAll();
    app.S.days[T].e.push(at(T, 'b', 'Idli', 120, 8));
    expect(isOpen(today.vToday(), 'Breakfast')).toBe(true);
  });
  it('also when it was added before Today was first drawn, because start-up takes a look at the log', () => {
    someDays();
    today.seeDiary();
    app.S.days[T].e.push(at(T, 'b', 'Idli', 120, 8));
    expect(isOpen(today.vToday(), 'Breakfast')).toBe(true);
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/setState\(data\);\s*seeDiary\(\);/);
  });
  it('but not for food that came with other data, such as a restored backup', () => {
    someDays();
    today.vToday();
    today.foldAll();
    const s = defaultState();
    s.profile = { ...PROFILE };
    s.days[T] = { e: [at(T, 'b', 'Poha', 250, 8), at(T, 'l', 'Roti', 145, 13)] };
    app.replaceState(s);
    const h = today.vToday();
    expect(isOpen(h, 'Lunch')).toBe(true);
    expect(isOpen(h, 'Breakfast')).toBe(false);
  });
});

describe('the log sheet holds its rows while foods are added', () => {
  const own = (id: string, name: string, kcal: number) => ({ id, name, src: 'u' as const, v: v(kcal), portions: [['1 plate', 100] as [string, number]] });
  /** Yesterday's breakfast was poha and chai; egg is eaten most. Today's breakfast is still empty. */
  function open() {
    const y = addDays(T, -1);
    app.S.days[y] = { e: [at(y, 'b', 'Poha', 250, 8), at(y, 'b', 'Chai', 55, 8)] };
    app.S.recent = [own('u-egg', 'Egg boiled', 155), own('u-poha', 'Poha', 250), own('u-chai', 'Chai', 55)];
    app.S.used = { 'u-egg': [3, 100, 3], 'u-poha': [2, 100, 2], 'u-chai': [2, 100, 1] };
    food.openLog('b', T);
  }
  const names = () => (app.S.days[T]?.e ?? []).map((e) => e.name);

  it('keeps “Same again” where it was after the + of a food', () => {
    open();
    tap('fquick', '0');
    const h = page.html();
    expect(names()).toEqual(['Egg boiled']);
    expect(h).toContain('Same breakfast as yesterday');
    expect(h.indexOf('Same again')).toBeGreaterThan(-1);
    expect(h.indexOf('Same again')).toBeLessThan(h.indexOf('You eat these often'));
  });
  it('then copies only what is not in the meal yet', () => {
    open();
    tap('fquick', '1');
    expect(page.html()).toContain('<span>1&nbsp;more, 55&nbsp;kcal</span></small>');
    tap('fcopy', 'slot');
    expect([...names()].sort()).toEqual(['Chai', 'Poha']);
  });
  it('says Added once all of it is in, and adds nothing twice', () => {
    open();
    tap('fquick', '1');
    tap('fquick', '2');
    expect(page.html()).toContain('aria-label="Added: Same breakfast as yesterday"');
    tap('fcopy', 'slot');
    expect([...names()].sort()).toEqual(['Chai', 'Poha']);
  });
  it('takes a fresh look when the sheet is opened again', () => {
    open();
    tap('fquick', '0');
    food.openLog('b', T);
    expect(page.html()).not.toContain('Same breakfast as yesterday');
  });
});

describe('a long name in the diary', () => {
  it('keeps its words whole: the calories go under it, and the name gets the whole row', () => {
    expect(rule('.diary .mfood')).not.toContain('nowrap');
    expect(rule('.diary .mfood')).toContain('padding:9px 0');
    expect(rule('.diary .mfood>.num')).toContain('margin-right:50px');
  });
});

describe('the amount of a food in the diary', () => {
  it('stands at the edge of the name when it drops under it', () => {
    // The wider gap was a margin of the amount and went to the next line with it: "150 g" stood 4 px to the right.
    expect(rule('.diary .mfood .mn small')).not.toContain('margin');
    expect(rule('.wsp')).toBe('padding-right:4px');
    const src = readFileSync('src/views/today.ts', 'utf8');
    expect(src.match(/<span class="wsp"> <\/span><small class="num">/g)).toHaveLength(2);
  });
});

describe('a step count of six figures', () => {
  it('is set smaller, so it stays in its cell', () => {
    app.S.days[T] = { e: [], st: 100000 };
    expect(today.habits(T)).toContain('<b class="num long">');
    app.S.days[T].st = 99999;
    expect(today.habits(T)).not.toContain('num long');
    expect(rule('.habv b.long')).toContain('font-size:var(--fs-');
  });
});

describe('the tick of a goal on the water and steps card', () => {
  it('stays with the last word', () => {
    app.S.days[T] = { e: [], st: 12000, w: 2500 };
    const h = today.habits(T);
    expect(h).toContain('Goal <span class="nw">reached<svg');
    expect(h).toMatch(/of <span class="nw">2(&nbsp;|\s)L<svg/);
  });
});

describe('the + of the water cell', () => {
  it('has its room above the button, not over the words under and beside it', () => {
    const b = rule('.radd.habp'),
      a = rule('.radd.habp::after');
    const px = (r: string, k: string) => Number(r.match(new RegExp(`(?:^|;)${k}:(-?\\d+)px`))?.[1]);
    expect(px(a, 'height')).toBeGreaterThanOrEqual(48);
    expect(px(a, 'width')).toBeGreaterThanOrEqual(48);
    // Its lower edge is the button's own.
    expect(px(a, 'top') + px(a, 'height')).toBe(px(b, 'height'));
    expect(px(a, 'left')).toBeGreaterThanOrEqual(-6);
    expect(a).toContain('transform:none');
    // The next cell is drawn after this one and would take the strip the two share.
    expect(b).toContain('z-index:1');
  });
  it('leaves “Water” whole on a narrow phone, and the next cell’s words too', () => {
    const px = (r: string, k: string) => Number(r.match(new RegExp(`(?:^|;)${k}:(-?\\d+)px`))?.[1]);
    const b = rule('.tight .radd.habp'),
      a = rule('.tight .radd.habp::after');
    // A smaller button at the cell's very edge, in a cell with a little more room.
    expect(b).toContain('right:0');
    expect(rule('.tight .hab.water')).toMatch(/flex-grow:1\.\d+/);
    // Its lower edge is still the button's own.
    expect(px(rule('.radd.habp::after'), 'top') + px(a, 'height')).toBe(px(b, 'height'));
    // What the room to tap reaches past the button, to the right, is no more than the next cell's padding.
    expect(rule('.tight .hab')).toBe('padding:0 8px');
    expect(px(rule('.radd.habp::after'), 'width') - px(b, 'width') + px(a, 'left')).toBeLessThanOrEqual(8);
    // Stacked one under the other there is room, and the button is as on other phones.
    expect(rule('.bigtext .radd.habp')).toContain('width:32px');
  });
});

describe('a workout left open from an earlier day', () => {
  it('is named with that day at the top of Train', async () => {
    const { trainHead } = await import('../src/views/train');
    const y = addDays(T, -1);
    app.S.lifts.w1 = { id: 'w1', day: 'UA', date: y, ex: {}, t0: new Date(`${y}T18:00:00`).getTime(), done: 0 };
    app.S.active = 'w1';
    expect(trainHead().sub).toContain(nice(y));
    expect(trainHead().sub).toContain('started');
  });
});

// A third look, the same day, by reviewers trying to break those fixes.
describe('“Same again” reads the log as it is now', () => {
  const Y = addDays(T, -1);
  const own = (id: string, name: string, kcal: number) => ({ id, name, src: 'u' as const, v: v(kcal), portions: [['1 plate', 100] as [string, number]] });
  const names = () => (app.S.days[T]?.e ?? []).map((e) => e.name);
  /** The log sheet on today's lunch, a food logged to yesterday's from it, and back to today. */
  function logToYesterday(f: ReturnType<typeof own>) {
    app.S.recent = [f];
    app.S.used = { [f.id]: [3, 100, 1] };
    food.openLog('l', T);
    tap('fday', Y);
    tap('fquick', '0');
    tap('fday', T);
  }

  it('drops a row whose food was taken back, and never says Added for it', () => {
    logToYesterday(own('u-poha', 'Poha', 500));
    expect(page.html()).toContain('Same lunch as yesterday');
    tap('fundo');
    for (const gone of ['Same lunch as yesterday', 'Copy all of yesterday', '0 foods']) expect(page.html()).not.toContain(gone);
  });
  it('lists and copies what was added to that day just now', () => {
    app.S.days[Y] = { e: [at(Y, 'l', 'Roti', 145, 13)] };
    logToYesterday(own('u-dal', 'Dal', 270));
    expect(page.html()).toContain('<b>Same lunch as yesterday</b><small class="same">2&nbsp;foods, 415&nbsp;kcal</small>');
    tap('fcopy', 'slot');
    expect([...names()].sort()).toEqual(['Dal', 'Roti']);
  });
  it('says “the day before” once midnight has passed with the sheet open', () => {
    app.S.days[Y] = { e: [at(Y, 'd', 'Roti', 145, 21)] };
    food.openLog('d', T);
    expect(page.html()).toContain('Same dinner as yesterday');
    vi.setSystemTime(new Date(`${addDays(T, 1)}T00:05:00`));
    app.dayChanged(T);
    expect(page.html()).toContain('Same dinner as the day before');
  });
  it('says how many are left to add in a usual meal, on one short line', () => {
    for (let i = 2; i <= 5; i++) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Poha', 250, 8), at(addDays(T, -i), 'b', 'Chai', 55, 8)] };
    app.S.days[Y] = { e: [at(Y, 'b', 'Idli', 120, 8)] };
    app.S.recent = [own('u-chai', 'Chai', 55)];
    app.S.used = { 'u-chai': [3, 100, 1] };
    food.openLog('b', T);
    expect(page.html()).toContain('<small class="same">Your usual, 2&nbsp;foods, 305&nbsp;kcal</small>');
    tap('fquick', '0');
    // A line longer than the whole meal's took a second line at large text, and a shorter one gave one up: the whole line
    // keeps its room under the new one, unseen, so no row moves.
    expect(page.html()).toContain('<small class="same room"><span aria-hidden="true">Your usual, 2&nbsp;foods, 305&nbsp;kcal</span><span>Your usual, 1&nbsp;more, 250&nbsp;kcal</span></small>');
    // Figures of one width, or “300” is wider than “411”, and a line with fewer calories wraps where the whole one did not.
    expect(rule('.ri small.same')).toContain('font-variant-numeric:tabular-nums');
    expect(rule('.ri small.room>span')).toContain('grid-area:1/1');
    expect(rule('.ri small.room>span[aria-hidden]')).toContain('visibility:hidden');
  });
  /** What the list shows: it is redrawn on its own when the meal or the search changes. */
  const list = () => page.byId('fres')?.innerHTML || page.html();
  const dal = () => {
    app.S.days[Y] = { e: [at(Y, 'l', 'Roti', 145, 13)] };
    app.S.recent = [own('u-dal', 'Dal', 270)];
    app.S.used = { 'u-dal': [3, 100, 1] };
  };
  it('offers the rows when a food went in before the list was first drawn', () => {
    dal();
    food.openLog('b', T);
    tap('fpick', '0');
    tap('fslot', 'l'); // the meal chip on the food's own screen
    tap('faddmore');
    expect(list()).toContain('<b>Same lunch as yesterday</b>');
  });
  it('keeps them when the sheet goes to another meal and back', () => {
    dal();
    food.openLog('l', T);
    tap('fquick', '0');
    tap('fslot', 'd');
    tap('fslot', 'l');
    expect(list()).toContain('<b>Same lunch as yesterday</b>');
  });
  it('takes a “Calories only” of another size for another food', () => {
    app.S.days[Y] = { e: [{ ...at(Y, 'l', 'Calories only', 900, 13), g: null }] };
    food.openLog('l', T);
    app.S.days[T] = { e: [{ ...at(T, 'l', 'Calories only', 50, 13), g: null }] }; // as another window of the website saves
    app.renderSheet();
    expect(list()).toContain('<b>Same lunch as yesterday</b><small class="same">1&nbsp;food, 900&nbsp;kcal</small>');
    expect(list()).not.toContain('aria-label="Added: Same lunch as yesterday"');
  });
  it('takes a name the person typed for the same food, whatever its calories', () => {
    app.S.days[Y] = { e: [{ ...at(Y, 'l', 'Idli', 200, 13), g: null }, at(Y, 'l', 'Sambar', 90, 13)] };
    app.S.recent = [own('u-idli', 'Idli', 180)];
    app.S.used = { 'u-idli': [3, 100, 1] };
    food.openLog('l', T);
    tap('fquick', '0');
    expect(list()).toContain('<span>1&nbsp;more, 90&nbsp;kcal</span>');
  });
  it('takes an imported meal of another size for another one', () => {
    const mfp = (d: string, kcal: number) => ({ ...at(d, 'l', 'Lunch from MyFitnessPal', kcal, 13), g: null });
    app.S.days[Y] = { e: [mfp(Y, 900)] };
    food.openLog('l', T);
    app.S.days[T] = { e: [mfp(T, 500)] };
    app.renderSheet();
    expect(list()).toContain('<small class="same">1&nbsp;food, 900&nbsp;kcal</small>');
    expect(list()).not.toContain('aria-label="Added: Same lunch as yesterday"');
  });
  it('keeps the round button once all is in, so no row grows', () => {
    app.S.days[Y] = { e: [at(Y, 'b', 'Poha', 250, 8)] };
    app.S.recent = [own('u-poha', 'Poha', 250)];
    app.S.used = { 'u-poha': [3, 100, 1] };
    food.openLog('b', T);
    tap('fquick', '0');
    expect(page.html()).toContain('<button class="radd ok" data-act="fcopy" data-k="slot" aria-label="Added: Same breakfast as yesterday">');
    expect(rule('.radd.ok')).not.toMatch(/width|padding/);
  });
});

describe('a sheet closed with the browser’s Back', () => {
  let hash = 'today';
  beforeEach(async () => {
    await import('../src/views/progress');
    vi.stubGlobal('location', {
      get hash() {
        return `#${hash}`;
      },
      set hash(x: string) {
        hash = x.replace('#', '');
      },
    });
    vi.stubGlobal('history', { state: null, replaceState: (_s: unknown, _t: string, u: string) => (hash = u.replace('#', '')) });
    location.hash = 'today';
    app.route();
  });
  /** As the browser does it: the address is the one before, the page's own listeners hear that, then the app. */
  const back = () => {
    location.hash = 'meals';
    page.fire('window hashchange');
    app.hashMoved();
  };

  it('leaves Today on the day it showed, so the + still logs to that day', () => {
    someDays();
    const y = addDays(T, -1);
    today.showDay(y);
    food.openLog('s', y);
    back();
    expect([app.sheet, app.tab, today.viewDay(), today.logDay()]).toEqual([null, 'today', y, y]);
  });
  it('leaves the meals as the person set them', () => {
    someDays();
    today.seeDiary(); // as the log was at start-up
    today.foldAll();
    today.vToday();
    tap('mealopen', 'b');
    tap('mealopen', 'l');
    food.openLog('d', T);
    back();
    const h = today.vToday();
    expect([isOpen(h, 'Breakfast'), isOpen(h, 'Lunch')]).toEqual([true, false]);
  });
  it('still goes back to today when another screen is really opened', () => {
    someDays();
    today.showDay(addDays(T, -1));
    app.go('progress');
    page.fire('window hashchange');
    app.hashMoved();
    expect(today.viewDay()).toBe(T);
    app.go('today');
    app.hashMoved();
  });
});
