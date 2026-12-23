import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, type NKey } from '../src/nutrients';
import { cleanProgramme, defaultState, type Entry, type Session } from '../src/state';
import { addDays } from '../src/util';
import { PLANS, PROG, planIdOf, type Prescription } from '../src/data/workouts';
import type { Food } from '../src/foods';

// What someone who had never seen the app stumbled on, reading every screen from start to finish on 22 December 2026:
// a line that read like an order ("Sugars, at least 16 g"), numbers that did not add up ("82.3 kg, 6.4 kg to goal" with
// a goal of 76), one thing counted two ways on two screens, and words nobody had explained.
const page = standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const train = await import('../src/views/train');
const progress = await import('../src/views/progress');
const settings = await import('../src/views/settings');
const meals = await import('../src/views/meals');
const steps = await import('../src/views/steps');
const food = await import('../src/views/food');
const { foodLogSheet } = await import('../src/views/foodlog');
const { quickSheet } = await import('../src/views/quick');
const { microRows } = await import('../src/views/micro');
const { nutrientSeries } = await import('../src/foodlog');
const { checkinCard, checkIn } = await import('../src/views/checkin');
const { activePlan } = await import('../src/logic');

const T = '2026-12-21'; // a Monday
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
const entry = (o: Partial<Record<NKey, number>>, id = 'a'): Entry => ({ id, slot: 'b', name: 'Poha', fid: null, g: null, v: vec(o), t: 0 });
/** What a person reads: tags, pictures and the rolling digits' copies taken out. */
const read = (h: string) =>
  h
    .replace(/<span (?:class="big" (?:style="[^"]*" )?)?aria-hidden="true">[\s\S]*?<\/span><span class="sr">/g, '<span class="sr">')
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.])/g, '$1')
    .trim();
const workout = (day: string, date: string, o: Partial<Session> = {}): Session => ({ id: `${day}${date}`, day, date, t0: 1, done: 1, ex: { squat: [{ kg: 60, r: 8, ok: 1 }] }, ...o });
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 85, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 140, carbs: 220, fat: 60, fibre: 30 };
  app.setState(s);
});

describe('an amount that is only partly known', () => {
  const some = new Set<NKey>(['sugar', 'sodium', 'fibre']);
  it('reads "16 g, maybe more", never "at least 16 g", which sounds like an order', () => {
    const h = read(Object.values(microRows(vec({ sugar: 16, sodium: 151, fibre: 15 }), some)!).join(' '));
    expect(h).toContain('Sugars 16 g, maybe more');
    expect(h).toContain('Sodium 151 mg, maybe more, limit 2,000 mg');
    expect(h).toContain('15 of 30 g, maybe more');
    expect(h).toContain('Maybe more: for some foods this is not known.');
    expect(h).not.toMatch(/at least/i);
  });
  it('is said once under protein, carbs and fat, with the reason', () => {
    app.S.days[T] = { e: [entry({ kcal: 300, protein: 20, carbs: 30, fat: 5 }), { ...entry({ kcal: 200 }, 'b'), v: NKEYS.map((k) => (k === 'kcal' ? 200 : null)) }] };
    const h = read(today.nutritionSheet('m').body);
    expect(h).toContain('20 of 140 g');
    expect(h.match(/There may be more: for some foods/g)).toHaveLength(1);
    expect(h).toContain('There may be more: for some foods the protein, carbs and fat aren’t known.');
    expect(h).not.toMatch(/at least/i);
  });
});

