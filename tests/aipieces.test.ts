import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { LABEL_PROMPT, SYSTEM_PROMPT, buildMessages, labelReply, readLabel, readMeal, sanitizeReply, type AiBody } from '../supabase/functions/ai-food/sanitize';
import { defaultState } from '../src/state';

// The owner, 26 December 2026, with a box of four ice creams: "it's showing for the first time for the whole packet of four bars and
// then I specified that I only had one bar and it give me like I only ate 50 g around … I uploaded this nutrition chart then it
// said can't read the label properly". One bar weighs 75 g and has 276 calories; the box says so.
const page = standIn();
const app = await import('../src/app');
const ai = await import('../src/ai');
const view = await import('../src/views/ai');

const IMG = 'data:image/jpeg;base64,AAAA';
const PACK = { name: 'Monarc Utopia Almond', search: 'ice cream', portion: '4 bars', grams: 300, kcal: 1100, protein: 10, carbs: 86, fat: 79, satfat: 52, sugar: 76, fibre: null, sodium: 164, from: 'estimate', packaged: true, brand: 'Monarc', packs: 1, confidence: 'medium' };
const FOUR = { in: 4, name: 'bar', grams: 75 };
const PANEL = { found: true, name: '', brand: '', servings: 4, serving: { grams: 75, kcal: 276, protein: 2.5, carbs: 21.6, fat: 19.8, satfat: 13.1, sugar: 19.1, fibre: null, sodium: 41 }, per100: { kcal: 368, protein: 3.3, carbs: 29.1, fat: 26.4, satfat: 17.5, sugar: 25.5, fibre: null, sodium: 55 } };
const ASK = 'Nutrition label of Monarc Utopia Almond. I ate 50 g.';
const meal = (o: object = {}) => sanitizeReply({ items: [{ ...PACK, ...o }], note: '' })!.items[0];
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1');
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);

beforeEach(() => {
  app.setState({ ...defaultState(), profile: { sex: 'm', age: 30, heightCm: 178, startKg: 82, goalKg: 75, activity: 1.55, pace: 0.5, diet: 'veg' } });
  app.closeSheet();
  return () => ai.resetAiTransport();
});

describe('a pack of several', () => {
  it('is one piece eaten, in the words the model is given, and it says what the pack is made of', () => {
    expect(SYSTEM_PROMPT).toMatch(/the user ate ONE serving as printed on it, without one ONE piece, unless they say or clearly show more/);
    expect(SYSTEM_PROMPT).toContain('"pieces":{"in":4,"name":"bar","grams":75}');
    expect(SYSTEM_PROMPT).not.toContain('otherwise the whole pack. kcal, protein and the rest are for that amount. Otherwise from is "estimate" and there is no per100.\n- grams');
  });
  it('is kept only when it can be true', () => {
    expect(meal({ pieces: FOUR }).pieces).toEqual(FOUR);
    expect(meal({ pieces: { in: '4', name: 'Bar', grams: '75 g' } }).pieces).toEqual(FOUR);
    for (const bad of [null, 4, 'four', {}, { in: 1, name: 'tub', grams: 160 }, { in: 4, name: 'bar' }, { in: 4, name: 'bar', grams: 0 }]) expect(meal({ pieces: bad }).pieces, JSON.stringify(bad)).toBeNull();
    // the app cleans the server's answer once more
    expect(sanitizeReply({ items: [meal({ pieces: FOUR })], note: '' })!.items[0].pieces).toEqual(FOUR);
  });
  it('photographed without a word is one of them, however the model took it; with words, or part of a pack, the model is believed', async () => {
    const say = (o: object) => async () => JSON.stringify({ items: [{ ...PACK, pieces: FOUR, ...o }], note: '' });
    const one = (await readMeal('', IMG, say({})))!.items[0];
    expect(one).toMatchObject({ portion: '1 bar', grams: 75, kcal: 275, protein: 2.5, fibre: null, sodium: 41, packs: null });
    expect((await readMeal('all four of them', IMG, say({})))!.items[0].grams).toBe(300);
    expect((await readMeal('', IMG, say({ portion: '2 bars', grams: 150, kcal: 550 })))!.items[0].grams).toBe(150);
    expect((await readMeal('', IMG, say({ pieces: null })))!.items[0].grams).toBe(300);
  });
});

