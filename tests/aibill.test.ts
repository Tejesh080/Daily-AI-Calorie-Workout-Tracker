import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { setDB } from '../src/foods';
import { aiRow, setRowGrams, type AiItem, type AiRow } from '../src/ai';
import { NKEYS } from '../src/nutrients';
import { today } from '../src/util';

// The check screen after the AI reads a meal. One food: its name, amount and every number stand open, as in Edit food.
// Several: the meal's total and name, then one line per food that opens to the same boxes. Add stays at the bottom.
// The owner, 23 December 2026: "it should also show all the nutrition right away on that screen instead of tapping
// button". Until then the numbers waited behind "Change name or numbers".

setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8')));

const item = (o: Partial<AiItem>): AiItem => ({ name: 'Roti', search: 'roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high', ...o });

async function view() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return await import('../src/views/ai');
  } finally {
    vi.unstubAllGlobals();
  }
}

/** The parts of the day's bar in per cent: eaten before, this meal, over the target. */
const bar = (body: string) => Object.fromEntries([...body.matchAll(/<i class="([bmo])" style="width:([\d.]+)%">/g)].map((x) => [x[1], +x[2]]));

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets.kcal = 2000;
  setState(s);
});

describe('the check screen', () => {
  it('opens with the total of the meal and all of its nutrition, and says what it leaves of the day', async () => {
    const v = await view();
    v.showReview([aiRow(item({ satfat: 1, sugar: 1, fibre: 4, sodium: 300 }), []), aiRow(item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8 }), [])]);
    const { title, body } = v.aiSheet();
    expect(title).toBe('Check your meal');
    // a plain card: the black calorie card belongs to Today, and here it made the sheet heavy
    expect(body.trim().startsWith('<section class="card akbill" id="aisum"')).toBe(true);
    expect(body).toContain('<h3>This meal</h3>');
    expect(body).toContain('2 foods');
    expect(body).toMatch(/Leaves [\d,]+ calories for today/);
    // the day with this meal in it: what was eaten before, then this meal
    expect(body).toMatch(/<div class="akday" aria-hidden="true">(<i class="b" style="width:[\d.]+%"><\/i>)?<i class="m" style="width:[\d.]+%"><\/i><\/div>/);
    // protein, carbs and fat as one plain line, no bars, and the rest of a label in the line under it
    expect(body).toMatch(/<p class="akmacl num"><b>\d+&nbsp;g<\/b>&nbsp;protein, <b>\d+&nbsp;g<\/b>&nbsp;carbs, <b>\d+&nbsp;g<\/b>&nbsp;fat<br>/);
    expect(body).toMatch(/<br><b>[\d.]+&nbsp;g<\/b>&nbsp;fibre, <b>[\d.]+&nbsp;g<\/b>&nbsp;sugar, <b>[\d.]+&nbsp;g<\/b>&nbsp;saturated fat, <b>[\d,]+&nbsp;mg<\/b>&nbsp;sodium<\/p>/);
    expect(body).not.toContain('class="track"');
    // two foods: one line each with what it gives, and nothing to change on screen until one is opened
    expect(body.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(body.match(/<small class="num akmeta" id="aim\d"><b>\d+&nbsp;g<\/b>&nbsp;protein, /g)).toHaveLength(2);
    expect(body).not.toContain('data-act="aiminus"');
  });

  it('has the name of the whole meal in a box above its foods, as the AI gave it', async () => {
    const v = await view();
    const two = () => [aiRow(item({ name: 'Basmati rice', search: 'basmati rice', kcal: 387 }), []), aiRow(item({ name: 'Seekh kebab', search: 'seekh kebab', kcal: 360 }), [])];
    v.showReview(two(), { title: 'Mixed kebab with rice' });
    let body = v.aiSheet().body;
    expect(body).toMatch(/<label class="akname">Name of the meal<textarea class="ainame" id="aititle" data-ai="title"[^>]*>Mixed kebab with rice<\/textarea><\/label>/);
    expect(body.indexOf('id="aisum"')).toBeLessThan(body.indexOf('id="aititle"'));
    expect(body.indexOf('id="aititle"')).toBeLessThan(body.indexOf('<ul class="aklist"'));
    // no name from the AI: the box says what the meal will be called
    v.showReview(two());
    body = v.aiSheet().body;
    expect(body).toMatch(/id="aititle"[^>]* placeholder="Basmati rice and seekh kebab"[^>]*><\/textarea>/);
    // one food is called what it is called
    v.showReview([aiRow(item({}), [])], { title: 'Two rotis' });
    expect(v.aiSheet().body).not.toContain('aititle');
  });

  it('says when the meal takes the day over its target', async () => {
    const v = await view();
    v.showReview([aiRow(item({ name: 'Thali', search: 'thali', portion: '1 thali', grams: 900, kcal: 2400, protein: 60, carbs: 300, fat: 100 }), [])]);
    const body = v.aiSheet().body;
    expect(body).toMatch(/<small class="num akafter over">Puts today [\d,]+ calories over target<\/small>/);
    // the bar holds the whole day: 2,000 up to the target and the 400 over it in red
    expect(bar(body)).toEqual({ m: 83.3, o: 16.7 });
  });

  it('shows in the bar what was eaten before, how much of this meal still fits, and in red what is over', async () => {
    const v = await view();
    const { logFood } = await import('../src/logic');
    const eat = (kcal: number) => logFood(today(), 'b', { id: 'u-1', name: 'Poha', src: 'u', v: NKEYS.map((k) => (k === 'kcal' ? kcal : 0)), portions: [] }, 100);
    const show = (kcal: number) => (v.showReview([aiRow(item({ name: 'Zzz', search: 'zzz', grams: 400, kcal }), [])]), bar(v.aiSheet().body));
    eat(1500);
    expect(show(300)).toEqual({ b: 75, m: 15 });
    expect(show(500)).toEqual({ b: 75, m: 25 });
    expect(show(1000)).toEqual({ b: 60, m: 20, o: 20 });
    // the day was over before this meal: all of it is over
    eat(1000);
    expect(show(1000)).toEqual({ b: 71.4, o: 28.6 });
  });

  it('says "1 pizza" beside the box of a food by itself, and its grams only while they are a guess: the box has them', async () => {
    const v = await view();
    const line = (o: Partial<AiItem>) => (v.showReview([aiRow(item({ portion: '1 pizza', grams: 350, kcal: 800, ...o }), [])]), v.aiSheet().body.match(/id="aic0">(.*?)<\/small>/)![1]);
    expect(line({ confidence: 'medium' })).toBe('1 pizza, about 350&nbsp;g');
    expect(line({ confidence: 'high' })).toBe('1 pizza');
    expect(line({ confidence: 'low' })).toContain('1 pizza, about 350&nbsp;g. <span class="akflag">Not sure this is right</span>');
    expect(line({ confidence: 'high', portion: '350 g' })).toBe('');
    // in a list there is no box beside it
    v.showReview([aiRow(item({ portion: '1 pizza', grams: 350, kcal: 800, confidence: 'high' }), []), aiRow(item({}), [])]);
    expect(v.aiSheet().body).toContain('id="aic0">1 pizza, 350&nbsp;g</small>');
  });

  it('says once that a photo of the label gives the exact numbers: where the button for it is', async () => {
    const v = await view();
    const pack = () => aiRow(item({ name: 'Numero Uno Pizza', search: 'numero uno pizza', packaged: true, confidence: 'medium' }), []);
    const note = 'The crust is hard to judge. A photo of the label gives the exact numbers.';
    v.showReview([pack()], { note });
    expect(v.aiSheet().body).toContain('id="ainote">The crust is hard to judge.</p>');
    expect(v.aiSheet().body).toContain('Photo of the label');
    // in a list the button waits in its food, so the hint stays
    v.showReview([pack(), aiRow(item({}), [])], { note });
    expect(v.aiSheet().body).toContain('A photo of the label gives the exact numbers.</p>');
  });

  const BOXES = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'satfat', 'sodium'];
  it('shows one food open: its name, its amount and every number, with nothing to tap first', async () => {
    const v = await view();
    const r = aiRow(item({ name: 'Numero Uno Pizza', search: 'numero uno pizza', portion: '1 pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, satfat: 12, sugar: 8, fibre: 5, sodium: 1800, packaged: true, confidence: 'medium' }), []);
    v.showReview([r]);
    const body = v.aiSheet().body;
    // nothing folded, no list of one, nothing said twice above it
    for (const gone of ['<details', '<summary', 'Change name or numbers', 'aria-expanded', 'data-act="aiopen"', '<h3>This meal</h3>', '1 food', '>Remove<', 'akmacl']) expect(body, gone).not.toContain(gone);
    expect(body).toContain('<p class="hnum num"><span class="big">800</span><small> kcal</small></p>');
    // the order of Edit food: the name, the amount, the nutrition
    const at = (x: string) => {
      expect(body, x).toContain(x);
      return body.indexOf(x);
    };
    const order = [at('id="aisum"'), at('<label class="akname">Name<textarea'), at('data-ai="g"'), at('<h3 class="eh">Nutrition</h3>'), at('class="evals"'), at('id="aifix"')];
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect([...body.matchAll(/data-nk="(\w+)" type="number"[^>]*? value="([\d.]*)"/g)].map((m) => [m[1], m[2]])).toEqual([['kcal', '800'], ['protein', '36'], ['carbs', '96'], ['fat', '28'], ['fibre', '5'], ['sugar', '8'], ['satfat', '12'], ['sodium', '1800']]);
    // what the AI took the amount for stands beside the word Amount
    expect(body).toMatch(/<label for="aig0">Amount \(g\)<\/label><small class="num" id="aic0">1 pizza, about 350&nbsp;g<\/small>/);
    // once the person sets the amount it is theirs: it is in the box, and nothing more is said about it
    setRowGrams(r, 410);
    expect(v.aiSheet().body).toContain('id="aic0"></small>');
    expect(v.aiSheet().body).toMatch(/id="aig0"[^>]* value="410"/);
  });

  it('draws each of several foods as one line, and opens one at a time to the same boxes', async () => {
    const v = await view();
    const r = aiRow(item({ confidence: 'medium' }), []);
    v.showReview([r, aiRow(item({ name: 'Dal tadka', search: 'dal tadka' }), [])], { row: 0 });
    // an amount the AI guessed reads "about"
    const body = v.aiSheet().body;
    expect(body).toMatch(/<button class="akhd" data-act="aiopen" data-k="0" aria-expanded="true"><span class="akn"><b id="akb0">Roti<\/b><small class="num" id="aic0">2 rotis, about 80&nbsp;g<\/small><\/span><span class="akk num"><b id="aik0">\d+<\/b><small>kcal<\/small><i class="akch">/);
    for (const part of ['<label class="akname">Name<textarea', 'data-act="aiminus"', '>Remove<span class="sr"> Roti</span></button>']) expect(body, part).toContain(part);
    expect([...body.matchAll(/data-nk="(\w+)"/g)].map((m) => m[1])).toEqual(BOXES);
    // the open one has its numbers in the boxes, so the line that sums them up is only on the others
    expect(body).not.toContain('id="aim0"');
    expect(body).toContain('id="aim1"');
    for (const gone of ['<details', 'Change name or numbers', 'class="pcf']) expect(body, gone).not.toContain(gone);
    // once the person sets the amount it is theirs: no "about", and the AI's words for the portion go
    setRowGrams(r, 120);
    const after = v.aiSheet().body;
    expect(after.match(/id="aic0">([^<]*)</)![1]).not.toContain('roti');
    expect(after).toContain('id="aic0">120&nbsp;g</small>');
  });

  it('says plainly when the AI was not sure of the food, and says nothing when it was sure', async () => {
    const v = await view();
    v.showReview([aiRow(item({ confidence: 'low' }), []), aiRow(item({ name: 'Dal', search: 'dal', confidence: 'high' }), [])]);
    const body = v.aiSheet().body;
    expect(body).toContain('2 rotis, about 80&nbsp;g. <span class="akflag">Not sure this is right</span>');
    expect(body).toContain('id="aic1">2 rotis, 80&nbsp;g</small>');
    for (const old of ['Check the amount', 'Check this food']) expect(body).not.toContain(old);
  });

  it('only counts the AI logs left once few are left', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), [])], { left: 27 });
    expect(v.aiSheet().sub).toBeUndefined();
    v.showReview([aiRow(item({}), [])], { left: 3 });
    expect(v.aiSheet().sub).toBe('3 AI logs left today');
  });

  it('shows one number per item: no source to choose, no database names, no "this number or that"', async () => {
    const v = await view();
    const est: AiRow = aiRow(item({ name: 'Cheese burger with extra patty', search: 'cheeseburger', portion: '1 burger', grams: 320, kcal: 780, protein: 42, carbs: 48, fat: 46, confidence: 'medium' }), []);
    v.showReview([est]);
    const body = v.aiSheet().body;
    for (const gone of ['USDA', 'Indian recipe', 'Recipe estimate', 'IFCT', 'class="tag', 'Match to', 'Numbers from', 'Switch', 'data-act="aisrc"', "AI's estimate", 'AI estimate'])
      expect(body, gone).not.toContain(gone);
    // an exact source is said, since it tells the person they need not check
    v.showReview([aiRow(item({ from: 'label', confidence: 'high' }), [])]);
    expect(v.aiSheet().body).toContain(`<p class="aksrc" id="ais0">From the pack’s label</p>`);
  });

  it('keeps Add at the end, in the sticky footer, named by the meal it goes to', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), [])], { slot: 'd' });
    const body = v.aiSheet().body.trim();
    // the button says where it goes and how much it adds
    expect(body).toMatch(/<div class="akfoot"><button class="btn wide akadd" id="aiadd" data-act="aisave" ><span>Add to dinner<\/span><span class="num">[\d,]+&nbsp;kcal<\/span><\/button><\/div>$/);
    // "Not right?" is one field like a message, its send button inside, named for what it does
    expect(body).toContain('<label for="aifix">Not right? Tell the AI what to change</label><div class="akask"><input id="aifix"');
    expect(body).toMatch(/<button class="akgo" data-act="aiagain" aria-label="Ask again"><svg/);
    // one other way out, not three: the close button already starts again
    expect(body).toContain('>Search foods instead</button>');
    expect(body).not.toContain('Start again');
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.akfoot\{position:sticky;bottom:calc\(-20px - var\(--safe-b\)\)/);
  });

  it('puts the photo beside the total when the meal came from one', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), [])], { image: 'data:image/jpeg;base64,AAAA' });
    expect(v.aiSheet().body).toContain('<img class="akimg" src="data:image/jpeg;base64,AAAA" alt="Your meal photo">');
  });

  it('reads the day it goes to: another day says "that day"', async () => {
    const v = await view();
    const y = new Date(Date.now() - 86400000);
    const d = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    expect(d).not.toBe(today());
    v.showReview([aiRow(item({}), [])], { date: d });
    expect(v.aiSheet().body).toMatch(/Leaves [\d,]+ calories for that day/);
    expect(S.targets.kcal).toBe(2000);
  });
});

