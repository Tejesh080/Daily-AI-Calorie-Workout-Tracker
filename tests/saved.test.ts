import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS } from '../src/nutrients';
import { defaultState, type Entry, type Slot } from '../src/state';
import { addDays, today as now } from '../src/util';

// Saved, the third part of Meals (25 December 2026): the person's own meals, dishes they kept, and what they eat often.
const page = standIn();
const app = await import('../src/app');
const { savedHtml, resetSaved } = await import('../src/views/saved');
const { resetExplore } = await import('../src/views/explore');
const { logDish, menuDish, saveDish } = await import('../src/menu');
await import('../src/views/recipe');

const T = '2026-12-23';
const v = (kcal: number, protein = 10) => NKEYS.map((_, i) => (i === 0 ? kcal : i === 1 ? protein : 0));
let id = 0;
const at = (date: string, slot: Slot, name: string, kcal: number): Entry => ({ id: `e${id++}`, slot, name, fid: null, g: 100, v: v(kcal), t: new Date(`${date}T09:00:00`).getTime() + id });
const own = (i: string, name: string, kcal = 400) => ({ id: i, name, src: 'u' as const, v: v(kcal), portions: [['1 serving', 100] as [string, number]], recipe: { items: [], servings: 1, cooked: null } });
const tap = (a: string, k = '') => app.ACT[a](k, {} as never, {} as never);
const words = () => savedHtml().replace(/<span class="sr">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',');
const eaten = (date = T) => (app.S.days[date]?.e ?? []).map((e) => e.name);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(`${T}T09:00:00`), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  resetSaved();
  resetExplore(); // the meal of this time of day is chosen
  page.clear();
  return () => vi.useRealTimers();
});

