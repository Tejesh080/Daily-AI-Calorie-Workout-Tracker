import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { setDB } from '../src/foods';
import { aiRow, setRowGrams, type AiItem } from '../src/ai';
import { NKEYS } from '../src/nutrients';
import { today } from '../src/util';
import { element, spoken } from './spoken';
import { resetTweens, settle } from '../src/motion';

// The check screen after the AI reads a meal, as rebuilt on 24 December 2026. The owner, with three pictures of it: "a
// complete letdown", "the chart it showing is not understandable for me", "there is so much text on screen that it feels
// hard to read". Now the meal's own name is the title, its calories stand in a glass that fills up to the line of the
// day's target, and nothing is said that the numbers say already. What stays from the day before: every number is on
// the screen at once and can be changed there ("it should also show all the nutrition right away on that screen").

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

/** How high the liquid comes to stand once the sheet is on the screen, in per cent of the way up to the line of the target. */
function stands(body: string) {
  expect(body).toContain('class="plv" aria-hidden="true" data-tw="pour"');
  let to = body.match(/data-tw="pour" style="transform:translateY\((-?[\d.]+)%\)/)![1];
  settle({ querySelector: (q: string) => (q.includes('"pour"') ? { style: { setProperty: (_: string, v: string) => (to = v.match(/-?[\d.]+/)![0]) } } : null) } as never);
  return Math.round(100 - +to);
}
/** What stands in the glass, as it is read out. */
const top = (body: string) => spoken(element(body, 'aitop'));

beforeEach(() => {
  resetTweens();
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets.kcal = 2000;
  setState(s);
});

const BOXES = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'satfat', 'sodium'];

