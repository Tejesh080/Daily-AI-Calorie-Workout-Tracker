import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setState, toastMs } from '../src/app';
import { defaultState, type Entry } from '../src/state';
import { greeting, headDate, ringOff, weekStrip } from '../src/views/todaybits';
import { atRest, resetTweens, rollDigits, settle, tw } from '../src/motion';

const NV = (kcal: number, protein: number) => [kcal, protein, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const entry = (slot: Entry['slot'], kcal: number, protein: number): Entry => ({ id: Math.random().toString(36), slot, name: 'x', fid: null, g: null, v: NV(kcal, protein), t: 0 });

/** Today and the Meals tab bring in the food sheet, which listens on the page as it loads: a stand-in page lets them load here. */
async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return { ...(await import('../src/views/today')), ...(await import('../src/views/meals')), ...(await import('../src/views/nutrition')) };
  } finally {
    vi.unstubAllGlobals();
  }
}

/** A meal of Today and its foods, opened with a tap on its plate. */
async function openRow(d: string, slot: Entry['slot']) {
  const { vToday, mealPlate, mealFoods, showDay, foldAll } = await views();
  const { ACT } = await import('../src/app');
  foldAll();
  showDay(d);
  vToday();
  const { standIn } = await import('./page');
  standIn(); // a tap on a plate draws the screen again
  try {
    ACT.mealopen(slot, null as never, null as never);
    return mealPlate(d, slot) + mealFoods(d);
  } finally {
    vi.unstubAllGlobals();
    showDay(null);
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
  resetTweens();
});

describe('Today header', () => {
  it('greets by time of day', () => {
    expect(greeting(7)).toBe('Good morning');
    expect(greeting(12)).toBe('Good afternoon');
    expect(greeting(16)).toBe('Good afternoon');
    expect(greeting(17)).toBe('Good evening');
    expect(greeting(23)).toBe('Good evening');
  });
  it('keeps the date on one line on a narrow phone, where the longer ones broke in two beside the pill', () => {
    // On a 412 px phone only Wednesday had no room beside "6 of 7 days logged", so one day a week the header was a line higher.
    expect(headDate('2026-12-23', 412)).toBe('Wed, 23\u00a0Dec'); // "Mon, 20 September" is 137 px wide there, and has 139
    expect(headDate('2026-12-22', 412)).toBe('Tue, 22\u00a0Dec');
    expect(headDate('2026-12-23', 448)).toBe('Wed, 23\u00a0December');
    expect(headDate('2026-12-23', 600)).toBe('Wednesday, 23\u00a0December');
    expect(headDate('2026-12-22', 360)).toBe('Tue, 22\u00a0Dec');
    expect(headDate('2026-09-23', 384)).toBe('Wed, 23\u00a0Sep');
    expect(headDate('2026-05-02', 360)).toBe('Sat, 2\u00a0May'); // the same style every day
  });
});

describe('rings and week strip', () => {
  it('fills a ring in proportion and clamps it at empty and full', () => {
    expect(ringOff(100, 0, 2000)).toBe('100.00');
    expect(ringOff(100, 1000, 2000)).toBe('50.00');
    expect(ringOff(100, 5000, 2000)).toBe('0.00');
    expect(ringOff(100, 50, 0)).toBe('100.00');
  });
  it('lists the last seven days ending today with what was eaten', async () => {
    const { S } = await import('../src/app');
    S.days['2026-11-23'] = { e: [entry('b', 600, 40), entry('d', 900, 50)] };
    const w = weekStrip('2026-11-26');
    expect(w).toHaveLength(7);
    expect(w[0].date).toBe('2026-11-20');
    expect(w[6]).toMatchObject({ date: '2026-11-26', isToday: true, letter: 'T', day: 26 });
    expect(w[3]).toMatchObject({ date: '2026-11-23', kcal: 1500, protein: 90, letter: 'M' });
    expect(w[4].kcal).toBe(0);
  });
});

describe('days before the person started', () => {
  it('marks week strip days before the first logged day, and labels them', async () => {
    const { S } = await import('../src/app');
    const { dayButtonLabel } = await import('../src/views/todaybits');
    S.days['2026-11-24'] = { e: [entry('b', 600, 40)] };
    const w = weekStrip('2026-11-26');
    expect(w.map((d) => d.before)).toEqual([true, true, true, true, false, false, false]);
    expect(dayButtonLabel(w[0])).toContain('before you started');
    expect(dayButtonLabel(w[5])).toContain('nothing logged');
  });
  it('starts a new person today, and counts a weigh-in or finished workout', async () => {
    const { S } = await import('../src/app');
    const { firstDay } = await import('../src/logic');
    expect(firstDay('2026-11-26')).toBe('2026-11-26');
    S.weights['2026-11-20'] = 90;
    expect(firstDay('2026-11-26')).toBe('2026-11-20');
  });
});


describe('tweened values', () => {
  it('starts a value at its first-time value, then from the last shown one', () => {
    expect(tw('a', 'width', '40%', '0%')).toBe('width:0%');
    const el = { style: { setProperty: () => {} } };
    settle({ querySelector: () => el } as unknown as ParentNode);
    expect(tw('a', 'width', '60%', '0%')).toBe('width:40%');
  });
  it('remembers a value as shown only when its element was there to show it', () => {
    // Audit finding 11 in #237: a value whose element was not on screen counted as shown, so it never animated.
    expect(tw('b', 'width', '40%', '0%')).toBe('width:0%');
    settle({ querySelector: () => ({ style: { setProperty: () => {} } }) } as unknown as ParentNode);
    expect(tw('b', 'width', '70%', '0%')).toBe('width:40%');
    settle({ querySelector: () => null } as unknown as ParentNode);
    expect(tw('b', 'width', '90%', '0%')).toBe('width:40%');
  });
  it('rolls digits per place and keeps separators', () => {
    const h = rollDigits('k', '1,385');
    expect(h.match(/class="dcol"/g)).toHaveLength(4);
    expect(h).toContain('<span class="dsep">,</span>');
    expect(h).toContain('translateY(0%)');
  });
  it('sizes each digit window from the digit itself, so it grows with Android text size', () => {
    // Android's text size setting scales glyphs but not em lengths, so the window can't be an em height.
    const h = rollDigits('k', '1,385');
    expect([...h.matchAll(/class="dcol" data-d="(\d)"/g)].map((m) => m[1])).toEqual(['1', '3', '8', '5']);
  });
});

