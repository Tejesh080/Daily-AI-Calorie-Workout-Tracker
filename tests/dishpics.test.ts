import { readFileSync, readdirSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { EATS, splitName } from '../src/menu';
import { planFor } from '../src/data/plan';
import { picName, picOf, picUrl } from '../src/views/dishpic';

// The pictures of the dishes are made by the owner and dropped into src/dishes/. A file with a slip in its name would show
// nowhere and nobody would know, so every file has to belong to a dish, and the list in docs/DISH_IMAGES.md to be whole.
const titles = [...new Set(EATS.nonveg.flatMap((d) => planFor(d).flat().map((m) => splitName(m.name)[0])))];
const files = readdirSync('src/dishes').filter((f) => f !== '.gitkeep');

it('a file is found by the name of the main dish, whatever comes with it, and a dish without one shows nothing', () => {
  const some = { '../dishes/paneer-tikka.webp': '/assets/paneer-tikka-1.webp' };
  expect(picUrl('Paneer tikka', some)).toBe('/assets/paneer-tikka-1.webp');
  expect(picOf({ title: 'Paneer tikka' }, 'psm', some)).toBe('<img class="dpic psm" src="/assets/paneer-tikka-1.webp" alt="" loading="lazy" decoding="async">');
  expect(picOf({ title: 'Paneer' }, 'psm', some)).toBe('');
  expect(picOf({ title: 'Paneer tikka' }, 'psm', {})).toBe('');
});
it('no two dishes share a file name', () => {
  expect(new Set(titles.map(picName)).size).toBe(titles.length);
});
it('every file belongs to a dish and is small enough for a phone', () => {
  const names = new Set(titles.map(picName));
  for (const f of files) {
    expect(f, f).toMatch(/^[a-z0-9-]+\.(webp|jpg|jpeg|png)$/);
    expect(names.has(f.replace(/\.\w+$/, '')), `${f} is the name of no dish`).toBe(true);
    expect(statSync(`src/dishes/${f}`).size, `${f} is over 150 KB`).toBeLessThan(150_000);
  }
});
it('the list of names to make is whole', () => {
  const doc = readFileSync('docs/DISH_IMAGES.md', 'utf8');
  expect(titles.filter((t) => !doc.includes(`\`${picName(t)}\``))).toEqual([]);
});
