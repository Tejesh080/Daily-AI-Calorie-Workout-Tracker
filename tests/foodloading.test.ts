import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// Found on 22 December 2026: a recipe opened from Meals before the food list was read said "No match" to everything, for good.
const page = standIn();
const app = await import('../src/app');
await import('../src/views/recipe');

it('searching ingredients says foods are loading, and shows them once they are there', async () => {
  app.setState(defaultState());
  let give = () => {};
  vi.stubGlobal('fetch', () => new Promise((res) => (give = () => res({ ok: true, json: async () => JSON.parse(readFileSync('public/foods.json', 'utf8')) }))));
  app.ACT.recipe('', {} as HTMLElement, {} as Event);
  page.type('rq', 'rajma');
  const found = () => page.byId('rres')!.innerHTML;
  await vi.waitFor(() => expect(found()).toContain('Loading foods'));
  expect(found()).not.toContain('No match');
  give();
  await vi.waitFor(() => expect(found()).toContain('data-act="radd"'), 5000);
});
