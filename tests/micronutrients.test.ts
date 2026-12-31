import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Entry, type Slot } from '../src/state';
import { NKEYS, zero, type NKey } from '../src/nutrients';
import { setDB } from '../src/foods';

// The vitamins and minerals (the owner, 27 December 2026: "change the nutrients option to micro nutrition and make its
// interface better"): tiles that fill, a dial, and a page for each nutrient with what it came from and what has a lot of it.
const page = standIn();
const app = await import('../src/app');
const { nutrientSheet, nutritionSheet } = await import('../src/views/nutrition');
const { microDial, microList, microTiles, MINERALS, VITAMINS } = await import('../src/views/micro');
const { EVERYDAY, sourcesOf } = await import('../src/sources');
const { SET_ICON } = await import('../src/views/seticons');
const { nutrientSeries } = await import('../src/foodlog');
const { resetTweens } = await import('../src/motion');
setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));

const T = '2026-12-21';
const vec = (o: Partial<Record<NKey, number>>, rest: number | null = 0) => NKEYS.map((k) => o[k] ?? rest);
const ate = (id: string, name: string, o: Partial<Record<NKey, number>>, slot: Slot = 'l', rest: number | null = 0): Entry => ({ id, slot, name, fid: 1, t: Date.now(), g: 100, v: vec({ kcal: 200, ...o }, rest) });
const read = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: {} } as unknown as HTMLElement, {} as Event);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 13, 0), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
  resetTweens();
  page.clear();
});

describe('the tiles', () => {
  it('hold all twenty with a target, each once, in groups that fill their rows', () => {
    const mins = microList(zero()).filter((m) => m.kind === 'min').map((m) => m.key);
    expect([...VITAMINS, ...MINERALS].sort()).toEqual([...mins].sort());
    expect([VITAMINS.length % 4, VITAMINS.length % 3, MINERALS.length % 2]).toEqual([0, 0, 0]);
  });
  it('are read out by name, however far, and the amount; the sign on them is only for the eye', () => {
    const t = microTiles(microList(vec({ vitC: 40, iron: 19 })), VITAMINS);
    expect(read(t)).toContain('C Vitamin C , 40 mg of 80 mg, 50%');
    expect(t).toContain('<b aria-hidden="true">C</b>');
    expect(read(microTiles(microList(vec({ iron: 19 })), MINERALS, true))).toContain('Fe Iron , 19 mg of 19 mg, Reached');
  });
  // The owner on 27 December 2026: "not only says that you have reached the limit, but also could say how much mg have they consumed".
  it('show how much the day has had, on each of them, reached or not, and nothing in its place where nobody knows', () => {
    const v = vec({ calcium: 1948, vitC: 40, vitB12: 3 }),
      all = microTiles(microList(v, new Set<NKey>(['zinc'])), VITAMINS) + microTiles(microList(v, new Set<NKey>(['zinc'])), MINERALS, true);
    expect([...all.matchAll(/<em class="num">/g)]).toHaveLength(19);
    expect(all).toContain('<em class="num">1,948&nbsp;mg</em>');
    expect(all).toContain('<em class="num">40&nbsp;mg</em>');
    expect(all).toContain('<em class="num">3.0&nbsp;µg</em>');
    expect(all).toMatch(/data-k="zinc">(?:(?!<\/button>).)*<small class="num">Not known<\/small>/);
  });
  it('never say a round hundred for what was not reached, and tell a trace from nothing', () => {
    const t = (n: number) => read(microTiles(microList(vec({ vitC: n })), ['vitC']));
    expect(t(79.4)).toContain('98%');
    expect(t(0.4)).toContain('Under 1%');
    expect(t(0)).toContain('0%');
  });
  it('and the dial has a petal for each, bright only when reached', () => {
    const d = microDial(microList(vec({ vitC: 80, iron: 9.5 })), 'x');
    expect([...d.matchAll(/<path d=/g)]).toHaveLength(20);
    expect([...d.matchAll(/class="v ok"/g)]).toHaveLength(1);
    expect(d).toMatch(/class="v" [^>]*data-tw="x-iron"/);
    expect(d).toContain('aria-hidden="true"');
  });
  it('have a slim tube each at the foot, full and ticked when reached, and none where nobody knows', () => {
    const t = (v: (number | null)[], gaps?: Set<NKey>) => microTiles(microList(v, gaps), ['vitC']);
    expect(t(vec({ vitC: 80 }))).toMatch(/class="tube"[\s\S]*<i class="pro"[\s\S]*class="mtk"/);
    expect(t(vec({ vitC: 40 }))).not.toContain('mtk');
    expect(t(zero(), new Set<NKey>(['vitC']))).not.toContain('class="tube');
  });
  it('are not there for a day without food', () => {
    expect(nutritionSheet('n').body).toContain('Nothing logged yet today.');
    expect(nutritionSheet('n').body).not.toContain('class="mt');
  });
});