describe('"I only had one bar"', () => {
  it('goes with what the screen showed, so the AI can work it out', () => {
    const row = ai.aiRow(meal({ pieces: FOUR }));
    expect(ai.lastSaid([row])).toMatch(/^Monarc Utopia Almond: 4 bars, 300 g, \d+ calories, \d+ g protein, \d+ g carbs, \d+ g fat, .+ mg sodium \(the pack has 4, 75 g each\)$/);
    expect(ai.lastSaid([{ ...row, keep: false }, ai.aiRow(meal({ name: 'Chai', portion: '1 cup', grams: 150, kcal: 60, packaged: false }))])).toMatch(/^Chai: 1 cup, 150 g, 60 calories, /);
    const said = buildMessages('I only had one bar', undefined, 'Monarc Utopia Almond: 4 bars, 300 g')[1].content;
    expect(said).toMatch(/^Meal: I only had one bar\nYour answer before the user's last words, which correct it: Monarc Utopia Almond: 4 bars, 300 g\. /);
    expect(buildMessages('2 rotis')[1].content).toBe('Meal: 2 rotis');
  });
  it('is sent only with a correction, and never read as the person’s own numbers', async () => {
    const sent: object[] = [];
    ai.setAiTransport(async (x) => (sent.push(x), { items: [meal({ pieces: FOUR })], note: '', left: 9 }));
    view.openAi('describe', 'd', '2026-12-26');
    page.type('ait', 'monarc ice cream');
    tap('aiask');
    await vi.waitFor(() => expect(read(page.html())).toContain('Check your meal'));
    expect(sent[0]).toEqual({ text: 'monarc ice cream' });
    page.type('aifix', 'I only had one bar');
    tap('aiagain');
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual({ text: 'monarc ice cream. I only had one bar', last: expect.stringMatching(/^Monarc Utopia Almond: 4 bars, 300 g, 1\d\d\d calories, .+ \(the pack has 4, 75 g each\)$/) });
    const r = await readMeal('I only had one', undefined, async () => JSON.stringify({ items: [{ ...PACK, portion: '1 bar', grams: 75, kcal: 275 }], note: '' }), undefined, 'Monarc: 4 bars, 300 g, 1100 kcal');
    expect(r!.items[0]).toMatchObject({ grams: 75, kcal: 275, said: undefined });
  });
});

// Found by the test in the app: the AI answered "1 bar", and the four that had been tapped before were put back.
describe('a correction of an amount set by hand', () => {
  const bar = (o: object = {}) => meal({ name: 'Monarch Utopia Almond coated in chocolate', portion: '1 bar', grams: 107, kcal: 250, pieces: { in: 4, name: 'bar', grams: 107 }, ...o });
  const four = () => {
    const r = ai.aiRow(bar());
    ai.setPieces(r, 4);
    return r;
  };
  it('counts, though it is the amount the AI had first and the words do not name the food', () => {
    expect(ai.carryOver([ai.aiRow(bar())], [four()], 'I only had one bar')[0].g).toBe(107);
    const chai = ai.aiRow(meal({ name: 'Chai', portion: '1 cup', grams: 150, kcal: 60, pieces: null }));
    expect(ai.carryOver([ai.aiRow(bar()), ai.aiRow({ ...chai.it })], [four(), chai], 'only one bar')[0].g).toBe(107);
  });
  it('leaves the amount alone when it was about something else', () => {
    expect(ai.carryOver([ai.aiRow(bar())], [four()], 'it was dark chocolate')[0].g).toBe(428);
    expect(ai.carryOver([ai.aiRow(bar({ portion: '4 bars', grams: 428, kcal: 1000 }))], [four()], 'all of it, only dark')[0].g).toBe(428);
  });
});

describe('how many it was', () => {
  const show = (o: object = {}) => {
    view.showReview([ai.aiRow(meal({ portion: '1 bar', grams: 75, kcal: 275, pieces: FOUR, ...o }))], { slot: 'd' });
    app.openSheet('ai');
  };
  it('is one tap, without the AI: the calories follow, and it is logged like that', () => {
    show();
    expect(read(page.html())).toContain('How many bars? The pack has 4, about 75 g each 1 2 3 All 4');
    expect(page.html()).toContain('data-act="aipiece" data-k="0|1" aria-pressed="true"');
    tap('aipiece', '0|3');
    app.renderSheet();
    expect(page.html()).toContain('data-act="aipiece" data-k="0|3" aria-pressed="true"');
    expect(read(page.html())).toContain('3 bars');
    tap('aisave');
    const e = Object.values(app.S.days)[0].e[0];
    expect([e.g, Math.round(e.v[0]!)]).toEqual([225, 825]);
    // the next time it is offered by the bar
    expect(app.S.recent[0].portions).toEqual([['1 bar', 75]]);
  });
  it('shows a large pack by the first five and all of it, and nothing for a food that is no pack', () => {
    show({ pieces: { in: 12, name: 'biscuit', grams: 8 }, grams: 8, kcal: 40 });
    expect(read(page.html())).toContain('How many biscuits? The pack has 12, about 8 g each 1 2 3 4 5 All 12');
    show({ pieces: null });
    expect(page.html()).not.toContain('aipiece');
  });
  it('is no number while the amount is not whole pieces', () => {
    expect([ai.countOf(75, FOUR), ai.countOf(150, FOUR), ai.countOf(100, FOUR), ai.countOf(75, null)]).toEqual([1, 2, null, null]);
  });
});

describe('the panel on the box', () => {
  it('has instructions of its own, and gives one serving with the numbers as printed', async () => {
    const asked: AiBody[] = [];
    const r = await readLabel(ASK, IMG, async (b) => (asked.push(b), JSON.stringify(PANEL)));
    expect(asked).toHaveLength(1);
    expect(asked[0].messages[0].content).toBe(LABEL_PROMPT);
    expect(r!.items[0]).toMatchObject({ name: 'Monarc Utopia Almond', from: 'label', portion: '1 serving', grams: 75, kcal: 276, protein: 2.5, fat: 19.8, sodium: 41.3, per100: { kcal: 368, protein: 3.3, carbs: 29.1, fat: 26.4 }, pieces: { in: 4, name: 'serving', grams: 75 }, packaged: true });
  });
  it.each<[string, object, number]>([
    ['only the column per serving', { ...PANEL, per100: null }, 368],
    ['only the column per 100 g', { ...PANEL, serving: null }, 368],
    ['kilojoules copied as calories', { ...PANEL, per100: { ...PANEL.per100, kcal: 1540 }, serving: { ...PANEL.serving, kcal: 1160 } }, 368],
    ['only kilojoules, which the code works out and not the model', { ...PANEL, per100: { ...PANEL.per100, kcal: null, kj: 1540 }, serving: null }, 368],
    ['calories worked out wrong from kilojoules in one column', { ...PANEL, per100: { ...PANEL.per100, kcal: 340 } }, 368],
    ['every number of the column per 100 g one line too low, which then looks like kilojoules', { ...PANEL, serving: { ...PANEL.serving }, per100: { kcal: 368, protein: 3.3, carbs: 9, fat: 3.3, satfat: 26.4, sugar: 17.5, sodium: 25 } }, 368],
    ['a number misread in the column per 100 g', { ...PANEL, per100: { ...PANEL.per100, kcal: 168 } }, 368],
    ['a number misread in the column per serving', { ...PANEL, serving: { ...PANEL.serving, kcal: 27 } }, 368],
  ])('is read right with %s', (_what, raw, kcal) => {
    expect(labelReply(raw, ASK)!.items[0].per100!.kcal).toBeCloseTo(kcal, -1);
  });
  it('finds a single number misread in one column by the other', () => {
    const of = (per100: object, serving: object = {}) => labelReply({ ...PANEL, per100: { ...PANEL.per100, ...per100 }, serving: { ...PANEL.serving, ...serving } }, ASK)!.items[0].per100!;
    expect(of({ sodium: 5524 }, { sodium: 41 }).sodium).toBeCloseTo(54.7, 0); // 55.24 read without its point
    expect(of({ carbs: 17.5 }).carbs).toBeCloseTo(28.8, 0); // the line above it
    expect(of({}, { carbs: 13.1 }).carbs).toBe(29.1);
    // Twenty times apart is no lost point but the percentage of the day beside it, copied as the serving.
    expect(of({ sodium: 788 }, { sodium: 29.5 }).sodium).toBe(788);
    // Rounding is no mistake: 0.4 g of 10 g is not 3.9 per 100 g, and the exact one is the one that is printed per 100 g.
    expect(labelReply({ ...PANEL, serving: { grams: 10, kcal: 37, protein: 0.3, carbs: 2.9, fat: 2.6, satfat: 1.8, sugar: 2.6, sodium: 6 } }, ASK)!.items[0].per100).toMatchObject({ protein: 3.3, satfat: 17.5, sodium: 55 });
  });
  it('for one serving that does not say what it weighs, that serving is the amount on screen', () => {
    const r = labelReply({ found: true, name: '', servings: null, serving: { grams: null, kcal: 161, protein: 3, carbs: 29.7, fat: 3.3 }, per100: null }, 'Nutrition label of Drink powder. I ate 40 g.')!.items[0];
    expect(r).toMatchObject({ grams: 40, kcal: 161, protein: 3, portion: '1 serving', pieces: null, confidence: 'medium' });
    // The model put the person's amount there as the serving, and a column of nothing beside it.
    const said = { found: true, name: 'Bournvita', servings: null, serving: { grams: 20, kcal: 161.3, protein: 3, carbs: 29.7, fat: 3.3 }, per100: { kcal: null, protein: null } };
    expect(labelReply(said, 'Nutrition label of Bournvita. I ate 20 g.')!.items[0]).toMatchObject({ kcal: 161.3, carbs: 29.7, pieces: null });
    // 20 g cannot hold 36 g of protein, carbs and fat: the serving weighs at least that much.
    for (const text of ['Nutrition label of Bournvita. I ate 20 g.', '']) {
      const it = labelReply({ found: true, name: '', servings: null, serving: { kcal: 161.3, protein: 3, carbs: 29.7, fat: 3.3 }, per100: null }, text)!.items[0];
      expect([it.kcal, it.carbs, it.portion]).toEqual([161.3, 29.7, '1 serving']);
      expect(it.grams).toBeGreaterThan(36);
      expect(it.grams).toBeLessThan(45);
    }
  });
  it('is read a second time when its sums do not come out, and the reading whose sums do counts', async () => {
    // Real: two lines of a small picture changed places, 12.5 g of fat with 1.8 g of sugar.
    const off = { found: true, name: 'Maggi', servings: 1, serving: { grams: 70 }, per100: { kcal: 384, protein: 8.2, carbs: 59.6, fat: 1.8, satfat: 1.3, sugar: 13, sodium: 1028 } },
      right = { ...off, per100: { ...off.per100, fat: 12.5, satfat: 8.2, sugar: 1.8 } };
    const say = (...a: object[]) => {
      let n = 0;
      return async () => JSON.stringify(a[Math.min(n++, a.length - 1)]);
    };
    expect((await readLabel(ASK, IMG, say(off, right)))!.items[0].per100!.fat).toBe(12.5);
    expect((await readLabel(ASK, IMG, say(right, off)))!.items[0].per100!.fat).toBe(12.5);
    expect((await readLabel(ASK, IMG, say(off, { found: false })))!.items[0].per100!.fat).toBe(1.8);
  });
  it('is not called what the app says about it', () => {
    expect(labelReply({ ...PANEL, name: 'The label of this product' }, '')!.items[0].name).toBe('Packaged food');
  });
  it('is tried once more, with a little thinking, before it says that there is none', async () => {
    const asked: AiBody[] = [];
    const say = (...a: object[]) => async (b: AiBody) => (asked.push(b), JSON.stringify(a[Math.min(asked.length, a.length) - 1]));
    expect((await readLabel(ASK, IMG, say({ found: false }, PANEL)))!.items).toHaveLength(1);
    expect(asked.map((b) => b.reasoning_effort)).toEqual(['none', 'low']);
    asked.length = 0;
    expect(await readLabel(ASK, IMG, say({ found: false }))).toEqual({ items: [], title: '', note: '' });
    expect(asked).toHaveLength(2);
    expect(await readLabel(ASK, IMG, async () => 'sorry')).toBeNull();
  });
});

describe('a whole pack nobody said they ate', () => {
  const carton = (grams: number, kcal: number, portion = '1 carton') => ({ items: [{ name: 'Amul Taaza milk', portion, grams, kcal, protein: 3, carbs: 5, fat: 3, packaged: true, brand: 'Amul', packs: 1, confidence: 'medium' }], note: '' });
  it('is asked about once more: a litre of milk and a block of butter were logged as eaten', async () => {
    const asked: AiBody[] = [];
    const r = await readMeal('', IMG, async (b) => (asked.push(b), JSON.stringify(asked.length === 1 ? carton(1000, 590) : carton(200, 118, '1 glass'))));
    expect(asked).toHaveLength(2);
    expect(asked[1].messages.at(-1)!.content).toMatch(/^1000 g of Amul Taaza milk is the whole pack/);
    expect(r!.items[0]).toMatchObject({ grams: 200, portion: '1 glass' });
  });
  it('is believed when the person said so, when it is one person’s pack, and when the AI stays with it', async () => {
    let n = 0;
    const say = (...a: object[]) => (n = 0, async () => JSON.stringify(a[Math.min(n++, a.length - 1)]));
    expect((await readMeal('drank it all', IMG, say(carton(1000, 590))))!.items[0].grams).toBe(1000);
    expect(n).toBe(1);
    expect((await readMeal('', IMG, say(carton(415, 649))))!.items[0].grams).toBe(415);
    expect(n).toBe(1);
    expect((await readMeal('', IMG, say(carton(1000, 590))))!.items[0].grams).toBe(1000);
    expect(n).toBe(2);
  });
});

describe('numbers said to be from a label', () => {
  const words = { items: [{ name: 'Parle-G biscuits', portion: '1 serving', grams: 46, kcal: 214, from: 'label', packaged: true, brand: 'Parle', per100: { kcal: 465, protein: 6.5, carbs: 73.5, fat: 17 } }], note: '' };
  it('are an estimate where there was no photo, so the label can still be photographed', async () => {
    const it = (await readMeal('1 serving of Parle-G biscuits', undefined, async () => JSON.stringify(words)))!.items[0];
    expect([it.from, it.per100, it.kcal]).toEqual(['estimate', null, 214]);
    expect(ai.wantsLabel(it)).toBe(true);
  });
  it('are believed when the person typed them off one', async () => {
    expect((await readMeal('46 g biscuits, 465 kcal per 100 g', undefined, async () => JSON.stringify(words)))!.items[0].from).toBe('label');
  });
});

// The round of 131 real meals of 25 December 2026: five of 28 clear labels, sent as the photo of a meal, were "no food".
describe('a photo of only the label, sent as a meal', () => {
  const NONE = { items: [], note: "I couldn't see any food in that." };
  it('is read as a label before the app says that there is no food', async () => {
    const asked: AiBody[] = [];
    const r = await readMeal('', IMG, async (b) => (asked.push(b), JSON.stringify(asked.length === 1 ? NONE : { ...PANEL, name: '' })));
    expect(asked.map((b) => b.messages[0].content)).toEqual([SYSTEM_PROMPT, LABEL_PROMPT]);
    expect(r).toMatchObject({ items: [{ name: 'Packaged food', from: 'label', grams: 75, kcal: 276 }], note: '' });
  });
  it('with words says that one serving was taken, because nobody has read them', async () => {
    let n = 0;
    expect((await readMeal('half the pack', IMG, async () => JSON.stringify(n++ ? PANEL : NONE)))!.note).toBe('This is one serving from the label. Check the amount.');
  });
  it('is copied once more with the instructions for labels, which read what those for a meal got wrong', async () => {
    // Real ones: the ketchup's 553.4 mg of sodium as 5524, and butter's 49 g of saturated fat as 40, three times out of three.
    const read = { items: [{ name: 'Monarc Utopia Almond', portion: '1 bar', grams: 75, kcal: 276, from: 'label', packaged: true, per100: { ...PANEL.per100, sodium: 5524 }, confidence: 'high' }], note: 'Check it.' };
    const say = (...a: unknown[]) => {
      let n = 0;
      return async () => JSON.stringify(a[Math.min(n++, a.length - 1)]);
    };
    const it = (await readMeal('', IMG, say(read, PANEL)))!;
    expect(it).toMatchObject({ note: 'Check it.', items: [{ name: 'Monarc Utopia Almond', portion: '1 bar', grams: 75, kcal: 276, sodium: 41.3, per100: { sodium: 55 } }] });
    // The amount is the one of the meal: half the pack stays half the pack.
    expect((await readMeal('half the pack', IMG, say({ ...read, items: [{ ...read.items[0], portion: 'half the pack', grams: 150, kcal: 552 }] }, PANEL)))!.items[0]).toMatchObject({ grams: 150, kcal: 552, portion: 'half the pack' });
    // One biscuit of a pack nobody said a word about: the serving that is printed counts.
    expect((await readMeal('', IMG, say({ ...read, items: [{ ...read.items[0], portion: '1 bite', grams: 15, kcal: 55, pieces: { in: 20, name: 'bite', grams: 15 } }] }, PANEL)))!.items[0]).toMatchObject({ grams: 75, portion: '1 serving', pieces: { in: 4 } });
    // A second look that finds nothing, or numbers that cannot be true, changes nothing.
    expect((await readMeal('', IMG, say(read, { found: false })))!.items[0].per100!.sodium).toBe(5524);
    expect((await readMeal('', IMG, say(read, { ...PANEL, serving: null, per100: { ...PANEL.per100, kcal: 120 } })))!.items[0].kcal).toBe(276);
    // Real: 1810 kJ, first read as 433 with every other number a line too low, and so taken for kilojoules: 18 calories.
    const low = { ...read, items: [{ ...read.items[0], portion: '2 biscuits', grams: 17.8, kcal: 77, per100: { kcal: 433, protein: 1, carbs: 12.8, fat: 6.2 } }] },
      biscuits = { found: true, name: '', servings: 14, serving: { grams: 17.8, kcal: null, kj: 322, protein: 0.8, carbs: 13, fat: 2.3 }, per100: { kcal: null, kj: 1810, protein: 4.6, carbs: 73, fat: 12.8 } };
    expect((await readMeal('', IMG, say(low, biscuits)))!.items[0]).toMatchObject({ grams: 17.8, kcal: 77, carbs: 13 });
  });
  it('is read when the AI named it and could not say how much, before the person is asked', async () => {
    const lost = { items: [{ name: 'Packaged biscuits', grams: null, kcal: 77 }], note: '' };
    let n = 0;
    const r = await readMeal('', IMG, async () => JSON.stringify(n++ < 2 ? lost : PANEL));
    expect([n, r!.items[0].grams, r!.lost, r!.note]).toEqual([3, 75, undefined, '']);
    n = 0;
    expect((await readMeal('', IMG, async () => JSON.stringify(n++ < 2 ? lost : { found: false })))!.lost).toEqual(['Packaged biscuits']);
  });
  it('is looked at once, not twice: a photo of a cat stays no food', async () => {
    let n = 0;
    const r = await readMeal('', IMG, async () => JSON.stringify(n++ ? { found: false } : NONE));
    expect([n, r!.items, r!.note]).toEqual([2, [], NONE.note]);
    n = 0;
    await readMeal('I went for a run', undefined, async () => (n++, JSON.stringify(NONE)));
    expect(n).toBe(1);
  });
});

describe('a panel in kilojoules read as calories, in the photo of a meal', () => {
  it('is put right instead of thrown away: "the AI saw Weet-Bix, but not how much it was"', () => {
    const r = sanitizeReply({ items: [{ name: 'Weet-Bix', portion: '2 biscuits', grams: 30, kcal: 497, protein: 3.8, carbs: 20, fat: 1, from: 'label', per100: { kcal: 1490, protein: 12.8, carbs: 67.5, fat: 3.3 } }], note: '' })!;
    expect(r.items[0]).toMatchObject({ grams: 30, from: 'label', per100: { carbs: 67.5 } });
    expect(r.items[0].kcal).toBeCloseTo(106.8, 0);
    expect(r.lost).toBeUndefined();
  });
});

describe('the amount once the label is read', () => {
  const label = () => labelReply(PANEL, ASK)!;
  const after = async (row: ReturnType<typeof ai.aiRow>, exact = false) => {
    ai.setAiTransport(async () => label());
    const out = await ai.labelFor(row, IMG, [], () => row, () => exact);
    return typeof out === 'string' ? out : { g: out.row.g, pieces: out.row.it.pieces };
  };
  it('is one bar as the label weighs it, where the AI had guessed 50 g', async () => {
    expect(await after(ai.aiRow(meal({ portion: '1 bar', grams: 50, kcal: 180, pieces: { in: 4, name: 'bar', grams: 50 } })))).toEqual({ g: 75, pieces: FOUR });
    expect(await after(ai.aiRow(meal({ portion: '1 bar', grams: 50, kcal: 180, pieces: null })))).toMatchObject({ g: 75 });
  });
  it('keeps the number of bars, and half of one', async () => {
    const two = ai.aiRow(meal({ portion: '1 bar', grams: 50, kcal: 180, pieces: { in: 4, name: 'bar', grams: 50 } }));
    ai.setPieces(two, 2);
    expect(await after(two)).toMatchObject({ g: 150 });
    expect(await after(ai.aiRow(meal({ portion: 'half a bar', grams: 38, kcal: 140 })))).toMatchObject({ g: 38 });
  });
  it('is one of the label’s servings where the AI had said one serving, whatever it took that to weigh', async () => {
    expect(await after(ai.aiRow(meal({ portion: '1 serving, about 28 g', grams: 28, kcal: 150 })))).toMatchObject({ g: 75 });
    expect(await after(ai.aiRow(meal({ portion: '2 servings', grams: 400, kcal: 900 })))).toMatchObject({ g: 150 });
    // Six biscuits of 5.5 g are not six of the label's servings of 12 biscuits: they are nearest to one.
    expect(await after(ai.aiRow(meal({ portion: '12 biscuits', grams: 66, kcal: 300, pieces: { in: 48, name: 'biscuit', grams: 5.5 } })))).toEqual({ g: 75, pieces: { in: 4, name: 'serving', grams: 75 } });
    // A pack is what it is: its weight does not go by the serving.
    expect(await after(ai.aiRow(meal({ portion: '1 pack, about 190 g', grams: 190, kcal: 700 })))).toMatchObject({ g: 190 });
  });
  it('never moves grams the person typed or said', async () => {
    const typed = ai.aiRow(meal({ portion: '1 bar', grams: 50, kcal: 180 }));
    ai.setRowGrams(typed, 60);
    expect(await after(typed)).toMatchObject({ g: 60 });
    expect(await after(ai.aiRow(meal({ portion: '', grams: 60, kcal: 220 })), true)).toMatchObject({ g: 60 });
  });
  it('sends the photo as a label, and says what else to do when it cannot be read', async () => {
    const sent: object[] = [];
    ai.setAiTransport(async (x) => (sent.push(x), { items: [], note: '' }));
    expect(await ai.labelFor(ai.aiRow(meal()), IMG)).toBe('Couldn’t read a nutrition label in that photo. Try a closer, sharper one, or type its numbers in the boxes.');
    expect(sent[0]).toMatchObject({ label: true, image: IMG });
  });
});
