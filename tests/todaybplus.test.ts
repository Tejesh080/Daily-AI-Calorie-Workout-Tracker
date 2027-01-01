import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, microTargets, type NKey } from '../src/nutrients';
import { defaultState, type Entry, type Slot } from '../src/state';
import { addDays, nice } from '../src/util';

// Today as the owner approved it on 31 December 2026 (Molten Sun; the one before it was of 24 December): the calories left with
// a tube that fills, one line on the nutrients, the four meals as plates of what was eaten with the foods of the open one under
// them, and water, steps and weight as a glass, a shoe and a scale. Nothing on Today suggests or plans a meal.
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
/** The plate of one meal. */
const meal = (html: string, name: string) => html.split('<li>').find((p) => p.includes(`>${name}</span>`))?.split('</li>')[0] ?? '';
/** The foods of the meal that is open: its name, and what stands under the four plates. */
const served = (html: string) => {
  const m = html.match(/<div class="served"[^>]*aria-label="(\w+)">([\s\S]*?)<section class="things"/);
  return m ? { name: m[1], foods: m[2] } : null;
};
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

describe('the four meals', () => {
  it('has a + for every meal: on the empty plate, and under the foods of the open one', () => {
    someDays();
    const adds = (h: string) => [...h.matchAll(/data-act="logslot" data-k="(\w)"/g)].map((m) => m[1]);
    expect(adds(today.vToday())).toEqual(['s', 'd']);
    expect(meal(today.vToday(), 'Dinner')).toContain('<span class="sr">, add food</span>');
    tap('mealopen', 'b');
    expect(adds(today.vToday())).toEqual(['s', 'd', 'b']);
    expect(served(today.vToday())!.foods).toContain('Add food<span class="sr"> to breakfast</span>');
  });
  it('shows the calories of each meal with food, and opens none by itself: water, steps and weight are in sight', () => {
    someDays();
    const h = today.vToday();
    expect(meal(h, 'Breakfast')).toContain('<b class="num">490<span class="sr"> calories</span></b>');
    expect(meal(h, 'Lunch')).toContain('<b class="num">327<span class="sr"> calories</span></b>');
    for (const m of ['Breakfast', 'Lunch']) expect(isOpen(h, m), m).toBe(false);
    expect(served(h)).toBeNull();
    expect(meal(h, 'Dinner')).not.toContain('aria-expanded');
  });
  it('opens one meal at a time with a tap on its plate, closes it with another, and leaves it that way', () => {
    someDays();
    today.vToday();
    tap('mealopen', 'b');
    let h = today.vToday();
    expect(isOpen(h, 'Breakfast')).toBe(true);
    expect(served(h)!.name).toBe('Breakfast');
    expect(served(h)!.foods).toContain('Paneer cheela');
    expect(served(h)!.foods).not.toContain('Dal tadka');
    tap('mealopen', 'l');
    h = today.vToday();
    expect([isOpen(h, 'Breakfast'), isOpen(h, 'Lunch')]).toEqual([false, true]);
    expect(served(h)!.name).toBe('Lunch');
    tap('mealopen', 'l');
    expect(served(today.vToday())).toBeNull();
    expect(served(today.vToday())).toBeNull();
  });
  it('opens a meal that food was just added to, also on a day where it is not the latest', () => {
    someDays();
    const y = addDays(T, -1);
    today.showDay(y);
    expect(served(today.vToday())).toBeNull();
    app.S.days[y].e.push(at(y, 'b', 'Banana', 90, 8));
    expect(isOpen(today.vToday(), 'Breakfast')).toBe(true);
  });
  it('closes itself when its last food is gone, and another day has its own', () => {
    someDays();
    today.vToday();
    tap('mealopen', 'l');
    app.S.days[T].e = app.S.days[T].e.filter((e) => e.slot !== 'l');
    expect(served(today.vToday())).toBeNull();
    tap('mealopen', 'b');
    today.showDay(addDays(T, -1));
    expect(served(today.vToday())).toBeNull();
    today.showDay(null);
  });
  it('says what to do on an empty day, the first one and every later one', () => {
    expect(meal(today.vToday(), 'Dinner')).toContain('<small>Tap to log</small>');
    app.S.days[addDays(T, -1)] = { e: [at(addDays(T, -1), 'b', 'Poha', 250, 8)] };
    expect(meal(today.vToday(), 'Dinner')).toContain('<small>Tap to log</small>');
  });
  it('shows on its plate what was eaten: the two foods that gave the most, the larger one behind', () => {
    app.S.days[T] = { e: [at(T, 'l', 'Chapati', 146, 13), at(T, 'l', 'Dal tadka', 182, 13), at(T, 'l', 'Lemon water', 12, 13)] };
    const pics = () => [...meal(today.vToday(), 'Lunch').matchAll(/<img class="(mface[^"]*)" src="[^"]*\/([\w-]+)\.webp"/g)].map((m) => [m[1], m[2]]);
    expect(pics()).toEqual([['mface two', 'plain-dal'], ['mface two', 'roti']]);
    app.S.days[T] = { e: [at(T, 'l', 'Chapati', 146, 13), at(T, 'l', 'Chapati', 146, 13)] };
    expect(pics()).toEqual([['mface', 'roti']]); // the same food twice is one plate
    app.S.days[T] = { e: [at(T, 'l', 'Aunty’s special', 300, 13)] };
    expect(pics()).toEqual([]);
    expect(meal(today.vToday(), 'Lunch')).toContain('class="mmk"'); // no picture of it: the drawing of the meal
  });
});