describe('the day bar on the check screen', () => {
  it('shows what was eaten before this meal, then the meal, with a hairline between', async () => {
    const { logFood } = await import('../src/logic');
    const { rowFood } = await import('../src/ai');
    const v = await view();
    const eaten = aiRow(item({ name: 'Poha', search: 'poha', portion: '1 plate', grams: 200, kcal: 300 }), []);
    logFood(today(), 'b', rowFood(eaten, 'test-poha'), 200, 'Poha');
    v.showReview([aiRow(item({}), [])]);
    const body = v.aiSheet().body;
    const [b, m] = [...body.matchAll(/<i class="([bm])" style="width:([\d.]+)%">/g)].map((x) => [x[1], +x[2]] as const);
    expect(b[0]).toBe('b');
    expect(m[0]).toBe('m');
    // the dim part is what was eaten before, as a share of the 2,000 kcal target
    const { dayTotals } = await import('../src/logic');
    const { val } = await import('../src/nutrients');
    const before = val(dayTotals(today()), 'kcal');
    expect(before).toBeGreaterThan(0);
    expect(b[1]).toBeCloseTo((before / 2000) * 100, 0);
    expect(readFileSync('src/styles.css', 'utf8')).toContain('.akday i+i{border-left:2px solid var(--card)}');
  });
});