describe('looking at another day', () => {
  it('shows the week around a chosen day and marks today', async () => {
    const { clampDay, stripEnd } = await import('../src/views/todaybits');
    const now = weekStrip('2026-11-26');
    expect(now[6]).toMatchObject({ date: '2026-11-26', isToday: true });
    const old = weekStrip('2026-11-26', '2026-11-13');
    expect(old.map((w) => w.date)).toEqual(['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']);
    expect(old.some((w) => w.isToday)).toBe(false);
    // Days in the last week keep the strip where it is; older days move it so the day sits in the middle.
    expect(stripEnd('2026-11-26', '2026-11-26')).toBe('2026-11-26');
    expect(stripEnd('2026-11-20', '2026-11-26')).toBe('2026-11-26');
    expect(stripEnd('2026-11-10', '2026-11-26')).toBe('2026-11-13');
    expect(stripEnd('2026-11-19', '2026-11-26')).toBe('2026-11-22');
    // Never a future day, never nonsense.
    expect(clampDay('2026-11-28', '2026-11-26')).toBe('2026-11-26');
    expect(clampDay('2026-11-01', '2026-11-26')).toBe('2026-11-01');
    expect(clampDay(null, '2026-11-26')).toBe('2026-11-26');
    expect(clampDay('junk', '2026-11-26')).toBe('2026-11-26');
  });
});

describe('food log', () => {
  it('lists the days with food, newest first, each with its foods in time order and its totals', async () => {
    const { S } = await import('../src/app');
    const { logDays, weekSummary } = await import('../src/foodlog');
    const at = (e: Entry, t: number) => ({ ...e, t });
    S.days['2026-11-24'] = { e: [at(entry('d', 900, 50), 30), at(entry('b', 600, 40), 10)] };
    S.days['2026-11-25'] = { e: [] };
    S.days['2026-11-26'] = { e: [at(entry('l', 500, 30), 5)] };
    S.days['2026-11-02'] = { e: [at(entry('l', 2000, 100), 5)] };
    const days = logDays();
    expect(days.map((d) => d.date)).toEqual(['2026-11-26', '2026-11-24', '2026-11-02']);
    expect(days[1]).toMatchObject({ kcal: 1500, protein: 90 });
    expect(days[1].entries.map((e) => e.slot)).toEqual(['b', 'd']);
    expect(logDays(2).map((d) => d.date)).toEqual(['2026-11-26', '2026-11-24']);
    // The week's average counts only days with something logged.
    // ... over the seven days ending yesterday: today is still being eaten, so it is left out.
    expect(weekSummary('2026-11-26')).toEqual({ days: 1, kcal: 1500, protein: 90 });
    expect(weekSummary('2026-11-27')).toEqual({ days: 2, kcal: 1000, protein: 60 });
    expect(weekSummary('2026-10-01')).toEqual({ days: 0, kcal: 0, protein: 0 });
  });
});

describe('dashboard tiles', () => {
  it('finds the latest weigh-in on or before a day', async () => {
    const { S } = await import('../src/app');
    const { latestWeight } = await import('../src/views/todaybits');
    S.weights = { '2026-11-20': 97.2, '2026-11-24': 96.4, '2026-11-26': 95.9 };
    expect(latestWeight('2026-11-26')).toEqual({ date: '2026-11-26', kg: 95.9 });
    expect(latestWeight('2026-11-25')).toEqual({ date: '2026-11-24', kg: 96.4 });
    expect(latestWeight('2026-11-01')).toBeNull();
  });
  it('removes a weigh-in so the latest one falls back to the one before', async () => {
    const { S } = await import('../src/app');
    const { latestWeight } = await import('../src/views/todaybits');
    const { clearWeight } = await import('../src/views/weight');
    S.weights = { '2026-11-24': 96.4, '2026-11-26': 95.9 };
    expect(clearWeight(S, '2026-11-26')).toBe(true);
    expect(S.weights['2026-11-26']).toBeUndefined();
    expect(latestWeight('2026-11-26')).toEqual({ date: '2026-11-24', kg: 96.4 });
    expect(clearWeight(S, '2026-11-26')).toBe(false);
  });
  it('offers Remove only on the weigh-in sheet of a day that has one', async () => {
    const { S } = await import('../src/app');
    const { weightBody, openWeight } = await import('../src/views/weight');
    S.weights = { '2026-11-24': 96.4 };
    expect(weightBody('2026-11-24')).toContain('data-act="wsdel"');
    expect(weightBody('2026-11-25')).not.toContain('wsdel');
    expect(weightBody('2026-11-25')).toContain('placeholder="96.4"');
    expect(typeof openWeight).toBe('function');
  });
  it('names the weigh-in sheet for what it does', async () => {
    const { S } = await import('../src/app');
    const { weightSheet } = await import('../src/views/weight');
    S.weights = { '2026-11-24': 96.4 };
    expect(weightSheet('2026-11-24').title).toBe('Change weigh-in');
    expect(weightSheet('2026-11-25').title).toBe('Log weight');
  });
  it('lists weigh-ins as buttons that open the sheet, 14 at a time, with no one-tap delete', async () => {
    const { S } = await import('../src/app');
    const { weighList } = await import('../src/views/progress');
    const w: Record<string, number> = {};
    for (let i = 0; i < 100; i++) w[new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)] = 90 + (i % 5) / 10;
    S.weights = w;
    const h = weighList();
    expect(h).toContain('Show older weigh-ins');
    expect(h).not.toContain('data-act="wdel"');
    expect(h.match(/data-act="wedit"/g)).toHaveLength(14);
    expect(h).toContain('data-k="2026-04-10"');
    expect(h).not.toContain('<details open');
  });
  it('draws the weigh-in list open once it has been used', async () => {
    const { S } = await import('../src/app');
    const { weighList } = await import('../src/views/progress');
    S.weights = { '2026-11-24': 96.4 };
    expect(weighList(true)).toContain('<details open');
    expect(weighList(false)).not.toContain('<details open');
  });
  it('lists which of the seven days ending on a day had their steps ticked', async () => {
    const { S } = await import('../src/app');
    const { stepWeek } = await import('../src/steps');
    S.days['2026-11-26'] = { e: [], steps: 1 };
    S.days['2026-11-24'] = { e: [], steps: 1 };
    S.days['2026-11-23'] = { e: [], steps: 0 };
    expect(stepWeek('2026-11-26', S.days, 10000).map((d) => d.done)).toEqual([false, false, false, false, true, false, true]);
  });
});

describe('the calorie card', () => {
  it('fills its tube with what was eaten, and past the target with all of it, red, with a line where the target was', async () => {
    const { tube } = await import('../src/views/things');
    /** Where the liquid ends once it has run in. */
    const at = (id: string, part: number, how = {}) => Number(/style="width:([\d.]+)%"/.exec(atRest(() => tube(id, part, 'eat', how)).html)![1]);
    // 1,430 of 2,240 kcal
    expect(at('a', 1430 / 2240, { thick: true })).toBe(63.8);
    expect(tube('b', 0, 'eat', {})).toContain('class="eat none"'); // a round end alone would look like something eaten
    expect(at('c', 1.4, { over: true, mark: 1 / 1.4 })).toBe(100);
    expect(tube('d', 1.4, 'eat', { over: true, mark: 1 / 1.4 })).toContain('<u style="left:71.4%"></u>');
    // A target of zero (an unreadable save) draws an empty tube rather than dividing by zero.
    const { heroHtml } = await views();
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    S.targets = { ...S.targets, kcal: 0 };
    expect(heroHtml(today(), true)).toContain('class="eat none"');
    expect(heroHtml(today(), true)).not.toContain('NaN');
  });
});

