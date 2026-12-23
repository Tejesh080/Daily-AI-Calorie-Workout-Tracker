import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import type { AiItem } from '../src/ai';
import type { Food } from '../src/foods';
import { NKEYS, val, type NKey } from '../src/nutrients';
import { defaultState } from '../src/state';
import { MAX_GRAMS, sanitizeReply } from '../supabase/functions/ai-food/sanitize';

// The numbers of AI logging, found on 22 December 2026: a glass of water got the calories of a watermelon, a food with
// no weight became 1 g holding all of its calories, "Less" made 2 g of ghee 5 g, and the same breakfast on ten mornings
// was ten recent foods.
const page = standIn();
const app = await import('../src/app');
const { aiRow, carryOver, matchFood, rowFood, rowVec, setRowGrams, setRowValue } = await import('../src/ai');
const { setDB, stepAmount, gramStep } = await import('../src/foods');
const { dayEst, logFood } = await import('../src/logic');
const { quickList } = await import('../src/usage');
const view = await import('../src/views/ai');

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));
const D = '2026-12-21';
const item = (o: Partial<AiItem> = {}): AiItem => ({ name: 'Roti', search: 'roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high', ...o });
const clean = (o: object, note = '') => sanitizeReply({ items: [o], note })!;
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const amount = (i = 0) => view.aiSheet().body.match(new RegExp(`id="aic${i}">(.*?)</small>`))![1].replace(/&nbsp;/g, ' ');
const box = (nk: string) => view.aiSheet().body.match(new RegExp(`<input[^>]*data-nk="${nk}"[^>]*>`))![0];
const PASTA: AiItem = item({ name: 'Creamy penne', search: 'chicken pasta', portion: '1 pack', grams: 415, kcal: 649, protein: 41, carbs: 60, fat: 26, packaged: true, confidence: 'medium' });
const ENVY = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
const own = (o: Partial<Record<NKey, number>>, more: Partial<Food> = {}): Food => ({ id: 'u-1', name: 'Mums rajma chawal', src: 'u', v: NKEYS.map((k) => o[k] ?? null), portions: [['1 bowl', 300]], ...more });

beforeEach(() => {
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});

describe('a food with no calories', () => {
  it.each([
    ['Water', 'water', 250],
    ['Water', 'plain water', 250],
    ['Lemon water', 'lemon water', 250],
    ['Diet cola', 'diet cola', 330],
    ['Sugar-free energy drink', 'energy drink', 250],
  ])('%s ("%s") never takes the calories of another food', (name, search, grams) => {
    const r = aiRow(item({ name, search, portion: '1 glass', grams, kcal: 0, protein: 0, carbs: 0, fat: 0 }));
    expect(val(rowVec(r), 'kcal')).toBeLessThanOrEqual(15);
  });
  it('is found in the food tables when they have it', () => {
    expect(matchFood(item({ name: 'Water', search: 'water', grams: 250, kcal: 0, protein: 0, carbs: 0, fat: 0 }))!.name).toMatch(/^Water, /);
    expect(matchFood(item({ name: 'Diet cola', search: 'diet cola', grams: 330, kcal: 0, protein: 0, carbs: 0, fat: 0 }))!.name).toBe('Soft drink, cola, diet');
  });
});

