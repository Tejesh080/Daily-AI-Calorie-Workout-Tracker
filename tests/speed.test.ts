import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDB, dbReady, getFood, search, setDB } from '../src/foods';

// A cheap phone must never freeze while the food database is read in the background: the search index is built in
// slices, with a pause between each so a tap can be handled, and the database only counts as ready once it is whole.
const raw = () => JSON.parse(readFileSync('public/foods.json', 'utf8'));

describe('building the food database in slices', () => {
  it('gives the same foods and search results as building it in one go', async () => {
    const whole = setDB(raw()).map((f) => f.id);
    const hits = search('paneer tikka').map((f) => f.id);
    let pauses = 0;
    const sliced = await buildDB(raw(), async () => void pauses++, 2000);
    expect(sliced.map((f) => f.id)).toEqual(whole);
    expect(search('paneer tikka').map((f) => f.id)).toEqual(hits);
    expect(getFood(whole[100])?.id).toBe(whole[100]);
    expect(pauses).toBeGreaterThanOrEqual(Math.floor(whole.length / 2000));
  });

  it('is not ready until the last slice is done, so search never sees half a database', async () => {
    setDB({ ...raw(), f: [] });
    const seen: boolean[] = [];
    let first = true;
    await buildDB(raw(), async () => {
      if (first) {
        // The pause before the first slice: nothing built yet, and the old (empty) database is still the one in use.
        first = false;
        expect(search('dal')).toEqual([]);
      }
      seen.push(dbReady() && search('dal').length > 0);
    }, 3000);
    expect(seen.every((s) => !s)).toBe(true);
    expect(search('dal').length).toBeGreaterThan(0);
  });

  it('refuses a database from another app version before doing any work', async () => {
    const bad = { ...raw(), n: ['kcal'] };
    await expect(buildDB(bad, async () => {}, 2000)).rejects.toThrow(/columns/);
  });
});

describe('code the first screen does not need', () => {
  // The AI sheet, importing from other apps and the food log export load when first used (and are fetched in idle
  // time after start, so the web app still has them offline). A static import would put them back in the start-up
  // bundle that every phone parses before showing Today.
  const LAZY: [string, RegExp][] = [
    ['src/views/quick.ts', /from '\.\/ai'/],
    ['src/views/pro.ts', /from '\.\/ai'/],
    ['src/views/settings.ts', /from '\.\.\/importcsv'|from '\.\.\/export'/],
    ['src/main.ts', /from '\.\/views\/ai'|from '\.\/importcsv'|from '\.\/export'/],
    ['src/views/dishpic.ts', /from '\.\.\/dishart'/],
  ];
  it.each(LAZY)('%s loads them only when needed', (file, re) => {
    expect(readFileSync(file, 'utf8')).not.toMatch(re);
  });
  it('loads later only what nothing has at the start: the build warned that an import() of the Today screen did nothing', () => {
    const files = readdirSync('src', { recursive: true }).map((f) => `src/${String(f).replace(/\\/g, '/')}`).filter((f) => f.endsWith('.ts')),
      named = (re: RegExp) => files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(re)].map((m) => [f, posix.join(posix.dirname(f), m[1])]));
    const start = new Set(named(/^import (?!type )[^;]*? from '(\.[^']+)';/gm).map(([, to]) => to)),
      later = named(/(?<!typeof )import\('(\.[^']+)'\)/g);
    expect(later.length).toBeGreaterThan(8);
    expect(later.filter(([, to]) => start.has(to))).toEqual([]);
  });
  it('fetches them in idle time after start', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    for (const m of ['./views/ai', './importcsv', './export']) expect(main).toContain(`import('${m}')`);
    expect(main).toMatch(/idle\(\(\) => Promise\.all\(\[[^\]]*loadPictures\(\)\]\)/);
  });
});
