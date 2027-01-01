// The app saves a moment after a meal was added. With nowhere to save to, its warning came up over the message of a later
// test, one run in ten on a busy machine.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import type { AiItem, AiResult, Found } from '../src/ai';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';
import { withPage, type Page } from '../supabase/functions/ai-food/sanitize';

// AI logging, followed from tap to tap. Found on 22 December 2026: a correction that failed threw the checked meal away,
// a second correction undid the first, a photo or an answer that came late landed in whatever was open by then, and a
// label being read cut off what was typed for another food.
const page = standIn();
const app = await import('../src/app');
const ai = await import('../src/ai');
const foods = await import('../src/foods');
const view = await import('../src/views/ai');
const { openWeight } = await import('../src/views/weight');
const { openLog, foodSheet, setQuery } = await import('../src/views/food');
const { viewDay, showDay } = await import('../src/views/today');
const { addDays, today } = await import('../src/util');

type Ask = { text?: string; image?: string };
const FOODS = readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8');
const item = (o: Partial<AiItem> = {}): AiItem => ({ name: 'Roti', search: 'roti', portion: '3 rotis', grams: 120, kcal: 360, protein: 11, carbs: 60, fat: 9, from: 'estimate', packaged: false, confidence: 'high', ...o });
const dal = (o: Partial<AiItem> = {}) => item({ name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, ...o });
const raita = (o: Partial<AiItem> = {}) => item({ name: 'Raita', search: 'raita', portion: '1 small bowl', grams: 100, kcal: 60, protein: 3, carbs: 5, fat: 3, ...o });
const pack = (o: Partial<AiItem> = {}) => item({ name: 'Tiramisu', search: 'tiramisu', portion: '200 g', grams: 200, kcal: 540, protein: 8, carbs: 66, fat: 26, packaged: true, confidence: 'medium', ...o });
const label = () => pack({ name: 'Food Envy tiramisu', from: 'label', portion: 'whole pack', grams: 500, kcal: 1340, per100: { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 } });
const answer = (items: AiItem[], o: Partial<AiResult> = {}): AiResult => ({ items, note: '', left: 30, ...o });

const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};
/** Something that finishes when the test says so. */
function gate<T = void>() {
  let open!: (v: T) => void;
  return { p: new Promise<T>((r) => (open = r)), open: (v: T) => open(v) };
}
/** How long a photo takes to open on this phone. */
let opens: Promise<unknown> = Promise.resolve();
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const pick = (o: object) => page.fire('change', { target: { files: [{}], dataset: {}, name: '', closest: () => null, ...o } });
/** Describes a meal and waits for its answer. */
async function meal(words: string, reply: (i: Ask, n: number) => AiResult | Promise<AiResult>) {
  let n = 0;
  ai.setAiTransport(async (i) => reply(i, ++n));
  view.openAi('describe', 'l');
  page.type('ait', words);
  act('aiask');
  await settle();
}
async function correct(words: string) {
  page.type('aifix', words);
  act('aiagain');
  await settle();
}
const all = (re: RegExp, html = page.html()) => [...html.matchAll(re)].map((m) => m[1]);
/** The names on the check screen: in the list, or in the box of a food by itself. */
const names = () => [...all(/id="akb\d+">([^<]*)</g), ...(openRows().length ? [] : all(/data-ai="name"[^>]*>([^<]*)<\/textarea>/g))];
const amounts = () => all(/id="aic\d+">(.*?)<\/span>/g).map((t) => t.replace(/&nbsp;/g, ' '));
/** What is said about a food beside its amount: that its numbers are being looked up, or that the AI was not sure. */
const doubts = () => all(/id="aiu\d+">(.*?)<\/(?:span|small)>/g);
const kcals = () => all(/id="aik\d+">([\d,]+)</g);
/** The name of the whole meal as it stands in its box. */
const mealTitle = () => page.html().match(/id="aititle"[^>]*>([^<]*)<\/textarea>/)?.[1];
/** What the foods of the day were logged as part of. */
const dishes = () => Object.values(app.S.days).flatMap((d) => d.e.map((e) => e.dish?.n));
const title = () => page.html().match(/id="sheet-t"[^>]*>([^<]*)</)?.[1];
const openRows = () => all(/data-act="aiopen" data-k="(\d+)" aria-expanded="true"/g);
const logged = () => Object.values(app.S.days).flatMap((d) => d.e.map((e) => e.name));
const OFFLINE = "You're offline. Search works without a connection.";

beforeEach(() => {
  vi.stubGlobal('createImageBitmap', async () => (await opens, { width: 10, height: 10 }));
  opens = Promise.resolve();
  page.doc.activeElement = null;
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});

describe('an answer that waits for the food database', () => {
  it('is dropped when the sheet was closed and another meal is being described', async () => {
    const file = gate();
    vi.stubGlobal('fetch', async () => (await file.p, new Response(FOODS)));
    expect(foods.dbReady()).toBe(false); // first in this file: nothing has read the food database yet
    await meal('2 rotis and dal', () => answer([item(), dal()]));
    app.closeSheet();
    view.openAi('describe', 'd');
    page.type('ait', 'a bowl of khichdi');
    file.open();
    for (let i = 0; i < 400 && !foods.dbReady(); i++) await new Promise((r) => setTimeout(r, 5));
    await settle();
    expect(foods.dbReady()).toBe(true);
    expect(title()).toBe('Describe your meal');
    expect(view.aiSheet().body).toContain('a bowl of khichdi');
  });
});