describe('your meals', () => {
  const DISH = 'Moong dal chilla with low-fat hung curd and papaya';
  const names = () => [...savedHtml().matchAll(/class="xrow" data-act="ownopen" data-k="([^"]+)"/g)].map((m) => app.S.myFoods.find((f) => String(f.id) === m[1])!.name);
  it('lists recipes, meals saved from Today and dishes kept from Explore, the most used first', () => {
    app.S.myFoods = [own('u-1', 'Dal rice'), own('u-2', 'Oats bowl')];
    const d = menuDish(DISH)!;
    saveDish(d);
    app.S.used = { 'u-2': [4, 100, 1] };
    // Their own first, the dishes of the app under a heading of their own.
    expect(names()).toEqual(['Oats bowl', 'Dal rice', d.name]);
    expect(words()).toMatch(/Your recipes and meals New recipe Oats bowl .* Dishes you saved Moong dal chilla/);
    // A dish of the app reads as it does everywhere: its name, then what comes with it.
    expect(words()).toContain(`${d.title} ${d.rest} ${d.kcal} kcal, ${d.protein} g protein`);
    expect(savedHtml()).toContain('data-act="newrecipe"');
  });
  it('keeps its order while it is on the screen: logging a meal moves none under the finger', () => {
    app.S.myFoods = [own('u-1', 'Dal rice'), own('u-2', 'Oats bowl')];
    expect(names()).toEqual(['Dal rice', 'Oats bowl']);
    tap('ownlog', 'u-2');
    expect(names()).toEqual(['Dal rice', 'Oats bowl']);
    // One that was made meanwhile stands first, and one that was deleted is gone.
    app.S.myFoods = [own('u-3', 'New one'), ...app.S.myFoods.filter((f) => f.id !== 'u-1')];
    expect(names()).toEqual(['New one', 'Oats bowl']);
    resetSaved();
    expect(names()).toEqual(['Oats bowl', 'New one']);
  });
  it('leaves out single foods, shows ten and offers the rest, and escapes names', () => {
    app.S.myFoods = [...Array.from({ length: 13 }, (_, i) => own(`u-${i}`, `Meal ${i}`)), { id: 'u-x', name: 'Plain thing', src: 'u', v: v(1), portions: [] }];
    expect(savedHtml().match(/data-act="ownlog"/g)).toHaveLength(10);
    expect(words()).toContain('Show all (3 more)');
    expect(savedHtml()).not.toContain('Plain thing');
    tap('ownall');
    expect(savedHtml().match(/data-act="ownlog"/g)).toHaveLength(13);
    app.S.myFoods = [own('u-1', '<img src=x onerror=alert(1)>')];
    expect(savedHtml()).not.toContain('<img src=x');
  });
  // Add and Added in place of Log and Logged (owner, 31 December 2026, on the look with it: "Yes this looks good").
  it('the + puts one serving into the meal of this time of day, says which, and has an Undo', () => {
    app.S.myFoods = [own('u-1', 'Dal rice')];
    expect(savedHtml()).toContain('data-act="ownlog" data-k="u-1" aria-label="Add to breakfast: Dal rice"');
    tap('ownlog', 'u-1');
    expect(eaten()).toEqual(['Dal rice']);
    expect(app.S.days[T].e[0].slot).toBe('b');
    expect(page.message()).toContain('Dal rice added to breakfast');
    app.runUndo();
    expect(eaten()).toEqual([]);
  });
  it('adds once on a double tap: the row has a tick until that is taken back', () => {
    app.S.myFoods = [own('u-1', 'Dal rice')];
    tap('ownlog', 'u-1');
    tap('ownlog', 'u-1'); // 180 ms later, on the same button: src/bounce.ts lets that through
    expect(eaten()).toEqual(['Dal rice']);
    expect(savedHtml()).not.toContain('data-act="ownlog"');
    expect(savedHtml()).toContain('class="radd ok" data-act="ownopen" data-k="u-1" aria-label="Added to breakfast: Dal rice"');
    app.runUndo();
    expect(savedHtml()).toContain('data-act="ownlog"');
    // At lunch it is a meal like any other again.
    tap('ownlog', 'u-1');
    vi.setSystemTime(new Date(`${T}T13:00:00`));
    expect(savedHtml()).toContain('data-act="ownlog"');
    expect(savedHtml()).toContain('aria-label="Add to lunch: Dal rice"');
  });
  it('adds to the meal that is chosen, whatever the time is', () => {
    app.S.myFoods = [own('u-1', 'Dal rice')];
    tap('exmeal', 'd');
    expect(savedHtml()).toMatch(/data-act="exmeal" data-k="d" aria-pressed="true"/);
    expect(savedHtml()).toContain('aria-label="Add to dinner: Dal rice"');
    tap('ownlog', 'u-1');
    expect(app.S.days[T].e[0].slot).toBe('d');
  });
  it('names the amount when it is not a whole serving: that is what was eaten last time', () => {
    app.S.myFoods = [own('u-1', 'Dal rice')];
    app.S.used = { 'u-1': [1, 50, 1] };
    expect(words()).toMatch(/Dal rice 50 g, 200 kcal, 5 g protein/);
    app.S.used = { 'u-1': [1, 200, 1] };
    expect(words()).toMatch(/Dal rice 2 servings, 800 kcal, 20 g protein/);
  });
  it('opens a dish that was saved with the face it has everywhere, and leads to its amount and recipe', () => {
    saveDish(menuDish(DISH)!);
    const id = String(app.S.myFoods[0].id);
    tap('ownopen', id);
    expect(page.html()).toContain('dgives'); // the calorie card with its plate
    expect(page.html()).toMatch(/data-act="dsave" aria-pressed="true"/);
    expect(page.html()).toContain('Add to breakfast');
    tap('dmine');
    expect(page.html()).toContain('id="fprev"');
    expect(page.html()).toContain('Edit recipe');
    expect(eaten()).toEqual([]);
    // One that is not saved has no recipe to edit, and one that was logged is changed in the log.
    app.closeSheet();
    app.S.myFoods = [];
    tap('mdish', DISH);
    expect(page.html()).not.toContain('data-act="dmine"');
  });
  it('opens a saved dish as the copy it is once it is no longer what the app would make: other calories, another amount', () => {
    const kcal = menuDish(DISH)!.kcal;
    saveDish(menuDish(DISH)!);
    const own = app.S.myFoods[0],
      open = () => (tap('ownopen', String(own.id)), page.html());
    app.S.used = { [String(own.id)]: [1, own.portions[0][1] / 2, 1] };
    expect(open()).not.toContain('dgives');
    app.S.used = {};
    expect(open()).toContain('dgives');
    app.S.targets.kcal = 3200;
    expect(menuDish(DISH)!.kcal).not.toBe(kcal);
    expect(open()).not.toContain('dgives');
    expect(page.html()).toContain(`<span class="big">${kcal}</span>`);
  });
  it('opens a meal as itself, with what goes in, and not as a form to change it', () => {
    saveDish(menuDish(DISH)!);
    delete app.S.myFoods[0].recipe!.dish; // they changed it once: a recipe of their own
    tap('ownopen', String(app.S.myFoods[0].id));
    const h = page.html();
    expect(h).toContain('What goes in');
    expect(h).toMatch(/Low-fat hung curd<\/span><span class="num">\d+ g</);
    expect(h).toContain('Add to breakfast');
    expect(h).toContain('Edit recipe');
    expect(h).not.toContain('id="rname"');
  });
  it('a new recipe is saved and stands here, and is not logged on the way', () => {
    tap('newrecipe');
    expect(page.html()).toContain('>Save recipe<');
    expect(page.html()).not.toContain('Save and log a serving');
    expect(eaten()).toEqual([]);
  });
});

