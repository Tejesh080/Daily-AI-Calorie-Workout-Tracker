import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, type Entry, type Slot } from '../src/state';
import { addDays, today } from '../src/util';
import { mealIdeas, nextMealBudget, SLOT_SHARE } from '../src/views/todaybits';

// The next meal card on Today (product plan, 21 December 2026): what the next meal has to work with, and meals the
// person really ate in that slot before that fit it. No AI: it only reads their own log.
const NV = (kcal: number, protein: number) => [kcal, protein, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
let n = 0;
const food = (date: string, slot: Slot, name: string, kcal: number, protein: number) => {
  const e: Entry = { id: `e${n++}`, slot, name, fid: null, g: null, v: NV(kcal, protein), t: new Date(`${date}T12:00:00`).getTime() };
  (S.days[date] ??= { e: [] }).e.push(e);
};

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('the next meal budget', () => {
  it('gives dinner everything left when it is the only meal still to eat', () => {
    const d = today();
    food(d, 'b', 'Oats', 400, 20);
    food(d, 'l', 'Dal rice', 700, 25);
    food(d, 's', 'Chai', 100, 3);
    const b = nextMealBudget(d, 'd');
    expect(b.kcal).toBe(Math.round((S.targets.kcal - 1200) / 10) * 10);
    expect(b.protein).toBe(S.targets.protein - 48);
  });
  it('gives lunch its usual share of what is left when snacks and dinner are still to come', () => {
    const d = today();
    food(d, 'b', 'Oats', 400, 20);
    const share = SLOT_SHARE.l / (SLOT_SHARE.l + SLOT_SHARE.s + SLOT_SHARE.d);
    expect(nextMealBudget(d, 'l').kcal).toBe(Math.round(((S.targets.kcal - 400) * share) / 10) * 10);
  });
  it('never goes below zero once the day is over target', () => {
    const d = today();
    food(d, 'b', 'Feast', 5000, 300);
    expect(nextMealBudget(d, 'd')).toEqual({ kcal: 0, protein: 0 });
  });
});

describe('meal ideas', () => {
  it('offers past dinners that fit, the most protein for their calories first, each meal once', () => {
    const d = today();
    food(addDays(d, -1), 'd', 'Paneer bhurji', 400, 30);
    food(addDays(d, -1), 'd', 'Roti', 200, 6);
    food(addDays(d, -2), 'd', 'Rajma rice', 650, 18);
    food(addDays(d, -3), 'd', 'Biryani', 1400, 35); // too big for the budget
    food(addDays(d, -4), 'd', 'Paneer bhurji', 400, 30);
    food(addDays(d, -4), 'd', 'Roti', 200, 6); // the same meal as yesterday: offered once
    food(addDays(d, -2), 'l', 'Lunch only', 300, 40); // another slot: never a dinner idea
    const ideas = mealIdeas(d, 'd', { kcal: 700, protein: 40 });
    expect(ideas.map((i) => i.names.join(' + '))).toEqual(['Paneer bhurji + Roti', 'Rajma rice']);
    expect(ideas[0]).toMatchObject({ date: addDays(d, -1), slot: 'd', kcal: 600, protein: 36 });
  });
  it('offers nothing from today itself, from long ago, or when nothing fits', () => {
    const d = today();
    food(d, 'd', 'Already eaten', 300, 20);
    food(addDays(d, -40), 'd', 'Long ago', 300, 20);
    expect(mealIdeas(d, 'd', { kcal: 700, protein: 40 })).toEqual([]);
    food(addDays(d, -1), 'd', 'Huge', 2000, 50);
    expect(mealIdeas(d, 'd', { kcal: 700, protein: 40 })).toEqual([]);
  });
});

describe('Today with the next meal card and one nutrients line', () => {
  async function views() {
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      return await import('../src/views/today');
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it('shows the next meal with its budget and a one-tap Log for each idea, only when there is one', async () => {
    const { nextMealCard } = await views();
    const d = today();
    expect(nextMealCard(d, 'd')).toBe('');
    // Yesterday's dinner is left out: the Dinner row offers it already, as "Same as yesterday".
    food(addDays(d, -1), 'd', 'Dal rice', 450, 15);
    expect(nextMealCard(d, 'd')).toBe('');
    food(addDays(d, -2), 'd', 'Paneer bhurji', 400, 30);
    const html = nextMealCard(d, 'd');
    expect(html).not.toContain('Dal rice');
    expect(html).toContain('<h2>Next: dinner</h2>');
    // it says where the meals come from: they are the person's own
    expect(html).toMatch(/About [\d,]+ calories and \d+&nbsp;g protein left for it\. You’ve had this before, and it fits your calories\.<\/p>/);
    expect(html).toContain('<small class="num">400&nbsp;kcal, 30&nbsp;g&nbsp;protein</small>');
    food(addDays(d, -3), 'd', 'Rajma', 420, 25);
    expect(nextMealCard(d, 'd')).toContain('left for it. You’ve had these before, and they fit your calories.</p>'); // not every limit of the day
    expect(html).toContain(`data-act="idea" data-k="${addDays(d, -2)}|d"`);
    expect(html).toContain('Paneer bhurji');
    // the button's spoken name holds its visible words
    expect(html).toMatch(/<button class="nmi"[^>]*>(?:(?!aria-label).)*Log<\/span><\/button>/);
  });
  it('says only the calories once the protein target is reached, never "0 g protein left"', async () => {
    const { nextMealCard } = await views();
    const d = today();
    food(addDays(d, -2), 'd', 'Paneer bhurji', 400, 30);
    food(d, 'l', 'Whey and curd', 900, S.targets.protein + 5);
    const html = nextMealCard(d, 'd');
    expect(html).toMatch(/>About [\d,]+ calories left for it\. /);
    expect(html).not.toContain('0&nbsp;g protein left');
  });
  it('sums the nutrients up in one line: what is too much, then fibre and vitamins', async () => {
    const { nutritionCard } = await views();
    const d = today();
    food(d, 'b', 'Ghee paratha', 600, 10);
    S.days[d].e[0].v[4] = 40; // far past the saturated fat limit
    const card = nutritionCard(d);
    expect(card).toContain('data-act="nutri" data-k="n"');
    // past a limit says "too much", with the full name, never "Sat fat"
    expect(card).toMatch(/<b>Too much saturated fat<\/b>/);
    expect(card).not.toContain('to watch');
    expect(card).toMatch(/Fibre \d+ of \d+&nbsp;g, \d+ of \d+ nutrients reached/);
    expect(card).not.toContain('class="nc ');
  });
});
