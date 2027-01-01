import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Entry } from '../src/state';
import { NKEYS, type NKey } from '../src/nutrients';
import { addDays } from '../src/util';
import { progressAll } from './progressall';

// The weight numbers on Progress and Today, found wrong or at odds with each other on 22 December 2026: 79.8 kg as the
// average on one card and 80.4 on the next, "Average of the last 7 days" beside "No weigh-ins this week", a goal date
// that had passed, "0 kg to goal", and a weigh-in saved in the year 26.
const page = standIn();
const app = await import('../src/app');
const progress = await import('../src/views/progress');
const { habits } = await import('../src/views/today');
const { foodLogSheet } = await import('../src/views/foodlog');
const { checkinCard, checkIn } = await import('../src/views/checkin');

const T = '2026-12-21'; // a Monday
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
const food = (kcal: number, protein = 20): Entry => ({ id: `e${kcal}${protein}`, slot: 'b', name: 'Poha', fid: null, g: null, v: vec({ kcal, protein }), t: 0 });
/** What a person reads: tags, pictures and the rolling digits' copies taken out. */
const read = (h: string) => h.replace(/<span aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
/** The wall of the part on show: its number, its words, the chart and the sentence under it. */
const trends = () => read(progress.vProgress().match(/<section class="pgs[^]*?<\/section>/)![0]);
/** What the part Body says: the weight on the wall, and the card with the weigh-ins. */
const card = () => `${trends()} ${read(progress.weightCard())}`;
const tile = (d = T) => read(habits(d).split('data-act="wopen">')[1]);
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

describe('the lightest and the heaviest weight', () => {
  // Found on 22 December 2026: a weigh-in could be 30 kg, the start and the goal weight only 35.
  it('are the same for a weigh-in, the start weight and the goal', async () => {
    const { weightBody } = await import('../src/views/weight');
    const settings = await import('../src/views/settings');
    const limits = (h: string, name: string) => h.match(new RegExp(`<input name="${name}"[^>]*? min="(\\d+)" max="(\\d+)"`))?.slice(1);
    expect(limits(weightBody(T), 'kg')).toEqual(['30', '300']);
    expect(limits(weightBody(T, true), 'kg')).toEqual(['30', '300']);
    const welcome = (await import('../src/views/welcome')).vWelcome();
    expect(limits(welcome, 'start')).toEqual(['30', '300']);
    expect(limits(welcome, 'goal')).toEqual(['30', '300']);
    // A short adult can weigh that: 32 kg is a healthy weight at 130 cm.
    const v: Record<string, string> = { age: '30', height: '130', start: '34', goal: '32', activity: '1.55', pace: '0.5' };
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; }); // prettier-ignore
    app.ACT.psex('f', { setAttribute() {}, closest: () => null, parentElement: { classList: { remove() {} }, querySelectorAll: () => [] } } as never, {} as Event);
    const read = () => settings.readProfile({ dataset: { form: 'welcome' } } as never);
    expect(read()).toMatchObject({ startKg: 34, goalKg: 32 });
    v.start = '29.9';
    expect(read()).toBe('Enter your current weight, between 30 and 300 kg');
    v.start = '3000';
    expect(read()).toBe('Enter your current weight, between 30 and 300 kg');
  });
});

describe('the boxes of the person’s own targets', () => {
  it('have the limits the app checks them by', async () => {
    const { TARGET_RANGE } = await import('../src/nutrients');
    const { settingsAll: vSettings } = await import('../src/views/settings');
    const h = vSettings();
    for (const [k, [lo, hi]] of Object.entries(TARGET_RANGE)) {
      const low = k === 'kcal' ? 1500 : lo; // the lowest for a man
      expect(h, k).toMatch(new RegExp(`<input name="${k}"[^>]* min="${low}" max="${hi}"`));
    }
  });
});

describe('one average, wherever it is shown', () => {
  it('is the 7 days up to the last weigh-in, and says which; the tile counts from the weigh-in it shows', () => {
    [81, 80.8, 80.6, 80.4, 80.2, 80, 79.8].forEach((kg, i) => (app.S.weights[addDays('2026-12-10', i)] = kg));
    expect(trends()).toContain('80.4&nbsp;kg Average, Wed 16 Dec');
    expect(card()).toContain('Start 82&nbsp;kg Goal 75&nbsp;kg');
    expect(card()).toContain('5.4 kg to your goal');
    expect(tile()).toContain('79.8 kg 4.8 kg to go');
    app.S.weights = { [addDays(T, -1)]: 80 };
    expect(trends()).toContain('80.0 kg, the average of the 7 days to yesterday');
    app.S.weights = { [T]: 80 };
    expect(trends()).toContain('80.0 kg, the average of the last 7 days');
  });
  it('does not call an old average the last 7 days', () => {
    weigh(80, 0.7, 10, 26);
    app.S.days[addDays(T, -20)] = { e: [food(500)] };
    const p = read(progressAll(progress));
    expect(p).toContain('No weigh-ins this week.');
    expect(p).not.toContain('average of the last 7 days');
  });
  it('says since when a change is, once the last weigh-in is not today', () => {
    weigh(80, 0.7, 40);
    expect(trends()).toContain('2.9 kg lighter in 30 days');
    app.S.weights = {};
    weigh(80, 0.7, 40, 5);
    expect(trends()).toMatch(/[\d.]+ kg lighter since 22 Nov/);
  });
  it('says the year of a day a year back, in the words and in the chart: on 1 January it read “lighter since 3 Jan”', () => {
    weigh(80, 0.1, 80, 5, 5);
    tap('trange', '364');
    expect(trends()).toMatch(/kg lighter since \d+ Dec 2025/);
    expect(trends()).toMatch(/[\d.]+&nbsp;kg \d+ Dec 2025/);
    // The same under the pills of what was eaten.
    for (let i = 0; i < 53; i++) app.S.days[addDays(T, -i * 7)] = { e: [food(1800)] };
    tap('pgpart', 'food');
    expect(read(progress.vProgress())).toMatch(/\d+ Dec 2025 Today/);
    tap('pgpart', 'body');
  });
  it('stands once on Progress: the week before today has an average 0.1 kg off the one in the chart, and says only what changed', () => {
    weigh(80, 0.7, 20);
    const h = read(checkinCard(checkIn()!));
    expect(h).toContain('Weight down 0.7 kg since last week.');
    expect(h).not.toMatch(/average weight/i);
    // the first week: nothing to set it against yet
    expect(read(checkinCard({ ...checkIn()!, wChange: null }))).not.toMatch(/weight/i);
  });
  it('leaves out a weigh-in dated after today, but keeps it in the list to be removed', () => {
    weigh(80, 0.7, 20);
    const before = [card().split(' All weigh-ins')[0], trends(), tile()];
    app.S.weights['2027-01-05'] = 60; // the phone's date was wrong that day
    expect([card().split(' All weigh-ins')[0], trends(), tile()]).toEqual(before);
    expect(card()).toContain('All weigh-ins (21) Tue 5 Jan 2027 60.0 kg');
  });
});

describe('the goal and its date', () => {
  it('reads "At your goal", not "0 kg to goal"', () => {
    app.S.weights = { '2026-12-19': 75.1, '2026-12-20': 75, '2026-12-21': 75 };
    expect(tile()).toContain('At your goal');
    expect(card()).toContain('You’re at your goal weight.');
  });
  it('promises no date that has passed, nor one from weigh-ins of weeks ago', () => {
    weigh(75.3, 0.5, 20, 10); // the date would be 15 December
    expect(tile()).not.toContain('around');
    expect(card()).toContain('Your last weigh-in was on Fri 11 Dec. Log a new one to see your pace.');
    app.S.weights = {};
    weigh(80, 0.5, 20, 20); // a date in February, from weigh-ins that stopped three weeks ago
    expect(tile()).not.toContain('around');
    expect(card()).toContain('Your last weigh-in was on Tue 1 Dec. Log a new one to see your pace.');
    app.S.weights = {};
    weigh(80, 0.5, 20, 3);
    expect(card()).toMatch(/Losing about 0\.5&nbsp;kg a week\. At this pace you reach 75&nbsp;kg around \d+ \w+ 2027\./);
  });
  it('does not say "not trending down" beside a steady loss', () => {
    Object.assign(app.S.profile!, { startKg: 130, goalKg: 80 });
    weigh(126, 0.42, 60);
    expect(card()).toContain('Losing about 0.4&nbsp;kg a week. At this pace 80&nbsp;kg is more than 2 years away.');
  });
  it('gives someone who weighs in once a week a rate and a date', () => {
    weigh(80.5, 0.35, 26, 1, 7);
    expect(card()).toMatch(/Losing about 0\.[34]&nbsp;kg a week\. At this pace you reach 75&nbsp;kg around/);
    app.S.weights = {};
    weigh(80.5, 0.35, 10, 1, 14); // every two weeks is too few to go by
    expect(card()).toContain('A few more weigh-ins, and this shows your pace.');
    app.S.weights = { [T]: 80, [addDays(T, -2)]: 80.2 };
    expect(card()).toContain('Weigh in each morning. Weight goes up and down from day to day, so your pace shows after about 2 weeks.');
  });
});

describe('the Trends card with little to show', () => {
  it('does not wait for a second weigh-in from someone with twelve', () => {
    weigh(80, 0.5, 12, 1, 7);
    tap('trange', '7');
    expect(progress.vProgress()).not.toContain('Your trend starts with your second weigh-in.');
    expect(trends()).toContain('0.5 kg lighter since 15 Dec');
    app.S.weights = { [T]: 80 };
    expect(progress.vProgress()).toContain('Your trend starts with your second weigh-in.');
  });
  it('shows today on the first day instead of "nothing logged" above its bar', () => {
    app.S.days[T] = { e: [food(520)], st: 4000 };
    tap('tmetric', 'k');
    expect(trends()).toContain('520 calories today , target 2,000');
    expect(trends()).toContain('Your average starts tomorrow.');
    tap('tmetric', 's');
    expect(trends()).toContain('4,000 steps today , goal');
    tap('tmetric', 'h');
    // Never any water: one sentence and its button, in place of a dash and a choice of ranges over a blank card.
    expect(trends()).toBe('Water Calories \u2013 Protein \u2013 Water \u2013 Your trend starts with the first glass you log. Log water');
    app.S.days[addDays(T, -60)] = { e: [], w: 500 };
    tap('trange', '7');
    expect(trends()).toContain('Nothing logged in this range yet'); // but there is some further back
  });
  it('gives the food log no average of 0', () => {
    app.S.days[T] = { e: [food(420)] };
    expect(read(foodLogSheet().body)).toContain('Your average starts tomorrow, once today is over.');
    app.S.days = { [addDays(T, -20)]: { e: [food(420)] } };
    expect(read(foodLogSheet().body)).toContain('Nothing logged this week.');
    app.S.days = { [addDays(T, -2)]: { e: [food(420)] } };
    expect(read(foodLogSheet().body)).toContain('420 calories a day');
  });
  it('names no best day of nothing, and none for calories or the weight', () => {
    for (let i = 0; i < 5; i++) app.S.days[addDays(T, -i)] = { e: [food(1800, 0)] };
    tap('tmetric', 'p');
    expect(trends()).not.toContain('Best day');
    tap('tmetric', 'k');
    expect(trends()).not.toContain('Best day');
    app.S.days[addDays(T, -1)] = { e: [food(1800, 120)], st: 9000 };
    app.S.days[addDays(T, -2)] = { e: [food(2600, 90)], st: 4000 };
    tap('tmetric', 'p');
    expect(trends()).toContain('Best day: 120&nbsp;g yesterday. Logged 4 of the 30 days before today.');
    tap('tmetric', 's');
    expect(trends()).toContain('Best day: 9,000&nbsp;steps yesterday.');
  });
});

describe('a weigh-in typed with a two-digit year', () => {
  const send = (v: Record<string, string>) => {
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
    tap('wlog');
    app.FORMS.wsheet({} as never);
  };
  it('is refused, not saved in the year 26', () => {
    send({ date: '0026-12-20', kg: '80' });
    expect(app.S.weights).toEqual({});
    expect(page.message()).toContain('Check the year. It needs all 4 digits, like 2026.');
    send({ date: '2026-12-20', kg: '80' });
    expect(app.S.weights).toEqual({ '2026-12-20': 80 });
  });
});

describe('the pace, in a sentence', () => {
  it('says so when the weight holds steady or goes up, without a goal date', () => {
    weigh(80, 0, 28);
    expect(card()).toContain('Steady over the last 4 weeks.');
    app.S.weights = {};
    weigh(80, -0.3, 28);
    expect(card()).toContain('Gaining about 0.3&nbsp;kg a week over the last 4 weeks.');
    expect(card()).not.toContain('At this pace');
  });
  it('stands under the line, and the card has two numbers, never a third one left alone on a second row', () => {
    weigh(80, 0.5, 28);
    const h = progress.weightCard();
    expect(h.match(/class="stb"/g)).toHaveLength(2);
    expect(h).not.toContain('a week');
    expect(card()).toContain('since the start');
    // a loss of less than 0.1 kg a week is not "0.0 kg"
    app.S.weights = {};
    weigh(120, 0.07, 28);
    expect(card()).toMatch(/Losing about 0\.0[78]&nbsp;kg a week\./);
  });
});

describe('what the marks in the chart mean', () => {
  it('stands in the words over the chart, so there is no legend: the dots of the target are in front of its number', () => {
    app.S.days[addDays(T, -1)] = { e: [food(2600, 120)], st: 9000 };
    for (const [m, word] of [['k', 'target 2,000'], ['p', 'target 150'], ['s', 'goal 10,000']]) {
      tap('tmetric', m);
      expect(progress.vProgress(), m).toMatch(new RegExp(`<i class="dotl" aria-hidden="true"></i>${word}`));
    }
    tap('tmetric', 'w');
    weigh(80, 0.7, 20);
    expect(progress.vProgress()).not.toMatch(/dotl|tkey/); // no target runs through the line of the weight
  });
  it('counts the days in the same words as the food log', () => {
    app.S.days[addDays(T, -1)] = { e: [food(1800, 120)] };
    app.S.days[T] = { e: [food(300)] };
    tap('tmetric', 'k');
    expect(trends()).toContain('1,800 calories a day , target 2,000');
    expect(trends()).toContain('Logged 1 of the 30 days before today.');
  });
});

describe('how far back a chart looks', () => {
  it('is one control in the same words on Progress and on the Nutrients sheet', async () => {
    const { rangeSeg } = await import('../src/views/statblock');
    app.S.days[addDays(T, -1)] = { e: [food(1800, 120)] };
    tap('tmetric', 'k');
    const words = (h: string) => h.match(/>(Week|Month|3 months)</g)?.join('');
    expect(words(progress.vProgress())).toBe('>Week<>Month<>3 months<');
    expect(words(rangeSeg('nrange', 7))).toBe('>Week<>Month<>3 months<');
    expect(progress.vProgress()).toContain(rangeSeg('trange', 30));
    expect(rangeSeg('trange', 30)).toMatch(/<div class="seg" role="group" aria-label="How far back">.*data-k="30" aria-pressed="true"/);
  });
});

describe('the chart without eyes or a mouse', () => {
  it('is a slider for a screen reader: each step up or down is a day, said in words', () => {
    weigh(80, 0.7, 20);
    const h = progress.vProgress();
    expect(h).toMatch(/<div class="tfig" id="tfig" role="slider" tabindex="0" aria-label="Weight, last 30 days" aria-valuemin="0" aria-valuemax="29" aria-valuenow="29" aria-valuetext="[^"]+">/);
    expect(h).toContain('<svg id="tchart" aria-hidden="true">');
  });
  it('says a day in one line, with commas', () => {
    weigh(80, 0.7, 20);
    const pts = [{ d: '2026-12-08', v: 83, a: 83.3 }];
    expect(read(progress.dayText('w', pts[0]))).toBe('Tue 8 Dec, 83.0&nbsp;kg, average 83.3&nbsp;kg');
    expect(read(progress.dayText('w', { d: '2026-12-08', v: null, a: 83.3 }))).toBe('Tue 8 Dec, no weigh-in, average 83.3&nbsp;kg');
    expect(read(progress.dayText('k', { d: '2026-12-08', v: 1500, a: null }))).toBe('Tue 8 Dec, 1,500&nbsp;kcal, 75% of target');
    expect(read(progress.dayText('k', { d: '2026-12-08', v: null, a: null }))).toBe('Tue 8 Dec, nothing logged');
  });
});

describe('the dates in the lists', () => {
  it('have the weekday, and the year only when it is another one', () => {
    app.S.weights = { [T]: 80, [addDays(T, -1)]: 80.2, '2026-12-08': 81, '2025-12-30': 84 };
    const list = read(progress.weighList(true));
    expect(list).toContain('Today 80.0 kg');
    expect(list).toContain('Yesterday 80.2 kg');
    expect(list).toContain('Tue 8 Dec 81.0 kg');
    expect(list).toContain('Tue 30 Dec 2025 84.0 kg');
  });
});

describe('the wheel of the weigh-in sheet', () => {
  it('turns the number by 0.1 kg from the grey one, stops at the limits, and the scale shows it', async () => {
    const { openWeight } = await import('../src/views/weight');
    const { lcdOf } = await import('../src/views/things');
    const box = { value: '', placeholder: '82.0', closest: () => null },
      lcd = { innerHTML: '' },
      real = page.doc.querySelector;
    openWeight(T, true);
    page.doc.querySelector = (q: string) => (q === '#sheet [name="kg"]' ? box : q === '#sheet .wscale .lcd' ? lcd : real.call(page.doc, q)) as never;
    const turn = (f: 'more' | 'less') => app.ACT.turn('weigh:kg', { dataset: { f } } as never, {} as Event);
    turn('more');
    expect([box.value, lcd.innerHTML]).toEqual(['82.1', lcdOf(82.1)]);
    turn('less');
    turn('less');
    expect(box.value).toBe('81.9');
    box.value = '300';
    turn('more');
    expect(box.value).toBe('300');
    box.value = '30';
    turn('less');
    expect(box.value).toBe('30');
    page.doc.querySelector = real;
    app.closeSheet();
  });
});
