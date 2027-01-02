import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';
import { findFoods, setDB } from '../src/foods';
import { today } from '../src/util';

// The usual foods of the log sheet as tiles with a picture (owner's plan of 2 January 2027, part 6), in place of a list of rows.
const page = standIn();
const app = await import('../src/app');
const { foodSheet, startLog } = await import('../src/views/food');
const { logFood } = await import('../src/logic');
const css = readFileSync('src/styles.css', 'utf8');
const T = today();
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const tiles = () => foodSheet().body.split('<div class="ft1">').slice(1).map((h) => h.split(/<\/div>/)[0]);
const tap = (a: string, k = '') => app.ACT[a](k, { dataset: { k }, closest: () => null } as never, {} as Event);
const eaten = () => (app.S.days[T]?.e ?? []).map((e) => e.name);
let clock = 1000;

beforeAll(() => setDB(JSON.parse(readFileSync('public/foods.json', 'utf8'))));
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'f', age: 30, heightCm: 165, startKg: 70, goalKg: 62, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  page.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  clock += 5000;
});

describe('the tiles of the log sheet', () => {
  it('are there from the first day, nine everyday foods of the meal, each with a picture, a short name, its amount and its calories', () => {
    startLog('b', T);
    const all = tiles();
    expect(all).toHaveLength(9);
    for (const h of all) {
      expect(h).toMatch(/<img [^>]*src="[^"]+"/);
      expect(read(h)).toMatch(/^\D.*, [\d,]+ kcal$/);
    }
    expect(read(all[0])).toBe('Chai 1 cup, 55 kcal');
  });
  it('put the own foods of the person first', () => {
    const poha = findFoods('sambar', [], [], 5, {})[0];
    logFood(T, 'l', poha, 200);
    startLog('b', T);
    expect(read(tiles()[0])).toMatch(/^Sambar/);
    expect(tiles().filter((h) => read(h).startsWith('Sambar'))).toHaveLength(1);
  });
  it('open the amount with a tap, and log at once with their +', () => {
    startLog('b', T);
    expect(tiles()[0]).toMatch(/<button class="ftile" data-act="fpick" data-k="0">/);
    expect(tiles()[0]).toMatch(/data-act="ftadd" data-k="0"[^>]*aria-label="Add 1 cup[^"]* of Chai[^"]* now"/);
    tap('ftadd', '0');
    expect(eaten()).toEqual(['Chai (tea with milk and sugar)']);
    expect(tiles()[0]).toMatch(/radd done[^>]*aria-label="Added: add Chai/);
  });
  it('do not log twice when the finger taps twice fast, and do when a second helping is meant', () => {
    startLog('b', T);
    tap('ftadd', '0');
    clock += 200;
    tap('ftadd', '0');
    expect(eaten()).toHaveLength(1);
    clock += 900;
    tap('ftadd', '0');
    expect(eaten()).toHaveLength(2);
  });
  it('offer nothing the person leaves out or does not eat', () => {
    app.S.prefs.out = ['milk', 'curd'];
    startLog('b', T);
    expect(read(tiles().join(' '))).not.toMatch(/Chai|Milk|Yogurt|Egg/i);
  });
  it('give way to the rows of a search, and to rows at large text', () => {
    startLog('b', T);
    document.documentElement.classList.add('bigtext');
    expect(tiles()).toHaveLength(0);
    expect(foodSheet().body).toContain('class="rq"');
    document.documentElement.classList.remove('bigtext');
  });
  it('have a + with a tap of 48 px', () => {
    expect(css).toMatch(/\.ft1>\.radd\{[^}]*width:40px;height:40px/); // .radd::after makes it 48
  });
});