describe('with the food database read', () => {
  beforeAll(() => foods.setDB(JSON.parse(FOODS)));

  it('gives back a meal that was typed or said when an example took its place', () => {
    view.openAi('describe', 'l');
    page.type('ait', 'two parathas with curd');
    act('aiex', '1');
    expect(view.aiSheet().body).toContain('3 idli with sambar and coconut chutney</textarea>');
    act('undo');
    expect(view.aiSheet().body).toContain('two parathas with curd</textarea>');
  });

  describe('a correction', () => {
    it('that fails leaves the checked meal and the words where they were', async () => {
      await meal('3 rotis and dal', (_i, n) => {
        if (n === 1) return answer([item(), dal()]);
        throw new ai.AiError('network', OFFLINE);
      });
      act('aiopen', '1');
      page.type({ data: { ai: 'g', i: '1' } }, '250');
      await correct('It was 2 rotis, not 3');
      expect(title()).toBe('Check your meal');
      expect(amounts()).toEqual(['3 rotis, 120 g', '250 g']);
      expect(page.byId('aifix')!.value).toBe('It was 2 rotis, not 3');
      expect(page.message()).toContain('offline');
      act('aisave');
      expect(logged()).toEqual(['Roti', 'Dal tadka']);
    });

    it('that uses up the last log of the day leaves the meal too, and the count says 0', async () => {
      await meal('2 rotis', (_i, n) => {
        if (n === 1) return answer([item()], { left: 1 });
        throw new ai.AiError('limit', "You've used today's 30 AI logs. They reset at midnight.");
      });
      await correct('It was 2 rotis, not 3');
      expect(names()).toEqual(['Roti']);
      expect(view.aiSheet().sub).toBe('0 AI logs left today');
      expect(page.message()).toContain('30 AI logs');
    });

    it('that the AI answers with no food at all leaves the meal, and says so', async () => {
      await meal('3 rotis', (_i, n) => (n === 1 ? answer([item()]) : answer([], { note: "I couldn't see any food in that." })));
      await correct('less salt');
      expect(names()).toEqual(['Roti']);
      expect(page.message()).toContain('your meal is as it was');
    });

    it('goes along with the next one, so the first is not undone', async () => {
      const sent: string[] = [];
      await meal('rotis and dal', (i) => (sent.push(i.text!), answer([item(), dal()])));
      await correct('It was 2 rotis, not 3.');
      await correct('The dal was a small bowl');
      expect(sent).toEqual(['rotis and dal', 'rotis and dal. It was 2 rotis, not 3', 'rotis and dal. It was 2 rotis, not 3. The dal was a small bowl']);
    });

    it('is forgotten when the person starts again, and the first words are still there', async () => {
      const sent: string[] = [];
      await meal('rotis', (i) => (sent.push(i.text!), answer([])));
      await correct('They were 2 rotis');
      act('airestart');
      expect(page.byId('ait')).not.toBeNull();
      expect(page.html()).toContain('>rotis</textarea>');
      act('aiask');
      await settle();
      expect(sent.at(-1)).toBe('rotis');
    });

    it('is sent again by Try again when the first answer had no food and the next one failed', async () => {
      const sent: string[] = [];
      await meal('xx yy', (i, n) => {
        sent.push(i.text!);
        if (n === 2) throw new ai.AiError('network', OFFLINE);
        return answer([]);
      });
      await correct('a paneer wrap');
      expect(title()).toBe('That didn’t work');
      act('aiask');
      await settle();
      expect(sent.at(-1)).toBe('xx yy. a paneer wrap');
    });

    it('about one food keeps what was set by hand for the others', async () => {
      await meal('3 rotis, dal and raita', (_i, n) => answer(n === 1 ? [item(), dal(), raita()] : [item({ portion: '2 rotis', grams: 80, kcal: 240 }), dal({ grams: 190, kcal: 240 }), raita()]));
      act('aiopen', '1');
      page.type({ data: { ai: 'g', i: '1' } }, '250');
      page.type({ data: { ai: 'name', i: '1' } }, "Mum's dal");
      act('aidrop', '2');
      await correct('It was 2 rotis, not 3');
      expect(names()).toEqual(['Roti', 'Mum&#39;s dal', 'Raita']);
      expect(amounts()).toEqual(['2 rotis, 80 g', '250 g', 'Removed']);
    });

    // Found by the test in the app: the camera is over the app while the product's page draws the button again.
    it('whose photo comes back to a button that is no longer on the page is read all the same, and once', async () => {
      let labels = 0;
      await meal('rotis and tiramisu', (i) => (i.image ? (labels++, answer([label()])) : answer([item(), pack()])));
      const heard: (() => void)[] = [],
        button = { type: 'file', dataset: { ailbl: '1' }, files: [{}], isConnected: false, closest: () => null, addEventListener: (_: string, f: () => void) => heard.push(f) };
      page.fire('click', { target: button });
      heard.forEach((f) => f());
      await settle();
      expect([labels, names()[1], kcals()[1]]).toEqual([1, 'Food Envy tiramisu', '536']);
      // One that is still there tells the page, which reads it.
      page.fire('click', { target: { ...button, isConnected: true } });
      heard.at(-1)!();
      await settle();
      expect(labels).toBe(1);
    });
    it('about a pack whose label was read keeps the numbers off the label', async () => {
      await meal('rotis and tiramisu', (i, n) => (i.image ? answer([label()]) : answer([item(), n === 1 ? pack() : pack({ portion: 'half the pack', grams: 250, kcal: 700 })])));
      act('aiopen', '1');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      expect([names()[1], kcals()[1]]).toEqual(['Food Envy tiramisu', '536']);
      await correct('The tiramisu was half the pack');
      expect([names()[1], kcals()[1], amounts()[1]]).toEqual(['Food Envy tiramisu', '670', 'about 250 g']);
    });
  });

  describe('something that arrives late', () => {
    it('a meal photo leaves the sheet that is open by then alone', async () => {
      const photo = gate();
      opens = photo.p;
      ai.setAiTransport(async () => answer([item()]));
      view.openAi('photo', 'l');
      pick({ id: 'aif' });
      app.closeSheet();
      openWeight('2026-12-21');
      const before = page.draws();
      photo.open();
      await settle();
      expect(page.draws()).toBe(before);
    });

    it('and does not become the photo of a meal that is described', async () => {
      const photo = gate();
      opens = photo.p;
      const sent: Ask[] = [];
      ai.setAiTransport(async (i) => (sent.push(i), answer([item()])));
      view.openAi('photo', 'l');
      pick({ id: 'aif' });
      app.closeSheet();
      view.openAi('describe', 'l');
      photo.open();
      await settle();
      page.type('ait', '3 rotis');
      act('aiask');
      await settle();
      expect(page.html()).not.toContain('Your meal photo');
      expect(sent).toEqual([{ text: '3 rotis' }]);
    });

    it('a photo taken again is the one that is sent', async () => {
      const sent: Ask[] = [];
      ai.setAiTransport(async (i) => (sent.push(i), answer([item()])));
      view.openAi('photo', 'l');
      pick({ id: 'aif' });
      await settle();
      expect(page.html()).toContain('alt="Your meal photo"');
      const again = gate();
      opens = again.p;
      pick({ id: 'aif' });
      await settle();
      // The old photo is gone and Estimate waits, so it cannot be the one that goes to the AI.
      expect(page.html()).not.toContain('alt="Your meal photo"');
      expect(page.html().replace(/<[^>]+>/g, '')).toContain('Opening your photo');
      act('aiask');
      expect(sent).toEqual([]);
      expect(page.message()).toContain('Your photo is still opening');
      again.open();
      await settle();
      expect(page.html()).toContain('alt="Your meal photo"');
      expect(page.html(), 'the button always answers').not.toMatch(/data-act="aiask" disabled/);
    });

    it('a photo that will not open brings back the one before it', async () => {
      view.openAi('photo', 'l');
      pick({ id: 'aif' });
      await settle();
      opens = Promise.reject(new Error('not a picture'));
      pick({ id: 'aif' });
      await settle();
      expect(page.html()).toContain('alt="Your meal photo"');
      expect(page.message()).toContain('open that photo');
    });

    it('the photo opens without taking the cursor out of the note', async () => {
      const photo = gate();
      opens = photo.p;
      view.openAi('photo', 'l');
      pick({ id: 'aif' });
      await settle();
      page.type('ait', 'cooked in gh');
      page.doc.activeElement = page.byId('ait');
      const before = page.draws();
      photo.open();
      await settle();
      expect(page.draws()).toBe(before); // only the photo and the button are drawn again
      expect(view.aiSheet().body).toContain('alt="Your meal photo"');
    });
  });

  describe('a photo of a label', () => {
    const two = (reply: (i: Ask) => AiResult | Promise<AiResult>) => meal('3 rotis and tiramisu', (i) => (i.image ? reply(i) : answer([item(), pack()])));

    it('is not sent when the sheet was closed while the phone was opening it', async () => {
      const photo = gate(),
        sent: Ask[] = [];
      await two((i) => (sent.push(i), answer([label()])));
      opens = photo.p;
      pick({ dataset: { ailbl: '1' } });
      app.closeSheet();
      photo.open();
      await settle();
      expect(sent).toEqual([]);
    });

    it('does not close the food opened meanwhile, or what is typed for it', async () => {
      const reply = gate<AiResult>();
      await two(() => reply.p);
      act('aiopen', '1');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      act('aiopen', '0');
      expect(openRows()).toEqual(['0']);
      page.type({ data: { ai: 'g', i: '0' } }, '95');
      reply.open(answer([label()]));
      await settle();
      expect(openRows()).toEqual(['0']);
      expect(amounts()).toEqual(['95 g', 'about 200 g']);
      expect(kcals()[1]).toBe('536');
    });

    it('does not take the cursor out of another box', async () => {
      const reply = gate<AiResult>();
      await two(() => reply.p);
      act('aiopen', '1');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      page.type('aifix', 'It was 2 ro');
      page.doc.activeElement = page.byId('aifix');
      const before = page.draws();
      reply.open(answer([label()]));
      await settle();
      expect(page.draws()).toBe(before);
      expect(kcals()[1]).not.toBe('536'); // this stand-in page cannot draw one item: the sheet itself has it
      expect(all(/id="aik\d+">([\d,]+)</g, view.aiSheet().body)[1]).toBe('536');
    });

    it('leaves out a food that was removed while its label was read', async () => {
      const reply = gate<AiResult>();
      await two(() => reply.p);
      act('aiopen', '1');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      act('aidrop', '1');
      reply.open(answer([label()]));
      await settle();
      expect(amounts()[1]).toBe('Removed');
      act('aisave');
      expect(logged()).toEqual(['Roti']);
    });

    describe('while its page is found online', () => {
      const per100 = { kcal: 268, protein: 3.9, carbs: 34, fat: 11, satfat: 9.6, sugar: 25, fibre: null, sodium: 70 };
      const web = () => pack({ name: 'Food Envy tiramisu', from: 'web', per100, url: 'https://www.aldi.com.au/product/food-envy-tiramisu', product: 'Food Envy tiramisu', kcal: 536 });
      /** The label of the tiramisu is being read when its page arrives, which puts another row in its place. */
      async function both() {
        const reply = gate<AiResult>();
        let arrives!: Found;
        ai.setAiTransport(async (i, found) => (i.image ? reply.p : ((arrives = found!), answer([item(), pack()], { web: [1] }))));
        view.openAi('describe', 'l');
        page.type('ait', '3 rotis and tiramisu');
        act('aiask');
        await settle();
        act('aiopen', '1');
        pick({ dataset: { ailbl: '1' } });
        await settle();
        arrives({ i: 1, item: web() });
        await settle();
        return async () => (reply.open(answer([label()])), settle());
      }
      it('stays out when it is removed after that', async () => {
        const read = await both();
        act('aidrop', '1');
        await read();
        act('aisave');
        expect(logged()).toEqual(['Roti']);
      });
      it('keeps the amount typed after that', async () => {
        const read = await both();
        page.type({ data: { ai: 'g', i: '1' } }, '95');
        await read();
        act('aisave');
        expect(Object.values(app.S.days).flatMap((d) => d.e.map((e) => e.g))).toEqual([120, 95]);
      });
    });

    it('is dropped without a sound when another meal was begun meanwhile', async () => {
      const row = ai.aiRow(pack());
      ai.setAiTransport(async () => answer([label()]));
      const out = await ai.labelFor(row, 'data:image/jpeg;base64,AAAA', [], () => undefined);
      expect(typeof out).toBe('object');
    });

    it('keeps a name typed by hand', async () => {
      await two(() => answer([label()]));
      act('aiopen', '1');
      page.type({ data: { ai: 'name', i: '1' } }, 'Birthday tiramisu');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      expect(names()[1]).toBe('Birthday tiramisu');
    });

    it('is left behind when the person goes to the food search instead', async () => {
      const reply = gate<AiResult>();
      await two(() => reply.p);
      act('aiopen', '1');
      pick({ dataset: { ailbl: '1' } });
      await settle();
      expect(page.html()).toContain('Reading the label');
      act('aisearch');
      expect(app.sheet).toBe('food');
      const before = page.draws();
      reply.open(answer([label()]));
      await settle();
      expect([app.sheet, page.draws()]).toEqual(['food', before]);
    });
  });

  describe('an amount the person gave themselves', () => {
    const pack = (grams: number) => item({ name: 'Tiramisu', search: 'tiramisu', portion: `${grams} g`, grams, kcal: 540, confidence: 'medium' });
    it('is not called a guess', async () => {
      for (const said of ['200 g tiramisu', '200g tiramisu', 'tiramisu, 200 grams', 'tiramisu 200gm']) {
        await meal(said, () => answer([pack(200)]));
        expect(amounts(), said).toEqual(['']); // it is in the Amount box, and nothing more is said about it
      }
      for (const said of ['tiramisu', '1200 g tiramisu', '2 tiramisu, 200 calories', '1.200 g tiramisu']) {
        await meal(said, () => answer([pack(200)]));
        expect(amounts(), said).toEqual(['about 200 g']);
      }
    });
    it('nor one given in a correction', async () => {
      await meal('tiramisu', (_i, n) => answer([pack(n === 1 ? 200 : 150)]));
      await correct('It was 150 g');
      expect(amounts()).toEqual(['']);
    });
  });

  describe('the name of the whole meal', () => {
    // The owner, 23 December 2026, on a lunch of seven rows: "it has one name as a whole. It's called mixed kebab with rice".
    const kebab = () => answer([item({ name: 'Basmati rice', search: 'basmati rice', grams: 300, kcal: 387 }), item({ name: 'Seekh kebab', search: 'seekh kebab', grams: 140, kcal: 360 })], { title: 'Mixed kebab with rice' });
    it('comes with the answer, and is what its foods are logged under', async () => {
      await meal('kebabs and rice', kebab);
      expect(mealTitle()).toBe('Mixed kebab with rice');
      act('aisave');
      expect(logged()).toEqual(['Basmati rice', 'Seekh kebab']);
      expect(dishes()).toEqual(['Mixed kebab with rice', 'Mixed kebab with rice']);
      const [a, b] = Object.values(app.S.days)[0].e;
      expect(a.dish!.id).toBe(b.dish!.id);
      expect(page.message()).toContain('Added Mixed kebab with rice to lunch');
    });
    it('typed by hand is used as typed, and a correction leaves it alone', async () => {
      await meal('kebabs and rice', kebab);
      page.type({ data: { ai: 'title' } }, 'Kebab plate at Ali’s');
      await correct('The rice was 200 g');
      expect(mealTitle()).toBe('Kebab plate at Ali’s');
      act('aisave');
      expect(dishes()[0]).toBe('Kebab plate at Ali’s');
    });
    it('is made from the foods when the AI gives none, or the box was emptied', async () => {
      await meal('rotis and dal', () => answer([item(), dal()]));
      expect(mealTitle()).toBe('');
      expect(page.html()).toContain('placeholder="Roti and dal tadka"');
      act('aisave');
      expect(dishes()).toEqual(['Roti and dal tadka', 'Roti and dal tadka']);
    });
    it('goes with the meal, not with one food of it: a food by itself has only its own name', async () => {
      await meal('kebabs and rice', kebab);
      act('aidrop', '0');
      expect(page.html()).not.toContain('aititle');
      act('aisave');
      expect(logged()).toEqual(['Seekh kebab']);
      expect(dishes()).toEqual([undefined]);
      expect(page.message()).toContain('Added Seekh kebab to lunch');
    });
    it('is back in its box when the meal is taken out again with Undo', async () => {
      await meal('kebabs and rice', kebab);
      page.type({ data: { ai: 'title' } }, 'Kebab plate');
      act('aisave');
      app.ACT.undo('', {} as HTMLElement, {} as Event);
      expect(mealTitle()).toBe('Kebab plate');
    });
  });

  describe('a food by itself', () => {
    it('is there again when it was taken off a meal and a correction leaves nothing else', async () => {
      await meal('rotis and dal', (_i, n) => (n === 1 ? answer([item(), dal()]) : answer([dal()])));
      act('aidrop', '1');
      await correct('There was no roti');
      expect(page.html()).toContain('id="aiadd" data-act="aisave" >');
      act('aisave');
      expect(logged()).toEqual(['Dal tadka']);
    });
  });

  describe('a meal added by mistake', () => {
    // Found on 22 December 2026: every other food logged in one tap could be taken back from its message, an AI meal not.
    const undo = () => app.ACT.undo('', {} as HTMLElement, {} as Event);
    it('is taken out of the day by Undo, and is back on the check screen as it was', async () => {
      await meal('3 rotis and dal', () => answer([item(), dal()]));
      act('aiopen', '1');
      page.type({ data: { ai: 'g', i: '1' } }, '250');
      act('aisave');
      expect(logged()).toEqual(['Roti', 'Dal tadka']);
      expect(app.sheet).toBeNull();
      expect(page.message()).toContain('data-act="undo">Undo<span class="sr">: Added Roti and dal tadka to lunch</span>');
      undo();
      expect(logged()).toEqual([]);
      expect(app.S.used).toEqual({});
      expect(title()).toBe('Check your meal');
      expect(amounts()).toEqual(['3 rotis, 120 g', '250 g']);
      act('aisave');
      expect(logged()).toEqual(['Roti', 'Dal tadka']);
    });
    // Added for yesterday, Today stayed on today, with nothing new on it (31 December 2026).
    it('shows the day the meal went to', async () => {
      const y = addDays(today(), -1);
      ai.setAiTransport(async () => answer([item()]));
      view.openAi('describe', 'd', y);
      page.type('ait', '3 rotis');
      act('aiask');
      await settle();
      act('aisave');
      expect(viewDay()).toBe(y);
      showDay(null);
    });
    it('leaves alone the sheet that was opened meanwhile', async () => {
      await meal('3 rotis', () => answer([item()]));
      act('aisave');
      view.openAi('describe', 'd');
      page.type('ait', 'a bowl of khichdi');
      undo();
      expect(logged()).toEqual([]);
      expect(title()).toBe('Describe your meal');
      expect(view.aiSheet().body).toContain('a bowl of khichdi');
    });
  });

  describe('the sheet closed by accident', () => {
    const undo = () => app.ACT.undo('', {} as HTMLElement, {} as Event);
    it('says that nothing was added, and one tap brings the checked meal back as it was', async () => {
      await meal('3 rotis and dal', () => answer([item(), dal()]));
      act('aiopen', '1');
      page.type({ data: { ai: 'g', i: '1' } }, '250');
      page.type('aifix', 'It was 2 ro');
      app.closeSheet();
      expect(page.message()).toContain('Your meal was not added');
      undo();
      expect(app.sheet).toBe('ai');
      expect(amounts()).toEqual(['3 rotis, 120 g', '250 g']);
      expect(openRows()).toEqual(['1']);
      expect(page.byId('aifix')!.value).toBe('It was 2 ro');
      act('aisave');
      expect(logged()).toEqual(['Roti', 'Dal tadka']);
      expect(page.message()).toContain('Added Roti and dal tadka to lunch');
    });
    it('brings back the words when the meal was still being read, or described, or had failed', async () => {
      const sent: string[] = [];
      await meal('rotis and dal', (i) => (sent.push(i.text!), new Promise<AiResult>(() => {})));
      app.closeSheet();
      undo();
      expect(title()).toBe('Describe your meal');
      expect(page.html()).toContain('>rotis and dal</textarea>');
      page.type('ait', 'rotis, dal and rice');
      app.closeSheet();
      undo();
      expect(page.html()).toContain('>rotis, dal and rice</textarea>');
      ai.setAiTransport(async () => {
        throw new ai.AiError('network', OFFLINE);
      });
      act('aiask');
      await settle();
      app.closeSheet();
      undo();
      expect(page.html()).toContain('>rotis, dal and rice</textarea>');
    });
    it('while a correction was being read: the meal is back, and so are the words', async () => {
      await meal('3 rotis', (_i, n) => (n === 1 ? answer([item()]) : new Promise<AiResult>(() => {})));
      await correct('It was 2 rotis');
      app.closeSheet();
      undo();
      expect(names()).toEqual(['Roti']);
      expect(page.byId('aifix')!.value).toBe('It was 2 rotis');
    });
    it('says nothing when there was nothing to lose, or another sheet closes later', async () => {
      view.openAi('describe', 'l');
      app.closeSheet();
      expect(page.message()).toBe('');
      await meal('3 rotis', () => answer([item()]));
      act('aisave');
      page.clear();
      openWeight('2026-12-21');
      app.closeSheet();
      expect(page.message()).toBe('');
      await meal('3 rotis', () => answer([item()]));
      act('aisearch');
      app.closeSheet();
      expect(page.message()).toBe('');
    });
  });

  // The log sheet comes back over what lies on its thali. "Open again" then asked "Leave without adding?" in place of the
  // meal, and Undo found a sheet open and left the meal nowhere (31 December 2026).
  describe('asked from the log sheet with food on the thali', () => {
    const undo = () => app.ACT.undo('', {} as HTMLElement, {} as Event);
    const fromThali = async () => {
      app.S.myFoods = [{ id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] }];
      openLog('l');
      act('ftake', 'f:u-oats');
      await meal('3 rotis', () => answer([item()]));
    };
    const leave = () => {
      app.closeSheet();
      act('ediscard');
    };
    const onThali = () => foodSheet().foot!.includes('data-act="fput"') && !foodSheet().foot!.includes('fput none');
    it('brings the meal back over the thali, which is there again after it', async () => {
      await fromThali();
      app.closeSheet();
      await settle();
      expect(app.sheet).toBe('food');
      undo();
      expect(title()).toBe('Check your meal');
      app.closeSheet();
      await settle();
      expect(app.sheet).toBe('food');
      expect(onThali()).toBe(true);
      leave();
    });
    it('has Undo bring the added meal back to the check screen', async () => {
      await fromThali();
      act('aisave');
      await settle();
      expect(app.sheet).toBe('food');
      undo();
      expect(logged()).toEqual([]);
      expect(title()).toBe('Check your meal');
      act('aisave');
      await settle();
      leave();
    });
    // Undo and "Open again" put the AI's sheet over the log sheet, which came back at its search: the form, the amount or the
    // words that were typed there were gone.
    it('has Undo take the meal out and leave a form, an amount or a search of the log sheet as it is', async () => {
      for (const fill of [() => act('fmode', 'quick'), () => act('famount', 'f:u-oats'), () => setQuery('paneer')]) {
        await fromThali();
        act('aisave');
        await settle();
        fill();
        const stood = title();
        undo();
        expect([app.sheet, title(), logged()]).toEqual(['food', stood, []]);
        // The reading was lost there, and one of the day's AI logs with it.
        expect(page.message()).toContain('Open again');
        leave();
        undo();
        expect(title()).toBe('Check your meal');
        leave();
        app.setState(defaultState());
      }
    });
    it('asks first when "Open again" would close a form of it, also with nothing on the thali', async () => {
      for (const [taken, where] of [[true, 'your thali'], [false, 'this screen']] as const) {
        app.S.myFoods = [{ id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] }];
        await meal('3 rotis', () => answer([item()]));
        app.closeSheet();
        openLog('l');
        if (taken) act('ftake', 'f:u-oats');
        act('fmode', 'quick');
        undo();
        expect([app.sheet, title()]).toEqual(['food', 'Calories only']);
        expect(page.html()).toContain(`What is on ${where} isn’t in your log yet.`);
        expect(page.message()).toContain('Open again');
        leave();
        expect(app.sheet).toBeNull();
        undo();
        expect(title()).toBe('Check your meal');
        app.closeSheet();
        await settle();
      }
    });
    it('closes such a form without a word once its food is logged, though the question stood over it', async () => {
      await meal('3 rotis', () => answer([item()]));
      app.closeSheet();
      openLog('l');
      act('fmode', 'quick');
      undo();
      const Real = FormData;
      vi.stubGlobal('FormData', class extends Real { constructor() { super(); this.set('kcal', '650'); } }); // prettier-ignore
      app.FORMS.quick({} as HTMLFormElement);
      vi.stubGlobal('FormData', Real);
      expect([app.sheet, logged().length]).toEqual([null, 1]);
    });
    // The thali came back with the words still in the field and "Estimate with AI" under them: one more tap logged the meal again.
    it('uses up the words that were read once the meal is added, and Undo still brings it back over the thali', async () => {
      app.S.myFoods = [{ id: 'u-oats', name: 'Oats', src: 'u', v: NKEYS.map(() => 1), portions: [] }];
      openLog('l');
      act('ftake', 'f:u-oats');
      ai.setAiTransport(async () => answer([item()]));
      setQuery('3 rotis');
      act('fask');
      await settle();
      act('aisave');
      await settle();
      expect(foodSheet().body).toContain('value=""');
      expect(foodSheet().body).not.toContain('Estimate with AI');
      undo();
      expect(title()).toBe('Check your meal');
      app.closeSheet(); // not added after all: the words are in the field again
      await settle();
      expect(foodSheet().body).toContain('value="3 rotis"');
      act('fask');
      await settle();
      act('aisave');
      await settle();
      leave();
    });
  });

  describe('the AI logs left today', () => {
    it('start again at midnight in India, when the server gives new ones', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-21T17:00:00Z'), toFake: ['Date'] });
      try {
        await meal('2 rotis', () => answer([item()], { left: 0 }));
        vi.setSystemTime(new Date('2026-12-21T18:29:00Z')); // 11:59 pm in India
        expect(view.aiSheet().sub).toContain('0 AI logs left today');
        vi.setSystemTime(new Date('2026-12-21T18:31:00Z')); // 12:01 am
        expect(view.aiSheet().sub ?? '').not.toContain('AI log');
      } finally {
        vi.useRealTimers();
      }
    });

    it('are 0 once the server says they are used up', async () => {
      const reply = (_i: Ask, n: number) => {
        if (n === 1) return answer([item()], { left: 3 });
        throw new ai.AiError('limit', "You've used today's 30 AI logs. They reset at midnight.");
      };
      await meal('2 rotis', reply);
      act('aisave');
      ai.setAiTransport(async (i) => reply(i, 2));
      view.openAi('describe', 'd');
      page.type('ait', 'a bowl of dal');
      act('aiask');
      await settle();
      expect(title()).toBe('That didn’t work');
      expect(view.aiSheet().sub).toBe('0 AI logs left today');
    });
  });
});

