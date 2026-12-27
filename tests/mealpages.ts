// Every page and sheet Meals can show, for the tests that look at all screens: with one part of it on show, a fault in the
// other went unseen. It changes the state as it goes, so it comes last.
import { vi } from 'vitest';

/** Draws each page in turn: `run` gets its name and a function that draws it. */
export async function mealPages() {
  const app = await import('../src/app'),
    meals = await import('../src/views/meals'),
    explore = await import('../src/views/explore'),
    { menu } = await import('../src/menu');
  if (typeof document === 'undefined') vi.stubGlobal('document', { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null });
  /** Some of these tests have no page to put a change on: what is drawn afterwards is what counts. */
  const quietly = (f: () => void) => {
    try {
      f();
    } catch {
      /* no page */
    }
  };
  const tap = (a: string, k = '') => quietly(() => app.ACT[a](k, {} as never, {} as never));
  const part = (k: 'explore' | 'saved') => {
    meals.resetMeals();
    app.S.prefs.meals = k;
  };
  return {
    pages(run: (name: string, draw: () => string) => void) {
      part('explore');
      run('Explore', meals.vMeals);
      explore.setSearch('paneer');
      run('a search in Explore', meals.vMeals);
      explore.setSearch('no such dish');
      run('a search that finds nothing', meals.vMeals);
      explore.setSearch('chicken');
      run('a search for what they do not eat', meals.vMeals);
      part('explore');
      run('all dishes', explore.vDishes);
      quietly(() => explore.pickList('dxmeal', 'd'));
      quietly(() => explore.pickList('dxsort', 'kcal'));
      run('a list of dishes', explore.vDishes);
      for (const k of ['fit d', 'k:paneer', 'k:dal l']) {
        tap('dishes', k);
        run(`the list ${k}`, explore.vDishes);
      }
      part('saved');
      run('Saved', meals.vMeals);
    },
    /** Opens each sheet of Meals as a tap would, then calls `run` with its name. */
    sheets(run: (name: string) => void) {
      const dish = menu()[0].name;
      tap('mdish', dish);
      run('menudish');
      tap('exeats');
      run('eats');
      quietly(() => app.closeSheet());
    },
  };
}
