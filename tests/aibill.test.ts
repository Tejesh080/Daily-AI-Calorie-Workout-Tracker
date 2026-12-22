import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { setDB } from '../src/foods';
import { aiRow, setRowGrams, type AiItem, type AiRow } from '../src/ai';
import { today } from '../src/util';

// The check screen after the AI reads a meal, read like a bill: the total in the calorie card's colours with what it
// leaves of the day, one line per item, and Add at the bottom of the sheet.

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

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets.kcal = 2000;
  setState(s);
});

describe('the check screen', () => {
  it('opens with the meal total in the calorie card, and says what it leaves of the day', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), []), aiRow(item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8 }), [])]);
    const { title, body } = v.aiSheet();
    expect(title).toBe('Check your meal');
    // a plain card: the black calorie card belongs to Today, and here it made the sheet heavy
    expect(body.trim().startsWith('<section class="card akbill" id="aisum"')).toBe(true);
    expect(body).toContain('<h3>This meal</h3>');
    expect(body).toContain('2 foods');
    expect(body).toMatch(/Leaves [\d,]+ calories for today/);
    // the day with this meal in it: what was eaten before, then this meal
    expect(body).toMatch(/<div class="akday" aria-hidden="true">(<i class="b" style="width:[\d.]+%"><\/i>)?<i class="m" style="width:[\d.]+%"><\/i><\/div>/);
    // protein, carbs and fat as one plain line, no bars
    expect(body).toMatch(/<p class="akmacl num"><b>\d+&nbsp;g<\/b>&nbsp;protein, <b>\d+&nbsp;g<\/b>&nbsp;carbs, <b>\d+&nbsp;g<\/b>&nbsp;fat<\/p>/);
    expect(body).not.toContain('class="track"');
    // two items: both folded to one line each, nothing to change on screen until one is opened
    expect(body.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(body).not.toContain('data-act="aiminus"');
  });

  it('says when the meal takes the day over its target', async () => {
    const v = await view();
    v.showReview([aiRow(item({ name: 'Thali', search: 'thali', portion: '1 thali', grams: 900, kcal: 2400, protein: 60, carbs: 300, fat: 100 }), [])]);
    const body = v.aiSheet().body;
    expect(body).toMatch(/<small class="num akafter over">Puts today [\d,]+ calories over target<\/small>/);
    expect(body).toContain('<div class="akday over" aria-hidden="true">');
    // the bar never runs past its end
    const parts = [...body.matchAll(/<i class="[bm]" style="width:([\d.]+)%">/g)].map((x) => +x[1]);
    expect(parts.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(100.05);
  });

  it('draws each item as one line of a bill, and opens one at a time to change it', async () => {
    const v = await view();
    const r = aiRow(item({ confidence: 'medium' }), []);
    v.showReview([r]);
    // one item opens by itself; an amount the AI guessed reads "about"
    const body = v.aiSheet().body;
    expect(body).toMatch(/<button class="akhd" data-act="aiopen" data-k="0" aria-expanded="true"><span class="akn"><b id="akb0">Roti<\/b><small class="num" id="aic0">2 rotis, about 80&nbsp;g<\/small><\/span><span class="akk num"><b id="aik0">\d+<\/b><small>kcal<\/small><i class="akch">/);
    for (const part of ['data-act="aiminus"', '>Remove<span class="sr"> Roti</span></button>', 'id="aim0"', '<summary>Change name or numbers</summary>'])
      expect(body, part).toContain(part);
    // the amount comes first in the open item; renaming waits with the numbers, since it is rarely needed
    expect(body.indexOf('data-act="aiminus"')).toBeLessThan(body.indexOf('<label class="akname">Name<textarea'));
    expect(body.indexOf('<summary>Change name or numbers</summary>')).toBeLessThan(body.indexOf('<label class="akname">Name<textarea'));
    // no wall of coloured chips: fibre, sugar and the rest wait under "Change name or numbers"
    expect(body).not.toContain('class="pcf');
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
    expect(v.aiSheet().body).toContain(`<p class="aksrc">From the pack’s label</p>`);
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
    expect(readFileSync('src/styles.css', 'utf8')).toContain('.akday .b+.m{border-left:2px solid var(--card)}');
  });
});