describe('macros past their target', () => {
  it('never calls protein over, because it is a minimum; carbs and fat are over only past their target', async () => {
    const { macroOver } = await import('../src/views/todaybits');
    expect(macroOver('protein', 297, 156)).toBe(false);
    expect(macroOver('fat', 71, 62)).toBe(true);
    expect(macroOver('carbs', 200, 264)).toBe(false);
    // Decided from the whole grams on screen: "62 / 62 g" is not over, "63 / 62 g" is.
    expect(macroOver('fat', 62.4, 62)).toBe(false);
    expect(macroOver('fat', 62.6, 62)).toBe(true);
  });
  it('keeps protein past its target in its own colour on Today and in the Macros sheet, and says how far past it is', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { heroHtml, nutritionSheet } = await views();
    const T = S.targets,
      v = NV(1800, T.protein + 141);
    v[2] = T.carbs - 64;
    v[3] = T.fat + 9;
    S.days[today()] = { e: [{ ...entry('d', 0, 0), v }] };
    // Today: protein keeps its own colour; fat past its target is red.
    const card = heroHtml(today(), true);
    const of = (label: string) => card.split('<span class="mtr">').find((x) => x.includes(`>${label}`))!;
    expect(of('Protein')).toContain(`<b>${T.protein + 141}</b>`);
    expect(of('Protein')).toContain('<i class="pro"');
    expect(of('Fat')).toContain(`<b>${T.fat + 9}</b>`);
    expect(of('Fat')).toContain('<i class="over"');
    expect(of('Fat')).toContain('<u style="left:'); // where the target was
    // The Macros sheet: "past target" for protein, never "over"; fat is over, carbs have some left.
    const rows = nutritionSheet('m').body;
    expect(rows).toMatch(/<div class="mrow past"><div class="mh"><span><b>Protein<\/b><small class="num">141 g past target<\/small>/);
    expect(rows).toMatch(/<div class="mrow"><div class="mh"><span><b>Carbs<\/b><small class="num">64 g left<\/small>/);
    expect(rows).toMatch(/<div class="mrow over"><div class="mh"><span><b>Fat<\/b><small class="num">9 g over<\/small>/);
    // "Past target" reads in ink, and the bar keeps the protein colour.
    const css = (await import('node:fs')).readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.mrow.past small:first-of-type{color:var(--ink)}');
  });
  it('says "0 g left", not "0 g over", for a macro that shows exactly at its target', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { nutritionSheet } = await views();
    const T = S.targets,
      v = NV(1800, T.protein + 0.4);
    v[3] = T.fat + 0.4;
    S.days[today()] = { e: [{ ...entry('d', 0, 0), v }] };
    const rows = nutritionSheet('m').body;
    expect(rows).toMatch(/<b>Protein<\/b><small class="num">0 g left<\/small>/);
    expect(rows).toMatch(/<div class="mrow"><div class="mh"><span><b>Fat<\/b><small class="num">0 g left<\/small>/);
  });
});

describe('the chart average on a day in progress', () => {
  it('says "None yet" rather than 0 when only today has food, since today is left out of the average', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { nutritionSheet } = await views();
    const keep = S.days;
    S.days = { [today()]: { e: [entry('b', 600, 40)] } };
    try {
      const body = nutritionSheet('m').body;
      expect(body).toContain('<small class="nonum">None yet</small>');
      expect(body).not.toMatch(/class="num">0<small>/);
    } finally {
      S.days = keep;
    }
  });
});

