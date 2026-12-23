import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { microTargets, NKEYS, type NKey } from '../src/nutrients';
import { defaultState, type Session, type Slot } from '../src/state';
import { addDays } from '../src/util';

// Three design reviews on 23 December 2026 found screens that did not agree with each other: a dinner full of ghee was
// offered right under "At the limit: saturated fat", and Today said "Rest day" while Train had a big Start button. The
// owner, the day after: "there is so much text on screen that it feels hard to read".
standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const train = await import('../src/views/train');
const { mealIdeas } = await import('../src/views/todaybits');

const T = '2026-12-21'; // a Monday, a gym day of the plan
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
const read = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.])/g, '$1')
    .trim();
let n = 0;
const eat = (date: string, slot: Slot, name: string, o: Partial<Record<NKey, number>>, x?: NKey[]) =>
  (app.S.days[date] ??= { e: [] }).e.push({ id: `e${n++}`, slot, name, fid: null, g: 100, v: vec(o), t: Date.parse(`${date}T12:00:00`), ...(x ? { x } : {}) });
const limit = (k: NKey) => microTargets(app.S.profile!, app.S.targets).find((m) => m.key === k)!.v;
const at = (d: string) => vi.setSystemTime(new Date(`${d}T19:00:00`));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T19:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 85, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 140, carbs: 220, fat: 60, fibre: 30 };
  s.prefs.plan = false;
  app.setState(s);
});

describe('meals to have again, and the limits of the day', () => {
  const names = (kcal = 700) => mealIdeas(T, 'd', { kcal }).map((m) => m.names[0]);
  it('puts a meal that keeps the day within its limits before one that does not', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') - 4 });
    eat(addDays(T, -2), 'd', 'Shahi paneer', { kcal: 600, protein: 50, satfat: 18 });
    eat(addDays(T, -3), 'd', 'Rajma rice', { kcal: 600, protein: 25, satfat: 2 });
    expect(names()).toEqual(['Rajma rice', 'Shahi paneer']);
    expect(mealIdeas(T, 'd', { kcal: 700 }).map((m) => m.past)).toEqual([[], ['satfat']]);
  });
  it('does not call a meal with next to none of it too much on a day that is past its limit already', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') + 6, sodium: limit('sodium') + 500 });
    eat(addDays(T, -2), 'd', 'Dal and rice', { kcal: 500, protein: 20, satfat: 1, sodium: 60 });
    eat(addDays(T, -3), 'd', 'Instant noodles', { kcal: 500, protein: 30, satfat: 9, sodium: 1600 });
    expect(mealIdeas(T, 'd', { kcal: 700 }).map((m) => [m.names[0], m.past])).toEqual([
      ['Dal and rice', []],
      ['Instant noodles', ['satfat', 'sodium']],
    ]);
  });
  it('still offers a real dinner before a light one: a limit says less than an empty stomach', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') });
    eat(addDays(T, -2), 'd', 'Paneer rice', { kcal: 600, protein: 30, satfat: 9 });
    eat(addDays(T, -3), 'd', 'Sprouts', { kcal: 150, protein: 12 });
    expect(names()).toEqual(['Paneer rice', 'Sprouts']);
  });
  it('says so under the meal, in the words of the Nutrients card, and only where it is true', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') - 4 });
    eat(addDays(T, -2), 'd', 'Shahi paneer', { kcal: 500, protein: 40, satfat: 18, sodium: 100 });
    eat(addDays(T, -3), 'd', 'Rajma rice', { kcal: 500, protein: 25, satfat: 2, sodium: 100 });
    const card = today.nextMealCard(T, 'd'),
      [rajma, paneer] = card.split('data-act="idea"').slice(1).map(read);
    expect(rajma).not.toContain('limit');
    expect(paneer).toContain('500 kcal, 40 g protein Over your saturated fat limit');
    eat(addDays(T, -4), 'd', 'Pizza', { kcal: 520, protein: 60, satfat: 18, sodium: limit('sodium') + 1 });
    expect(read(today.nextMealCard(T, 'd'))).toContain('Rajma rice');
    app.S.days[addDays(T, -3)].e = [];
    expect(read(today.nextMealCard(T, 'd'))).toContain('Over your saturated fat and sodium limits');
  });
  it('says it once when it is true of all of them, the dish of the meal plan too', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') });
    eat(addDays(T, -2), 'd', 'Shahi paneer', { kcal: 500, protein: 40, satfat: 18 });
    eat(addDays(T, -3), 'd', 'Palak paneer', { kcal: 500, protein: 25, satfat: 12 });
    const card = read(today.nextMealCard(T, 'd'));
    expect(card.match(/saturated fat/g)).toHaveLength(1);
    expect(card).toContain('You’ve had these before. All of them go over your saturated fat limit.');
    app.S.days[addDays(T, -3)].e = [];
    expect(read(today.nextMealCard(T, 'd'))).toContain('You’ve had this before. It goes over your saturated fat limit.');
  });
});

describe('a day without a workout', () => {
  const REST = '2026-12-23'; // a Wednesday
  const nextup = () => /<div class="card nextup">[\s\S]*?<\/div><\/div>/.exec(train.vTrain())![0];
  it('is a rest day on Train too, with a quiet button: Today says the same', () => {
    at(REST);
    expect(read(today.trainCard(REST))).toMatch(/^Rest day/);
    const card = nextup();
    expect(read(card)).toMatch(/^Next: Upper body A Rest day today\. Chest and back, heavier Barbell bench press/); // one line: how long it takes matters on a day to train
    expect(card).toMatch(/<button class="ghost"[^>]*data-act="start" data-k="UA">Start Upper body A<\/button>/);
    expect(card).not.toContain('class="btn"');
  });
  it('is a training day on Train with the main button, and nothing about rest', () => {
    const card = nextup();
    expect(card).toMatch(/<button class="btn"[^>]*data-act="start" data-k="UA">Start Upper body A<\/button>/);
    expect(read(card)).not.toMatch(/rest day/i);
  });
  it('has a quiet button as well once the workout of the day is done', () => {
    const s: Session = { id: 'w', day: 'UA', date: T, t0: Date.parse(`${T}T07:00:00`), t1: Date.parse(`${T}T08:00:00`), done: 1, ex: { bench: [{ kg: 60, r: 8, ok: 1 }] } };
    app.S.lifts[s.id] = s;
    const card = nextup();
    expect(read(card)).toMatch(/^Next: Lower body A /);
    expect(read(card)).not.toMatch(/rest day/i);
    expect(card).not.toContain('class="btn"');
  });
});

describe('less to read', () => {
  it('says what is too much and the fibre on Today; how many vitamins are reached is in the list behind it', () => {
    eat(T, 'l', 'Thali', { kcal: 900, satfat: limit('satfat') + 9, fibre: 12 });
    expect(read(today.nutritionCard(T))).toMatch(/^Nutrients Nutrients Too much saturated fat Fibre 12 of 30 g\. Open/);
  });
  it('calls a workout what it is, without the time it began: the minutes so far stand under it', () => {
    app.S.lifts.w = { id: 'w', day: 'UA', date: T, t0: Date.parse(`${T}T18:20:00`), done: 0, ex: { bench: [{ kg: 60, r: 8, ok: 0 }] } };
    app.S.active = 'w';
    expect(train.trainHead().sub).toBe('Chest and back, heavier');
    app.S.lifts.w.date = addDays(T, -1); // one opened to be fixed says its day
    expect(read(train.trainHead().sub)).toBe('Chest and back, heavier, 20 Dec');
  });
});