describe('what is eaten often', () => {
  const usual = () => {
    for (const i of [1, 3, 5]) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'b', 'Poha', 250), at(addDays(T, -i), 'b', 'Chai', 55)] };
    app.S.days[addDays(T, -2)] = { e: [at(addDays(T, -2), 'd', 'Roti', 300)] };
  };
  it('says what, for which meal and how often', () => {
    usual();
    expect(words()).toMatch(/Your usual breakfasts Poha and chai 3 times in 4 weeks 305 kcal, 20 g protein/);
    expect(savedHtml()).toContain('aria-label="Add to breakfast: Poha and chai"');
    expect(words()).not.toContain('Roti'); // once is not often
  });
  it('shows those of the meal that is chosen, and no other', () => {
    usual();
    for (const i of [2, 4]) app.S.days[addDays(T, -i)] = { e: [at(addDays(T, -i), 'd', 'Khichdi', 300)] };
    tap('exmeal', 'd');
    expect(words()).toMatch(/Your usual dinners Khichdi 2 times in 4 weeks/);
    expect(words()).not.toContain('Poha');
    tap('exmeal', 'l');
    expect(words()).not.toMatch(/Your usual|Poha|Khichdi/);
    tap('exmeal', 'b');
    expect(words()).toContain('Poha and chai');
    expect(words()).not.toContain('Khichdi');
  });
  it('the + copies it to that meal of today, only what is not there yet, and then says so', () => {
    usual();
    app.S.days[T] = { e: [at(T, 'b', 'Chai', 55)] };
    const key = savedHtml().match(/data-act="uslog" data-k="([^"]+)"/)![1];
    tap('uslog', key);
    expect(eaten().sort()).toEqual(['Chai', 'Poha']);
    expect(page.message()).toContain('Poha added to breakfast'); // the chai was there
    expect(savedHtml()).not.toContain('data-act="uslog"');
    expect(savedHtml()).toContain(`<span class="radd ok" role="img" tabindex="-1" data-k="${key}" aria-label="Added to breakfast: Poha and chai">`);
    tap('uslog', key); // from a keyboard or a second finger
    expect(eaten()).toHaveLength(2);
    app.runUndo();
    expect(eaten()).toEqual(['Chai']);
  });
  it('does not repeat a meal of the person’s own that stands above', () => {
    app.S.myFoods = [own('u-1', 'Dal rice')];
    for (const i of [1, 2, 3]) app.S.days[addDays(T, -i)] = { e: [{ ...at(addDays(T, -i), 'l', 'Dal rice', 400), fid: 'u-1' }] };
    tap('exmeal', 'l'); // the meal it was eaten at
    expect(savedHtml().match(/<b>Dal rice<\/b>/g)).toHaveLength(1);
    expect(savedHtml()).not.toContain('Your usual');
  });
  it('nor a dish they kept, when it was logged from Explore or My plan', () => {
    const d = menuDish('Moong dal chilla with low-fat hung curd and papaya')!;
    saveDish(d);
    for (const i of [1, 2, 3]) logDish(addDays(T, -i), 'b', d);
    expect(savedHtml()).not.toContain('Your usual');
  });
});

