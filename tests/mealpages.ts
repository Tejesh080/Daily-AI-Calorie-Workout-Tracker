// Every page and sheet Meals can show, for the tests that look at all screens: with one part of it on show, a fault in the
// other two went unseen. It changes the state as it goes (a plan is started, paused and taken away), so it comes last.
import { vi } from 'vitest';

/** Draws each page in turn: `run` gets its name and a function that draws it. */
export async function mealPages() {
  const app = await import('../src/app'),
    meals = await import('../src/views/meals'),
    explore = await import('../src/views/explore'),
    { menu } = await import('../src/menu'),
    { pausePlan, startPlan } = await import('../src/mealplan');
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
  const part = (k: 'explore' | 'plan' | 'saved') => {
    meals.resetMeals();
    app.S.prefs.meals = k;
  };
  const planned = () => {
    if (app.S.mealplan) delete app.S.mealplan.off;
    else startPlan(false);
    part('plan');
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
      planned();
      run('My plan, the day', meals.vMeals);
      tap('mpweek');
      run('My plan, the week', meals.vMeals);
      tap('mpday', app.S.mealplan!.from);
      run('My plan, its first day', meals.vMeals);
      const was = app.S.mealplan;
      pausePlan();
      part('plan');
      run('My plan, paused', meals.vMeals);
      app.S.mealplan = undefined;
      part('plan');
      app.S.shop.items.push({ id: 'i-mealpages', name: 'Soap', qty: '', store: '', product: '', pack: 0, use: 1 });
      run('My plan, none yet', meals.vMeals);
      app.S.shop.items.pop();
      app.S.mealplan = was;
      delete app.S.mealplan!.off;
      part('saved');
      run('Saved', meals.vMeals);
    },
    /** Opens each sheet of Meals as a tap would, then calls `run` with its name. */
    sheets(run: (name: string) => void) {
      const dish = menu()[0].name;
      planned();
      tap('mdish', dish);
      run('menudish');
      tap('dplan');
      run('toplan');
      tap('pdish', 'd');
      run('menudish');
      tap('dswap');
      run('pickdish');
      tap('padd', 'd');
      run('pickdish');
      tap('mpset');
      run('mpset');
      tap('exeats');
      run('eats');
      quietly(() => app.closeSheet());
    },
  };
}