describe('reaching the protein target', () => {
  it('says "reached" in the toast, the word the note on Today uses', async () => {
    const { S } = await import('../src/app');
    const { logged } = await import('../src/feedback');
    const box = { innerHTML: '', firstElementChild: null };
    S.days['2026-11-26'] = { e: [entry('b', 600, S.targets.protein - 10)] };
    vi.stubGlobal('document', { querySelector: (q: string) => (q === '#toastbox' ? box : null) });
    vi.stubGlobal('window', { setTimeout: () => 0 });
    vi.stubGlobal('CSS', { escape: (x: string) => x });
    try {
      logged('2026-11-26', () => S.days['2026-11-26'].e.push(entry('d', 600, 30)), 'Dinner logged');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(box.innerHTML).toContain('Protein target reached');
  });
  // 164.6 g of a target of 165 is "165" with a tick on Today, but the message only said "Dinner logged".
  it('says it by the number on screen, together with the tick, and only once', async () => {
    const { S } = await import('../src/app');
    const { logged } = await import('../src/feedback');
    const { heroHtml } = await views();
    const T = S.targets.protein,
      box = { innerHTML: '', firstElementChild: null };
    const log = (before: number, more: number) => {
      S.days['2026-11-26'] = { e: [entry('b', 600, before)] };
      vi.stubGlobal('document', { querySelector: (q: string) => (q === '#toastbox' ? box : null) });
      vi.stubGlobal('window', { setTimeout: () => 0 });
      vi.stubGlobal('CSS', { escape: (x: string) => x });
      try {
        logged('2026-11-26', () => S.days['2026-11-26'].e.push(entry('d', 600, more)), 'Dinner logged');
      } finally {
        vi.unstubAllGlobals();
      }
      return [box.innerHTML.includes('Protein target reached'), heroHtml('2026-11-26', false).includes('ptick')];
    };
    expect(log(T - 10, 9.6)).toEqual([true, true]);
    expect(log(T - 10, 9.4)).toEqual([false, false]);
    expect(log(T - 0.4, 20)).toEqual([false, true]); // it had its tick already
  });
});

// A meal's time was that of the food logged first. Lunch at 1:15 with a coffee whose time was put back to 12:30 still said
// 1:15 on Today, and 12:30 in the food log.
describe('a meal of the diary', () => {
  it('lists its foods in the order they were eaten, as the food log does, and changes nothing saved', async () => {
    const { S } = await import('../src/app');
    const { mealRows } = await import('../src/views/foodlog');
    const at = (h: number, m: number) => new Date(2026, 10, 26, h, m).getTime();
    const es = [
      { ...entry('l', 600, 30), id: 'thali', name: 'Thali', t: at(13, 15) },
      { ...entry('l', 60, 2), id: 'coffee', name: 'Coffee', t: at(12, 30) },
    ];
    S.days['2026-11-26'] = { e: es };
    const row = await openRow('2026-11-26', 'l');
    expect(row.indexOf('Coffee')).toBeLessThan(row.indexOf('Thali'));
    expect(mealRows(es)).toContain('Lunch, 12:30&nbsp;pm');
    expect(S.days['2026-11-26'].e.map((e) => e.id)).toEqual(['thali', 'coffee']); // what is saved stays as it was
  });
});

const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
describe('Micronutrients', () => {
  it('leads with how many the day has reached, then what to keep low, then a tile for each', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { nutritionSheet } = await views();
    S.days[today()] = { e: [entry('b', 600, 40)] };
    const n = nutritionSheet('n'),
      at = (s: string) => n.body.indexOf(s);
    expect(n.title).toBe('Micronutrients');
    expect(read(n.body)).toMatch(/^0 of 20 reached/);
    const order = ['class="mnh"', '<h3>Keep low</h3>', '<h3>Vitamins and omega-3</h3>', '<h3>Minerals and fibre</h3>', '<summary>About these numbers</summary>'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    // Twenty with a target and four to keep low, each a button to its own page. Both groups fill their rows.
    expect([...n.body.matchAll(/class="mt[ "]/g)]).toHaveLength(20);
    expect([...n.body.matchAll(/class="ml[ "]/g)]).toHaveLength(4);
    expect(new Set([...n.body.matchAll(/data-act="nutr" data-k="(\w+)"/g)].map((m) => m[1])).size).toBe(24);
    // Protein, carbs and fat keep their order: the rows, the chart, the food.
    const m = nutritionSheet('m');
    expect(m.title).toBe('Protein, carbs and fat');
    expect(m.body.indexOf('class="ntrend lead"')).toBeLessThan(m.body.indexOf('Food today'));
    // In the chart, what to show comes before over what period.
    expect(m.body.indexOf('aria-label="Nutrient"')).toBeLessThan(m.body.indexOf('aria-label="How far back"'));
  });
  it('keeps every day of a week a button on its pill, in the food log and in the chart, by the same words', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { nutritionSheet } = await views();
    const { foodLogSheet } = await import('../src/views/foodlog');
    S.days[today()] = { e: [entry('d', 600, 30)] };
    const { addDays } = await import('../src/util');
    S.days[addDays(today(), -1)] = { e: [entry('d', 500, 20)] };
    for (const body of [foodLogSheet().body, nutritionSheet('m').body]) expect([...body.matchAll(/<button data-act="flday" data-k="[\d-]+" aria-label="[^"]+"><span>/g)]).toHaveLength(7);
    expect(foodLogSheet().body).toContain('calories a day');
  });
  it('counts the same as reached on Today as in the list it opens', async () => {
    const { microList, reachedOf } = await import('../src/views/micro');
    const { I, zero } = await import('../src/nutrients');
    const v = zero();
    // Shown as "2.5 of 2.5 mg" and "80 of 80 mg" for a man of 30: both count.
    v[I.riboflavin] = 2.47;
    v[I.vitC] = 79.6;
    // Shown as "24 g" against a 24 g limit: not over. One more gram is.
    v[I.satfat] = 24.4;
    expect(reachedOf(microList(v))).toEqual({ on: 2, of: 20 });
    const fat = () => microList(v).find((m) => m.key === 'satfat')!.state;
    expect(fat()).toBe('near');
    v[I.satfat] = 24.6;
    expect(fat()).toBe('over');
  });
});

