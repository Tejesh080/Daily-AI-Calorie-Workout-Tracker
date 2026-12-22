import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Entry } from '../src/state';
import { NKEYS, type NKey } from '../src/nutrients';
import { addDays } from '../src/util';

// The weight numbers on Progress and Today, found wrong or at odds with each other on 22 December 2026: 79.8 kg as the
// average on one card and 80.4 on the next, "Average of the last 7 days" beside "No weigh-ins this week", a goal date
// that had passed, "0 kg to goal", and a weigh-in saved in the year 26.
const page = standIn();
const app = await import('../src/app');
const progress = await import('../src/views/progress');
const { habitTiles } = await import('../src/views/today');
const { foodLogSheet } = await import('../src/views/foodlog');
const { checkinCard, checkIn } = await import('../src/views/checkin');

const T = '2026-12-21'; // a Monday
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
const food = (kcal: number, protein = 20): Entry => ({ id: `e${kcal}${protein}`, slot: 'b', name: 'Poha', fid: null, g: null, v: vec({ kcal, protein }), t: 0 });
/** What a person reads: tags, pictures and the rolling digits' copies taken out. */
const read = (h: string) => h.replace(/<span aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
const trends = () => read(progress.vProgress()).split('Trends ')[1].split(' Weigh-ins ')[0];
const card = () => read(progress.weightCard());
const tile = (d = T) => read(habitTiles(d, T)).split(' Steps')[0];
/** Weigh-ins on `n` days, `every` days apart, the newest `last` days ago: `kg` on it, `perWeek` more for each week back. */
const weigh = (kg: number, perWeek: number, n: number, last = 0, every = 1) => {
  for (let i = 0; i < n; i++) app.S.weights[addDays(T, -last - i * every)] = +(kg + (perWeek / 7) * i * every).toFixed(1);
};
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 150, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
  tap('tmetric', 'w');
  tap('trange', '30');
});

describe('one average, wherever it is shown', () => {
  it('is the 7 days up to the last weigh-in, and says which', () => {
    [81, 80.8, 80.6, 80.4, 80.2, 80, 79.8].forEach((kg, i) => (app.S.weights[addDays('2026-12-10', i)] = kg));
    expect(trends()).toContain('Average of the 7 days to Wed 16 Dec 80.4 kg');
    expect(card()).toContain('5.4 kg to goal (75&nbsp;kg)');
    expect(tile()).toContain('5.4&nbsp;kg to goal');
    app.S.weights = { [addDays(T, -1)]: 80 };
    expect(trends()).toContain('Average of the 7 days to yesterday 80.0 kg');
    app.S.weights = { [T]: 80 };
    expect(trends()).toContain('Average of the last 7 days 80.0 kg');
  });
  it('does not call an old average the last 7 days', () => {
    weigh(80, 0.7, 10, 26);
    app.S.days[addDays(T, -20)] = { e: [food(500)] };
    const p = read(progress.vProgress());
    expect(p).toContain('No weigh-ins this week.');
    expect(p).not.toContain('Average of the last 7 days');
  });
  it('says since when a change is, once the last weigh-in is not today', () => {
    weigh(80, 0.7, 40);
    expect(trends()).toContain('\u22122.9 kg in 30 days');
    app.S.weights = {};
    weigh(80, 0.7, 40, 5);
    expect(trends()).toMatch(/\u2212[\d.]+ kg since 22 Nov/);
  });
  it('is called an average in the check-in too, which is about the week before today', () => {
    weigh(80, 0.7, 20);
    expect(read(checkinCard(checkIn()!))).toContain('Average weight 80.4 kg, down 0.7 kg since last week');
  });
  it('leaves out a weigh-in dated after today, but keeps it in the list to be removed', () => {
    weigh(80, 0.7, 20);
    const before = [card().split(' All weigh-ins')[0], trends(), tile()];
    app.S.weights['2027-01-05'] = 60; // the phone's date was wrong that day
    expect([card().split(' All weigh-ins')[0], trends(), tile()]).toEqual(before);
    expect(card()).toContain('All weigh-ins (21) 5 Jan 2027 60.0 kg');
  });
});

