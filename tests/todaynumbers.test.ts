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
const today = { ...(await import('../src/views/today')), ...(await import('../src/views/nutrition')) };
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
    expect(h).toContain('1,902 calories left');
    expect(widgetData(app.S, T).kcal).toBe('1,902 kcal left');
    expect(read(today.heroHtml(T, false))).toContain('98 calories eaten 1,902 under of 2,000');
  });
  it('is not over by nothing', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 2000.3 })] };
    expect(read(today.heroHtml(T, true))).toContain('0 calories left');
    expect(today.heroHtml(T, true)).not.toContain('class="over"');
  });
  it('is the same on the check screen of an AI meal', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 97.3 })] };
    const it: AiItem = { name: 'Zzz soup', search: 'zzz', portion: '1 bowl', grams: 100, kcal: 60.4, protein: 2, carbs: 8, fat: 2, confidence: 'high' };
    ai.showReview([aiRow(it, [])], { slot: 'l', date: T });
    expect(read(ai.aiSheet().body)).toContain('Leaves 1,843 calories for today'); // 97 and 60 eaten, as the two lines of the day say
  });
});

describe('targets set by hand', () => {
  it('are used for fibre everywhere', () => {
    app.S.targets = { ...app.S.targets, fibre: 45, custom: true };
    app.S.days[T] = { e: [entry('b', { kcal: 900, fibre: 31 })] };
    expect(today.nutritionSheet('n').body).toMatch(/data-k="fibre">.*?<small class="num">68%<\/small>/); // 31 of 45 g
    expect(read(today.nutrientSheet('fibre').body)).toMatch(/^31 g Target 45 g a day 14 g to go/);
  });
  it('are the usual ones for fibre when calculated', () => {
    expect(microTargets({ sex: 'f', age: 30 }, { kcal: 1800, fibre: 25 }).find((m) => m.key === 'fibre')!.v).toBe(25);
  });
});

describe('ticks go by the number on the screen', () => {
  it('for protein and water', () => {
    app.S.days[T] = { e: [entry('b', { kcal: 900, protein: 149.6 })], w: 1998 };
    const hero = today.heroHtml(T, true),
      water = today.habits(T).split('data-act="stopen"')[0];
    expect(hero).toContain('<b>150</b> <span>of 150&nbsp;g</span>');
    expect(hero).toContain('ptick');
    expect(read(water)).toContain('2 L of 2 L');
    expect(water).toContain('stdone');
    app.S.days[T].e[0].v[NKEYS.indexOf('protein')] = 149.4;
    app.S.days[T].w = 1990;
    expect(today.heroHtml(T, true)).not.toContain('ptick');
    expect(today.habits(T)).not.toContain('stdone');
  });
  it('drawn at the size of the words, not as a black wedge', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const rule = css.match(/\.habv small svg\{([^}]*)\}/)?.[1] ?? '';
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
    const h = today.habits(T);
    const cells = ['h2oopen', 'stopen', 'wopen'].map((a) => read(h.match(new RegExp(`<button class="(?:habv|thing)" data-act="${a}">([\\s\\S]*?)</button>`))![1]));
    expect(cells[0]).toContain('Open for another amount, the week and your goal');
    expect(cells[1]).toContain('Log or change steps');
    expect(cells[2]).toBe('Weight: 80.4 kg 5.4 kg to go . Log or change weight');
  });
});

describe('what is not known is not said', () => {
  it('does not call food without data within limits', () => {
    logQuick(T, 'l', '', 900, 25, 120, 30); // "Calories only"
    const card = read(today.heroHtml(T, true));
    expect(card).toContain('Micronutrients . Not known for what you logged');
    expect(card).not.toMatch(/too high/i);
    logFood(T, 'b', search('Banana, raw', [], [], 5)[0], 120);
    expect(read(today.heroHtml(T, true))).toMatch(/Micronutrients \. \d+ of 20 reached , nothing too high as far as known/);
  });
  it('still says when a limit is passed', () => {
    logQuick(T, 'l', '', 900, 25, 120, 30);
    app.S.days[T].e.push(entry('d', { kcal: 500, sodium: 2600 }));
    expect(read(today.heroHtml(T, true))).toContain('Too much sodium');
  });
  it('counts a day of Indian dishes on the sugar chart as logged, without its sugar', () => {
    const dish = search('Plain dosa', [], [], 60).find((f) => f.src === 'i')!;
    for (let i = 0; i < 7; i++) logFood(addDays(T, -i), 'l', dish, 150);
    app.S.days[addDays(T, -7)] = { e: [entry('l', { kcal: 300, sugar: 12 })] };
    const b = today.nutrientSheet('sugar').body;
    expect(b).toContain('aria-label="Fri 18\u00a0Dec, sugar not known. Open that day"');
    expect(read(b)).toContain('12 g Logged 7 of 7 days, sugar known for 1');
    expect(read(today.nutrientSheet('satfat').body)).toContain('Daily average, saturated fat');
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
    expect(read(today.heroHtml(y, false))).toContain('0 calories eaten 2,000 under of 2,000');
    const week = today.weekHtml(T);
    expect(week).toContain('aria-label="20\u00a0Dec, 0 calories"');
    expect(week).toContain('aria-label="19\u00a0Dec, before you started"');
  });
});

describe('large text', () => {
  it("puts a meal's calories under its name instead of over it", () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\n\.mealp button\{display:flex;flex-direction:column/);
    expect(css).toMatch(/\n\.bigtext \.mealp\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  });
});