describe('the page of a nutrient', () => {
  it('says how much, what is left, and which food it came from, the most first', () => {
    app.S.days[T] = { e: [ate('a', 'Roti', { iron: 2 }), ate('b', 'Dal', { iron: 6 }, 'd'), ate('c', 'Tea', { iron: 0 }), ate('d', 'My bar', {}, 's', null)] };
    const s = nutrientSheet('iron');
    expect(s.title).toBe('Iron');
    expect(read(s.body)).toMatch(/^8\.0 mg Target 19 mg a day 11 mg to go\. There may be more: for some foods it is not known\. Where it came from Dal Dinner, 100 g 6\.0 mg Roti Lunch, 100 g 2\.0 mg Not known for My bar\./);
    // A tap on a food opens it, to be put right.
    expect(s.body).toMatch(/data-act="entry" data-k="b"/);
    expect(s.body).not.toContain('data-k="c"');
  });
  it('speaks of a limit as a limit, and names no foods with a lot of it', () => {
    app.S.days[T] = { e: [ate('a', 'Pickle', { sodium: 2300 })] };
    const b = nutrientSheet('sodium').body;
    expect(read(b)).toMatch(/^2,300 mg Limit 2,000 mg a day 300 mg over the limit\./);
    expect(b).toContain('class="hero mno past"');
    expect(b).not.toContain('Foods with a lot of it');
    expect(read(nutrientSheet('sugar').body)).toMatch(/^0 g No target or limit set/);
  });
  it('shows five foods, and the rest on a tap', () => {
    app.S.days[T] = { e: Array.from({ length: 8 }, (_, i) => ate(`e${i}`, `Food ${i}`, { zinc: i + 1 })) };
    tap('nutr', 'zinc');
    const n = () => [...page.html().matchAll(/data-act="entry"/g)].length;
    expect(n()).toBe(5);
    tap('nmore');
    expect(n()).toBe(8);
    expect(page.html()).not.toContain('data-act="nmore"');
  });
  it('goes back to all of them, with its button and with the phone’s own', () => {
    app.S.days[T] = { e: [ate('a', 'Roti', { iron: 2 })] };
    tap('nutri', 'n');
    tap('nutr', 'iron');
    expect(page.html()).toContain('data-act="nutrback" aria-label="Back to Micronutrients"');
    vi.stubGlobal('Event', class { constructor(public type: string) {} });
    app.sheetBack();
    expect(app.sheet).toBe('nutrition');
    expect(page.html()).toContain('Micronutrients');
    app.sheetBack();
    expect(app.sheet).toBe(null);
  });
  it('has a chart of its own, with small amounts not rounded away, and omega-3 from both of its parts', () => {
    app.S.days['2026-12-20'] = { e: [ate('a', 'Egg', { vitB12: 1.1, epa: 0.05, dha: 0.1 })] };
    expect(nutrientSeries('vitB12', 7, T).avg).toBe(1.1);
    expect(nutrientSeries('omega3', 7, T).avg).toBe(150);
    app.S.days[T] = { e: [ate('b', 'Egg', { vitB12: 1.1 })] };
    expect(read(nutrientSheet('vitB12').body)).toContain('Daily average, vitamin B12 1.1 µg Target 2.2 µg, logged 1 of 7 days');
  });
});

