import { buildRecipe } from '../src/recipe';
import type { Food } from '../src/foods';
import type { NVec } from '../src/nutrients';

/** Foods saved as one meal, as "Save as meal" made them until 27 December 2026: such meals are still among people's own foods. */
export const mealFromEntries = (id: string, name: string, foods: { name: string; fid: number | string; g: number; v: NVec }[]): Food | null =>
  buildRecipe(id, name, foods.map((e) => ({ f: { id: e.fid, name: e.name, src: 'u', v: e.v.map((x) => (x == null ? null : (x / e.g) * 100)), portions: [] }, g: e.g })), 1, null);
