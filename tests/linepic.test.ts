import { expect, it, vi } from 'vitest';
import { actOn, setState } from '../src/app';
import { type Entry, type Fav, defaultState } from '../src/state';
import { foodUrl, lined, linePic, picOf, rowPic } from '../src/views/dishpic';
import type { Food } from '../src/foods';
import { favRow } from '../src/views/favrow';
import { favButton } from '../src/views/swipe';
import { foodLine, mealRows } from '../src/views/foodlog';

// A photo of the person's own is looked up after the line is drawn, and put into the page.
vi.stubGlobal('document', { querySelectorAll: () => [] });

// What stands at the start of a line of the log, and which size of a dish's picture goes where (src/views/dishpic.ts).
const e = (name: string, more = {}) => ({ id: 'e1', slot: 'l', name, fid: null, g: 100, v: [], t: 1, ...more }) as unknown as Entry;

it('takes the person’s own photo first, then the app’s picture, which has no action of its own', () => {
  expect(linePic([e('Pasta in tomato sauce')])).toMatch(/^<span class="mpic ofrow" aria-hidden="true"><img src="[^"]*pasta-red-sauce[^"]*" alt=""/);
  expect(linePic([e('Pasta in tomato sauce', { pic: 'p-abc' })])).toContain('data-act="photo"');
  expect(linePic([e('Something nobody drew')])).toBe('');
});
it('takes a tap on the app’s picture as one on the row beside it', () => {
  const row = { closest: (q: string) => (q === '[data-act]' ? row : null) },
    pic = { nextElementSibling: row },
    inPic = { closest: (q: string) => (q === '.ofrow' ? pic : null) },
    elsewhere = { closest: () => null };
  expect(actOn(inPic as unknown as HTMLElement)).toBe(row);
  expect(actOn(row as unknown as HTMLElement)).toBe(row);
  expect(actOn(elsewhere as unknown as HTMLElement)).toBe(null);
  // Beside the button of the row, or the tap would go nowhere.
  expect(foodLine(e('Idli'), '<button data-act="entry">')).toMatch(/<\/span><button data-act="entry">/);
});
it('goes by the name of a meal that was read as one, not by one of its foods', () => {
  expect(linePic([e('Oats'), e('Whey')], 'Oats with whey and milk')).toContain('oatmeal-porridge');
  expect(linePic([e('Oats'), e('Whey')], 'Sunday special')).toBe('');
});
it('shows the first food of a meal that is named after its foods', () => {
  const meal = (n: string) => linePic([e('a'), e('b')], n);
  expect(meal('Rajma, rice and salad')).toContain('rajma-curry');
  expect(meal('Roti and dal')).toContain('/roti');
  expect(meal('Rice and chicken curry')).toBe(''); // a veg picture never stands for a meal with meat
  // A food by itself has commas of its own, which say what kind it is.
  expect(linePic([e('Rice, brown and wild')])).toBe('');
});
it('has the picture of a food that is only searched for, and of a meal of their own', () => {
  const f = (name: string) => ({ id: 'x', name, src: 'u', v: [], portions: [] }) as unknown as Food;
  expect(rowPic(foodUrl(f('Bajra roti (pearl millet)')))).toMatch(/^<span class="mpic ofrow" aria-hidden="true"><img src="[^"]*bajra-roti/);
  expect(rowPic(foodUrl(f('Something nobody drew')))).toBe('');
  expect(foodUrl(f('My lunch'), { dish: 'Matar paneer, roti and cucumber', items: [] })).toContain('matar-paneer');
  expect(foodUrl(f('Rajma, rice and salad'), { items: [1, 2] })).toContain('rajma-curry');
});
it('leaves room for a picture only where most rows have one', () => {
  const pic = rowPic('/a.webp');
  expect(lined(`${pic}<b>a</b>${pic}<b>b</b><b>c</b>`, 3)).toBe(' pics');
  expect(lined(`${pic}<b>a</b><b>b</b><b>c</b>`, 3)).toBe('');
  expect(lined(`${pic}<b>a</b><b>b</b><b>c</b>`)).toBe(' pics'); // a day of the log
  expect(lined('<b>a</b>')).toBe('');
});
it('knows a dish of the app by its main dish, whatever it was logged with', () => {
  expect(linePic([e('Boiled soybeans, toned milk and banana', { plan: 'Boiled soybeans, toned milk and banana' })])).toContain('boiled-soybeans');
});
// The pictures are cut out and stand whole on the wall, so a tall glass needs no cut of its own any more (owner, 31 December 2026, on the look with it: "Yes this looks good").
it('takes the large picture where it is large, and the small one for a list', () => {
  expect(picOf({ title: 'Matar paneer' }, 'pbig')).toMatch(/class="dpic pbig" src="[^"]*dishes\/matar-paneer/);
  expect(picOf({ title: 'Matar paneer' }, 'psm')).toMatch(/class="dpic psm" src="[^"]*foodpics\/matar-paneer/);
});
it('lines the names of a meal up once one of its lines has a picture', () => {
  const day = [e('Idli'), e('Something nobody drew', { id: 'e2' })];
  expect(mealRows(day)).toContain('<div class="flm pics">');
  expect(mealRows([day[1]])).toContain('<div class="flm">');
});
it('gives a favourite the picture of its food too', () => {
  const fav = (name: string) => favRow({ id: 'f1', name, t: 1, es: [e(name)] } as unknown as Fav, 'favnow', 'Add', () => '');
  expect(fav('Masala chai')).toMatch(/<span class="mpic ofrow" aria-hidden="true"><img src="[^"]*chai/);
  // One nobody drew has the covered bowl, so the names stay in line.
  expect(fav('Something nobody drew')).toMatch(/<span class="mpic ofrow" aria-hidden="true"><img src="[^"]*katori/);
});
it('keeps the word of the star for a screen reader where only the star is seen', () => {
  setState(defaultState());
  expect(favButton([e('Idli')], 'efav', true)).toContain('<span class="sr">Favourite</span>');
  expect(favButton([e('Idli')], 'efav')).toContain('<span>Favourite</span>');
});
