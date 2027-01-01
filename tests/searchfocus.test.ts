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
  it('“Add and pick another” after a typed search focuses it, but not after a food of the tiles', () => {
    expect(wantsSearchFocus('more', 'dal')).toBe(true);
    expect(wantsSearchFocus('more', '')).toBe(false);
  });
  it('going back focuses it only when a search was being typed', () => {
    expect(wantsSearchFocus('back', '')).toBe(false);
    expect(wantsSearchFocus('back', 'egg')).toBe(true);
  });
  it('the + opens the sheet without the keyboard over it; only what says Search asks for it', () => {
    const quick = readFileSync('src/views/quick.ts', 'utf8');
    expect(quick).toContain('quickadd: () => openLog(slotNow(), logDay(), { plus: true }),');
    expect(quick).toContain('qsearch: () => openLog(slotNow(), logDay(), { search: true }),');
    expect(readFileSync('src/views/food.ts', 'utf8')).toContain("if (wantsSearchFocus(o.search ? 'search' : 'open')) focusSoon('#fq');");
  });
});
