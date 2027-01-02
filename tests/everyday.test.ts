import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { EVERYDAY_NAMES, everyday } from '../src/everyday';
import { setDB, namedFoods, defaultGrams } from '../src/foods';
import { shortName, shownName } from '../src/names';
import { SLOTS } from '../src/state';
import { vegMark } from '../src/vegmark';
import { foodUrl } from '../src/views/dishpic';

// What the log sheet offers until the person has foods of their own there: everyday foods of the meal, each with a picture.
beforeAll(() => setDB(JSON.parse(readFileSync('public/foods.json', 'utf8'))));

describe('the everyday foods of the log sheet', () => {
  it('are all in the food database, by the very name they are looked up with', () => {
    const by = namedFoods(EVERYDAY_NAMES);
    expect(EVERYDAY_NAMES.filter((n) => !by.has(n))).toEqual([]);
  });
  it('have a picture each, and it is there', () => {
    const none = [...namedFoods(EVERYDAY_NAMES).values()].filter((f) => {
      const url = foodUrl(f);
      return !url || !existsSync(url.replace(/^\//, '').replace(/\?.*$/, ''));
    });
    expect(none.map((f) => f.name)).toEqual([]);
  });
  it('fill the nine places of every meal for whoever eats eggs, and leave no one with an empty page', () => {
    for (const slot of SLOTS) {
      for (const diet of ['nonveg', 'egg', 'veg'] as const) expect(everyday(slot, diet).length, `${slot} ${diet}`).toBeGreaterThanOrEqual(9);
      expect(everyday(slot, 'jain').length, `${slot} jain`).toBeGreaterThanOrEqual(4);
    }
  });
  it('are only what somebody eats: no meat or egg for a vegetarian, no onion, garlic or roots for a Jain, nothing left out', () => {
    for (const slot of SLOTS) {
      expect(everyday(slot, 'veg').every((f) => vegMark(f) === 'v'), slot).toBe(true);
      expect(everyday(slot, 'egg').some((f) => vegMark(f) === 'n'), slot).toBe(false);
      expect(everyday(slot, 'jain').some((f) => /onion|garlic|potato|samosa|chapati|dosa|poha|upma/i.test(f.name) && !f.jain), slot).toBe(false);
    }
  });
  // The words of the list were written for the names of the app's dishes: "Milk, whole" and chai were still offered to somebody who leaves out milk.
  it('leave out what somebody leaves out, also where the name does not say that it is in there', () => {
    const names = (slot: 'b' | 'l' | 's' | 'd', ...out: string[]) => everyday(slot, 'nonveg', out).map((f) => f.name).join('|');
    expect(names('b')).toMatch(/Chai[\s\S]*Milk, whole/);
    expect(names('b', 'milk')).not.toMatch(/Chai|Milk, whole/);
    expect(names('l', 'curd')).not.toMatch(/Yogurt|Raita|Buttermilk/);
    expect(names('l', 'paneer', 'chicken')).not.toMatch(/Paneer|Chicken/i);
    expect(names('s', 'nuts', 'peanuts', 'egg')).not.toMatch(/Almond|Peanut|Egg/);
  });
  it('start with one helping and a name short enough for a tile', () => {
    for (const f of namedFoods(EVERYDAY_NAMES).values()) {
      expect(defaultGrams(f), f.name).toBeLessThan(400);
      expect(shortName(shownName(f)).length, f.name).toBeLessThanOrEqual(24);
    }
  });
});
