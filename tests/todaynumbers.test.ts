import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { aiRow, type AiItem } from '../src/ai';
import { search, setDB } from '../src/foods';
import { NKEYS, microTargets, type NKey } from '../src/nutrients';
import { defaultState, type Entry, type Slot } from '../src/state';
import { addDays } from '../src/util';

// Numbers on Today that did not add up or said more than the app knows, found on 22 December 2026: 97.5 eaten read
// "98 eaten" and "1,903 left" of 2,000; an own fibre target of 45 g read "of 30 g"; "All within limits" after food
// nobody knows the salt of; the sugar chart said "nothing logged" on days of dosa.
standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const { logFood, logQuick } = await import('../src/logic');
const { widgetData } = await import('../src/widget');
const { nutrientSeries } = await import('../src/foodlog');
const ai = await import('../src/views/ai');
setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));

const T = '2026-12-21'; // a Monday
let n = 0;
const vec = (o: Partial<Record<NKey, number | null>>) => NKEYS.map((k) => (k in o ? (o[k] ?? null) : 0));
const entry = (slot: Slot, o: Partial<Record<NKey, number | null>>, name = 'x'): Entry => ({ id: `e${n++}`, slot, name, fid: null, g: null, v: vec(o), t: 0 });
/** What a person reads: tags, pictures and the rolling digits' copies taken out. */
const read = (h: string) => h.replace(/<span (?:class="big" (?:style="[^"]*" )?)?aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});

describe('eaten and left', () => {
  it('make the target, as on the home screen widget', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 97.5 })] };
    const h = read(today.heroHtml(T, true));
    expect(h).toContain('98 eaten');
    expect(h).toContain('1,902 kcal left');
    expect(widgetData(app.S, T).kcal).toBe('1,902 kcal left');
    expect(read(today.heroHtml(T, false))).toContain('98 kcal eaten 1,902 under your 2,000 kcal target');
  });
  it('is not over by nothing', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 2000.3 })] };
    expect(read(today.heroHtml(T, true))).toContain('0 kcal left');
    expect(today.heroHtml(T, true)).not.toContain('class="e over"');
  });
  it('is the same on the check screen of an AI meal', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 97.3 })] };
    const it: AiItem = { name: 'Zzz soup', search: 'zzz', portion: '1 bowl', grams: 100, kcal: 60.4, protein: 2, carbs: 8, fat: 2, confidence: 'high' };
    ai.showReview([aiRow(it, [])], { slot: 'l', date: T });
    expect(read(ai.aiSheet().body)).toContain('Leaves 1,842 calories for today'); // 157.7 eaten: 158, as Today says once it is added
  });
});

describe('targets set by hand', () => {
  it('are used for fibre everywhere', () => {
    app.S.targets = { ...app.S.targets, fibre: 45, custom: true };
    app.S.days[T] = { e: [entry('b', { kcal: 900, fibre: 31 })] };
    expect(read(today.nutritionCard(T))).toContain('Fibre 31 of 45 g');
    tap('nutri', 'n');
    const b = today.nutritionSheet('n').body;
    expect(b.match(/<span>Fibre<\/span><small>([^<]*)/)![1].replace(/&nbsp;/g, ' ')).toBe('31 of 45 g');
    expect(read(b)).toContain('Target 45 g');
  });
  it('are the usual ones for fibre when calculated', () => {
    expect(microTargets({ sex: 'f', age: 30 }, { kcal: 1800, fibre: 25 }).find((m) => m.key === 'fibre')!.v).toBe(25);
  });
});

describe('ticks go by the number on the screen', () => {
  it('for protein and water', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 900, protein: 149.6 })], w: 1998 };
    const hero = today.heroHtml(T, true),
      water = today.habitTiles(T, T).split('wtile')[1];
    expect(hero).toMatch(/<b>150<\/b> <span class="of">\/ 150&nbsp;g/);
    expect(hero).toContain('ptick');
    expect(read(`<i ${water}`)).toContain('2 L of 2 L');
    expect(water).toContain('stdone');
    app.S.days[T].e[0].v[NKEYS.indexOf('protein')] = 149.4;
    app.S.days[T].w = 1990;
    expect(today.heroHtml(T, true)).not.toContain('ptick');
    expect(today.habitTiles(T, T)).not.toContain('stdone');
  });
  it('drawn at the size of the words, not as a black wedge', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const rule = css.match(/\.tctx svg\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('fill:none');
    expect(rule).toContain('stroke:currentColor');
    expect(rule).toMatch(/width:[\d.]+(em|px)/);
  });
});

describe('the average over a nutrient chart', () => {
  // Found on 22 December 2026: today had a bar in the chart, but the average beside it leaves today out and did not say so.
  const over = () => read(today.nutritionSheet('m').body.match(/<div class="nth">[\s\S]*?<\/div>/)![0]);
  it('says that today is not in it, once something is logged today', () => {
    tap('nutri', 'm');
    tap('nkey', 'protein');
    for (let i = 1; i < 7; i++) app.S.days[addDays(T, -i)] = { e: [entry('l', { kcal: 2000, protein: 100 })] };
    for (const days of ['7', '30', '90']) {
      tap('nrange', days);
      delete app.S.days[T];
      expect(over(), days).toMatch(/^Daily average, protein 100 g Target 150 g, logged 6 of \d+ days$/);
      app.S.days[T] = { e: [entry('b', { kcal: 400, protein: 30 })] };
      expect(over(), days).toMatch(/^Daily average, protein 100 g Target 150 g, logged 6 of \d+ days Today is not counted yet\.$/);
    }
    tap('nrange', '7');
  });
  it('and on the very first day why there is a bar but no average', () => {
    tap('nutri', 'm');
    app.S.days = { [T]: { e: [entry('b', { kcal: 400, protein: 30 })] } };
    expect(over()).toBe('Daily average, protein None yet Target 150 g, logged 0 of 7 days Today is not counted yet.');
  });
});