describe('the amount on every logged food', () => {
  it('says how much was logged in grams, and nothing for a quick add with no amount', async () => {
    const { amountText } = await import('../src/views/todaybits');
    const e = entry('b', 230, 8);
    expect(amountText({ ...e, g: 60 })).toBe('60 g');
    expect(amountText({ ...e, g: 1250 })).toBe('1,250 g');
    expect(amountText({ ...e, g: 37.5 })).toBe('37.5 g'); // as the Edit food box says
    expect(amountText({ ...e, g: 0.4 })).toBe('0.4 g');
    expect(amountText({ ...e, g: null })).toBe('');
    // A damaged backup can hold nonsense; it shows no amount rather than "0 g" or a minus.
    expect(amountText({ ...e, g: 0 })).toBe('');
    expect(amountText({ ...e, g: -5 })).toBe('');
  });
  it('shows a plan meal as the weight of everything in it', async () => {
    const { S } = await import('../src/app');
    const { logDish, menu } = await import('../src/menu');
    const { amountText } = await import('../src/views/todaybits');
    const e = logDish('2026-11-26', 'b', menu().find((d) => d.slots.includes('b'))!);
    expect(S.days['2026-11-26'].e).toContain(e);
    expect(e.items?.length).toBeGreaterThan(1);
    const grams = e.items!.reduce((a, [, g]) => a + g, 0);
    expect(amountText(e)).toBe(`${Math.round(grams).toLocaleString('en-IN')} g`);
  });
  it('groups the food log by meal: the meal and its time once, then each food with its amount and what it gave', async () => {
    const { mealRows } = await import('../src/views/foodlog');
    const at = (h: number, m: number) => new Date(2026, 10, 26, h, m).getTime();
    const food = (slot: 'b' | 's', name: string, t: number, g: number | null = 60) => ({ ...entry(slot, 230, 8), id: name, name, g, t });
    const html = mealRows([food('b', 'Oats', at(7, 40)), food('s', 'Chana', at(17, 0)), food('b', 'Milk', at(7, 48), null), food('s', 'Apple', at(18, 30))]);
    const read = html.replace(/<span class="sr">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    // In the order they were eaten. Milk was logged with the oats, so it has no time of its own; the apple came 90 minutes after the chana.
    expect(read).toBe(
      'Breakfast, 7:40 am Oats 60 g 230 kcal 8 g protein, 0 g carbs, 0 g fat Milk 230 kcal 8 g protein, 0 g carbs, 0 g fat ' +
        'Snacks, 5:00 pm Chana 60 g 230 kcal 8 g protein, 0 g carbs, 0 g fat Apple 60 g, 6:30 pm 230 kcal 8 g protein, 0 g carbs, 0 g fat',
    );
    // No coloured tags: the words say which is which.
    expect(html).not.toContain('class="pcf');
  });
});

describe('toast time', () => {
  it('stays 3.2 s for a short message and longer for a long one, never past 8 s', () => {
    expect(toastMs('Saved')).toBe(3200);
    expect(toastMs('Added 250 ml. 2 L today')).toBe(3200);
    const long = '6 of the last 7 days logged. A missed day never resets it.';
    expect(toastMs(long)).toBeGreaterThanOrEqual(3200);
    expect(toastMs('word '.repeat(100))).toBe(8000);
  });
});

describe('Today copy', () => {
  const D = '2026-11-26';
  it('puts a picture and the total on the plate, and each food is still an entry button', async () => {
    const { S } = await import('../src/app');
    S.days[D] = { e: [entry('b', 300, 10), entry('b', 100, 5)] };
    const html = await openRow(D, 'b');
    const plate = html.slice(0, html.indexOf('</li>'));
    expect(plate).toContain('class="mmk"'); // of "x" there is no picture
    expect(plate).toContain('400<span class="sr"> calories</span>');
    expect(plate).not.toContain('protein');
    expect(html.match(/<button class="mfood" data-act="entry" data-k="[^"]+">/g)).toHaveLength(2);
  });
  it('shows the calorie card without "Today\'s budget" and says "eaten" once', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.days[D] = { e: [entry('b', 1430, 60)] };
    const html = heroHtml(D, true);
    expect(html).not.toContain("Today's budget");
    expect(html).toContain('<small> calories <br>left</small>');
    expect(html).not.toContain('Eaten ');
    expect(html).not.toContain('for today');
    expect(html.match(/eaten/g)).toHaveLength(1);
  });
  it('puts what was eaten under the tube, not a percentage, and the macros after it', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.days[D] = { e: [entry('b', 1430, 60)] };
    const hero = heroHtml(D, true);
    expect(hero).toContain('<span>1,430 eaten</span>');
    expect(hero).not.toMatch(/\d%<\/b>/);
    // the protein strip is gone
    expect(hero).not.toContain('hpro');
    expect(hero).not.toContain('hpt');
    // protein, carbs and fat stand under the calories and open the Macros sheet
    expect(hero).toContain('data-act="nutri" data-k="m"');
    for (const w of ['Protein', 'Carbs', 'Fat']) expect(hero).toContain(`<span class="mtrn">${w}`);
    // the Food log link moved into the card, so it is the only one
    expect(hero).toContain('data-act="foodlog"');
    expect(hero).toContain('Food log');
    // the vitamins and minerals are one line at the foot of the card, which opens them
    expect(hero).toContain('data-act="nutri" data-k="n"');
    expect(hero).toMatch(/<b>Micronutrients<\/b><span class="sr">\. <\/span><small>(?:<i class="ndot" aria-hidden="true"><\/i>)?(Too much [a-z ]+|[A-Za-z ]+ is close to its limit|\d+ of 20 reached<span class="sr">, nothing too high<\/span>)<\/small>/);
  });
  it('marks protein reached with a tick beside its label, not a black note', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.days[D] = { e: [entry('b', 600, S.targets.protein + 5)] };
    const hit = heroHtml(D, true);
    expect(hit).toMatch(/<span class="mtrn">Protein<svg class="ptick"/);
    expect(hit).not.toContain('hitnote');
    expect(hit).not.toContain('Protein target reached');
    S.days[D] = { e: [entry('b', 600, 10)] };
    expect(heroHtml(D, true)).not.toContain('ptick');
  });
  it('shows the Food log link in the card and not again above the meals', async () => {
    const { vToday } = await views();
    const html = vToday();
    expect(html.match(/data-act="foodlog"/g)).toHaveLength(1);
    expect(html).not.toContain('seclink" data-act="foodlog"');
  });
  it('puts water, steps and weight right after the meals, with no training card', async () => {
    const { vToday } = await views();
    const html = vToday();
    const meals = html.indexOf('<ul class="mealp"');
    expect(meals).toBeGreaterThan(-1);
    expect(html.indexOf('<section class="things"')).toBeGreaterThan(meals);
    expect(html).not.toMatch(/<h2>(Gym day|Rest day)/);
  });
  it('counts to the goal in the weight line, and names no heading that says the three again', async () => {
    const { S } = await import('../src/app');
    const { habits } = await views();
    let html = habits(D);
    expect(html).toContain('Start weight');
    S.weights = { [D]: 95.9 };
    html = habits(D);
    expect(html).toContain('5.9\u00a0kg to\u00a0go');
    expect(readFileSync('src/views/today.ts', 'utf8')).not.toContain('Body and habits');
  });
  it('builds water, steps and weight on one pattern', async () => {
    const { habits } = await views();
    const html = habits(D);
    const cells = html.split(/<(?:div|button) class="thing(?: water)?"/).slice(1);
    expect(cells).toHaveLength(3);
    // Each is the thing itself, a big number and one line of context, and opens its sheet. Its name is said: the thing shows it.
    ['Water', 'Steps', 'Weight'].forEach((name, i) => {
      expect(cells[i]).toMatch(/class="hob(?: pourb)?"/);
      expect(cells[i]).toContain(`<span class="sr">${name}: </span>`);
      expect(cells[i]).toContain('<b class="num">');
      expect(cells[i]).toContain('<small class="num');
    });
    expect(cells[2]).toMatch(/<\/span> kg<\/b>/);
    // Only water has its one tap on the card.
    expect(cells[0]).toContain('data-act="h2oadd" data-k="250"');
    expect(html.match(/data-act="h2oadd"/g)).toHaveLength(1);
  });
  it('flashes the whole meal row when a single food lands in it', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).not.toContain('.mbody');
    expect(css).toMatch(/li\.just\{?,|li\.just,|,li\.just[,{]/);
  });
  it('keeps the tap tip on the Food log only', () => {
    expect(readFileSync('src/views/foodlog.ts', 'utf8')).toContain('Tap a food to change it');
    expect(readFileSync('src/views/mealmove.ts', 'utf8')).not.toContain('To change one food only');
    expect(readFileSync('src/views/today.ts', 'utf8')).not.toContain('tap a food to change it');
  });
});

