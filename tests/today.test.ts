import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setState, toastMs } from '../src/app';
import { defaultState, type Entry, type Session } from '../src/state';
import { weekLogged } from '../src/logic';
import { greeting, headDate, nudgeMeals, pendingPlan, ringOff, weekStrip } from '../src/views/todaybits';
import { resetTweens, rollDigits, settle, tw } from '../src/motion';

const NV = (kcal: number, protein: number) => [kcal, protein, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const entry = (slot: Entry['slot'], kcal: number, protein: number): Entry => ({ id: Math.random().toString(36), slot, name: 'x', fid: null, g: null, v: NV(kcal, protein), t: 0 });

/** Today and the Meals tab bring in the food sheet, which listens on the page as it loads: a stand-in page lets them load here. */
async function views() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return { ...(await import('../src/views/today')), ...(await import('../src/views/meals')) };
  } finally {
    vi.unstubAllGlobals();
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
  it('counts days logged in the last 7, so one missed day costs one, not everything', () => {
    const s = defaultState();
    s.days['2026-11-24'] = { e: [entry('b', 500, 30)] };
    s.days['2026-11-25'] = { e: [entry('b', 500, 30)] };
    // today is still empty: the week ends yesterday, so the morning does not drop the count
    expect(weekLogged('2026-11-26', s.days)).toBe(2);
    s.days['2026-11-26'] = { e: [entry('l', 500, 30)] };
    expect(weekLogged('2026-11-26', s.days)).toBe(3);
    // a gap in the middle only takes that day away
    s.days['2026-11-25'] = { e: [] };
    expect(weekLogged('2026-11-26', s.days)).toBe(2);
    // a day 7 days back is outside the week
    s.days['2026-11-19'] = { e: [entry('b', 500, 30)] };
    expect(weekLogged('2026-11-26', s.days)).toBe(2);
    s.days['2026-11-20'] = { e: [entry('b', 500, 30)] };
    expect(weekLogged('2026-11-26', s.days)).toBe(3);
    expect(weekLogged('2026-11-26', {})).toBe(0);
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

describe('plan nudge', () => {
  it('offers plan meals that are neither logged nor hidden, and none with the plan off', async () => {
    const { S } = await import('../src/app');
    S.days['2026-11-26'] = { e: [entry('b', 600, 40)], hide: { s: 1 } };
    expect(pendingPlan('2026-11-26')).toEqual(['l', 'd']);
    S.prefs.plan = false;
    expect(pendingPlan('2026-11-26')).toEqual([]);
  });
  it('offers "Log both" only for two waiting meals: one already has its own Log it button', async () => {
    const { S } = await import('../src/app');
    S.prefs.plan = true;
    S.days['2026-11-26'] = { e: [entry('b', 600, 40)], hide: { s: 1 } };
    expect(nudgeMeals('2026-11-26')).toEqual(['l', 'd']);
    S.days['2026-11-26'] = { e: [entry('b', 600, 40), entry('l', 700, 40)], hide: { s: 1 } };
    expect(nudgeMeals('2026-11-26')).toEqual([]);
    S.days['2026-11-26'] = { e: [] };
    expect(nudgeMeals('2026-11-26')).toEqual([]);
  });
});

describe('a hidden plan meal', () => {
  it('can come back, and a day with nothing hidden keeps no hide at all', async () => {
    const { S } = await import('../src/app');
    const { unhidePlan } = await import('../src/views/todaybits');
    S.prefs.plan = true;
    S.days['2026-11-26'] = { e: [], hide: { d: 1 } };
    expect(pendingPlan('2026-11-26')).not.toContain('d');
    unhidePlan('2026-11-26', 'd');
    expect(pendingPlan('2026-11-26')).toContain('d');
    expect(S.days['2026-11-26'].hide).toBeUndefined();
    // Bringing back one meal leaves the others hidden.
    S.days['2026-11-26'] = { e: [], hide: { d: 1, s: 1 } };
    unhidePlan('2026-11-26', 'd');
    expect(S.days['2026-11-26'].hide).toEqual({ s: 1 });
    // A day never opened is not created.
    unhidePlan('2026-01-01', 'b');
    expect(S.days['2026-01-01']).toBeUndefined();
  });
  it('shows a link to bring it back on Today, only while the plan is on', async () => {
    const { S } = await import('../src/app');
    const { mealRow } = await views();
    S.prefs.plan = true;
    S.days['2026-11-26'] = { e: [], hide: { b: 1 } };
    expect(mealRow('2026-11-26', 'b', 0)).toContain('data-act="plshow" data-k="b"');
    expect(mealRow('2026-11-26', 'b', 0)).not.toContain('data-act="plate"');
    // Not hidden: the suggestion itself shows, with no link.
    expect(mealRow('2026-11-26', 'l', 1)).not.toContain('data-act="plshow"');
    expect(mealRow('2026-11-26', 'l', 1)).toContain('data-act="plhide"');
    S.prefs.plan = false;
    expect(mealRow('2026-11-26', 'b', 0)).not.toContain('data-act="plshow"');
  });
});

describe('the Meals tab', () => {
  it('shows a plan meal logged today as logged, one tap from changing or undoing it', async () => {
    const { S } = await import('../src/app');
    const { logPlanMeal, planIndexFor } = await import('../src/logic');
    const { today } = await import('../src/util');
    const { vMeals } = await views();
    const d = today();
    S.prefs.plan = true;
    expect(vMeals().match(/data-act="mlog"/g)).toHaveLength(4);
    expect(vMeals()).not.toContain('data-act="munlog"');
    // The plan day is the rotation day (0 to 27), not the weekday: they only agree in the first plan week.
    const e = logPlanMeal(d, 'b', planIndexFor(d), 0);
    const html = vMeals();
    expect(html).toContain('Logged');
    expect(html).toContain(`data-act="munlog" data-k="${e.id}"`);
    expect(html).toContain(`data-act="entry" data-k="${e.id}"`);
    expect(html.match(/data-act="mlog"/g)).toHaveLength(3);
  });
  it('says "Log again" for another day\'s meal that is already in today\'s slot', async () => {
    const { logPlanMeal, planIndexFor } = await import('../src/logic');
    const { today } = await import('../src/util');
    const { mealLogState } = await views();
    const d = today(),
      other = (planIndexFor(d) + 3) % 28;
    expect(mealLogState(d, other, 1)).toEqual({ again: false });
    logPlanMeal(d, 'l', other, 1);
    expect(mealLogState(d, other, 1)).toEqual({ again: true });
    // Another day's meal is never shown as today's logged meal, so it cannot be undone from there by mistake.
    expect(mealLogState(d, other, 1).e).toBeUndefined();
    // The same meal moved to another slot is not in this slot.
    expect(mealLogState(d, other, 0)).toEqual({ again: false });
  });
  it('names the meal on every Log to today, and its switch promises only what Today offers', async () => {
    const { vMeals } = await views();
    const html = vMeals();
    expect(html.match(/>Log to today<span class="sr">: (breakfast|lunch|snacks|dinner), [^<]+<\/span><\/button>/g)).toHaveLength(4);
    expect(html).toContain('Show meal plan on Today');
    expect(html).not.toContain('Tick off');
    expect(html).not.toContain('Ideas, not rules.');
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
  it('sums up fibre, saturated fat, sodium and vitamins as four rings', async () => {
    const { nutrientRings } = await import('../src/views/todaybits');
    const { I, zero } = await import('../src/nutrients');
    const v = zero();
    v[I.fibre] = 15;
    v[I.satfat] = 30;
    v[I.sodium] = 1000;
    v[I.vitC] = 80;
    const r = nutrientRings(v);
    expect(r.map((x) => x.key)).toEqual(['fibre', 'satfat', 'sodium', 'vitamins']);
    // A man aiming for 30 g fibre: half way there.
    expect(r[0]).toMatchObject({ label: 'Fibre', text: '15', unit: 'g', frac: 0.5, over: false });
    // Saturated fat is capped at 10% of the 2,200 kcal target (24 g), so 30 g is over.
    expect(r[1]).toMatchObject({ label: 'Sat fat', text: '30', unit: 'g', frac: 1, over: true });
    expect(r[2]).toMatchObject({ label: 'Sodium', text: '1,000', unit: 'mg', frac: 0.5, over: false });
    // Vitamin C alone is at target, out of the 20 vitamins and minerals with a target.
    expect(r[3]).toMatchObject({ label: 'Vitamins', text: '1/20', unit: '', over: false });
    expect(r[3].frac).toBeCloseTo(0.05);
    expect(nutrientRings(zero())[0]).toMatchObject({ text: '0', frac: 0 });
  });
  it('draws the last weigh-ins as a line, with a ring where the weight is now', async () => {
    const { weightSpark } = await import('../src/views/todaybits');
    const s = weightSpark([98, 97, 96], 80)!;
    expect(s.line).toBe('M0 4L50 18L100 32');
    expect(s.area).toBe('M0 4L50 18L100 32L100 36L0 36Z');
    expect(s.end).toEqual([100, 88.9]); // in per cent of the picture, for a ring that is not stretched with it
    expect(weightSpark([80, 80, 80], 70)!.end).toEqual([100, 50]);
    expect(weightSpark([96], 80)).toBeNull();
    expect(weightSpark([], 80)).toBeNull();
  });
  it('shows the goal in that line once it is near, and never at a height that would lie', async () => {
    const { weightSpark } = await import('../src/views/todaybits');
    expect(weightSpark([86, 85, 84.5], 78)!.goal).toBeNull();
    const near = weightSpark([79.4, 79, 78.6], 78)!;
    expect(near.goal!).toBeGreaterThan(near.end[1]);
    expect(near.goal!).toBeLessThanOrEqual(96);
    const past = weightSpark([78.6, 78.2, 77.8], 78)!; // under it: the goal lies inside the line's own range
    expect(past.goal!).toBeLessThan(past.end[1]);
  });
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
    expect(weightBody('2026-11-25')).toContain('placeholder="e.g. 96.4"');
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
  it('splits its ring into what was eaten and what is left, and all 48 ticks of the dial are there', async () => {
    const { calArcs, CAL_C } = await import('../src/views/todaybits');
    expect(CAL_C).toBeCloseTo(2 * Math.PI * 46, 1);
    // 1,430 of 2,240 kcal: the eaten arc covers 64%, the rest of the circle is left. A gap of one tick stood at the top.
    const a = calArcs(1430, 2240);
    expect(+a.eaten).toBeCloseTo(CAL_C * (1 - 1430 / 2240), 1);
    expect(+a.left).toBeCloseTo(0, 1);
    expect(a.over).toBe(false);
    // Nothing eaten: the whole ring is what is left.
    expect(calArcs(0, 2240)).toMatchObject({ eaten: CAL_C.toFixed(2), left: '0.00', over: false });
    // Over the target: the eaten arc closes the circle and nothing is left.
    expect(calArcs(2500, 2240)).toMatchObject({ eaten: '0.00', left: CAL_C.toFixed(2), over: true });
    // A target of zero (an unreadable save) draws an empty ring rather than dividing by zero.
    expect(calArcs(100, 0)).toMatchObject({ eaten: CAL_C.toFixed(2), over: false });
  });
  // Three reviewers, 23 December 2026: the 48 ticks are the app's own mark, so they should be read like a dial.
  it('has a marker where the day stands: none before the first food, none once it is over', async () => {
    const { calArcs } = await import('../src/views/todaybits');
    expect(calArcs(1120, 2240)).toMatchObject({ turn: '180.0', mark: true });
    expect(calArcs(560, 2240)).toMatchObject({ turn: '90.0', mark: true });
    expect(calArcs(0, 2240)).toMatchObject({ turn: '0.0', mark: false });
    expect(calArcs(2300, 2240).mark).toBe(false);
    expect(calArcs(2240, 2240).mark).toBe(false); // full: the marker would stand on the long tick at the top
    expect(calArcs(100, 0).mark).toBe(false);
  });
  it('has a longer tick at every quarter, the first at 12 o’clock, and its marker keeps time with the ring', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    const tk = /\.cring \.tk\{([^}]*)\}/.exec(css)![1],
      tq = /\.cring \.tq\{([^}]*)\}/.exec(css)![1];
    expect(tk).toContain('stroke-dasharray:4.12 1.9;stroke-dashoffset:2.06'); // half a tick back: one stands in the middle of the top
    expect(tq).toContain('stroke-dasharray:4.12 68.14;stroke-dashoffset:2.06');
    const w = (r: string) => +/stroke-width:(\d+)/.exec(r)![1];
    expect(w(tq)).toBeGreaterThan(w(tk) + 4);
    expect(css).toMatch(/\.cring \.l,\.cring \.e,\.cring \.o\{transition:stroke-dashoffset 300ms var\(--gentle\)/);
    expect(css).toMatch(/\.pip\{[^}]*transition:transform 300ms var\(--gentle\)/);
  });
  it('names the nutrients in full for the rows under the macros, and counts vitamins at target', async () => {
    const { nutrientRings } = await import('../src/views/todaybits');
    const { I, zero } = await import('../src/nutrients');
    const v = zero();
    v[I.vitC] = 80;
    const r = nutrientRings(v);
    expect(r.map((x) => x.name)).toEqual(['Fibre', 'Saturated fat', 'Sodium', 'Vitamins and minerals']);
    expect(r[3]).toMatchObject({ on: 1, of: 20 });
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
    // Today: the protein number stays in ink and its bar sage; fat past its target is red.
    const card = heroHtml(today(), true);
    expect(card).toMatch(new RegExp(`<em>Protein[^]*?</em><span class="num"><b>${T.protein + 141}</b>`));
    expect(card).toMatch(/<em>Protein[^]*?<\/em>.*?--c:var\(--pro\)/);
    expect(card).toMatch(new RegExp(`<em>Fat</em><span class="num"><b class="ov">${T.fat + 9}</b>`));
    expect(card).toMatch(/<em>Fat<\/em>.*?--c:var\(--over\)/);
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
describe('the time of a meal on Today', () => {
  it('is when its first food was eaten, and its foods come in that order, as in the food log', async () => {
    const { S } = await import('../src/app');
    const { mealRow } = await views();
    const { mealRows } = await import('../src/views/foodlog');
    const at = (h: number, m: number) => new Date(2026, 10, 26, h, m).getTime();
    const es = [
      { ...entry('l', 600, 30), id: 'thali', name: 'Thali', t: at(13, 15) },
      { ...entry('l', 60, 2), id: 'coffee', name: 'Coffee', t: at(12, 30) },
    ];
    S.days['2026-11-26'] = { e: es };
    const row = mealRow('2026-11-26', 'l', 1);
    expect(row).toContain('<small class="num">12:30 pm</small>');
    expect(row.indexOf('Coffee')).toBeLessThan(row.indexOf('Thali'));
    expect(mealRows(es)).toContain('Lunch, 12:30&nbsp;pm');
    expect(S.days['2026-11-26'].e.map((e) => e.id)).toEqual(['thali', 'coffee']); // what is saved stays as it was
  });
});

describe('the Nutrients sheet', () => {
  it('leads with the vitamins and minerals, before the chart and the food', async () => {
    const { S } = await import('../src/app');
    const { today } = await import('../src/util');
    const { nutritionSheet } = await views();
    S.days[today()] = { e: [entry('b', 600, 40)] };
    const n = nutritionSheet('n');
    expect(n.title).toBe('Nutrients');
    // It opens on the lists: the four cells it was opened from are on Today behind it, not repeated.
    const vit = n.body.indexOf('class="card mgrp"'),
      chart = n.body.indexOf('class="card ntrend"'),
      food = n.body.indexOf('Food today');
    expect(n.body).not.toContain('class="nc ');
    expect(vit).toBeGreaterThan(-1);
    expect(vit).toBeLessThan(chart);
    expect(chart).toBeLessThan(food);
    // The vitamins and minerals come in groups: keep low, then not enough yet (the furthest first); the notes fold away.
    const low = n.body.indexOf('<h3>Keep low</h3>'),
      below = n.body.indexOf('<h3>Not enough yet</h3>');
    expect(low).toBeGreaterThan(-1);
    expect(low).toBeLessThan(below);
    expect(n.body).toContain('<summary>About these numbers</summary>');
    // In the chart, what to show comes before over what period.
    expect(n.body.indexOf('aria-label="Nutrient"')).toBeLessThan(n.body.indexOf('aria-label="How far back"'));
    // The Macros sheet has no vitamins list and keeps its order: the rows, the chart, the food.
    const m = nutritionSheet('m');
    expect(m.title).toBe('Protein, carbs and fat');
    expect(m.body).not.toContain('Vitamins and minerals');
    expect(m.body.indexOf('class="card ntrend"')).toBeLessThan(m.body.indexOf('Food today'));
  });
  it('counts the same vitamins at target on Today as in the list it opens', async () => {
    const { nutrientRings } = await import('../src/views/todaybits');
    const { microRows } = await import('../src/views/micro');
    const { I, zero } = await import('../src/nutrients');
    const v = zero();
    // Shown as "2.5 / 2.5 mg" and "80 / 80 mg" for a man of 30: both count, on Today and in the list.
    v[I.riboflavin] = 2.47;
    v[I.vitC] = 79.6;
    // Shown as "24 g" against a 24 g limit: not over. One more gram is.
    v[I.satfat] = 24.4;
    expect(nutrientRings(v)[3]).toMatchObject({ on: 2, of: 20 });
    expect(microRows(v)).toMatchObject({ onTarget: 2, counted: 20 });
    expect(nutrientRings(v)[1]).toMatchObject({ text: '24', over: false });
    v[I.satfat] = 24.6;
    expect(nutrientRings(v)[1]).toMatchObject({ text: '25', over: true });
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
    const { logPlanMeal, planDayFor } = await import('../src/logic');
    const { amountText } = await import('../src/views/todaybits');
    const e = logPlanMeal('2026-11-26', 'b', planDayFor('2026-11-26'), 0);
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

describe('adding several foods in one go', () => {
  it('sums up the foods added since the sheet opened, skipping any deleted since', async () => {
    const { S } = await import('../src/app');
    const { addedSummary } = await import('../src/foodlog');
    const a = { ...entry('l', 218, 13), id: 'a', name: 'Dal' };
    const b = { ...entry('l', 146, 5), id: 'b', name: 'Chapati/Roti' };
    S.days['2026-11-26'] = { e: [a, b] };
    expect(addedSummary(['a', 'b', 'gone'])).toEqual({ n: 2, kcal: 364, protein: 18, names: 'Dal and Chapati/Roti' });
    expect(addedSummary([])).toEqual({ n: 0, kcal: 0, protein: 0, names: '' });
  });
});

describe('training on Today', () => {
  // 26 November 2026 is a Thursday, one of the default gym days (Monday, Tuesday, Thursday, Friday).
  const T = '2026-11-26';
  const at = (h: number, m = 0) => new Date(2026, 10, 26, h, m).getTime();
  const ok = (kg: number, r: number) => ({ kg, r, ok: 1 as const });
  const workout = (id: string, day: string, date: string, more: Partial<Session> = {}): Session => ({ id, day, date, ex: {}, t0: at(18), t1: at(18, 45), done: 1, ...more });
  const walk = (id: string, date: string, min: number, t = at(19)): Session => ({ id, day: 'other', name: 'Walk', min, date, ex: {}, t0: t, t1: t, done: 1 });

  it('knows a workout finished today, so the same evening does not offer it again', async () => {
    const { S } = await import('../src/app');
    const { trainToday } = await import('../src/views/todaybits');
    S.lifts.a = workout('a', 'UA', T);
    const tt = trainToday(T);
    expect(tt.kind).toBe('done');
    expect(tt.kind === 'done' && tt.s.day).toBe('UA');
    expect(tt.kind === 'done' && tt.next).toBe('LA');
    // Finished the day before: Thursday is a gym day again, with the next session in the rotation.
    S.lifts.a.date = '2026-11-25';
    expect(trainToday(T)).toEqual({ kind: 'gym', next: 'LA' });
  });
  it('is a rest day when the day is not a gym day and nothing was done', async () => {
    const { S } = await import('../src/app');
    const { trainToday } = await import('../src/views/todaybits');
    expect(trainToday('2026-11-25')).toEqual({ kind: 'rest', next: 'UA' });
    S.lifts.a = workout('a', 'UA', '2026-11-24');
    expect(trainToday('2026-11-25')).toEqual({ kind: 'rest', next: 'LA' });
  });
  it('puts a workout in progress first, and never counts an unfinished one as done', async () => {
    const { S } = await import('../src/app');
    const { trainToday } = await import('../src/views/todaybits');
    S.lifts.a = workout('a', 'UA', T);
    S.lifts.b = workout('b', 'LA', T, { done: 0, t1: undefined });
    // Started and left, but not the one in progress (a restored backup can hold this): the finished one counts.
    expect(trainToday(T)).toMatchObject({ kind: 'done', s: { id: 'a' } });
    S.active = 'b';
    expect(trainToday(T)).toMatchObject({ kind: 'active', s: { id: 'b' } });
    delete S.lifts.a;
    S.active = null;
    expect(trainToday(T).kind).toBe('gym');
  });
  it('counts a walk or a sport as done too, but shows the gym workout when both were done', async () => {
    const { S } = await import('../src/app');
    const { trainToday } = await import('../src/views/todaybits');
    S.lifts.w = walk('w', T, 30);
    expect(trainToday(T)).toMatchObject({ kind: 'done', s: { id: 'w' }, next: 'UA' });
    // The walk was logged after the workout, so it is the newer of the two.
    S.lifts.a = workout('a', 'UA', T);
    expect(trainToday(T)).toMatchObject({ kind: 'done', s: { id: 'a' }, next: 'LA' });
  });
  it('sums up a finished workout in minutes and ticked sets, and an activity in minutes', async () => {
    const { doneNote } = await import('../src/views/todaybits');
    const s = workout('a', 'UA', T, { ex: { bench: [ok(60, 8), ok(60, 7), { kg: 60, r: '', ok: 0 }] } });
    expect(doneNote(s, 'Lower A')).toBe('45 min, 2 sets. Next time: Lower A');
    expect(doneNote({ ...s, ex: { bench: [ok(60, 8)] } }, 'Lower A')).toBe('45 min, 1 set. Next time: Lower A');
    // Left open overnight, or with no end time in an old save: the minutes mean nothing, so they are left out.
    expect(doneNote({ ...s, t1: at(18) + 9 * 3600e3 }, 'Lower A')).toBe('2 sets. Next time: Lower A');
    expect(doneNote({ ...s, t1: undefined }, 'Lower A')).toBe('2 sets. Next time: Lower A');
    expect(doneNote(walk('w', T, 30), 'Lower A')).toBe('30 min. Next: Lower A');
    expect(doneNote({ ...walk('w', T, 30), min: undefined }, 'Lower A')).toBe('Next: Lower A');
  });
  it('shows the finished workout with the week so far, one tap from seeing it', async () => {
    const { S } = await import('../src/app');
    const { trainCard } = await views();
    S.lifts.a = workout('a', 'UA', T, { name: 'Upper A', ex: { bench: [ok(60, 8), ok(60, 7)] } });
    const html = trainCard(T);
    expect(html).toMatch(/^<div class="card"><h2>Done today: Upper body A<\/h2>/);
    expect(html).toContain('<p class="note num">1 of 4 workouts in the last 7 days</p>');
    expect(html).toContain('45 min, 2 sets. Next time: Lower body A');
    expect(html).toContain('<button class="ghost" data-act="pastw" data-k="a">See workout</button>');
    // Nothing here starts the next session, so the card cannot read as if today's workout was lost.
    expect(html).not.toContain('data-act="start"');
    expect(html).not.toContain('Gym day');
  });
  it('shows a logged activity as done, and opens it to change it', async () => {
    const { S } = await import('../src/app');
    const { trainCard } = await views();
    S.lifts.w = walk('w', T, 30);
    const html = trainCard(T);
    expect(html).toContain('<h2>Done today: Walk</h2>');
    expect(html).toContain('30 min. Next: Upper body A');
    expect(html).toContain('data-act="pastw" data-k="w">See activity</button>');
  });
  it('estimates a gym day from the session itself, and says nothing about time for an empty one', async () => {
    const { S } = await import('../src/app');
    const { defaultProgramme } = await import('../src/data/workouts');
    const { trainCard } = await views();
    let html = trainCard(T);
    expect(html).toContain('<h2>Gym day: Upper body A</h2>');
    expect(html).toContain('Chest and back, heavier, 7 exercises, about 50 min');
    expect(html).toContain('data-act="start" data-k="UA">Start Upper body A</button>');
    expect(html).not.toContain('about an hour');
    expect(html, 'no count while there is nothing to count').not.toContain('in the last 7 days');
    // A rest day still points at the next session.
    html = trainCard('2026-11-25');
    expect(html).toContain('<h2>Rest day</h2>');
    expect(html).toContain('Next workout: Upper body A');
    expect(html).not.toContain('Walk your');
    S.prog = defaultProgramme();
    S.prog.s.UA.x = [];
    html = trainCard(T);
    expect(html).toContain('Chest and back, heavier, 0 exercises');
    expect(html).not.toContain('about');
  });
  it('keeps an odd name or id from a restored backup out of the page', async () => {
    const { S } = await import('../src/app');
    const { trainCard } = await views();
    const id = 'x" onclick="alert(1)';
    S.lifts[id] = workout(id, 'UA', T, { name: '<b>Push</b>' });
    const html = trainCard(T);
    expect(html).not.toContain('onclick="alert');
    expect(html).not.toContain('<b>Push');
    expect(html).toContain('Done today: &lt;b&gt;Push&lt;/b&gt;');
  });
  it('counts the week with no gym days picked without saying "of 0"', async () => {
    const { S } = await import('../src/app');
    const { trainCard } = await views();
    S.prefs.gymDays = [];
    S.lifts.a = workout('a', 'UA', T);
    expect(trainCard(T)).toContain('>1 workout in the last 7 days</p>');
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

describe('the next meal by the clock', () => {
  it('is the first empty meal from the time of day on, today', async () => {
    const { S } = await import('../src/app');
    const { nextMealSlot } = await views();
    const { today } = await import('../src/util');
    const t = today();
    expect(nextMealSlot(t, 20)).toBe('d');
    expect(nextMealSlot(t, 8)).toBe('b');
    S.days[t] = { e: [entry('d', 500, 30)] };
    expect(nextMealSlot(t, 20)).toBeNull();
    expect(nextMealSlot(t, 12)).toBe('l');
  });
  it('is the first empty meal on any other day, and only one meal row has the solid button', async () => {
    const { S } = await import('../src/app');
    const { nextMealSlot, mealRow } = await views();
    S.days['2026-11-26'] = { e: [entry('b', 300, 10)] };
    expect(nextMealSlot('2026-11-26')).toBe('l');
    const solid = ['b', 'l', 's', 'd'].map((s, i) => mealRow('2026-11-26', s as Entry['slot'], i)).filter((h) => h.includes('class="btn sm" data-act="logslot"'));
    expect(solid).toHaveLength(1);
    expect(solid[0]).toContain('Log lunch');
  });
  it('keeps Start workout an outline button while a meal is the main action, and solid once every meal is logged', async () => {
    const { S } = await import('../src/app');
    const { trainCard } = await views();
    const { today } = await import('../src/util');
    const { planDayFor } = await import('../src/logic');
    const t = today();
    S.prefs.gymDays = [planDayFor(t)];
    expect(trainCard(t)).toMatch(/class="ghost" data-act="start"/);
    S.days[t] = { e: (['b', 'l', 's', 'd'] as const).map((sl) => entry(sl, 400, 20)) };
    expect(trainCard(t)).toMatch(/class="btn" data-act="start"/);
  });
});

describe('Today copy', () => {
  const D = '2026-11-26';
  it('has no "Not logged yet" beside Log breakfast, and calls a plan meal "Suggested"', async () => {
    const { S } = await import('../src/app');
    const { mealRow } = await views();
    S.prefs.plan = true;
    const html = mealRow(D, 'b', 0);
    expect(html).toContain('Log breakfast');
    expect(html).not.toContain('Not logged yet');
    expect(html).not.toContain('Nothing logged');
    expect(html).toContain('>Suggested</small>');
    expect(html).not.toContain('From your meal plan');
  });
  it('puts the drawing, total and protein in the meal header, and each food is still an entry button', async () => {
    const { S } = await import('../src/app');
    const { mealRow } = await views();
    S.days[D] = { e: [entry('b', 300, 10), entry('b', 100, 5)] };
    const html = mealRow(D, 'b', 0);
    const head = html.slice(html.indexOf('<div class="mhd">'), html.indexOf('data-act="entry"'));
    expect(head).toContain('class="mmk"');
    expect(head).toContain('400<span class="sbu"> kcal</span>');
    expect(head).toContain('15 g protein');
    expect(html.match(/<button class="mfood" data-act="entry" data-k="[^"]+">/g)).toHaveLength(2);
  });
  it('has one More button per meal and no Move or Save as meal under it', async () => {
    const { S } = await import('../src/app');
    const { mealRow } = await views();
    S.days[D] = { e: [entry('b', 300, 10), entry('b', 100, 5)] };
    const html = mealRow(D, 'b', 0);
    expect(html).toContain('data-act="mealmore" data-k="b" aria-label="More for breakfast: move, copy or save as a meal"');
    expect(html).toContain('data-act="logslot" data-k="b"');
    expect(html).not.toContain('data-act="mealmove"');
    expect(html).not.toContain('data-act="mealsave"');
    expect(mealRow(D, 'l', 1)).not.toContain('mealmore');
  });
  it('opens a More sheet titled with the meal, with Move or copy and Save as meal rows', async () => {
    const { S } = await import('../src/app');
    const { pickMealMore, mealMoreSheet } = await views();
    S.days[D] = { e: [entry('l', 300, 10), entry('l', 100, 5)] };
    pickMealMore(D, 'l');
    const sh = mealMoreSheet();
    expect(sh.title).toBe('Lunch');
    expect(sh.body).toContain('data-act="mealmove" data-k="l"');
    expect(sh.body).toContain('data-act="mealsave" data-k="l"');
    expect(sh.body).toContain('Move or copy');
    expect(sh.body).toContain('Save as meal');
  });
  it('shows the calorie card without "Today\'s budget" and says "eaten" once', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.days[D] = { e: [entry('b', 1430, 60)] };
    const html = heroHtml(D, true);
    expect(html).not.toContain("Today's budget");
    expect(html).toMatch(/kcal target<\/small>/);
    expect(html).not.toContain('Eaten ');
    expect(html).not.toContain('for today');
    expect(html.match(/eaten/g)).toHaveLength(1);
  });
  it('puts what was eaten in the ring, not a percentage, and the macros in the same card', async () => {
    const { S } = await import('../src/app');
    const { heroHtml, nutritionCard } = await views();
    S.days[D] = { e: [entry('b', 1430, 60)] };
    const hero = heroHtml(D, true);
    expect(hero).toContain('<b class="num">1,430</b><small>eaten</small>');
    expect(hero).not.toMatch(/\d%<\/b>/);
    // the protein strip is gone
    expect(hero).not.toContain('hpro');
    expect(hero).not.toContain('hpt');
    // protein, carbs and fat sit in the calorie card and open the Macros sheet
    expect(hero).toContain('data-act="nutri" data-k="m"');
    for (const w of ['Protein', 'Carbs', 'Fat']) expect(hero).toContain(`<em>${w}`);
    // the Food log link moved into the card, so it is the only one
    expect(hero).toContain('data-act="foodlog"');
    expect(hero).toContain('Food log');
    // the second card is the nutrients in one line: what to watch, then fibre
    const card = nutritionCard(D);
    expect(card).not.toContain('data-k="m"');
    expect(card).not.toContain('nmac');
    expect(card).toContain('data-act="nutri" data-k="n"');
    expect(card).toMatch(/<b>(Too much [a-z ]+|(?:Close to|At) the limit: [a-z ]+|Nothing too high)<\/b>/);
    expect(card).toMatch(/Fibre \d+ of \d+&nbsp;g/);
  });
  it('says "at the limit" where the day has all that a limit allows: "close to" stood there at 25 of 25 g', async () => {
    const { S } = await import('../src/app');
    const { nutritionCard } = await views();
    const { NKEYS, microTargets } = await import('../src/nutrients');
    const max = Math.round(microTargets(S.profile!, S.targets).find((m) => m.key === 'satfat')!.v);
    const says = (g: number) => {
      const e = entry('l', 500, 20);
      e.v[NKEYS.indexOf('satfat')] = g;
      S.days[D] = { e: [e] };
      return /<b>([^<]+)<\/b>/.exec(nutritionCard(D))![1];
    };
    expect(says(max * 0.93)).toBe('Close to the limit: saturated fat');
    expect(says(max)).toBe('At the limit: saturated fat');
    expect(says(max + 2)).toBe('Too much saturated fat');
  });
  it('marks protein reached with a tick beside its label, not a black note', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.days[D] = { e: [entry('b', 600, S.targets.protein + 5)] };
    const hit = heroHtml(D, true);
    expect(hit).toMatch(/<em>Protein<svg class="ptick"/);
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
  it('puts the workout right after the meals and before weight, steps and water, on today only', async () => {
    const { vToday, showDay } = await views();
    const { today, addDays } = await import('../src/util');
    const html = vToday();
    const meals = html.indexOf('class="card mlist"');
    const train = html.search(/<h2>(Gym day|Rest day)/);
    const habits = html.indexOf('<section class="card led"');
    expect(meals).toBeGreaterThan(-1);
    expect(train).toBeGreaterThan(meals);
    expect(habits).toBeGreaterThan(train);
    try {
      showDay(addDays(today(), -2));
      expect(vToday()).not.toMatch(/<h2>(Gym day|Rest day)/);
    } finally {
      showDay(null);
    }
  });
  it('says what the plan meals would add in one sentence', async () => {
    // It was "+48 g protein, reaches 140 g": short, and nobody talks like that.
    const { S } = await import('../src/app');
    const { nudgeHtml } = await views();
    S.prefs.plan = true;
    S.days[D] = { e: [entry('b', 600, 40)], hide: { s: 1 } };
    const html = nudgeHtml(D, 0);
    expect(html).toMatch(/Lunch and dinner from your plan add \d+&nbsp;g of protein/);
    expect(html).toMatch(/of protein(, which reaches your \d+&nbsp;g)?<\/span>/);
  });
  it('dates the weigh-in, and lets the three rows speak for themselves', async () => {
    const { S } = await import('../src/app');
    const { habitTiles } = await views();
    let html = habitTiles(D, D);
    expect(html).toContain('Start weight, 10&nbsp;kg to goal');
    S.weights = { [D]: 95.9, '2026-11-25': 96.4 };
    html = habitTiles(D, D);
    expect(html).toMatch(/Today, [\d.]+&nbsp;kg to goal/);
    html = habitTiles('2026-11-27', '2026-11-27');
    expect(html).toMatch(/Yesterday, [\d.]+&nbsp;kg to goal/);
    const src = readFileSync('src/views/today.ts', 'utf8');
    // A heading that lists what the three tiles under it are called says everything twice.
    expect(src).not.toContain("'Weight, steps and water'");
    expect(src).not.toContain('Body and habits');
  });
  it('draws the marker of the gauge only on a day within its target that has food', async () => {
    const { S } = await import('../src/app');
    const { heroHtml } = await views();
    S.targets.kcal = 2000;
    S.days[D] = { e: [entry('b', 500, 10)] };
    expect(heroHtml(D, true)).toMatch(/<g class="pip" data-tw="rp" style="transform:rotate\([\d.]+deg\)">/);
    S.days[D] = { e: [] };
    expect(heroHtml(D, true)).not.toContain('class="pip"');
    S.days[D] = { e: [entry('b', 2600, 10)] };
    expect(heroHtml(D, true)).not.toContain('class="pip"');
  });
  it('puts the line, the goal and the ring in the row, and nothing on a new phone', async () => {
    const { S } = await import('../src/app');
    const { habitTiles } = await views();
    expect(habitTiles(D, D)).not.toContain('class="wsp"');
    S.weights = { '2026-11-23': 79.2, '2026-11-24': 78.8, [D]: 78.4 };
    S.profile!.goalKg = 78;
    const h = habitTiles(D, D);
    expect(h).toMatch(/<span class="wsp"><svg [^>]*>.*<path class="wsa"[^>]*\/><path class="wsl"[^>]*\/><\/svg><i style="left:100%;top:[\d.]+%"><\/i><\/span>/s);
    expect(h).toContain('class="wsg"');
  });
  // Three cards of the same shape stood under each other, each with a round + that did what its number did too.
  it('has weight, steps and water in one card, a row each that opens as a whole', async () => {
    const { habitTiles } = await views();
    const html = habitTiles(D, D);
    expect(html.match(/<section class="card led"/g)).toHaveLength(1);
    const rows = html.split('<div class="lrow">').slice(1);
    expect(rows).toHaveLength(3);
    const want: [string, string][] = [['Weight', 'wopen'], ['Steps', 'stopen'], ['Water', 'h2oopen']];
    rows.forEach((r, i) => {
      const [name, a] = want[i];
      expect(html.split(`data-act="${a}"`)).toHaveLength(2); // one way in, not two beside each other
      const b = /<button class="lgo" data-act="(\w+)">(.*?)<\/button>/s.exec(r)!;
      expect(b[1]).toBe(a);
      expect(b[2]).toContain(`<span class="lnm">${name}</span>`);
      expect(b[2]).toContain('class="lnv num"');
      expect(b[2]).toContain('class="tctx');
      expect(b[2]).toMatch(/<svg class="go"/);
    });
    expect(html).not.toContain('tplus');
    expect(rows[0]).toContain(' kg</small>');
    expect(rows[1]).toContain('class="prog"');
    expect(rows[2]).toContain('class="prog wt"'); // in the colour of water
    expect(rows[2]).toMatch(/data-act="h2osub".*data-act="h2oadd" data-k="250".*data-act="h2oadd" data-k="500"/s);
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.lrow+.lrow{border-top:1px solid var(--line)}');
    expect(css).toMatch(/\.lnv\{[^}]*font-size:calc\(var\(--fs-head\)/); // quieter than the calories, the one leading number here
    expect(css).toMatch(/\.bigtext \.lart\{[^}]*flex-basis:100%/);
  });
  it('flashes the whole meal row when a single food lands in it', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).not.toContain('.mbody');
    expect(css).toMatch(/li\.just\{?,|li\.just,|,li\.just[,{]/);
  });
  it('says the 6 of 7 note in one line', () => {
    const src = readFileSync('src/views/today.ts', 'utf8');
    expect(src).toContain('You logged ${k} of the last 7 days. Missing a day doesn’t reset it.');
    expect(src).not.toContain('no streak to lose');
  });
  it('keeps the tap tip on the Food log only', () => {
    expect(readFileSync('src/views/foodlog.ts', 'utf8')).toContain('Tap a food to change it');
    expect(readFileSync('src/views/mealmove.ts', 'utf8')).not.toContain('To change one food only');
    expect(readFileSync('src/views/today.ts', 'utf8')).not.toContain('tap a food to change it');
  });
});

describe('Progress, check-in, weight, steps and water copy', () => {
  const ck = (advice: any) => ({ from: '2026-11-23', to: '2026-11-29', logged: 5, avgKcal: 2000, proteinDays: 4, workouts: 2, planned: 3, wNow: 84.7, wChange: -1.1, advice });
  it('words the check-in tiles, weight line and advice briefly', async () => {
    const { S } = await import('../src/app');
    const { checkinCard } = await import('../src/views/checkin');
    S.targets.kcal = 2240;
    const h = checkinCard(ck({ k: 'raise', to: 2390 }));
    expect(h).toContain('<span class="sbu"> kcal</span><small class="sbl">a day (target 2,240)</small>');
    expect(h).toContain('<span class="sbu"> of 7</span>');
    expect(h).not.toContain('/7');
    // Found on 22 December 2026: the tick stood in front, so it read "✓ a day (target 2,100)".
    S.targets.kcal = 2100;
    const ticked = [...checkinCard(ck({ k: 'log' })).matchAll(/<small class="sbl">([\s\S]*?)<\/small>/g)].map((m) => m[1].replace(/<svg[\s\S]*?<\/svg>/g, '✓').replace(/<[^>]+>/g, ''));
    expect(ticked).toEqual(['days logged ✓', 'a day (target 2,100) ✓', 'days with enough protein', 'workouts']);
    S.targets.kcal = 2240;
    expect(h).toContain('days with enough protein');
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
    expect(h).toContain('since start (88&nbsp;kg)');
    expect(h).toContain('to goal (78&nbsp;kg)');
    expect(h).toContain('a week. At this pace you reach 78&nbsp;kg around');
    for (const old of ['7-day avg kg', 'kg since 88', 'kg per week', 'Projected goal date', 'judge progress by']) expect(h).not.toContain(old);
    S.weights = { '2026-11-24': 88 };
    expect(weightCard()).toContain('so your pace shows after about 2 weeks.');
  });
  it('keeps the chart key short and the weigh-in sheet free of the repeated note', async () => {
    const { dayLine } = await import('../src/views/progress');
    expect(dayLine([])).toBe('Drag across the chart to see a day.');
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
      return await import('../src/views/progress');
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
  it('draws an end dot on every line, with one session or many', async () => {
    const { liftRow } = await lift();
    expect(liftRow('Squat', [{ date: '2026-10-26', v: 100 }, { date: '2026-11-30', v: 106.3 }])).toContain('class="lend"');
    expect(liftRow('Squat', [{ date: '2026-10-26', v: 100 }])).toContain('class="lend"');
  });
});

describe('Lift history sheet', () => {
  async function lift() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return await import('../src/views/progress');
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
    const { liftHistory } = await lift();
    const h = liftHistory('bench');
    expect(h.map((x) => x.id)).toEqual(['c', 'b', 'a']);
    expect(h[1].best).toEqual({ kg: 62.5, r: 8 });
    expect(h[1].e1).toBeCloseTo(62.5 * (1 + 8 / 30), 5);
    expect(h.map((x) => x.pb)).toEqual([false, true, false]);
  });
  it('shows the sheet with dates, sets, estimates and Best, and an empty state when there is no history', async () => {
    await seed([sess('a', '2026-11-01', [[60, 8]]), sess('b', '2026-11-10', [[62.5, 8]])]);
    const m = await lift();
    const { act } = await import('../src/app');
    expect(act).toBeTypeOf('function');
    const sheet = m.liftSheet('bench');
    expect(sheet.title).toBe('Barbell bench press');
    expect(sheet.sub).toBe('Heaviest you could lift once');
    expect(sheet.body).toContain('62.5&nbsp;kg&nbsp;×&nbsp;8');
    expect(sheet.body).toContain('79&nbsp;kg');
    // beside the day, so the weights under each other stay in line
    expect(sheet.body).toContain('<span class="lhd">Tue 10\u00a0Nov <small class="best">Best</small></span>');
    expect(sheet.body).toContain('data-act="pastw" data-k="b"');
    expect(sheet.body.match(/class="best"/g)).toHaveLength(1);
    await seed([]);
    expect(m.liftSheet('bench').body).toContain('Finish a workout');
  });
  it('shows 20 at a time with Show older', async () => {
    await seed(Array.from({ length: 25 }, (_, i) => sess('s' + i, `2026-10-${String(i + 1).padStart(2, '0')}`, [[60, 8]])));
    const m = await lift();
    const body = m.liftSheet('bench').body;
    expect(body.match(/data-act="pastw"/g)).toHaveLength(20);
    expect(body).toContain('Show older (5 more)');
  });
});

import { EX } from '../src/data/workouts';

describe('Choosing the lifts on the Strength card', () => {
  async function pick() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return await import('../src/views/progress');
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
    const html = m.vProgress();
    expect(html).toContain('Lat pulldown');
    expect(html.indexOf('Lat pulldown')).toBeLessThan(html.indexOf(EX.squat.n));
    expect(html).not.toContain('Barbell bench press');
    expect(html).toContain('data-act="liftpick"');
  });
  it('opens the history of a chosen lift that is not built in', async () => {
    await seed(data());
    const m = await pick();
    const sheet = m.liftSheet('u:Lat pulldown');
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
    expect(m.vProgress()).not.toContain('<img');
  });
});

describe('A quiet morning', () => {
  beforeEach(async () => (await views()).foldAll());
  const count = (h: string, re: RegExp) => (h.match(re) ?? []).length;
  it('shows one open meal and three folded rows with Log buttons on an empty day', async () => {
    const { S } = await import('../src/app');
    const { vToday, slotNow } = await views();
    S.prefs.plan = true;
    const html = vToday();
    expect(count(html, /class="mfold"/g)).toBe(3);
    expect(count(html, /data-act="mealopen"/g)).toBe(3);
    expect(count(html, /class="btn sm" data-act="logslot"/g)).toBe(1);
    expect(html).toContain(`class="btn sm" data-act="logslot" data-k="${slotNow()}"`);
    expect(count(html, /class="ghost sm" data-act="logslot"/g)).toBe(3);
    // Swap and Hide wait inside the folded meals
    expect(count(html, /data-act="plswap"/g)).toBe(1);
  });
  it('opens a folded meal when its row is tapped, and keeps it open', async () => {
    const { S } = await import('../src/app');
    const { vToday, slotNow, unfoldMeal } = await views();
    S.prefs.plan = true;
    const other = (['b', 'l', 's', 'd'] as const).find((s) => s !== slotNow())!;
    unfoldMeal(other);
    const html = vToday();
    expect(count(html, /class="mfold"/g)).toBe(2);
    expect(count(html, /data-act="plswap"/g)).toBe(2);
  });
  it('shows the three macro bars, empty, and no rings yet', async () => {
    const { vToday } = await views();
    const html = vToday();
    expect(html.match(/class="track"/g)).toHaveLength(3);
    expect(html).not.toContain('trings');
  });
  it('draws the plate with a first message only when nothing is logged on any day', async () => {
    const { S } = await import('../src/app');
    const { vToday } = await views();
    const { today, addDays } = await import('../src/util');
    expect(vToday()).toContain('Nothing logged yet. Start with');
    S.days[addDays(today(), -3)] = { e: [entry('b', 300, 10)] };
    const html = vToday();
    expect(html).not.toContain('Nothing logged yet');
    expect(count(html, /class="mfold"/g)).toBe(3);
  });
  it('shows the day as it is now as soon as one food is logged', async () => {
    const { S } = await import('../src/app');
    const { vToday } = await views();
    const { today } = await import('../src/util');
    S.days[today()] = { e: [entry('b', 300, 10)] };
    const html = vToday();
    expect(html).not.toContain('mfold');
    expect(html).toContain('class="track"');
    expect(html).not.toContain('Nothing logged yet');
  });
  it('opens breakfast on an empty past day', async () => {
    const { S } = await import('../src/app');
    const { vToday, showDay } = await views();
    const { today, addDays } = await import('../src/util');
    S.days[addDays(today(), -2)] = { e: [] };
    showDay(addDays(today(), -2));
    try {
      const html = vToday();
      expect(html).toContain('class="btn sm" data-act="logslot" data-k="b"');
      expect(count(html, /class="mfold"/g)).toBe(3);
    } finally {
      showDay(null);
    }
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
  it('shows a compact card with the button when the advice is to lower the target', async () => {
    await seed(2100);
    const { vToday } = await views();
    const html = vToday();
    expect(html).toContain('class="card ckin ckmini"');
    expect(html).toContain('data-act="ckset" data-k="2050"');
    expect(html).toContain('data-act="ckseen"');
    expect(html).toContain('aria-label="Not now: hide this until next week"');
    expect(html).not.toContain('class="sbg');
    // after the meals, which are used many times a day; the check-in once a week
    expect(html.indexOf('ckmini')).toBeGreaterThan(html.indexOf('class="card mlist"'));
  });
  it('shows for raise and over, with no button on over', async () => {
    await seed(2100, 7, 1.6);
    const { vToday } = await views();
    expect(vToday()).toContain('data-act="ckset" data-k="2350"');
    await seed(2600, 7, 0);
    const html = vToday();
    expect(html).toContain('a day over your target');
    expect(html).not.toContain('data-act="ckset"');
  });
  it('shows for floor', async () => {
    const { S } = await seed(1400);
    S.targets = { ...S.targets, kcal: 1500 };
    const { vToday } = await views();
    expect(vToday()).toContain('lowest Cals and Reps suggests');
  });
  it('stays away when the advice is ok, log or wait', async () => {
    const { vToday } = await views();
    await seed(2100, 7, 0.5);
    expect(vToday()).not.toContain('ckmini');
    const { S } = await seed(2100, 2);
    S.days = {};
    await seed(2100, 2);
    expect(vToday()).not.toContain('ckmini');
    S.days = {};
    await seed(2100);
    S.prefs.adjusted = (await import('../src/util')).today();
    expect(vToday()).not.toContain('ckmini');
  });
  it('hides once dismissed for that week and returns for a later week', async () => {
    const { S } = await seed(2100);
    const { vToday } = await views();
    const { checkIn } = await import('../src/views/checkin');
    const to = checkIn()!.to;
    S.prefs.ckSeen = to;
    expect(vToday()).not.toContain('ckmini');
    S.prefs.ckSeen = '2020-01-01';
    expect(vToday()).toContain('ckmini');
  });
  it('stays away for 7 days after Not now, not until midnight', async () => {
    const { S, addDays } = await seed(2100);
    const { vToday } = await views();
    const { checkIn } = await import('../src/views/checkin');
    const to = checkIn()!.to;
    S.prefs.ckSeen = addDays(to, -1); // tapped yesterday
    expect(vToday()).not.toContain('ckmini');
    S.prefs.ckSeen = addDays(to, -6);
    expect(vToday()).not.toContain('ckmini');
    S.prefs.ckSeen = addDays(to, -7);
    expect(vToday()).toContain('ckmini');
    S.prefs.ckSeen = addDays(to, 3); // the phone's date was wrong when it was tapped
    expect(vToday()).toContain('ckmini');
  });
  it('shows when the log says very little was eaten', async () => {
    await seed(900, 7, 0.5);
    const { vToday } = await views();
    expect(vToday()).toContain('which is very little');
  });
  it('is not shown on a past day', async () => {
    await seed(2100);
    const { vToday, showDay } = await views();
    const { today, addDays } = await import('../src/util');
    try {
      showDay(addDays(today(), -2));
      expect(vToday()).not.toContain('ckmini');
    } finally {
      showDay(today());
    }
  });
});