describe('a weight the AI got wrong', () => {
  it('leaves a food without one out and says so, never as 1 g with all its calories', () => {
    for (const grams of [0, -5, null, undefined, 'some']) {
      const r = sanitizeReply({ items: [{ name: 'Masala chai', grams, kcal: 120, protein: 3 }, item()], note: '' })!;
      expect(r.items.map((i) => i.name), String(grams)).toEqual(['Roti']);
      expect(r.note).toBe('Left out: Masala chai. The AI could not work out how much it was. Tell it below.');
    }
  });
  it('leaves out a food with more calories than pure fat can hold', () => {
    const r = clean({ name: 'Ghee', grams: 5, kcal: 450, fat: 50 }, 'Oil is hard to see.');
    expect(r.items).toEqual([]);
    expect(r.note).toBe('Oil is hard to see. Left out: Ghee. The AI could not work out how much it was. Tell it below.');
    expect(clean({ name: 'Ghee', grams: 4, kcal: 45, fat: 5 }).items).toHaveLength(1); // a teaspoon, rounded
    // the app cleans the server's answer once more: the note is kept as it is
    expect(sanitizeReply(r)!.note).toBe(r.note);
  });
  it('reads 1,200 as twelve hundred, and 3,9 as three point nine', () => {
    expect(clean({ name: 'Khichdi', grams: '1,200', kcal: '1,384', protein: '3,9' }).items[0]).toMatchObject({ grams: 1200, kcal: 1384, protein: 3.9 });
    expect(clean({ name: 'Khichdi', grams: 'about 180 g', kcal: '230 kcal' }).items[0]).toMatchObject({ grams: 180, kcal: 230 });
  });
  it('is not cut without a word until the most the app takes', () => {
    expect(MAX_GRAMS).toBe(5000);
    expect(clean({ name: 'Watermelon', grams: 2250, kcal: 675 }).items[0].grams).toBe(2250);
  });
  it('is 100 g, said as a guess, for a label that was read without an amount', () => {
    const r = clean({ name: 'Tiramisu', from: 'label', per100: ENVY, confidence: 'high' }).items[0];
    expect(r).toMatchObject({ grams: 100, kcal: 268, confidence: 'medium', per100: ENVY });
    // calories given for the pack and grams for a serving: the column decides, so nothing is left out
    const row = aiRow(clean({ name: 'Tiramisu', from: 'label', grams: 30, kcal: 1340, per100: ENVY }).items[0]);
    expect(Math.round(val(rowVec(row), 'kcal'))).toBe(80);
  });
});

describe('the amount on the check screen', () => {
  it('never grows on Less, and small amounts change gram by gram', () => {
    const r = aiRow(item({ name: 'Ghee', search: 'ghee', portion: 'Half a teaspoon', grams: 2, kcal: 18, protein: 0, carbs: 0, fat: 2 }));
    view.showReview([r]);
    act('aiplus', '0');
    expect(r.g).toBe(3);
    act('aiminus', '0');
    act('aiminus', '0');
    expect(r.g).toBe(1);
    act('aiminus', '0');
    expect(r.g).toBe(1);
    setRowGrams(r, 0.5);
    act('aiminus', '0');
    expect(r.g).toBe(0.5);
    expect(stepAmount({ portions: [] }, 0.5, -1)).toBe(0.5);
    expect([gramStep(2), gramStep(9.5), gramStep(10), gramStep(30)]).toEqual([1, 1, 5, 5]);
  });
  it('is said once when the AI’s words are only the grams', () => {
    for (const [portion, want] of [['200 g', '200 g'], ['200g', '200 g'], ['about 200 grams', '200 g'], ['1 bowl (200 g)', '1 bowl, 200 g'], ['200 ml', '200 ml, 200 g'], ['200 g pack', '200 g pack, 200 g']]) {
      const r = aiRow(item({ name: 'Dal', portion, grams: 200, kcal: 230 }));
      view.showReview([r, aiRow(item())]);
      expect(amount(), portion).toBe(want);
      // and the food logged from it has no portion called "200 g" either
      expect(rowFood({ ...r, use: 'ai' }, 'ai-1').portions[0], portion).toEqual([want === '200 g' ? '1 serving' : want.split(', ')[0], 200]);
    }
  });
  it('reads "about" until someone said how much it was, also with numbers from a product page', () => {
    const web = (confidence: AiItem['confidence']) => aiRow(item({ name: 'Tiramisu', portion: '1 slice', grams: 120, from: 'web', url: 'https://cals.com.au/x', per100: ENVY, packaged: true, confidence }));
    view.showReview([web('medium'), aiRow(item())]);
    expect(amount()).toBe('1 slice, about 120 g');
    view.showReview([web('high'), aiRow(item())]);
    expect(amount()).toBe('1 slice, 120 g');
    view.showReview([web('medium')]);
    expect(amount()).toBe('1 slice'); // by itself its grams stand in the box right under it, once
  });
  it('over 5 kg is refused in words, and the number that counts comes back', () => {
    const r = aiRow(item());
    view.showReview([r]);
    app.openSheet('ai');
    const t = { dataset: { ai: 'g', i: '0' }, value: '8000' };
    page.fire('input', { target: t });
    page.fire('focusout', { target: t });
    expect(r.g).toBe(80);
    expect(page.message()).toContain('more than 5 kg');
  });
  it('and calories that cannot be right stop the meal from being added', () => {
    const r = aiRow(item());
    view.showReview([r, aiRow(item({ name: 'Dal' }))]);
    app.openSheet('ai');
    page.fire('input', { target: { dataset: { ai: 'nk', i: '0', nk: 'kcal' }, value: '24000' } });
    act('aisave');
    expect(app.S.days).toEqual({});
    expect(page.message()).toContain('more than 10,000 calories');
    expect(view.aiSheet().body).toContain('data-act="aiopen" data-k="0" aria-expanded="true"');
  });
});