describe('numbers beside each other add up', () => {
  it('counts what is left to the goal from the weight on the card', () => {
    [82.7, 82.6, 82.5, 82.4, 82.4, 82.3, 82.3].forEach((kg, i) => (app.S.weights[addDays(T, i - 6)] = kg));
    const h = read(today.habitTiles(T, T));
    expect(h).toContain('82.3 kg');
    expect(h).toContain('Today, 6.3 kg to goal');
  });
  it('names the weight the goal date is about', () => {
    for (let i = 0; i < 30; i++) app.S.weights[addDays(T, -i)] = +(82.3 + 0.06 * i).toFixed(1);
    expect(read(today.habitTiles(T, T))).toMatch(/76 kg around \d+ [A-Z][a-z]{2}/);
    expect(read(today.habitTiles(T, T))).not.toContain('Goal around');
  });
  it('says the ringed weight is an average, since no weigh-in had it', () => {
    for (let i = 0; i < 30; i++) app.S.weights[addDays(T, -i)] = +(82.3 + 0.06 * i).toFixed(1);
    app.ACT.tmetric('w', {} as HTMLElement, {} as Event);
    expect(read(progress.vProgress())).toMatch(/Lowest average: [\d.]+ kg today/);
  });
  it('has one daily average of a week, on Progress, in the food log and in the Macros sheet', () => {
    for (let i = 0; i <= 8; i++) app.S.days[addDays(T, -i)] = { e: [entry({ kcal: 1500 + i * 50, protein: 60 + i * 5 })] };
    app.ACT.tmetric('p', {} as HTMLElement, {} as Event);
    app.ACT.trange('7', {} as HTMLElement, {} as Event);
    // The seven full days before today: 65, 70 … 95 g.
    expect(read(progress.vProgress())).toContain('80 g Target 140 g, logged 7 of 7 days');
    expect(read(foodLogSheet().body)).toContain('80 g protein, logged 7 of 7 days');
    expect(nutrientSeries('protein', 7, T)).toMatchObject({ avg: 80, logged: 7, total: 7 });
    expect(nutrientSeries('protein', 7, T).pts, 'the chart still ends on today').toHaveLength(7);
    expect(nutrientSeries('protein', 30, T).total).toBe(30);
    app.ACT.tmetric('w', {} as HTMLElement, {} as Event);
    app.ACT.trange('30', {} as HTMLElement, {} as Event);
  });
});

describe('workouts are counted one way', () => {
  it('over the last 7 days on Today as on Train', () => {
    // Monday: a week that began today had nothing in it, while Train said three.
    for (const i of [1, 3, 5]) app.S.lifts[`w${i}`] = workout('LA', addDays(T, -i), { id: `w${i}` });
    expect(read(today.trainCard(T))).toContain('3 of 4 workouts in the last 7 days');
    expect(train.trainHead().sub).toBe('3 of 4 workouts in the last 7 days');
    app.S.lifts = { old: workout('LA', addDays(T, -12), { id: 'old' }) };
    expect(train.trainHead().sub).toBe('No workouts in the last 7 days');
    expect(read(today.trainCard(T)), 'nothing is counted down to none on Today').not.toContain('last 7 days');
    app.S.lifts = {};
    expect(train.trainHead().sub).toBe('No workouts logged yet');
  });
  it('leaves out "of 4" once there were more', () => {
    for (let i = 0; i < 5; i++) app.S.lifts[`w${i}`] = workout('LA', addDays(T, -i), { id: `w${i}` });
    expect(train.trainHead().sub).toBe('5 workouts in the last 7 days');
  });
  it('tells a walker what was counted, and does not count to nothing under their steps', () => {
    app.S.prefs.move = 'walk';
    app.S.days[T] = { e: [], st: 9889 };
    expect(train.trainHead().sub).toBe('No walk or sport logged yet');
    const h = read(today.trainCard(T));
    expect(h).toBe('Move today Log an activity Log steps');
    for (const i of [1, 3, 5]) app.S.lifts[`w${i}`] = workout('other', addDays(T, -i), { id: `w${i}`, name: 'Walk', min: 30, ex: {} });
    expect(read(today.trainCard(T))).toContain('Walk or sport on 3 of the last 7 days');
    expect(train.trainHead().sub).toBe('Walk or sport on 3 of the last 7 days');
  });
});