describe('Progress, check-in, weight, steps and water copy', () => {
  const ck = (advice: any) => ({ from: '2026-11-23', to: '2026-11-29', logged: 5, avgKcal: 2000, proteinDays: 4, workouts: 2, planned: 3, wNow: 84.7, wChange: -1.1, vs: null, advice });
  it('words the check-in tiles, weight line and advice briefly', async () => {
    const { S } = await import('../src/app');
    const { checkinCard } = await import('../src/views/checkin');
    S.targets.kcal = 2240;
    const h = checkinCard(ck({ k: 'raise', to: 2390 }));
    const said = (x: string) => x.replace(/<svg[\s\S]*?<\/svg>/g, '✓').replace(/<span class="sr">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    expect(said(h)).toContain('5 of 7 days logged ✓ 4 of 7 enough protein 2 of 3 workouts');
    // A tick never stands alone on the next line: it goes there with its word, which a hard space alone does not do.
    expect(h).toMatch(/days <span class="nw">logged&nbsp;<svg/);
    expect(h).not.toContain('/7');
    // Found on 22 December 2026: the tick stood in front, so it read "✓ a day (target 2,100)".
    S.targets.kcal = 2100;
    expect(said(checkinCard(ck({ k: 'log' })))).toContain('calories a day target 2,100 ✓');
    S.targets.kcal = 2240;
    expect(said(checkinCard(ck({ k: 'log' })))).not.toContain('2,240 ✓'); // 240 under it
    expect(h).toContain('Weight down 1.1\u00a0kg since last week.');
    expect(h).toContain('You’re losing over 1.2 kg a week, which can cost muscle. Eat about 150 calories more a day.');
    expect(h).not.toContain('protein target days');
    expect(checkinCard(ck({ k: 'log' }))).toContain('Log food on 4 or more days to get advice next week.');
    expect(checkinCard(ck({ k: 'over', by: 250 }))).toContain('About 250 calories a day over your target. Stay near 2,240 for a week first.');
    expect(checkinCard(ck({ k: 'wait', until: '2026-12-24' }))).toContain('Your target changed recently. Give it until 24\u00a0Dec.');
    expect(checkinCard(ck({ k: 'lower', to: 2090 }))).toContain('No real change in 3 weeks. Weigh your rice and oil for a few days, or eat 150 calories less.');
    expect(checkinCard(ck({ k: 'floor' }))).toContain('your target is already the lowest Cals and Reps suggests. Walk more rather than eat less.');
    // Found on 22 December 2026: the words said "eat 150 calories less" beside a button that took off 50, a gain of 3 kg
    // was "no real change", and a week of 900 calories a day was "on track".
    S.targets.kcal = 1250;
    expect(checkinCard(ck({ k: 'lower', to: 1200 }))).toContain('or eat 50 calories less.');
    expect(checkinCard(ck({ k: 'lower', to: 1200, up: true }))).toContain('Your weight has gone up over 3 weeks. Weigh your rice and oil');
    expect(checkinCard(ck({ k: 'floor', up: true }))).toContain('Your weight has gone up over 3 weeks, and your target is already the lowest');
    S.targets.kcal = 2000;
    const under = checkinCard({ ...ck({ k: 'under' }), avgKcal: 900 });
    expect(under).toContain('Your log shows about 900 calories a day, which is very little. If that is all you ate, eat closer to 2,000. If not, log the rest too.');
    expect(under).not.toContain('data-act="ckset"');
    expect(checkinCard(ck({ k: 'ok', goal: true }))).toContain('You’re at your goal weight. To stay there, eat a little more: raise your target in Settings.');
    expect(checkinCard({ ...ck({ k: 'ok' }), wNow: null, wChange: null })).toContain('Weigh in this week to see whether your target is right.');
  });
  it('shows the weigh-ins card with plain labels and one piece of advice', async () => {
    const { S } = await import('../src/app');
    const { weightCard } = await import('../src/views/progress');
    S.profile!.startKg = 88;
    S.profile!.goalKg = 78;
    S.weights = {};
    const { addDays, today } = await import('../src/util');
    for (let i = 0; i < 20; i++) S.weights[addDays(today(), i - 19)] = +(88 - i * 0.2).toFixed(1);
    const h = weightCard();
    expect(h).toContain('Start 88&nbsp;kg');
    expect(h).toContain('Goal 78&nbsp;kg');
    expect(h).not.toContain('a week'); // the pace stands under the line of the weight
    for (const old of ['7-day avg kg', 'kg since 88', 'kg per week', 'Projected goal date', 'judge progress by']) expect(h).not.toContain(old);
  });
  it('keeps the chart key short and the weigh-in sheet free of the repeated note', async () => {
    const { dayLine } = await import('../src/views/progress');
    expect(dayLine([])).toBe('');
    const { weightBody } = await import('../src/views/weight');
    expect(weightBody('2026-11-24')).not.toContain('Your trend uses');
  });
  it('says the steps and water sheets plainly', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { stepsSheet } = await import('../src/views/steps');
    const { waterSheet } = await import('../src/views/water');
    S.days = {};
    const st = stepsSheet();
    expect(st.sub).toBe('');
    expect(st.body).toContain('Steps on your phone or watch<input');
    expect(st.body).not.toContain('Steps today');
    const w = waterSheet().body;
    expect(w).toContain('Daily goal (ml)');
    expect(w).toContain('Another amount (ml)');
    expect(w).not.toContain('Daily goal in ml');
    expect(today()).toBeTruthy();
  });
});

describe('Strength card rows', () => {
  async function lift() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return { ...(await import('../src/views/progress')), ...(await import('../src/views/trainprogress')) };
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it('says steady for a flat lift, never +0.0 kg', async () => {
    const { liftRow } = await lift();
    const html = liftRow('Bench press', [{ date: '2026-11-01', v: 80 }, { date: '2026-11-15', v: 80 }, { date: '2026-11-29', v: 80.01 }]);
    expect(html).toContain('steady');
    expect(html).not.toContain('+0.0');
    expect(html).toContain('class="lchg flat"');
  });
  it('shows the rise and the weeks it took', async () => {
    const { liftRow } = await lift();
    const html = liftRow('Squat', [{ date: '2026-10-26', v: 100 }, { date: '2026-11-30', v: 106.3 }]);
    expect(html).toContain('+6.3 kg in 5 weeks');
    expect(html).toContain('class="lchg up"');
  });
  it('says days for workouts that are days apart, not a week', async () => {
    const { liftRow } = await lift(),
      by = (to: string) => liftRow('Squat', [{ date: '2026-12-01', v: 100 }, { date: to, v: 103.2 }]);
    expect(['2026-12-02', '2026-12-05', '2026-12-07', '2026-12-08', '2026-12-15'].map((d) => by(d).match(/kg in ([^<]+)/)![1])).toEqual(['1 day', '4 days', '6 days', '1 week', '2 weeks']);
  });
  it('draws a line of liquid for many sessions, and a drop for one', async () => {
    const { liftRow } = await lift();
    expect(liftRow('Squat', [{ date: '2026-10-26', v: 100 }, { date: '2026-11-30', v: 106.3 }])).toMatch(/<svg class="pro"[^>]*><path d="M5\.0,25\.0L67\.0,7\.0"\/><path class="top"/);
    expect(liftRow('Squat', [{ date: '2026-10-26', v: 100 }])).toContain('<path d="M36,16h.1"/>');
  });
});