describe('a number typed over the AI’s', () => {
  it('that weighs more than the food stops the meal from being added, and the food opens on its numbers', () => {
    view.showReview([aiRow(item()), aiRow(item({ name: 'Dal' }))]);
    app.openSheet('ai');
    page.fire('input', { target: { dataset: { ai: 'nk', i: '1', nk: 'protein' }, value: '1100' } });
    act('aisave');
    expect(app.S.days).toEqual({});
    expect(page.message()).toContain('Protein, carbs and fat weigh more than the food itself');
    expect(view.aiSheet().body).toContain('data-act="aiopen" data-k="1" aria-expanded="true"');
  });
});

describe('vitamins and minerals', () => {
  it('that will be saved as estimates stand in their boxes in grey, not as numbers somebody gave', () => {
    const r = aiRow(PASTA);
    view.showReview([r]);
    const saved = logFood(D, 'l', rowFood(r, 'ai-1'), r.g, r.name);
    expect(saved.est!.k).toContain('fibre');
    const fibre = Math.round(val(saved.v, 'fibre') * 10) / 10;
    expect(box('fibre')).toContain(`value="" placeholder="${fibre}"`);
    // and they follow the amount, as they will when it is saved
    setRowGrams(r, 830);
    expect(box('fibre')).toContain(`placeholder="${Math.round(val(saved.v, 'fibre') * 20) / 10}"`);
    // with nothing to go by there is nothing to show
    r.like = null;
    expect(box('fibre')).toContain('placeholder="–"');
  });
  it('are looked for only once they are needed: that search held the answer back for half a second on a slow phone', () => {
    const lender = (r: object) => Object.getOwnPropertyDescriptor(r, 'like')!.get;
    // The AI gave every number of a label, so the check screen shows them without a look at the database.
    const full = aiRow(item({ name: 'Zzqx bar', search: 'zzqx chicken bar', grams: 60, kcal: 240, satfat: 3, sugar: 9, fibre: 4, sodium: 120, packaged: true }));
    const looked = vi.fn(lender(full));
    Object.defineProperty(full, 'like', { get: looked });
    view.showReview([full]);
    expect(box('kcal')).toContain('value="240"');
    view.aiSheet();
    expect(looked).not.toHaveBeenCalled();
    act('aisave');
    expect(looked).toHaveBeenCalled();
    expect(Object.values(app.S.days)[0].e[0].est!.k).toContain('iron');
    // With one missing it stands in its box as the estimate it will be saved with, looked up once.
    const part = aiRow(item({ name: 'Zzqx bar', search: 'zzqx chicken bar', grams: 60, kcal: 240, satfat: 3, sugar: 9, sodium: 120, packaged: true }));
    view.showReview([part]);
    expect(box('fibre')).toMatch(/placeholder="[\d.]+"/);
    expect(part.like).toBe(part.like);
  });
  it('of the person’s own food stay marked when one other number is typed over', () => {
    const mine = own({ kcal: 150, protein: 6, carbs: 18, fat: 6, iron: 1.2, calcium: 20 }, { est: { from: 'Rajma curry', k: ['iron'] }, x: ['calcium', 'protein'] });
    const r = aiRow(item({ name: 'Mums rajma chawal', search: 'mums rajma chawal', portion: '1 bowl', grams: 300, kcal: 450, protein: 18, carbs: 54, fat: 18 }), [mine]);
    expect(r.use).toBe('food');
    setRowValue(r, 'protein', 20);
    const e = logFood(D, 'd', rowFood(r, 'ai-3'), r.g, r.name);
    expect(val(e.v, 'iron')).toBeCloseTo(3.6);
    expect(e.est!.k).toContain('iron');
    expect(e.x).toEqual(['calcium']); // the typed protein is known now
    expect(dayEst(D).has('iron')).toBe(true);
    expect(dayEst(D).has('protein')).toBe(false);
  });
  it('are estimated whether or not the person has a label food of the same name, which has none', () => {
    const chai = item({ name: 'Masala chai', search: 'masala chai', portion: '1 cup', grams: 180, kcal: 130, protein: 4, carbs: 16, fat: 5.5, confidence: 'medium' });
    const mine = own({ kcal: 58, protein: 1.8, carbs: 7, fat: 2.4 }, { name: 'Masala chai', portions: [] });
    const calcium = (extra: Food[]) => val(logFood(D, 's', rowFood({ ...aiRow(chai, extra), use: 'ai' }, 'ai-1'), 180).v, 'calcium');
    expect(calcium([mine])).toBeGreaterThan(20);
    expect(calcium([mine])).toBe(calcium([]));
  });
});

