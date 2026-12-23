import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';

// Every screen of the log sheet opens at its top. A search moves its box to the top of the sheet (boxToTop() in
// src/keyboard.ts), and the food tapped next kept that place: the box for the amount stood out of sight above it, and
// for a food far down the list the calories and the Add button did too. Found in a review on 22 December 2026.
vi.mock('../src/native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), haptic: () => {} }));
const page = standIn();
const app = await import('../src/app');
const { openLog, selectedFood, setQuery } = await import('../src/views/food');
const { setDB } = await import('../src/foods');

const sheetBody = () => page.doc.querySelector('.sheet-b')!;
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);

beforeAll(() => setDB(JSON.parse(readFileSync(new URL('../public/foods.json', import.meta.url), 'utf8'))));
beforeEach(() => {
  page.doc.activeElement = null;
  app.setState(defaultState());
  openLog('l');
  setQuery('paneer');
  app.renderSheet();
  sheetBody().scrollTop = 640; // the search box is at the top, and the person looked further down the list
});

describe('a screen of the log sheet', () => {
  it('shows the amount box of the food tapped after a search', () => {
    act('fpick', '7');
    expect(selectedFood()).toBeTruthy();
    expect(page.html()).toContain('id="fg"');
    expect(sheetBody().scrollTop).toBe(0);
  });
  it.each(['quick', 'custom', 'scan'])('opens %s at its top', (mode) => {
    act('fmode', mode);
    expect(sheetBody().scrollTop).toBe(0);
  });
});
