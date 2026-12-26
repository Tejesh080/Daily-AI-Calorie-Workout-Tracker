import { expect, it, vi } from 'vitest';
import type { Entry } from '../src/state';
import { linePic, picOf } from '../src/views/dishpic';

// A photo of the person's own is looked up after the line is drawn, and put into the page.
vi.stubGlobal('document', { querySelectorAll: () => [] });

// What stands at the start of a line of the log, and which size of a dish's picture goes where (src/views/dishpic.ts).
const e = (name: string, more = {}) => ({ id: 'e1', slot: 'l', name, fid: null, g: 100, v: [], t: 1, ...more }) as unknown as Entry;

it('takes the person’s own photo first, then the app’s picture, and a tap on that does what the row does', () => {
  expect(linePic([e('Pasta in tomato sauce')], 'entry', 'e1')).toMatch(/^<span class="mpic" data-act="entry" data-k="e1" aria-hidden="true"><img src="[^"]*pasta-red-sauce[^"]*" alt=""/);
  expect(linePic([e('Pasta in tomato sauce', { pic: 'p-abc' })], 'entry', 'e1')).toContain('data-act="photo"');
  expect(linePic([e('Something nobody drew')], 'entry', 'e1')).toBe('');
});
it('goes by the name of a meal that was read as one, not by one of its foods', () => {
  expect(linePic([e('Oats'), e('Whey')], 'dish', 'd1', 'Oats with whey and milk')).toContain('oatmeal-porridge');
  expect(linePic([e('Oats'), e('Whey')], 'dish', 'd1', 'Sunday special')).toBe('');
});
it('knows a dish of the app by its main dish, whatever it was logged with', () => {
  expect(linePic([e('Boiled soybeans, toned milk and banana', { plan: 'Boiled soybeans, toned milk and banana' })], 'entry', 'e1')).toContain('boiled-soybeans');
});
it('cuts what is in a tall glass less, and takes the small picture for a list', () => {
  expect(picOf({ title: 'Protein shake in water' }, 'pbig')).toContain('class="dpic pbig tall"');
  expect(picOf({ title: 'Matar paneer' }, 'pbig')).toMatch(/class="dpic pbig" src="[^"]*dishes\/matar-paneer/);
  expect(picOf({ title: 'Matar paneer' }, 'psm')).toMatch(/class="dpic psm" src="[^"]*foodpics\/matar-paneer/);
});
