import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The food search box tells people how many foods there are. It must not fall behind the database when
// `npm run data` adds foods, and it must never claim more than the database holds.
const foods = (): number => JSON.parse(readFileSync('public/foods.json', 'utf8')).f.length;
const shown = (): number => {
  const m = readFileSync('src/views/food.ts', 'utf8').match(/'Search ([\d,]+)\+ foods'/);
  if (!m) throw new Error('food search placeholder not found');
  return Number(m[1].replace(/,/g, ''));
};

describe('food count in the search box', () => {
  it('is the database size rounded down to a thousand', () => {
    expect(shown()).toBe(Math.floor(foods() / 1000) * 1000);
  });
});