describe('the check screen', () => {
  const roti = (o: Partial<AiItem> = {}) => aiRow(item({ satfat: 1, sugar: 1, fibre: 4, sodium: 300, ...o }), []);
  const dal = (o: Partial<AiItem> = {}) => aiRow(item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, ...o }), []);

  it('is headed by the name of the meal, in a box that looks like a title and grows with it', async () => {
    const v = await view();
    v.showReview([roti(), dal()], { title: 'Dal with rotis' });
    const { title, head } = v.aiSheet();
    // for a screen reader the sheet still says what it is for
    expect(title).toBe('Check your meal');
    expect(head).toMatch(/<label class="akhead"><span class="sr">Name of the meal<\/span><span class="grow" data-v="Dal with rotis"><textarea id="aititle" data-ai="title"[^>]*>Dal with rotis<\/textarea><\/span><svg/);
    // no name from the AI: it is called after its foods, and can be changed from there
    v.showReview([aiRow(item({ name: 'Basmati rice', search: 'basmati rice', kcal: 387 }), []), aiRow(item({ name: 'Seekh kebab', search: 'seekh kebab', kcal: 360 }), [])]);
    expect(v.aiSheet().head).toMatch(/data-v="Basmati rice and seekh kebab"><textarea[^>]*>Basmati rice and seekh kebab<\/textarea>/);
    // one food is called what it is called, whatever the AI made of the whole
    v.showReview([roti()], { title: 'Two rotis' });
    expect(v.aiSheet().head).toMatch(/<span class="sr">Name<\/span><span class="grow" data-v="Roti"><textarea data-ai="name" data-i="0"[^>]*>Roti<\/textarea>/);
  });

  it('is headed by the one food that is kept when the others were taken off', async () => {
    const v = await view();
    const rows = [roti(), dal()];
    rows[0].keep = false;
    v.showReview(rows, { title: 'Dal with rotis' });
    expect(v.aiSheet().head).toBe('<p class="akhead one">Dal tadka</p>');
  });

  it('says the calories in a glass that fills up to the target of the day, and what that leaves', async () => {
    const v = await view();
    v.showReview([roti(), dal()]);
    const { body } = v.aiSheet();
    expect(body.trim().startsWith('<section class="pour" id="aisum"')).toBe(true);
    expect(top(body)).toMatch(/^470 kcal 1,530 left today$/);
    // the line the liquid rises to is named: without a word it was "not understandable"
    expect(spoken(element(body, 'aisum'))).toContain('Target 2,000');
    expect(stands(body)).toBe(24); // 470 of 2,000
  });

  it('stands as high as the whole day once this meal is in, not only this meal', async () => {
    const v = await view();
    const { logFood } = await import('../src/logic');
    const eat = (kcal: number) => logFood(today(), 'b', { id: 'u-1', name: 'Poha', src: 'u', v: NKEYS.map((k) => (k === 'kcal' ? kcal : 0)), portions: [] }, 100);
    const show = (kcal: number) => (v.showReview([aiRow(item({ name: 'Zzz', search: 'zzz', grams: 400, kcal }), [])]), v.aiSheet().body);
    eat(1500);
    expect(stands(show(300))).toBe(90);
    expect(top(show(300))).toBe('300 kcal 200 left today');
    // over the target it stands above the line, in red, and says by how much
    const over = show(1000);
    expect(over).toContain('<section class="pour over high"');
    expect(stands(over)).toBeGreaterThan(100);
    expect(top(over)).toBe('1,000 kcal 500 over today');
  });

  it('says nothing twice: no "This meal", no count of foods, no line that sums up a line', async () => {
    const v = await view();
    v.showReview([roti(), dal()], { note: 'Bread slice size and oil were estimated.' });
    const { body } = v.aiSheet();
    for (const gone of ['This meal<', '2 foods', 'Leaves ', 'akmeta', 'akmacl', 'class="akday"', 'Tester timing', 'were estimated', 'Search foods instead', 'Name of the meal']) expect(body, gone).not.toContain(gone);
  });

  it('gives several foods the numbers of the whole in one card: three large, four small', async () => {
    const v = await view();
    v.showReview([roti(), dal({ satfat: 2, sugar: 2, fibre: 6, sodium: 500 })]);
    const card = element(v.aiSheet().body, 'ainut');
    expect(spoken(card)).toBe('Protein 18 g Carbs 68 g Fat 14 g Fibre 10 g Sugar 3 g Saturated fat 3 g Sodium 800 mg');
    expect(card.match(/<div class="ak3">.*?<\/div>/s)![0].match(/style="--c:var\(--(\w+)\)"/g)).toEqual(['style="--c:var(--pro)"', 'style="--c:var(--carb)"', 'style="--c:var(--fat)"']);
  });

  it('draws each of several foods as one line, its name, how much and its calories, and opens one at a time', async () => {
    const v = await view();
    const r = roti({ confidence: 'medium' });
    v.showReview([r, dal()], { row: -1 });
    let body = v.aiSheet().body;
    expect(body.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(body).not.toContain('data-act="aiminus"');
    expect(body).toMatch(/<button class="akhd" data-act="aiopen" data-k="0" aria-expanded="false"><span class="akn"><b id="akb0">Roti<\/b><small id="aic0">2 rotis, about 80&nbsp;g<\/small><\/span><span class="akk"><b id="aik0">240<\/b><span class="sr"> calories<\/span><i class="akch">/);
    v.showReview([r, dal()], { row: 0 });
    body = v.aiSheet().body;
    for (const p of ['<label class="akname"><em>Name</em><span class="grow" data-v="Roti"><textarea data-ai="name" data-i="0"', 'data-act="aiminus"', '>Remove<span class="sr"> Roti</span></button>']) expect(body, p).toContain(p);
    expect([...body.matchAll(/data-nk="(\w+)"/g)].map((m) => m[1])).toEqual(BOXES);
    // once the person sets the amount it is theirs: no "about", and the AI's words for the portion go
    setRowGrams(r, 120);
    expect(v.aiSheet().body).toContain('id="aic0">120&nbsp;g</small>');
  });

  it('shows one food open: how much, then every number, with nothing to tap first', async () => {
    const v = await view();
    const r = aiRow(item({ name: 'Numero Uno Pizza', search: 'numero uno pizza', portion: '1 pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, satfat: 12, sugar: 8, fibre: 5, sodium: 1800, packaged: true, confidence: 'medium' }), []);
    v.showReview([r]);
    const body = v.aiSheet().body;
    for (const gone of ['<details', '<summary', 'aria-expanded', 'data-act="aiopen"', '>Remove<', 'id="ainut"', 'class="akname"']) expect(body, gone).not.toContain(gone);
    const at = (x: string) => {
      expect(body, x).toContain(x);
      return body.indexOf(x);
    };
    const order = [at('id="aisum"'), at('>How much</label>'), at('data-ai="g"'), at('>Nutrition</h3>'), at('class="evals"'), at('id="aifix"'), at('data-act="aislot"'), at('id="aiadd"')];
    expect(order).toEqual([...order].sort((x, y) => x - y));
    expect([...body.matchAll(/data-nk="(\w+)"[^>]*? value="([\d.]*)"/g)].map((m) => [m[1], m[2]])).toEqual([['kcal', '800'], ['protein', '36'], ['carbs', '96'], ['fat', '28'], ['fibre', '5'], ['sugar', '8'], ['satfat', '12'], ['sodium', '1800']]);
    // the unit stands behind the number; only milligrams stand in the label, or "1800 mg" has no room
    expect(spoken(element(body, 'air0'))).toContain('Calories 800 Protein 36 Carbs 96 Fat 28 Fibre 5 Sugar 8 Saturated fat 12 Sodium (mg) 1800');
    expect(body.match(/<\/?small aria-hidden="true">g<\/small>/g)).toHaveLength(7); // the amount and six of the eight
    // the AI's words for the amount stand beside "How much"; the grams are in the box right under them
    expect(body).toContain('<label for="aig0">How much</label><small id="aic0">1 pizza</small>');
    setRowGrams(r, 410);
    expect(v.aiSheet().body).toContain('id="aic0"></small>');
    expect(v.aiSheet().body).toMatch(/id="aig0"[^>]* value="410"/);
  });

  it('says plainly when the AI was not sure of the food, and says nothing when it was sure', async () => {
    const v = await view();
    v.showReview([roti({ confidence: 'low' }), dal({ confidence: 'high' })]);
    let body = v.aiSheet().body;
    expect(body).toContain('2 rotis, about 80&nbsp;g. <span class="akflag">Not sure this is right</span>');
    expect(body).toContain('id="aic1">1 bowl, 180&nbsp;g</small>');
    v.showReview([roti({ confidence: 'low' })]);
    body = v.aiSheet().body;
    expect(body).toContain('id="aic0">2 rotis. <span class="akflag">Not sure this is right</span></small>');
  });

  it('keeps the AI’s note to what a person has to know: a food it left out, or a label it could not read', async () => {
    const v = await view();
    const said = (note: string, rows = [roti(), dal()]) => (v.showReview(rows, { note }), spoken(element(v.aiSheet().body, 'ainote')));
    const left = 'Left out: Chai. The AI could not work out how much it was. Tell it below.';
    expect(said('Chocolate variety and bread slice size were estimated.')).toBe('');
    expect(said('The oil in the dal is hard to see.')).toBe('');
    expect(said(`Portions are typical restaurant sizes. ${left}`)).toBe(left);
    // the hint to photograph a label goes where the button for it is on the screen
    const pack = () => aiRow(item({ name: 'Numero Uno Pizza', search: 'numero uno pizza', packaged: true, confidence: 'medium' }), []);
    const hint = 'A photo of the label gives the exact numbers.';
    expect(said(hint, [pack()])).toBe('');
    expect(v.aiSheet().body).toContain('Exact numbers from the label');
    expect(said(hint, [pack(), roti()])).toBe(hint);
  });

  it('only counts the AI logs left once few are left', async () => {
    const v = await view();
    v.showReview([roti()], { left: 27 });
    expect(v.aiSheet().sub).toBeUndefined();
    v.showReview([roti()], { left: 3 });
    expect(v.aiSheet().sub).toBe('3 AI logs left today');
  });

  it('shows one number per item: no source to choose, no database names, and an exact source is said', async () => {
    const v = await view();
    v.showReview([aiRow(item({ name: 'Cheese burger with extra patty', search: 'cheeseburger', portion: '1 burger', grams: 320, kcal: 780, protein: 42, carbs: 48, fat: 46, confidence: 'medium' }), [])]);
    const body = v.aiSheet().body;
    for (const gone of ['USDA', 'Indian recipe', 'Recipe estimate', 'IFCT', 'class="tag', 'Match to', 'Numbers from', 'Switch', 'data-act="aisrc"', "AI's estimate", 'AI estimate']) expect(body, gone).not.toContain(gone);
    v.showReview([roti({ from: 'label', confidence: 'high' })]);
    expect(v.aiSheet().body).toContain('<p class="aksrc" id="ais0">From the pack’s label</p>');
  });

  it('keeps Add at the end, in the sticky footer, named by the meal it goes to', async () => {
    const v = await view();
    v.showReview([roti()], { slot: 'd' });
    const body = v.aiSheet().body.trim();
    expect(body).toMatch(/<div class="akfoot"><button class="btn wide akadd" id="aiadd" data-act="aisave" ?>Add to dinner<\/button><\/div>$/);
    // "Not right?" is one field like a message, its words inside it, and named in full for a screen reader
    expect(body).toMatch(/<form class="akfix" novalidate><label class="sr" for="aifix">Not right\? Tell the AI what to change<\/label><div class="akask"><input id="aifix"[^>]* placeholder="Not right\? Tell the AI"/);
    expect(body).toMatch(/<button class="akgo" data-act="aiagain" aria-label="Ask again"><svg/);
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.akfoot\{position:sticky;bottom:calc\(-20px - var\(--safe-b\)\)/);
  });

  it('puts the photo behind the glass when the meal came from one, dark enough for the words on it', async () => {
    const v = await view();
    v.showReview([roti()], { image: 'data:image/jpeg;base64,AAAA' });
    expect(v.aiSheet().body).toMatch(/<section class="pour pic" id="aisum"[^>]*><img class="ppic" src="data:image\/jpeg;base64,AAAA" alt="Your meal photo">/);
  });

  it('reads the day it goes to: another day says "that day"', async () => {
    const v = await view();
    const y = new Date(Date.now() - 86400000);
    const d = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
    expect(d).not.toBe(today());
    v.showReview([roti()], { date: d });
    expect(top(v.aiSheet().body)).toBe('240 kcal 1,760 left that day');
    expect(S.targets.kcal).toBe(2000);
  });
});
