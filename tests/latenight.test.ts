import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import type { AiItem, AiRow } from '../src/ai';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';

// The owner, 26 December 2026: "It's like I might be a night person, so eating late at night at 1 AM is another day for a normal
// human. But it's evening bedtime snack for me. So there should be an option to change the time after logging the food, or
// after the AI result came."
const page = standIn();
const app = await import('../src/app');
const ai = await import('../src/ai');
const view = await import('../src/views/ai');
const food = await import('../src/views/food');
const today = await import('../src/views/today');
const { againFrom, applyDraft, clockOf, draftOf } = await import('../src/entryedit');
const { dayNow, logFood, night } = await import('../src/logic');
const { openEntry } = await import('../src/views/edit');

const FRI = '2026-12-25',
  SAT = '2026-12-26';
const FOOD = { id: 'u-1', name: 'Ice cream', src: 'u' as const, v: NKEYS.map((k) => (k === 'kcal' ? 200 : 5)), portions: [] };
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);
const change = (name: string, value: string) => page.fire('change', { target: { name, value, closest: () => null } });
const day = (d: string) => app.S.days[d]?.e ?? [];
const at = (time: string, d = SAT) => vi.setSystemTime(new Date(`${d}T${time}:00`));
const read = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ');
const row = () => ai.aiRow({ name: 'Kheer', search: 'kheer', portion: '1 bowl', grams: 200, kcal: 300, protein: 10, carbs: 40, fat: 8, from: 'estimate', packaged: false, confidence: 'high' } as AiItem, []);

/** The check screen with these foods, on the page. */
function check(rows: AiRow[], o: Parameters<typeof view.showReview>[1]) {
  view.showReview(rows, o);
  app.openSheet('ai');
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${SAT}T01:05:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  app.closeSheet();
  today.showDay(null);
  night.day = '';
  return () => vi.useRealTimers();
});

describe('one in the morning', () => {
  it('is snacks, not breakfast, until four', () => {
    expect(today.slotNow()).toBe('s');
    at('03:59');
    expect(today.slotNow()).toBe('s');
    at('04:00');
    expect(today.slotNow()).toBe('b');
  });
  it('can be counted as yesterday: the food goes there with the time it is, after the dinner of that evening', () => {
    logFood(FRI, 'd', FOOD, 100, 'Dinner');
    food.openLog('s', SAT);
    expect(read(page.html())).toContain('Count it as yesterday');
    tap('fnight');
    expect(read(page.html())).toContain('Counted as yesterday');
    app.S.recent = [FOOD];
    food.showFood(FOOD);
    tap('fadd');
    const [dinner, late] = day(FRI);
    expect([dinner.name, late.name, clockOf(late.t)]).toEqual(['Dinner', 'Ice cream', '01:05']);
    expect(late.t).toBeGreaterThan(dinner.t);
    expect(day(SAT)).toEqual([]);
    expect(dayNow()).toBe(FRI);
  });
  it('goes back to today with a second tap, also after the day was chosen again', () => {
    food.openLog('s', SAT);
    tap('fnight');
    tap('fnight');
    expect(dayNow()).toBe(SAT);
    tap('fnight');
    tap('fday', SAT);
    tap('fnight'); // still offered on today, and means yesterday again
    expect(read(page.html())).toContain('Counted as yesterday');
  });
  it('is not asked in the daytime, nor for a day that was chosen, and is over by five', () => {
    food.openLog('s', FRI);
    expect(read(page.html())).not.toContain('ount it as yesterday');
    night.day = FRI;
    at('05:00');
    food.openLog('b', SAT);
    expect(read(page.html())).not.toContain('as yesterday');
    expect(dayNow()).toBe(SAT);
  });
  it('keeps its place when the food is edited, and takes a time that is typed', () => {
    logFood(FRI, 'd', FOOD, 100, 'Dinner');
    night.day = FRI;
    at('02:00');
    const e = logFood(FRI, 's', FOOD, 100);
    const was = e.t;
    const d = draftOf(FRI, e);
    d.name = 'Kulfi';
    expect(applyDraft(d, SAT)).toBeNull();
    expect(day(FRI).at(-1)).toMatchObject({ name: 'Kulfi', t: was });
    d.time = '00:30';
    applyDraft(d, SAT);
    expect([day(FRI).at(-1)!.name, new Date(day(FRI).at(-1)!.t).getDate()]).toEqual(['Kulfi', 26]);
    d.time = '22:15';
    applyDraft(d, SAT);
    expect([clockOf(day(FRI).find((x) => x.name === 'Kulfi')!.t), new Date(e.t).getDate()]).toEqual(['22:15', 25]);
    expect(againFrom(draftOf(FRI, e), dayNow())!.t).toBe(Date.now());
  });
});

describe('the time of a meal the AI read', () => {
  it('stands on the check screen with the day and the meal, and is where the meal goes', () => {
    at('14:00');
    check([row()], { slot: 'l', date: SAT, title: '' });
    expect(page.html()).toMatch(/<input name="date" type="date" value="2026-12-26"/);
    expect(page.html()).toMatch(/<input name="time" type="time" value="14:00"/);
    change('time', '12:20');
    tap('aislot', 's');
    expect(page.html()).toMatch(/<input name="time" type="time" value="12:20"/);
    tap('aisave');
    expect(day(SAT).map((e) => [e.name, e.slot, clockOf(e.t)])).toEqual([['Kheer', 's', '12:20']]);
  });
  it('is now for today and the usual time of the meal for another day, until one is typed', () => {
    at('14:00');
    check([row()], { slot: 'd', date: SAT, title: '' });
    change('date', FRI);
    expect(read(page.html())).toMatch(/Add [\d,]+ calories ?to yesterday’s dinner/);
    expect(page.html()).not.toMatch(/name="time" type="time" value="14:00"/);
    change('date', '2027-01-05'); // a day to come is refused
    expect(read(page.html())).toMatch(/Add [\d,]+ calories ?to yesterday’s dinner/);
    tap('aisave');
    expect(day(FRI)).toHaveLength(1);
  });
  it('after midnight counts as yesterday with one tap there too', () => {
    logFood(FRI, 'd', FOOD, 100, 'Dinner');
    check([row()], { slot: 's', date: SAT, title: '' });
    tap('ainight');
    change('time', '00:40');
    tap('aisave');
    expect(day(FRI).map((e) => [e.name, clockOf(e.t)])).toEqual([['Dinner', expect.any(String)], ['Kheer', '00:40']]);
  });
  it('can be changed later, in Edit food', () => {
    at('14:00');
    const e = logFood(SAT, 'l', FOOD, 100);
    openEntry(e.id);
    expect(page.html()).toMatch(/type="time"[^>]*value="14:00"|value="14:00"[^>]*type="time"/);
  });
});

describe('what the AI saw and could not weigh', () => {
  it('is offered the barcode and a search with its name typed already', () => {
    at('14:00');
    check([], { slot: 'l', date: SAT, title: '', lost: ['Rokeby Protein Vanilla'], note: 'The AI saw it, but not how much it was.' });
    const h = read(page.html());
    for (const w of ['How much was it?', 'barcode', 'Search instead']) expect(h).toContain(w);
    expect(h).not.toContain('Try again'); // the same photo without the amount fails the same way
    tap('aisearch');
    expect(app.sheet).toBe('food');
    expect(page.html()).toContain('value="Rokeby Protein Vanilla"');
  });
});
