import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { wantsSearchFocus } from '../src/searchfocus';

describe('food search focus', () => {
  it('opening the log sheet for a meal does not focus the search box', () => {
    expect(wantsSearchFocus('open')).toBe(false);
  });
  it('Search food focuses it', () => {
    expect(wantsSearchFocus('search')).toBe(true);
  });
  it('the + after a typed search focuses it, but not after the quick list', () => {
    expect(wantsSearchFocus('quick', 'dal')).toBe(true);
    expect(wantsSearchFocus('quick', '')).toBe(false);
  });
  it('going back focuses it only when a search was being typed', () => {
    expect(wantsSearchFocus('back', '')).toBe(false);
    expect(wantsSearchFocus('back', 'egg')).toBe(true);
  });
  it('openLog does not focus on open and the + menu Search food asks for it', () => {
    expect(readFileSync('src/views/quick.ts', 'utf8')).toMatch(/qsearch: \(\) => openLog\(slotNow\(\), logDay\(\), true\)/);
    expect(readFileSync('src/views/food.ts', 'utf8')).not.toMatch(/openSheet\('food'\);\n\s*focusSoon/);
  });
});
