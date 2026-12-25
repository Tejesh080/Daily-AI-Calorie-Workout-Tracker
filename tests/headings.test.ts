import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { mealPages } from './mealpages';

// A screen reader user moves through a screen by its headings, so each screen needs one outline: h1 for the
// screen (the header title), h2 for each group, h3 for a card inside a group, and no level skipped on the way down.
const levels = (html: string) => [...html.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
const jumps = (ls: number[], from: number) => {
  const bad: string[] = [];
  let prev = from;
  for (const l of ls) {
    if (l > prev + 1) bad.push(`h${prev} then h${l}`);
    prev = l;
  }
  return bad;
};

async function load() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    await (await import('../src/views/dishpic')).loadPictures();
    return {
      ...(await import('../src/views/today')),
      ...(await import('../src/views/meals')),
      ...(await import('../src/views/train')),
      ...(await import('../src/views/progress')),
      ...(await import('../src/views/shop')),
      ...(await import('../src/views/settings')),
      ...(await import('../src/views/water')),
      ...(await import('../src/views/weight')),
    };
  } finally {
    vi.unstubAllGlobals();
  }
}

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  setState(s);
});

describe('header', () => {
  it('has the screen title as the one h1', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html).toMatch(/<h1 id="ttitle"/);
    expect(html).not.toMatch(/<b id="ttitle"/);
  });
  it('titles every sheet with an h2', () => {
    expect(readFileSync('src/app.ts', 'utf8')).toContain('<h2 id="sheet-t"');
  });
});

describe('tab outlines', () => {
  it('start under the h1 and never skip a level', async () => {
    const v = await load();
    // A list with something on it: an empty one is a sentence and a button, and the screen's title is heading enough.
    S.shop.items = [{ id: 'i-1', name: 'Soap', qty: '1', store: 'Local kirana', product: '', pack: null, use: 1 }];
    const tabs: Record<string, () => string> = { today: v.vToday, meals: v.vMeals, train: v.vTrain, progress: v.vProgress, shop: v.vShop, settings: v.vSettings, welcome: v.vWelcome };
    for (const [name, fn] of Object.entries(tabs)) {
      const ls = levels(fn());
      expect(ls.length, name).toBeGreaterThan(0);
      expect(ls.includes(1), `${name} has a second h1`).toBe(false);
      expect(jumps(ls, 1), name).toEqual([]);
    }
    (await mealPages()).pages((name, draw) => {
      const ls = levels(draw());
      expect(ls.length, name).toBeGreaterThan(0);
      expect(ls.includes(1), `${name} has a second h1`).toBe(false);
      expect(jumps(ls, 1), name).toEqual([]);
    });
  });
  it("puts a card's title in the card, one level under the screen's", async () => {
    const v = await load();
    const html = v.vTrain();
    expect(html).toMatch(/<div class="card nextup"><h2>Next: /);
    // A card that is one big button cannot hold a heading element: its heading stands before it, for screen readers.
    expect(html).toMatch(/<h2 class="sr">Your plan<\/h2><button class="card planc"/);
  });
});

describe('sheet outlines', () => {
  it('put groups under the sheet title at h3', async () => {
    const v = await load();
    const sheets = [v.nutritionSheet('n'), v.nutritionSheet('m'), v.waterSheet(), v.weightSheet('2026-11-28')].map((s) => (typeof s === 'string' ? s : s.body));
    for (const body of sheets) expect(jumps([2, ...levels(body)], 1)).toEqual([]);
  });
});
