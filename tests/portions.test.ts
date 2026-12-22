import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { getFood, setDB } from '../src/foods';
import { cleanFood } from '../src/state';
import { portionName } from '../src/util';

/* The food database was built with 40 letters of each portion's name, so 139 of them end in the middle of a note or a word, and
   a name that long is wider than the sheet: with 44 foods on a 360 px phone the amount screen could be pushed sideways. */
describe('a portion cut off at 40 letters', () => {
  it('loses the note that never ends', () => {
    expect(portionName('1 leg (Sum of drumstick+thigh+back meat ')).toBe('1 leg');
    expect(portionName('7 sausages (drained contents from can, n')).toBe('7 sausages');
    expect(portionName('5 crackers, regular size, round (1 servi')).toBe('5 crackers, regular size, round');
    expect(portionName('3 oz with bone, cooked (yield after bone')).toBe('3 oz with bone, cooked');
    expect(portionName('1 potato large (3" to 4-1/4" dia.')).toBe('1 potato large');
  });
  it('loses the word it stops in, back to the last comma or bracket when there is one', () => {
    expect(portionName('1 can drained solids, bone and skin remo')).toBe('1 can drained solids');
    expect(portionName('1 microwavable tub, regular size, prepar')).toBe('1 microwavable tub, regular size');
    expect(portionName('1 bottle (16.9 fl oz) filled with tap wa')).toBe('1 bottle (16.9 fl oz)');
    expect(portionName("1 Jenny's Cuisine Fruit and Nut Snack Ba")).toBe("1 Jenny's Cuisine Fruit and Nut Snack");
    expect(portionName('1 fl oz assumed specific gravity of hone')).toBe('1 fl oz assumed specific gravity');
    expect(portionName('1 large rectangular piece or 2 squares o')).toBe('1 large rectangular piece or 2 squares');
    // cut between two words: every word is whole
    expect(portionName('1 regular or small piece/slice, 1 layer ')).toBe('1 regular or small piece/slice, 1 layer');
  });
  it('has no stray comma or spaces inside its brackets', () => {
    expect(portionName('1 cup,')).toBe('1 cup');
    expect(portionName('1 serving ( 3 oz )')).toBe('1 serving (3 oz)');
  });
  it('stays as it is when it is whole', () => {
    for (const l of ['1 cup', '1 roti (36 g)', '1/4 cup, raw (equivalent to 1 large egg)', '1 serving medium 21 fl oz,  without ice', '1 bowl (150 g)', '1 Swanson Salisbury Steak Dinner (11 oz)', '1 serving (3 heaping tsp or 1 envelope)', '(', ''])
      expect(portionName(l), l).toBe(l);
  });
  it('is whole for every food of the database, and never there twice', () => {
    const all = setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
    let n = 0;
    for (const f of all) {
      const seen = new Set<string>();
      for (const [l, g] of f.portions) {
        n++;
        expect(l.trim().length, f.name).toBeGreaterThan(2);
        if (/\([^)]*$|[\s,(]$|\s(of|with|to|or|and)$/.test(l)) throw new Error(`"${l}" of ${f.name} is cut off`);
        if (seen.has(`${l}|${g}`)) throw new Error(`"${l}" is there twice for ${f.name}`);
        seen.add(`${l}|${g}`);
      }
    }
    expect(n).toBeGreaterThan(25000);
    const leg = all.find((f) => f.name === 'Chicken, broilers or fryers, leg, meat only, cooked, roasted')!;
    expect(getFood(leg.id)!.portions.map(([l]) => l)).toContain('1 leg');
  });
  it('is mended in a food already saved on the phone too', () => {
    const f = cleanFood({ id: 1, name: 'Chicken leg', src: 's', v: [174, 24], portions: [['1 leg (Sum of drumstick+thigh+back meat ', 199], ['3 oz', 85]] })!;
    expect(f.portions).toEqual([['1 leg', 199], ['3 oz', 85]]);
  });
});

describe('a long chip', () => {
  it('goes on two lines inside the sheet, not out of its side', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.chips\.wrapc>\.chip\{[^}]*max-width:100%/);
  });
});