describe('foods with a lot of a nutrient', () => {
  const names = (...a: Parameters<typeof sourcesOf>) => sourcesOf(...a).map((s) => s.called);
  it('are all in the database, each with a veg mark, and named once', () => {
    // Paneer has no number for potassium, so two of them are looked at.
    const all = [...sourcesOf('potassium', 1e-9, 'nonveg', [], 999), ...sourcesOf('calcium', 1e-9, 'nonveg', [], 999)];
    expect(all.length).toBeGreaterThan(80);
    expect(new Set(EVERYDAY.map((e) => e[2])).size).toBe(EVERYDAY.length);
    // A name the database does not have, or a food without a veg mark, would be missing here.
    expect(EVERYDAY.map((e) => e[2]).filter((n) => !all.some((s) => s.called === n))).toEqual([]);
  });
  it('come from the numbers of the database, best first', () => {
    expect(names('vitC', 80, 'veg').slice(0, 2)).toEqual(['Guava', 'Capsicum']);
    expect(names('calcium', 1000, 'veg').slice(0, 3)).toEqual(['Tofu', 'Milk', 'Buttermilk']);
    const s = sourcesOf('vitC', 80, 'veg')[0];
    expect(s.pct).toBe(Math.floor((s.f.v[NKEYS.indexOf('vitC')]! / 100) * s.g / 80 * 100));
  });
  it('are what this person eats: no fish for veg, no egg either, no roots for Jain food, nothing they leave out', () => {
    expect(names('vitB12', 2.2, 'nonveg')).toContain('Sardines, canned');
    expect(names('vitB12', 2.2, 'egg')).toContain('Boiled eggs');
    expect(names('vitB12', 2.2, 'egg')).not.toContain('Sardines, canned');
    expect(names('vitB12', 2.2, 'veg')).not.toContain('Boiled eggs');
    expect(names('vitA', 1000, 'veg')).toContain('Carrot');
    expect(names('vitA', 1000, 'jain', [], 99)).not.toContain('Carrot');
    expect(names('riboflavin', 2.5, 'jain', [], 99)).not.toContain('Mushrooms, cooked');
    expect(names('calcium', 1000, 'veg', ['tofu'])).not.toContain('Tofu');
  });
  it('say so where there is none, rather than name one with a trace', () => {
    expect(names('omega3', 160, 'veg')).toEqual([]);
    app.S.days[T] = { e: [ate('a', 'Roti', {})] };
    expect(read(nutrientSheet('omega3').body)).toContain('None of the everyday foods you eat has much omega-3.');
  });
  it('open ready to log, with the amount the page named', () => {
    app.S.days[T] = { e: [ate('a', 'Roti', {})] };
    tap('nutr', 'vitC');
    const guava = sourcesOf('vitC', 80, 'veg')[0];
    expect(page.html()).toContain(`data-act="nsrc" data-k="${guava.f.id}"`);
    tap('nsrc', String(guava.f.id));
    expect(app.sheet).toBe('food');
    expect(page.html()).toMatch(/value="100"/);
  });
});

describe('the icons of Settings', () => {
  it('are there for every line, drawn in the colours of the app and silent for a screen reader', async () => {
    const { vSettings } = await import('../src/views/settings');
    vi.stubGlobal('location', { hash: '#settings' });
    app.route();
    const rows = [...vSettings().matchAll(/class="setrow"[^>]*>(<svg class="setic"[^>]*aria-hidden="true">)?/g)];
    expect(rows.length).toBeGreaterThan(6);
    for (const r of rows) expect(r[1], r[0]).toBeTruthy();
    for (const [k, svg] of Object.entries(SET_ICON)) expect(svg, k).not.toMatch(/#[0-9A-Fa-f]{3}|fill="|stroke="/);
    expect(new Set(Object.values(SET_ICON)).size).toBe(9);
  });
});
