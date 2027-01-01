import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { setDB } from '../src/foods';
import { aiRow, setRowGrams, type AiItem, type AiRow } from '../src/ai';
import { atRest } from '../src/motion';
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

/** The tube of the day as it stands at rest, in per cent: how full it is with this meal, how much of that was eaten before, and over the target where that was. */
const bar = (sheet: () => { body: string }) => {
  const { html } = atRest(() => sheet().body),
    [, kind, full] = html.match(/<span class="tube" aria-hidden="true"><i class="(\w+)" style="width:([\d.]+)%">/)!,
    was = html.match(/<b style="width:calc\(\(100% - 2 \* var\(--in\)\) \* ([\d.]+)\)">/)?.[1],
    mark = html.match(/<u style="left:([\d.]+)%">/)?.[1];
  return { kind, full: +full, ...(was && { was: Math.round(+was * 1000) / 10 }), ...(mark && { target: +mark }) };
};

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
    // the foods lie on the thali, each one a way to its line; under it what they come to, then the lines themselves
    expect(body.trim().startsWith('<div class="thali" id="fthali" role="group" aria-label="Foods the AI found">')).toBe(true);
    expect(body.match(/<button class="laid" data-act="aishow" data-k="\d" aria-label="(?:Roti, 2 rotis|Dal tadka, 1 bowl)"/g)).toHaveLength(2);
    expect(body.indexOf('id="fthali"')).toBeLessThan(body.indexOf('id="aisum"'));
    expect(body.indexOf('id="aisum"')).toBeLessThan(body.indexOf('<ul class="aklist"'));
    expect(body).toMatch(/Leaves [\d,]+ calories for today/);
    // protein, carbs and fat as one plain line, no bars, and the rest of a label in a line under the foods
    expect(body).toMatch(/<p class="akmacl num"><b>\d+&nbsp;g<\/b>&nbsp;protein, <b>\d+&nbsp;g<\/b>&nbsp;carbs, <b>\d+&nbsp;g<\/b>&nbsp;fat<\/p>/);
    expect(body).toMatch(/id="aimore">Together <b>[\d.]+&nbsp;g<\/b>&nbsp;fibre, <b>[\d.]+&nbsp;g<\/b>&nbsp;sugar, <b>[\d.]+&nbsp;g<\/b>&nbsp;saturated fat, <b>[\d,]+&nbsp;mg<\/b>&nbsp;sodium<\/p>/);
    expect(body.match(/class="tube"/g)).toHaveLength(1);
    // two foods: one line each, written as on Today, and nothing to change on screen until one is opened
    expect(body.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(body.match(/<small class="num dots"><span id="aic\d">[^<]+<\/span><span><span class="sr">, <\/span><span id="aik\d">\d+<\/span>&nbsp;calories<\/span><\/small>/g)).toHaveLength(2);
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
    expect(v.aiSheet().body).toMatch(/<small class="num akafter over">Puts today [\d,]+ calories over target<\/small>/);
    // the tube holds the whole day then, in red, with a line where the target was
    expect(bar(v.aiSheet)).toEqual({ kind: 'over', full: 100, target: 83.3 });
  });

  it('shows in the tube what was eaten before, darker, then this meal, and past the target where that was', async () => {
    const v = await view();
    const { logFood } = await import('../src/logic');
    const eat = (kcal: number) => logFood(today(), 'b', { id: 'u-1', name: 'Poha', src: 'u', v: NKEYS.map((k) => (k === 'kcal' ? kcal : 0)), portions: [] }, 100);
    const show = (kcal: number) => (v.showReview([aiRow(item({ name: 'Zzz', search: 'zzz', grams: 400, kcal }), [])]), bar(v.aiSheet));
    expect(show(300)).toEqual({ kind: 'eat', full: 15 });
    eat(1500);
    expect(show(300)).toEqual({ kind: 'eat', full: 90, was: 75 });
    expect(show(500)).toEqual({ kind: 'eat', full: 100, was: 75 });
    expect(show(1000)).toEqual({ kind: 'over', full: 100, was: 60, target: 80 });
    // the day was over before this meal
    eat(1000);
    expect(show(1000)).toEqual({ kind: 'over', full: 100, was: 71.4, target: 57.1 });
  });

  it('says "1 pizza" beside the box of a food by itself, and its grams only while they are a guess: the box has them', async () => {
    const v = await view();
    const line = (o: Partial<AiItem>) => (v.showReview([aiRow(item({ portion: '1 pizza', grams: 350, kcal: 800, ...o }), [])]), v.aiSheet().body.match(/id="aic0">(.*?)<\/span> <span class="akflag" id="aiu0">(.*?)<\/span>/)!.slice(1).filter(Boolean).join('. '));
    expect(line({ confidence: 'medium' })).toBe('1 pizza, about 350&nbsp;g');
    expect(line({ confidence: 'high' })).toBe('1 pizza');
    expect(line({ confidence: 'low' })).toBe('1 pizza, about 350&nbsp;g. Not sure this is right');
    expect(line({ confidence: 'high', portion: '350 g' })).toBe('');
    // in a list there is no box beside it
    v.showReview([aiRow(item({ portion: '1 pizza', grams: 350, kcal: 800, confidence: 'high' }), []), aiRow(item({}), [])]);
    expect(v.aiSheet().body).toContain('id="aic0">1 pizza, 350&nbsp;g</span>');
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
    for (const gone of ['<details', '<summary', 'Change name or numbers', 'aria-expanded', 'data-act="aiopen"', '<h3>This meal</h3>', '1 food', '>Remove<', 'id="aimore"']) expect(body, gone).not.toContain(gone);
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
    expect(body).toMatch(/<label for="aig0">Amount \(g\)<\/label><small class="num"><span id="aic0">1 pizza, about 350&nbsp;g<\/span>/);
    // once the person sets the amount it is theirs: it is in the box, and nothing more is said about it
    setRowGrams(r, 410);
    expect(v.aiSheet().body).toContain('id="aic0"></span>');
    expect(v.aiSheet().body).toMatch(/id="aig0"[^>]* value="410"/);
  });

  it('draws each of several foods as one line, and opens one at a time to the same boxes', async () => {
    const v = await view();
    const r = aiRow(item({ confidence: 'medium' }), []);
    v.showReview([r, aiRow(item({ name: 'Dal tadka', search: 'dal tadka' }), [])], { row: 0 });
    // an amount the AI guessed reads "about"
    const body = v.aiSheet().body;
    expect(body).toMatch(/<button class="akhd" data-act="aiopen" data-k="0" aria-expanded="true"><span class="akn"><b id="akb0">Roti<\/b><small class="num dots"><span id="aic0">2 rotis, about 80&nbsp;g<\/span><span><span class="sr">, <\/span><span id="aik0">\d+<\/span>&nbsp;calories<\/span><\/small>/);
    for (const part of ['<label class="akname">Name<textarea', 'data-act="aiminus"', '>Remove<span class="sr"> Roti</span></button>']) expect(body, part).toContain(part);
    expect([...body.matchAll(/data-nk="(\w+)"/g)].map((m) => m[1])).toEqual(BOXES);
    for (const gone of ['<details', 'Change name or numbers', 'class="pcf']) expect(body, gone).not.toContain(gone);
    // once the person sets the amount it is theirs: no "about", and the AI's words for the portion go
    setRowGrams(r, 120);
    const after = v.aiSheet().body;
    expect(after.match(/id="aic0">([^<]*)</)![1]).not.toContain('roti');
    expect(after).toContain('id="aic0">120&nbsp;g</span>');
  });

  it('says plainly when the AI was not sure of the food, and says nothing when it was sure', async () => {
    const v = await view();
    v.showReview([aiRow(item({ confidence: 'low' }), []), aiRow(item({ name: 'Dal', search: 'dal', confidence: 'high' }), [])]);
    const body = v.aiSheet().body;
    expect(body).toContain('id="aic0">2 rotis, about 80&nbsp;g</span>');
    expect(body).toContain('<small class="akflag" id="aiu0">Not sure this is right</small>');
    expect(body).toContain('id="aic1">2 rotis, 80&nbsp;g</span>');
    expect(body).toContain('<small class="akflag" id="aiu1"></small>');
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

  it('keeps Add at the foot of the sheet, with how much it adds and the meal it goes to', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), [])], { slot: 'd' });
    const { body, foot, head } = v.aiSheet() as { body: string; foot: string; head?: string };
    expect(foot).toMatch(/^<div class="fput"><button class="btn wide" id="aiadd" data-act="aisave" ><span>Add <span class="num">[\d,]+<\/span> calories<small>to dinner<\/small><\/span><\/button><\/div>$/);
    // the four meals stand where they stand in the log sheet it came from
    expect(head).toContain('data-act="aislot" data-k="d" aria-pressed="true">Dinner</button>');
    // "Not right?" is one field like a message, its send button inside, named for what it does
    expect(body).toContain('<label for="aifix">Not right? Tell the AI what to change</label><div class="akask"><input id="aifix"');
    expect(body).toMatch(/<button class="akgo" data-act="aiagain" aria-label="Ask again"><svg/);
    // one other way out, not three: the close button already starts again
    expect(body).toContain('>Search foods instead</button>');
    expect(body).not.toContain('Start again');
  });

  it('has the photo where the thali would be when the meal came from one', async () => {
    const v = await view();
    v.showReview([aiRow(item({}), [])], { image: 'data:image/jpeg;base64,AAAA' });
    expect(v.aiSheet().body).toMatch(/^<img class="aipic" src="data:image\/jpeg;base64,AAAA" alt="Your meal photo">/);
    expect(v.aiSheet().body).not.toContain('id="fthali"');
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