describe('the goal and its date', () => {
  it('reads "At your goal", not "0 kg to goal"', () => {
    app.S.weights = { '2026-12-19': 75.1, '2026-12-20': 75, '2026-12-21': 75 };
    expect(tile()).toContain('at your goal');
    expect(card()).toContain('Goal reached');
  });
  it('promises no date that has passed, nor one from weigh-ins of weeks ago', () => {
    weigh(75.3, 0.5, 20, 10); // the date would be 15 December
    expect(tile()).not.toContain('Goal around');
    expect(card()).toContain('Goal date: needs newer weigh-ins');
    app.S.weights = {};
    weigh(80, 0.5, 20, 20); // a date in February, from weigh-ins that stopped three weeks ago
    expect(tile()).not.toContain('Goal around');
    expect(card()).toContain('Goal date: needs newer weigh-ins');
    app.S.weights = {};
    weigh(80, 0.5, 20, 3);
    expect(tile()).toContain('Goal around');
    expect(card()).toContain('Goal weight around');
  });
  it('does not say "not trending down" beside a steady loss', () => {
    Object.assign(app.S.profile!, { startKg: 130, goalKg: 80 });
    weigh(126, 0.42, 60);
    expect(card()).toContain('\u22120.42 kg a week');
    expect(card()).toContain('Goal date: more than 2 years away at this pace');
  });
  it('gives someone who weighs in once a week a rate and a date', () => {
    weigh(80.5, 0.35, 26, 1, 7);
    expect(card()).toMatch(/\u22120\.3[45] kg a week/);
    expect(card()).toContain('Goal weight around');
    app.S.weights = {};
    weigh(80.5, 0.35, 10, 1, 14); // every two weeks is too few to go by
    expect(card()).toContain('Goal date: after a few more weigh-ins');
    app.S.weights = { [T]: 80 };
    expect(card()).toContain('Goal date: after about 2 weeks of weigh-ins');
  });
});

describe('the Trends card with little to show', () => {
  it('does not wait for a second weigh-in from someone with twelve', () => {
    weigh(80, 0.5, 12, 1, 7);
    tap('trange', '7');
    expect(progress.vProgress()).not.toContain('Your trend starts with your second weigh-in.');
    expect(trends()).toContain('\u22120.5 kg since 15 Dec');
    app.S.weights = { [T]: 80 };
    expect(progress.vProgress()).toContain('Your trend starts with your second weigh-in.');
  });
  it('shows today on the first day instead of "nothing logged" above its bar', () => {
    app.S.days[T] = { e: [food(520)], st: 4000 };
    tap('tmetric', 'k');
    expect(trends()).toContain('Today so far 520 kcal Target 2,000 kcal \u00b7 your average starts tomorrow');
    tap('tmetric', 's');
    expect(trends()).toContain('Today so far 4,000 steps Goal');
    tap('tmetric', 'h');
    expect(trends()).toContain('Nothing logged in this range yet');
  });
  it('gives the food log no average of 0', () => {
    app.S.days[T] = { e: [food(420)] };
    expect(read(foodLogSheet().body)).toContain('Last 7 days, daily average \u2013 It starts tomorrow, once today is over.');
    app.S.days = { [addDays(T, -20)]: { e: [food(420)] } };
    expect(read(foodLogSheet().body)).toContain('Last 7 days, daily average \u2013 Nothing logged this week.');
    app.S.days = { [addDays(T, -2)]: { e: [food(420)] } };
    expect(read(foodLogSheet().body)).toContain('Last 7 days, daily average 420 kcal');
  });
  it('rings no zero, and calls the ring on the weight line what it is', () => {
    for (let i = 0; i < 5; i++) app.S.days[addDays(T, -i)] = { e: [food(1800, 0)] };
    tap('tmetric', 'p');
    expect(read(progress.vProgress())).not.toContain('your best day');
    tap('tmetric', 'w');
    weigh(80, 0.7, 20);
    expect(read(progress.vProgress())).toContain('The ring marks your lowest average: 80.3 kg today.');
  });
});

describe('a weigh-in typed with a two-digit year', () => {
  const send = (v: Record<string, string>) => {
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
    app.FORMS.weigh({} as never);
  };
  it('is refused, not saved in the year 26', () => {
    send({ date: '0026-12-20', kg: '80' });
    expect(app.S.weights).toEqual({});
    expect(page.message()).toContain('Check the year. It needs all 4 digits, like 2026.');
    send({ date: '2026-12-20', kg: '80' });
    expect(app.S.weights).toEqual({ '2026-12-20': 80 });
  });
});