describe('logging the same AI food again', () => {
  const chilla = (o: Partial<AiItem> = {}) => aiRow(item({ name: 'Besan chilla', search: 'besan chilla', portion: '2 chillas', grams: 150, kcal: 390, protein: 17, carbs: 40, fat: 17, packaged: true, ...o }));
  it('keeps one recent food for it, with the newest numbers and how often it was eaten', () => {
    for (let i = 0; i < 10; i++) {
      view.showReview([chilla({ kcal: 390 + i, name: i % 2 ? 'besan Chilla ' : 'Besan chilla' })]);
      app.openSheet('ai');
      act('aisave');
    }
    expect(app.S.recent.map((f) => f.name.toLowerCase())).toEqual(['besan chilla']);
    expect(Math.round(val(app.S.recent[0].v, 'kcal'))).toBe(266);
    expect(app.S.used[String(app.S.recent[0].id)][0]).toBe(10);
    expect(quickList(app.S.recent, [], app.S.used).most).toHaveLength(1);
    // each day keeps the numbers it was logged with
    expect(Object.values(app.S.days)[0].e.map((e) => Math.round(val(e.v, 'kcal')))).toEqual([390, 391, 392, 393, 394, 395, 396, 397, 398, 399]);
  });
  it('never takes the place of a food of the person’s own with that name', () => {
    app.S.myFoods = [own({ kcal: 200 }, { id: 'u-9', name: 'Besan chilla' })];
    app.S.recent = [...app.S.myFoods];
    view.showReview([chilla()]);
    app.openSheet('ai');
    act('aisave');
    expect(app.S.recent.map((f) => String(f.id).slice(0, 2))).toEqual(['ai', 'u-']);
  });
});

describe('what a correction keeps (carryOver)', () => {
  const dal = (o: Partial<AiItem> = {}) => item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, ...o });
  const after = (was: ReturnType<typeof aiRow>[], now: AiItem[], fix: string) => carryOver(now.map((i) => aiRow(i)), was, fix);
  it('an amount set by hand gives way when the correction is about that food', () => {
    const was = [aiRow(dal())];
    setRowGrams(was[0], 250);
    expect(after(was, [dal({ grams: 120, kcal: 153 })], 'the dals were small')[0].g).toBe(120);
    // the AI left the amount as it was: the words were about something else in the dal
    expect(after(was, [dal({ kcal: 180 })], 'the dal had no ghee')[0].g).toBe(250);
  });
  it('and when the AI changes it a lot, as for "half of everything"', () => {
    const was = [aiRow(dal())];
    setRowGrams(was[0], 250);
    expect(after(was, [dal({ grams: 90, kcal: 115 })], 'I ate half of everything')[0].g).toBe(90);
  });
  it('a food taken off comes back only when the correction is about it', () => {
    const was = [aiRow(dal())];
    was[0].keep = false;
    expect(after(was, [dal()], 'It was 2 rotis')[0].keep).toBe(false);
    expect(after(was, [dal()], 'I did have the dal')[0].keep).toBe(true);
  });
  it('typed numbers stay, and follow the amount', () => {
    const was = [aiRow(dal())];
    setRowValue(was[0], 'protein', 20);
    const r = after(was, [dal({ grams: 185, kcal: 236 })], 'It was 2 rotis')[0];
    expect(val(rowVec(r), 'protein')).toBeCloseTo((20 / 180) * 185);
    expect(val(rowVec(after(was, [dal()], 'the dal was a thin one')[0]), 'protein')).toBeCloseTo(11, 0);
  });
  it('pairs foods by name first, so two with the same search words are not mixed up', () => {
    const rice = (name: string, grams: number) => item({ name, search: 'rice', portion: '1 cup', grams, kcal: grams * 1.3 });
    const was = [aiRow(rice('Jeera rice', 150)), aiRow(rice('Plain rice', 100))];
    setRowGrams(was[0], 300);
    const r = after(was, [rice('Plain rice', 100), rice('Jeera rice', 150)], 'more salt');
    expect(r.map((x) => [x.name, x.g])).toEqual([['Plain rice', 100], ['Jeera rice', 300]]);
  });
});