describe('Lift history sheet', () => {
  async function lift() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return { ...(await import('../src/views/progress')), ...(await import('../src/views/trainprogress')) };
    } finally {
      vi.unstubAllGlobals();
    }
  }
  const sess = (id: string, date: string, sets: [number, number][], ok = true) => ({
    id,
    day: 'push',
    date,
    done: true,
    ex: { bench: sets.map(([kg, r]) => ({ kg, r, ok })) },
  });
  async function seed(list: unknown[]) {
    const { S } = await import('../src/app');
    S.lifts = Object.fromEntries((list as { id: string }[]).map((s) => [s.id, s])) as never;
    S.active = null as never;
    return S;
  }
  it('makes the row a button that opens the history, reading the lift name first', async () => {
    const { liftRow } = await lift();
    const html = liftRow('Barbell bench press', [{ date: '2026-10-26', v: 100 }, { date: '2026-11-30', v: 106.3 }], 'bench');
    expect(html).toMatch(/^<button[^>]*class="lift"/);
    expect(html).toContain('data-act="lifthist"');
    expect(html).toContain('data-k="bench"');
    // read by the words on it, so a voice user can say what they see
    expect(html).not.toContain('aria-label');
    expect(html).toContain('+6.3 kg in 5 weeks</span><span class="sr">. See history</span></button>');
  });
  it('lists finished workouts newest first with the best set, its estimated max and the personal best', async () => {
    await seed([
      sess('a', '2026-11-01', [[60, 8], [60, 6]]),
      sess('b', '2026-11-10', [[62.5, 8], [50, 10]]),
      sess('c', '2026-11-20', [[60, 8]]),
      sess('d', '2026-11-25', [[90, 5]], false),
    ]);
    const { liftHistory } = await import('../src/history');
    const h = liftHistory('bench');
    expect(h.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(h[1].best).toEqual({ kg: 62.5, r: 8 });
    expect(h[1].e1).toBeCloseTo(62.5 * (1 + 8 / 30), 5);
    expect(h.map((x) => x.pb)).toEqual([false, true, false]);
  });
  it('shows the sheet with dates, sets, estimates and Best, and an empty state when there is no history', async () => {
    await seed([sess('a', '2026-11-01', [[60, 8]]), sess('b', '2026-11-10', [[62.5, 8]])]);
    const { exerciseSheet } = await import('../src/views/exercise');
    vi.useFakeTimers({ now: new Date(2026, 11, 20, 12), toFake: ['Date'] }); // a day of another year has its year beside it
    const sheet = exerciseSheet('bench', 'sets');
    expect(sheet.title).toBe('Barbell bench press');
    expect(sheet.body).toContain('Heaviest you could lift once');
    expect(sheet.body).toContain('62.5&nbsp;kg&nbsp;×&nbsp;8');
    expect(sheet.body).toContain('79&nbsp;kg');
    // beside the day, so the weights under each other stay in line
    expect(sheet.body).toContain('<span class="lhd">Tue 10\u00a0Nov <small class="best">Best</small></span>');
    expect(sheet.body).toContain('data-act="pastw" data-k="b"');
    expect(sheet.body.match(/class="best"/g)).toHaveLength(1);
    vi.useRealTimers();
    await seed([]);
    expect(exerciseSheet('bench', 'sets').body).toContain('Your sets show here after your first workout with it.');
  });
  it('shows 5 of them with Show older', async () => {
    await seed(Array.from({ length: 25 }, (_, i) => sess('s' + i, `2026-10-${String(i + 1).padStart(2, '0')}`, [[60, 8]])));
    const { exerciseSheet } = await import('../src/views/exercise');
    const body = exerciseSheet('bench', 'sets').body;
    expect(body.match(/data-act="pastw"/g)).toHaveLength(5);
    expect(body).toContain('Show older (20 more)');
  });
});

import { EX } from '../src/data/workouts';
import { progressAll } from './progressall';

describe('Choosing the lifts on the Strength card', () => {
  async function pick() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return { ...(await import('../src/views/progress')), ...(await import('../src/views/trainprogress')) };
    } finally {
      vi.unstubAllGlobals();
    }
  }
  const sess = (id: string, date: string, ex: Record<string, [number, number][]>) => ({
    id,
    day: 'UB',
    date,
    done: true,
    ex: Object.fromEntries(Object.entries(ex).map(([k, sets]) => [k, sets.map(([kg, r]) => ({ kg, r, ok: 1 }))])),
  });
  async function seed(list: unknown[], lifts?: string[]) {
    const { S } = await import('../src/app');
    S.lifts = Object.fromEntries((list as { id: string }[]).map((s) => [s.id, s])) as never;
    S.active = null as never;
    if (lifts) S.prefs.lifts = lifts;
    else delete S.prefs.lifts;
    return S;
  }
  const data = () => [
    sess('a', '2026-11-01', { bench: [[60, 8]], 'u:Lat pulldown': [[40, 10]] }),
    sess('b', '2026-11-08', { bench: [[62.5, 8]], 'u:Lat pulldown': [[42.5, 10]], squat: [[80, 5]] }),
    sess('c', '2026-11-15', { 'u:Lat pulldown': [[45, 10]], bench: [[60, 8]] }),
  ];
  it('shows the built-in lifts that have data when nothing is chosen', async () => {
    await seed(data());
    const m = await pick();
    expect(m.shownLifts()).toEqual(['bench', 'squat']);
  });
  it('lists every exercise with ticked sets, most used first, with its workout count', async () => {
    await seed(data());
    const m = await pick();
    expect(m.liftChoices().map((c) => [c.k, c.n])).toEqual([['bench', 3], ['u:Lat pulldown', 3], ['squat', 1]]);
    const body = m.liftPickSheet().body;
    expect(body).toContain('Lat pulldown');
    expect(body).toContain('3 workouts');
    expect(body).toContain('1 workout<');
  });
  it('ignores unticked sets and activities', async () => {
    const s = data();
    (s[0].ex.bench as { ok: number }[])[0].ok = 0;
    await seed([...s, { id: 'w', day: 'other', date: '2026-11-16', done: true, ex: {}, min: 30, name: 'Walk' }]);
    const m = await pick();
    expect(m.liftChoices().find((c) => c.k === 'bench')?.n).toBe(2);
  });
  it('shows a chosen list in the order of the sheet, and skips a lift with no data', async () => {
    await seed(data(), ['squat', 'nothing', 'u:Lat pulldown']);
    const m = await pick();
    expect(m.shownLifts()).toEqual(['u:Lat pulldown', 'squat']);
    const html = progressAll(m);
    expect(html).toContain('Lat pulldown');
    expect(html.indexOf('Lat pulldown')).toBeLessThan(html.indexOf(EX.squat.n));
    expect(html).not.toContain('Barbell bench press');
    expect(html).toContain('data-act="liftpick"');
  });
  it('opens the history of a chosen lift that is not built in', async () => {
    await seed(data());
    const { exerciseSheet } = await import('../src/views/exercise');
    const sheet = exerciseSheet('u:Lat pulldown', 'sets');
    expect(sheet.title).toBe('Lat pulldown');
    expect(sheet.body).toContain('45&nbsp;kg&nbsp;×&nbsp;10');
  });
  it('turns a lift on and off, starting from the default list', async () => {
    const S = await seed(data());
    const m = await pick();
    expect(m.toggleLift('u:Lat pulldown')).toBe(true);
    expect(S.prefs.lifts).toEqual(['bench', 'squat', 'u:Lat pulldown']);
    expect(m.toggleLift('squat')).toBe(true);
    expect(S.prefs.lifts).toEqual(['bench', 'u:Lat pulldown']);
  });
  it('refuses a ninth lift', async () => {
    const ks = ['u:a', 'u:b', 'u:c', 'u:d', 'u:e', 'u:f', 'u:g', 'u:h'];
    const S = await seed([...data(), sess('z', '2026-11-20', Object.fromEntries(ks.map((k) => [k, [[10, 5]] as [number, number][]])))], ks);
    const m = await pick();
    expect(m.toggleLift('bench')).toBe(false);
    expect(S.prefs.lifts).toHaveLength(8);
  });
  it('does not count a chosen lift whose workouts were deleted', async () => {
    const S = await seed(data(), ['bench', 'gone1', 'gone2', 'gone3', 'gone4', 'gone5', 'gone6', 'gone7']);
    const m = await pick();
    expect(m.chosenLifts()).toEqual(['bench']);
    expect(m.toggleLift('squat')).toBe(true);
    expect(S.prefs.lifts).toEqual(['bench', 'squat']);
  });
  it('escapes a strange exercise key', async () => {
    await seed([sess('a', '2026-11-01', { 'u:<img src=x>': [[10, 5]] })]);
    const m = await pick();
    const body = m.liftPickSheet().body;
    expect(body).not.toContain('<img');
    expect(progressAll(m)).not.toContain('<img src=x'); // the plate and the scale of an empty page are pictures too
  });
});