describe('weight, steps and water', () => {
  // Found on 22 December 2026: the weight opened only from its small +, the other two also from their number.
  it('each open from their number too, which says so to a screen reader', () => {
    app.S.weights[T] = 80.4;
    const tiles = today.habitTiles(T, T).split('<div class="card tile').slice(1);
    const opens = tiles.map((h) => h.match(/<button class="tv tsee[^"]*" data-act="(\w+)"><span class="sr">([^<]*)<\/span>/)?.slice(1) ?? null);
    expect(opens[0]).toEqual(['wopen', 'Log or change weight. ']);
    expect(opens[1]?.[0]).toBe('stopen');
    expect(opens[2]?.[0]).toBe('h2oopen');
    expect(read(tiles[0].slice(tiles[0].indexOf('<button class="tv')))).toContain('80.4 kg Today, 5.4 kg to goal');
  });
});

describe('what is not known is not said', () => {
  it('does not call food without data within limits', () => {
    logQuick(T, 'l', '', 900, 25, 120, 30); // "Calories only"
    const card = read(today.nutritionCard(T));
    expect(card).toContain('Not known for what you logged');
    expect(card).not.toMatch(/too high|Fibre|nutrients reached/i);
    logFood(T, 'b', search('Banana, raw', [], [], 5)[0], 120);
    expect(read(today.nutritionCard(T))).toMatch(/Nothing too high, as far as known Fibre \d+ of 30 g, \d+ of \d+ nutrients reached/);
  });
  it('still says when a limit is passed', () => {
    logQuick(T, 'l', '', 900, 25, 120, 30);
    app.S.days[T].e.push(entry('d', { kcal: 500, sodium: 2600 }));
    expect(read(today.nutritionCard(T))).toContain('Too much sodium');
  });
  it('counts a day of Indian dishes on the sugar chart as logged, without its sugar', () => {
    const dish = search('Plain dosa', [], [], 60).find((f) => f.src === 'i')!;
    for (let i = 0; i < 7; i++) logFood(addDays(T, -i), 'l', dish, 150);
    app.S.days[addDays(T, -7)] = { e: [entry('l', { kcal: 300, sugar: 12 })] };
    tap('nutri', 'n');
    tap('nkey', 'sugar');
    const b = today.nutritionSheet('n').body;
    expect(b).toContain('aria-label="Fri 18\u00a0Dec, sugar not known. Open that day"');
    expect(read(b)).toContain('12 g Logged 7 of 7 days, sugar known for 1');
    tap('nkey', 'satfat');
    expect(read(today.nutritionSheet('n').body)).toContain('Daily average, saturated fat');
    tap('nkey', 'fibre');
  });
  it('leaves today out of the last week of the three-month chart while it is being eaten', () => {
    for (let i = 1; i < 14; i++) app.S.days[addDays(T, -i)] = { e: [entry('l', { kcal: 2000 })] };
    app.S.days[T] = { e: [entry('b', { kcal: 200 })] };
    const pts = nutrientSeries('kcal', 90, T).pts;
    expect(pts[12].v).toBe(2000);
    app.S.days = { [T]: { e: [entry('b', { kcal: 200 })] } };
    expect(nutrientSeries('kcal', 90, T).pts[12].v).toBeNull();
  });
  it('knows a zero-calorie drink was logged', () => {
    const y = addDays(T, -1);
    app.S.days[y] = { e: [entry('b', { kcal: 0 }, 'Tea, hot, hibiscus')] };
    expect(read(today.heroHtml(y, false))).toContain('0 kcal eaten 2,000 under your 2,000 kcal target');
    const week = today.weekHtml(T);
    expect(week).toContain('aria-label="20\u00a0Dec, 0 calories"');
    expect(week).toContain('aria-label="19\u00a0Dec, before you started"');
  });
});

describe('the next meal', () => {
  it('does not offer what "Same as yesterday" already does', () => {
    const lunch = () => entry('l', { kcal: 500, protein: 30 }, 'Dal and rice');
    app.S.days[addDays(T, -1)] = { e: [lunch()] };
    app.S.days[addDays(T, -2)] = { e: [lunch()] };
    app.S.days[addDays(T, -3)] = { e: [entry('l', { kcal: 450, protein: 40 }, 'Paneer wrap')] };
    const h = read(today.nextMealCard(T, 'l'));
    expect(h).toContain('Paneer wrap');
    expect(h).not.toContain('Dal and rice');
    expect(read(today.mealRow(T, 'l', 1))).toContain('Same as yesterday (500 kcal)');
  });
});

describe('large text', () => {
  it('puts a meal\'s calories under its name instead of over it', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\n\.mhd\{[^}]*flex-wrap:wrap/);
    expect(css).toMatch(/\n\.mtt\{[^}]*min-width:min-content/);
    expect(css).toMatch(/\.bigtext \.mtot\{flex:1 0 100%/);
  });
});