describe('the nutrient line in the calorie card', () => {
  const limit = (key: NKey) => microTargets(PROFILE, app.S.targets).find((m) => m.key === key)!.v;
  const card = () => today.vToday().match(/<section class="hero[\s\S]*?<\/section>/)![0];
  const eat = (extra: Partial<Record<NKey, number>>) => (app.S.days[T] = { e: [at(T, 'l', 'Food', 500, 13, extra)] });

  it('is not there before anything was eaten', () => {
    expect(card()).not.toContain('class="nfoot');
  });
  it('says what is past a limit, close to one, or that nothing is too high, and opens the nutrients', () => {
    eat({ satfat: limit('satfat') * 1.2, sodium: 100, fibre: 5 });
    expect(card()).toMatch(/class="nfoot over" data-act="nutri" data-k="n"><svg class="mdial"/);
    expect(card()).toContain('<small><i class="ndot" aria-hidden="true"></i>Too much saturated fat</small>');
    today.foldAll();
    eat({ satfat: limit('satfat') * 0.95, sodium: 100, fibre: 5 });
    expect(card()).toContain('<small><i class="ndot" aria-hidden="true"></i>Saturated fat is close to its limit</small>');
    eat({ satfat: 2, sodium: 100, fibre: 5 });
    expect(card()).toContain('<b>Micronutrients</b><span class="sr">. </span><small>0 of 20 reached<span class="sr">, nothing too high</span></small>');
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
    expect(h.indexOf('class="wkline"')).toBeLessThan(h.indexOf('class="mealp"'));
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
  it('are a glass, a shoe and a scale, with a glass of water in one tap', () => {
    app.S.days[T] = { e: [], w: 750, st: 4200 };
    app.S.weights[addDays(T, -1)] = 84.5;
    const h = today.vToday();
    const box = h.match(/<section class="things"[\s\S]*?<\/section>/)![0];
    expect(box).toContain('data-act="h2oadd" data-k="250" aria-label="Add a glass of water, 250 ml"');
    expect(box).toContain('data-act="h2oopen"');
    expect(box).toContain('data-act="stopen"');
    expect(box).toContain('data-act="wopen"');
    expect(box).toContain('of 2\u00a0L');
    expect(box).toContain('of 10,000');
    expect(box).toContain('8.5\u00a0kg to\u00a0go');
    expect(h).not.toContain('data-act="h2osub"');
    expect(h).not.toContain('data-k="500"');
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
    expect(served(today.vToday())).toBeNull();
  });
});

describe('a long name of a food', () => {
  it('keeps its words whole: the amount and the calories stand under it', () => {
    expect(rule('.served .mfood')).not.toContain('nowrap');
    expect(rule('.served .mfood')).toContain('flex:1 1 0');
    expect(rule('.mfood .mn')).toContain('overflow-wrap:break-word');
    expect(rule('.mfood .mn')).toContain('flex-direction:column');
  });
});

describe('the amount of a food and its calories', () => {
  it('stand under the name with a dot between them, and without one where the calories go to a line of their own', () => {
    someDays();
    today.vToday();
    tap('mealopen', 'l');
    expect(served(today.vToday())!.foods).toContain('Roti<span class="sr">, </span><small class="num dots"><span>100 g<span class="sr">, </span></span><span>145&nbsp;calories</span></small>');
    // The dot belongs to what follows it and hangs left of it: at the start of a line it is outside the box, which is cut there.
    const [box, part, dot] = [rule('.dots'), rule('.dots>span'), rule('.dots>span::before')];
    const em = (r: string, re: RegExp) => Number(re.exec(r)![1]);
    expect(em(box, /margin-left:-([\d.]+)em/)).toBe(em(part, /padding-left:([\d.]+)em/));
    expect(em(box, /[^-]clip-path:inset\(0 0 0 ([\d.]+)em\)/)).toBe(em(part, /padding-left:([\d.]+)em/));
    expect(em(dot, /left:([\d.]+)em/) + em(dot, /width:([\d.]+)em/)).toBeLessThan(em(part, /padding-left:([\d.]+)em/));
  });
});

describe('a step count of six figures', () => {
  it('stays in its third of the screen: its unit goes under it, and never breaks', () => {
    app.S.days[T] = { e: [], st: 100000 };
    expect(today.habits(T)).toContain('<span class="sr">1,00,000</span> steps</b>');
    expect(rule('.habv b')).not.toContain('nowrap');
    expect(rule('.tight .habv b')).toContain('font-size:var(--fs-body)');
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

describe('the + of the glass of water', () => {
  it('is only a sign: the whole glass is the button, 104 px tall, and the words under it open the sheet', () => {
    const box = today.habits(T);
    expect(box).toMatch(/<button class="hob pourb"[^>]*><canvas[^>]*><\/canvas><span class="addc" aria-hidden="true">/);
    expect(rule('.hob')).toContain('height:104px');
    expect(box.match(/data-act="h2oadd"/g)).toHaveLength(1);
  });
});

describe('a workout left open from an earlier day', () => {
  it('is named with that day at the top of Train', async () => {
    const { trainHead } = await import('../src/views/train');
    const y = addDays(T, -1);
    app.S.lifts.w1 = { id: 'w1', day: 'UA', date: y, ex: {}, t0: new Date(`${y}T18:00:00`).getTime(), done: 0 };
    app.S.active = 'w1';
    expect(trainHead().sub).toContain(nice(y));
    // “started 6:00 pm” is not said any more; which day it is from still is (31 December 2026).
    expect(trainHead().sub).toBe(`${nice(y)}. Every set is done`);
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