describe('with nothing saved', () => {
  it('says what comes here and leads to the dishes', () => {
    expect(words()).toContain('Recipes you write and dishes you save show here.');
    expect(savedHtml()).toContain('data-act="msec" data-k="explore"');
    expect(savedHtml()).toContain('data-act="newrecipe"');
    expect(now()).toBe(T);
  });
});

describe('on a narrow phone with large text', () => {
  it('gives the name of a saved meal the whole row, with the star and the plus under it', async () => {
    app.S.myFoods = [own('u-1', 'Grandmother style moong dal')];
    app.S.favs = [{ id: 'f1', name: 'Paneer palak', t: 1, es: [at(T, 'b', 'Paneer', 300)] }];
    const html = savedHtml();
    expect(html).toContain('<div class="xlist xsv">');
    expect(html).toContain('<ul class="xlist xsv">');
    const css = (await import('node:fs')).readFileSync('src/styles.css', 'utf8');
    expect(css).toContain('.bigtext .xsv>li,.bigtext .xsv .swi{flex-wrap:wrap;');
    expect(css).toMatch(/@media\(max-width:480px\)\{\.hugetext \.xsv>li,\.hugetext \.xsv \.swi\{flex-wrap:wrap;[^}]*\}\.hugetext \.xsv \.xrow\{flex-basis:100%\}/);
  });
});

describe('the + of a row in Saved', () => {
  it('leaves a keyboard on the tick it becomes, for one of their own meals and for a usual one', () => {
    app.S.myFoods = [own('u-1', 'Dal my way')];
    for (const back of [2, 4]) app.S.days[addDays(T, -back)] = { e: [at(addDays(T, -back), 'b', 'Poha', 180), at(addDays(T, -back), 'b', 'Chai', 55)] } as never;
    const html = savedHtml(),
      often = /data-act="uslog" data-k="([^"]+)"/.exec(html)![1];
    expect(html).toContain('data-act="ownlog" data-k="u-1"');
    for (const [name, k] of [['ownlog', 'u-1'], ['uslog', often]] as const) {
      const focus = vi.fn(),
        el = {},
        was = page.doc.querySelector.bind(page.doc),
        spy = vi.spyOn(page.doc, 'querySelector').mockImplementation((q: string) => (q === `#view .xsv .radd.ok[data-k="${k}"]` ? ({ focus } as never) : was(q)));
      page.doc.activeElement = el;
      app.ACT[name](k, el as never, {} as never);
      expect(focus, name).toHaveBeenCalledOnce();
      spy.mockRestore();
      page.doc.activeElement = null;
    }
    expect(savedHtml()).toMatch(/<span class="radd ok" role="img" tabindex="-1" data-k="[^"]+ [bldms]+" aria-label="Added to/);
  });
});

describe('the two buttons at the top that go between Meals and Saved', () => {
  it('leave a keyboard on the one that stands there now', async () => {
    await import('../src/views/meals');
    const focus = vi.fn(),
      el = {},
      was = page.doc.querySelector.bind(page.doc),
      spy = vi.spyOn(page.doc, 'querySelector').mockImplementation((q: string) => (q === '.pill[data-act="msec"]' ? ({ focus } as never) : was(q)));
    page.doc.activeElement = el;
    app.ACT.msec('saved', el as never, {} as never);
    expect(focus).toHaveBeenCalledOnce();
    spy.mockRestore();
    page.doc.activeElement = null;
  });
});