describe('words that explain themselves', () => {
  it('says what logging is on the first screen', () => {
    expect(read(settings.vWelcome())).toContain('Log (write down) your meals, workouts and weight. It’s free, it works without internet, and everything stays on this phone.');
  });
  it('asks about a normal week in answers that do not overlap, with one for someone on their feet all day', () => {
    const h = read(settings.planFields({}));
    expect(h).toContain('Your normal week Mostly sitting, little exercise On your feet, or 1 or 2 workouts 3 to 5 workouts 6 or 7 hard workouts');
  });
  it('explains carbs and protein by the food they are in, where the target is first shown', () => {
    const p = settings.targetNote(app.S.profile!, 'Your', true);
    expect(read(p)).toMatch(/Your body uses about [\d,]+ calories a day\. Eat [\d,]+ and you lose about 0\.5 kg a week\. Carbs are your roti, rice and sugar\. Protein, from dal, curd and paneer, helps you keep your muscle\./);
    expect(read(p)).not.toContain('at rest');
  });
  it('writes the unit of the calories once', () => {
    expect(read(settings.targetPreview(app.S.profile!, app.S.targets))).toMatch(/[\d,]+ calories a day \d+ g protein/);
    expect(read(meals.vMeals())).toMatch(/All 4 meals together [\d,]+ calories \d+ g protein/);
    expect(read(meals.vMeals())).not.toMatch(/kcal calories/);
  });
  it('calls the plan a plan, and says its food covers a vitamin, since nobody ate it yet', () => {
    const h = read(meals.vMeals());
    expect(h).toContain('Meal plan');
    expect(h).not.toContain('Meal ideas');
    expect(h).toMatch(/\d+ of \d+ covered/);
  });
  it('names the protein drink by what it is, with the whey in the amounts', () => {
    const all = (['veg', 'nonveg'] as const).flatMap((diet) => ((app.S.profile!.diet = diet), activePlan().flat()));
    expect(all.filter((m) => /whey/i.test(m.name)).map((m) => m.name)).toEqual([]);
    expect(all.some((m) => /^Protein shake in toned milk with /.test(m.name) && /^Whey protein \d+ g/.test(m.text))).toBe(true);
  });
  it('explains a set the first time, with the numbers of that exercise', () => {
    const open = (plan: Prescription[]) => {
      const s: Session = { id: 'now', day: 'HA', date: T, name: 'Home A', plan, t0: Date.now(), done: 0, ex: Object.fromEntries(plan.map((x) => [x[0], [{ kg: '', r: '', ok: 0 as const }]])) };
      app.S.lifts = { now: s };
      app.S.active = 'now';
      return read(train.vSession(s));
    };
    expect(open([['squat', 4, '5-8', 180]])).toContain('First time: start light. One set is 5–8 in a row. Stop when you could still do 2 more.');
    expect(open([['pushup', 3, '5-15', 60]])).toContain('First time: one set is 5–15 in a row. Stop when you could still do 2 more.');
    expect(open([['plank', 3, '20-40 s', 45]])).toContain('First time: one set is one hold of 20–40 s. Stop when you can’t keep the position.');
    expect(open([['pushup', 3, 'as many as you can', 60]])).toContain('First time: stop when you could still do 2 more.');
    expect(open([['pushup', 3, '5-15', 60]])).toContain('kg, if any Reps');
    app.S.active = null;
  });
  it('describes the plans without gym words', () => {
    expect(Object.values(PLANS).map((p) => [p.name, p.about, p.who])).toEqual([
      ['Gym, 4 days', 'Upper body one day, legs the next', 'if you know the gym'],
      ['Gym, 3 days', 'Your whole body each time', 'for beginners'],
      ['Home, no equipment', 'Uses only your body, about 25 minutes', ''],
    ]);
    expect(Object.values(PROG).map((s) => [s.n, s.t])).toEqual([
      ['Upper body A', 'Chest and back, heavier'],
      ['Lower body A', 'Squats and legs'],
      ['Upper body B', 'Chest and back, lighter'],
      ['Lower body B', 'Deadlifts and legs'],
    ]);
    app.S.prefs.move = 'walk';
    expect(read(train.vTrain())).toContain('Add a workout plan');
  });
  it('gives a saved plan the new names too, but only one from before they changed', () => {
    const old = { order: ['UA', 'LA'], s: { UA: { n: 'Upper A', t: 'Strength', x: [['bench', 3, '5-8', 150]] }, LA: { n: 'My legs', t: 'Squat focus', x: [['squat', 4, '5-8', 180]] } } };
    const p = cleanProgramme(old)!;
    expect([p.s.UA.n, p.s.UA.t, p.s.LA.n, p.s.LA.t]).toEqual(['Upper body A', 'Chest and back, heavier', 'My legs', 'Squats and legs']);
    // Someone who types the short name again keeps it.
    p.s.UA.n = 'Upper A';
    expect(cleanProgramme(p)!.s.UA.n).toBe('Upper A');
    expect(planIdOf(undefined)).toBe('gym4');
  });
  it('says hips, not glutes', () => {
    expect(read(train.vTrain())).not.toMatch(/glute/i);
  });
  it('calls the check-in what it shows, and enough protein enough', () => {
    for (let i = 0; i < 20; i++) app.S.days[addDays(T, -i)] = { e: [entry({ kcal: 2000, protein: 150 })] };
    const h = read(checkinCard(checkIn()!));
    expect(h).toContain('Your week 14 to 20 Dec');
    expect(h).toContain('days with enough protein');
  });
});