describe('A quiet morning', () => {
  beforeEach(async () => (await views()).foldAll());
  const count = (h: string, re: RegExp) => (h.match(re) ?? []).length;
  it('shows the three tubes of protein, carbs and fat, empty', async () => {
    const { vToday } = await views();
    const html = vToday();
    expect(html.match(/class="mtr"/g)).toHaveLength(3);
    for (const c of ['eat', 'pro', 'carb', 'fat']) expect(html).toContain(`<i class="${c} none"`); // a round end alone would look like something eaten
  });
  it('says of every meal how it stands, on the first day and later', async () => {
    const { S } = await import('../src/app');
    const { vToday } = await views();
    const { today, addDays } = await import('../src/util');
    expect(count(vToday(), /<small>Tap to log<\/small>/g)).toBe(1);
    S.days[addDays(today(), -3)] = { e: [entry('b', 300, 10)] };
    const html = vToday();
    expect(count(html, /<small>Tap to log<\/small>/g)).toBe(1);
    // every empty plate adds with the same +, and none is filled
    expect(count(html, /data-act="logslot"/g)).toBe(4);
    expect(html).not.toContain('class="btn sm" data-act="logslot"');
  });
  it('shows the day as it is now as soon as one food is logged, with its meal open', async () => {
    const { S } = await import('../src/app');
    const { vToday } = await views();
    const { today } = await import('../src/util');
    vToday();
    S.days[today()] = { e: [entry('b', 300, 10)] };
    const html = vToday();
    expect(html).toContain('<i class="eat" data-tw="kct"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('<div class="served"');
  });
});

describe('weekly check-in on Today', () => {
  /** Flat weigh-ins for 5 weeks and food on every one of the last 7 days: the check-in advises lowering the target. */
  async function seed(kcal: number, days = 7, drop = 0) {
    const { S } = await import('../src/app');
    const { today, addDays } = await import('../src/util');
    S.targets = { kcal: 2200, protein: 160, carbs: 220, fat: 60, fibre: 30 };
    for (let i = 1; i <= 35; i++) S.weights[addDays(today(), -i)] = 100 - (drop / 7) * (35 - i);
    for (let i = 1; i <= days; i++) S.days[addDays(today(), -i)] = { e: [entry('b', kcal, 100)] };
    return { S, today, addDays };
  }
  const LINE = 'class="wkline"';
  it('is one line under the calorie card when there is advice, never a card of its own', async () => {
    await seed(2100);
    const { vToday } = await views();
    const html = vToday();
    expect(html.match(/class="wkline"/g)).toHaveLength(1);
    expect(html.indexOf(LINE)).toBeGreaterThan(html.indexOf('class="hero'));
    expect(html.indexOf(LINE)).toBeLessThan(html.indexOf('<ul class="mealp"'));
    expect(html).not.toContain('data-act="ckset"');
  });
  it('shows for raise, over, floor and very little eaten', async () => {
    await seed(2100, 7, 1.6);
    const { vToday } = await views();
    expect(vToday()).toContain(LINE);
    await seed(2600, 7, 0);
    expect(vToday()).toContain(LINE);
    const { S } = await seed(1400);
    S.targets = { ...S.targets, kcal: 1500 };
    expect(vToday()).toContain(LINE);
    await seed(900, 7, 0.5);
    expect(vToday()).toContain(LINE);
  });
  it('stays away when the advice is ok, log or wait', async () => {
    const { vToday } = await views();
    await seed(2100, 7, 0.5);
    expect(vToday()).not.toContain(LINE);
    const { S } = await seed(2100, 2);
    S.days = {};
    await seed(2100, 2);
    expect(vToday()).not.toContain(LINE);
    S.days = {};
    await seed(2100);
    S.prefs.adjusted = (await import('../src/util')).today();
    expect(vToday()).not.toContain(LINE);
  });
  it('is put away for 7 days, and returns for a later week', async () => {
    const { S, addDays } = await seed(2100);
    const { vToday } = await views();
    const { checkIn } = await import('../src/views/checkin');
    const to = checkIn()!.to;
    S.prefs.ckSeen = to;
    expect(vToday()).not.toContain(LINE);
    S.prefs.ckSeen = addDays(to, -1); // tapped yesterday: not until midnight, for the week
    expect(vToday()).not.toContain(LINE);
    S.prefs.ckSeen = addDays(to, -6);
    expect(vToday()).not.toContain(LINE);
    S.prefs.ckSeen = addDays(to, -7);
    expect(vToday()).toContain(LINE);
    S.prefs.ckSeen = addDays(to, 3); // the phone's date was wrong when it was tapped
    expect(vToday()).toContain(LINE);
    S.prefs.ckSeen = '2020-01-01';
    expect(vToday()).toContain(LINE);
  });
  it('is not shown on a past day', async () => {
    await seed(2100);
    const { vToday, showDay } = await views();
    const { today, addDays } = await import('../src/util');
    try {
      showDay(addDays(today(), -2));
      expect(vToday()).not.toContain(LINE);
    } finally {
      showDay(today());
    }
  });
});