describe('somebody whose sign-in has ended', () => {
  it('is told, with the way back in where "Try again" would only be refused again', async () => {
    ai.setAiTransport(async () => { throw new ai.AiError('signin', 'Sign in to use AI logging'); }); // prettier-ignore
    view.openAi('describe', 'l');
    page.type('ait', '2 rotis and dal');
    act('aiask');
    await settle();
    expect(page.html()).toContain('Sign in to use AI logging');
    expect(page.html()).toContain('data-act="signin">Continue with Google</button>');
    expect(page.html()).not.toContain('Try again');
  });
});

describe('a packaged food looked up online while the meal is checked', () => {
  const url = 'https://www.aldi.com.au/product/food-envy-tiramisu',
    online = () => pack({ from: 'web', url, grams: 500, kcal: 1340, confidence: 'high', per100: label().per100 });
  let tell: import('../src/ai').Found;
  const start = async () => {
    ai.setAiTransport(async (_i, found) => ((tell = found!), answer([item(), pack()], { web: [1] })));
    view.openAi('describe', 'l');
    page.type('ait', '3 rotis and Aldi tiramisu');
    act('aiask');
    await settle();
  };
  it('shows the estimate at once and says that it is looking', async () => {
    await start();
    expect(title()).toBe('Check your meal');
    expect(kcals()[1]).toBe('540');
    expect(doubts()[1]).toBe('Looking up its numbers online…');
    expect(doubts()[0]).toBe('');
  });
  it('then shows the numbers of the page, with a link to it', async () => {
    await start();
    tell({ i: 1, item: online() });
    await settle();
    expect(kcals()[1]).toBe('1,340');
    act('aiopen', '1');
    expect(page.html()).toContain(`<a class="link" href="${url}" target="_blank" rel="noopener">aldi.com.au</a>`);
    expect(amounts()[1]).not.toContain('Looking');
  });
  it('stops saying so when nothing was found', async () => {
    await start();
    tell(null);
    await settle();
    expect([kcals()[1], page.html().includes('Looking up')]).toEqual(['540', false]);
  });
  // The owner, 23 December 2026: "they are not accurate from the product description I told". The AI had guessed the
  // pizza, both searches had found nothing, and the screen said nothing of either.
  describe('by itself', () => {
    const pizza = (o: Partial<AiItem> = {}) => item({ name: 'Numero Uno Pizza', search: 'numero uno pizza', portion: '1 pizza', grams: 350, kcal: 800, protein: 36, carbs: 96, fat: 28, packaged: true, confidence: 'medium', ...o }),
      kind = (name: string, kcal: number, grams: number): Page => ({ name: `La Numero Uno ${name}`, kind: name, per100: { kcal, protein: 10, carbs: 24, fat: 7.5, satfat: 3.7, sugar: 1.6, fibre: 1.6, sodium: 368 }, url: `https://world.openfoodfacts.org/product/80156730${kcal}`, grams }),
      KINDS = [kind('Margherita', 207, 410), kind('Salamino', 245, 440)],
      source = () => page.html().match(/id="ais0">(.*?)<\/p>/)?.[1],
      box = (k: string) => page.html().match(new RegExp(`data-nk="${k}"[^>]*value="([^"]*)"`))?.[1],
      amount = () => page.html().match(/id="aig0"[^>]*value="([^"]*)"/)?.[1],
      chips = () => [...page.html().matchAll(/data-act="aikind" data-k="([^"]+)" aria-pressed="(\w+)">([^<]*)</g)].map((m) => [m[1], m[2] === 'true', m[3]]);
    const ask = async (o: Partial<AiItem> = {}, text = 'Numero Uno pizza') => {
      ai.setAiTransport(async (_i, found) => ((tell = found!), answer([pizza(o)], o.said ? {} : { web: [0], note: 'A photo of the label gives the exact numbers.' })));
      view.openAi('describe', 'l');
      page.type('ait', text);
      act('aiask');
      await settle();
    };
    it('says what was found, where, and asks which one it was', async () => {
      await ask();
      expect([source(), chips()]).toEqual(['Looking up its numbers online…', []]);
      tell({ i: 0, item: { ...withPage(pizza(), KINDS[0]), kinds: KINDS } });
      await settle();
      expect(source()).toBe(`From La Numero Uno Margherita on <a class="link" href="${KINDS[0].url}" target="_blank" rel="noopener">openfoodfacts.org</a>`);
      expect([amount(), box('kcal'), box('protein')]).toEqual(['410', '849', '41']);
      expect(page.html()).toMatch(/role="group" aria-labelledby="aiw0"><small id="aiw0">Which one was it\?<\/small>/);
      expect(chips()).toEqual([['0|0', true, 'Margherita'], ['0|1', false, 'Salamino']]);
      expect(page.message()).toContain('Found La Numero Uno Margherita on openfoodfacts.org');
      // The pack in the hand can be another size or recipe than the one there, and its label counts for more.
      expect(page.html()).toContain('Photo of the label');
    });
    it('takes the numbers and the pack of the one that is tapped, and logs them', async () => {
      await ask();
      tell({ i: 0, item: { ...withPage(pizza(), KINDS[0]), kinds: KINDS } });
      await settle();
      act('aikind', '0|1');
      expect([amount(), box('kcal'), chips().map((c) => c[1])]).toEqual(['440', '1078', [false, true]]);
      expect(source()).toContain('From La Numero Uno Salamino on ');
      expect(page.html()).toContain('<span class="big">1,078</span>');
      act('aisave');
      const e = Object.values(app.S.days)[0].e[0];
      expect([e.name, e.g, Math.round(e.v[0]!)]).toEqual(['Numero Uno Pizza', 440, 1078]);
    });
    it('asks nothing when there is only one', async () => {
      await ask();
      tell({ i: 0, item: withPage(pizza(), KINDS[0]) });
      await settle();
      expect(page.html()).not.toContain('Which one was it');
    });
    it('says plainly that the numbers are a guess when nothing was found, until the person sets them', async () => {
      await ask();
      tell(null);
      await settle();
      expect(source()).toBe('Not found online, so these numbers are a guess');
      expect(page.html()).toContain('Photo of the label');
      page.type({ data: { ai: 'nk', i: '0', nk: 'kcal' } }, '900');
      app.renderSheet();
      expect(source()).toBe('');
    });
    it('says whose numbers they are when the person gave some', async () => {
      await ask({ kcal: 900, protein: 40, said: ['kcal', 'protein'] }, 'Numero Uno pizza 900 calories 40 g protein');
      expect(source()).toBe('With the calories and protein you gave, the rest is estimated');
      await ask({ kcal: 900, said: ['kcal', 'protein', 'carbs', 'fat'] });
      expect(source()).toBe('With the numbers you gave');
    });
  });
  it('changes nothing once the meal was added or the sheet closed', async () => {
    await start();
    act('aisave');
    const saved = logged();
    tell({ i: 1, item: online() });
    await settle();
    expect(logged()).toEqual(saved);
  });
});

describe('the server', () => {
  it('is woken when the sheet opens, once, and not again right after', () => {
    const wake = vi.fn();
    ai.setAiTransport(async () => answer([]), wake);
    view.openAi('describe', 'l');
    view.openAi('photo', 'l');
    expect(wake).toHaveBeenCalledTimes(1);
  });
});