describe('one word for one thing', () => {
  it('logs what was eaten, drunk or walked', () => {
    const h = read(quickSheet().body);
    expect(h).toContain('Log weight Log water Log steps');
    expect(read(today.habitTiles(T, T))).toMatch(/Steps .*Log or change it/);
    expect(food.foodSheet().title).toMatch(/^Log (breakfast|lunch|snacks|dinner)$/);
  });
  it('asks for the steps, and says where to find them, over their own box', () => {
    const h = read(steps.stepsSheet().body);
    expect(h).toContain('Steps on your phone or watch');
    expect(h).not.toContain('Type the count');
  });
  it('heads the foods to pick from with plain words', () => {
    const f = (id: string, name: string): Food => ({ id, name, src: 'u', v: vec({ kcal: 100 }), portions: [] }) as unknown as Food;
    app.S.myFoods = [f('u:1', 'Dal'), f('u:2', 'Roti')];
    app.S.used = { 'u:1': [T, 80, 5] } as never;
    app.ACT.logslot('d', {} as HTMLElement, {} as Event);
    const h = read(food.foodSheet().body);
    expect(h).not.toContain('Most used, at your last amount');
    expect(h).not.toContain('Recent and your foods');
    expect(h).toMatch(/You eat these often|More of your foods/);
  });
  it('offers the label and calories only under the same names everywhere', () => {
    expect(read(food.scanBody())).toContain('Food label');
    expect(read(food.scanBody())).not.toContain('Add from label');
    expect(read(food.noMatchHtml('zzz', true))).toContain('Add “zzz”, calories only');
  });
  it('deletes a workout, never discards one', () => {
    const s: Session = { id: 'now', day: 'LA', date: T, name: 'Lower body A', plan: [['squat', 1, '5-8', 180]], t0: Date.now(), done: 0, ex: { squat: [{ kg: '', r: '', ok: 0 }] } };
    app.S.lifts = { now: s };
    app.S.active = 'now';
    const h = read(train.vSession(s));
    expect(h).toContain('Finish workout Delete workout');
    expect(h).not.toMatch(/discard/i);
    app.S.active = null;
  });
  it('moves an exercise up and a whole workout earlier', () => {
    const h = read(train.progSheet('LA').body);
    expect(h).toContain('No rest before the next one');
    expect(h).toMatch(/Move earlier ?: Lower body A Move later/);
    expect(h).not.toContain('Earlier in the plan');
  });
});

describe('nothing that tells nobody anything', () => {
  it('leaves out bests that were not beaten and a week that is counted anyway', () => {
    app.S.lifts = { a: workout('LA', addDays(T, -7), { id: 'a' }), b: workout('LA', T, { id: 'b' }) };
    const h = read(train.doneSheet(app.S.lifts.b).body);
    expect(h).not.toContain('No new bests');
    expect(h).toContain('kg in total');
    expect(train.activitySheet(T, T).sub ?? '').toBe('');
    expect(read(train.activitySheet(addDays(T, -1), T).sub ?? '')).toBe('For yesterday');
  });
});
void page;
