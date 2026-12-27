import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState, migrate } from '../src/state';
import { I, NKEYS, fmtAmount, val, type NVec } from '../src/nutrients';
import { setDB, search, type Food } from '../src/foods';
import { estimatedIn, fillFrom } from '../src/estimate';
import { aiRow, rowFood, type AiItem } from '../src/ai';
import { dayEst, logFood, logQuick } from '../src/logic';
import { applyDraft, draftOf, setValue } from '../src/entryedit';
import { microList, microNote, microTiles, reachedOf, VITAMINS } from '../src/views/micro';

// A food from a nutrition label, a typed meal the AI estimated or a quick add carries only energy and a few
// macros. The vitamins and minerals it lacks are filled from the closest food in the database (measured values),
// scaled by energy, and marked as estimated. Numbers the label or the person gave are never changed.

/** The list as it is read: the joined spaces that keep a number with its unit are plain ones here. */
const plain = (h: string) => h.replace(/&nbsp;/g, ' ');
const said = (...a: Parameters<typeof microList>) => Object.fromEntries(microList(...a).map((m) => [m.key, `${m.state}: ${plain(m.text)}`]));

beforeAll(() => setDB(JSON.parse(readFileSync('public/foods.json', 'utf8'))));
beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'nonveg' };
  setState(s);
});

const vec = (o: Partial<Record<(typeof NKEYS)[number], number>>): NVec => NKEYS.map((k) => o[k] ?? null);
const like: Food = { id: 1, name: 'Butter chicken', src: 'i', v: vec({ kcal: 200, protein: 15, carbs: 5, fat: 13, iron: 2, vitB12: 0.4, calcium: 40, sodium: 500 }), portions: [] };

describe('filling missing nutrients from a similar food', () => {
  it('fills only what is missing, scaled by energy, and keeps every given number', () => {
    const label = vec({ kcal: 100, protein: 9, carbs: 4, fat: 5, sodium: 320 });
    const { v, est } = fillFrom(label, like);
    for (const k of ['kcal', 'protein', 'carbs', 'fat', 'sodium'] as const) expect(v[I[k]]).toBe(label[I[k]]);
    expect(v[I.iron]).toBeCloseTo(1); // half the energy, half the iron
    expect(v[I.vitB12]).toBeCloseTo(0.2);
    expect(est).toEqual({ from: 'Butter chicken', k: ['calcium', 'iron', 'vitB12'] });
    expect(v[I.vitC]).toBeNull(); // the similar food has no figure either
  });
  it('never fills energy or the big three macros, and does nothing without energy on both sides', () => {
    expect(fillFrom(vec({ kcal: 100 }), like).v[I.protein]).toBeNull();
    expect(fillFrom(vec({ protein: 5 }), like).est).toBeUndefined();
    expect(fillFrom(vec({ kcal: 100 }), null).est).toBeUndefined();
  });
});

const labelItem: AiItem = {
  name: 'Butter chicken rice bowl', search: 'butter chicken', portion: '1 pack', grams: 375, kcal: 600, protein: 30, carbs: 60, fat: 25,
  from: 'label', per100: { kcal: 160, protein: 8, carbs: 16, fat: 6.7, satfat: 3, sugar: 2, sodium: 380 },
} as AiItem;

describe('a food read off a label', () => {
  it('keeps the label as printed and estimates its vitamins and minerals from the closest database food', () => {
    const r = aiRow(labelItem);
    const f = rowFood(r, 'x1');
    for (const [k, n] of Object.entries(labelItem.per100!)) expect(f.v[I[k as 'kcal']]).toBe(n);
    expect(f.est?.k.length).toBeGreaterThan(5);
    expect(f.est?.k).toContain('iron');
    expect(f.est?.from).toBeTruthy();
    expect(f.v[I.iron]).toBeGreaterThan(0);
  });
  it('carries the estimate onto the logged food, and the day shows it as estimated', () => {
    const f = rowFood(aiRow(labelItem), 'x1');
    const e = logFood('2026-11-29', 'l', f, 375);
    expect(e.est?.k).toContain('iron');
    expect(dayEst('2026-11-29').has('iron')).toBe(true);
    expect(dayEst('2026-11-29').has('kcal')).toBe(false);
  });
});

describe('a meal the AI estimated', () => {
  it('fills from the database match even when the AI numbers are used', () => {
    const it0 = { name: 'Paneer butter masala', search: 'paneer butter masala', portion: '1 bowl', grams: 250, kcal: 700, protein: 20, carbs: 20, fat: 60 } as AiItem;
    const r = aiRow(it0);
    r.use = 'ai';
    const f = rowFood(r, 'x2');
    if (r.food) expect(f.est?.k.length).toBeGreaterThan(0);
    expect(val(f.v, 'kcal')).toBeCloseTo(280);
  });
});

describe('a quick add', () => {
  it('estimates from a matching food when there is one, and stays as typed when there is not', () => {
    const hit = search('poha')[0];
    const e = logQuick('2026-11-29', 'b', 'Poha', 300, 6, 50, 8, hit);
    expect(val(e.v, 'kcal')).toBe(300);
    expect(e.est?.from).toBe(hit.name);
    expect(e.v[I.iron]).not.toBeNull();
    const bare = logQuick('2026-11-29', 'b', 'Quick add', 300, 6, 50, 8);
    expect(bare.est).toBeUndefined();
    expect(bare.v[I.iron]).toBeNull();
  });
});

describe('finding the food to estimate from', () => {
  it('prefers the dish over a word in it, and never guesses a quick add from one word of a longer name', async () => {
    const { closestFood } = await import('../src/ai');
    expect(closestFood(['butter chicken rice'], 160)?.name).toBe('Butter chicken');
    expect(closestFood(['Lunch at office'], null, [], false)).toBeNull();
    expect(closestFood(['Poha'], null, [], false)?.name).toBe('Poha');
  });
});

describe('editing and saving as a meal', () => {
  it('a number typed over an estimate is the person own and no longer estimated', () => {
    const e = logQuick('2026-11-29', 'b', 'Poha', 300, 6, 50, 8, search('poha')[0]);
    const d = draftOf('2026-11-29', e);
    expect(d.est?.k).toContain('iron');
    setValue(d, 'iron', 3);
    expect(d.est?.k).not.toContain('iron');
    expect(applyDraft(d, '2026-11-29')).toBeNull();
    expect(S.days['2026-11-29'].e[0].est?.k).not.toContain('iron');
  });
});

describe('the vitamins and minerals list', () => {
  it('says not known when no food has data, about when part is estimated, maybe more when some foods lack it', () => {
    const tot = vec({ kcal: 500, iron: 4, calcium: 100 });
    const gaps = new Set(['phosphorus', 'calcium'] as const);
    const m = said(tot, gaps, new Set(['iron'] as const));
    expect(m.phosphorus, 'nothing known is not a zero').toBe('unk: not known');
    expect(m.iron).toBe(': about 4.0 of 19 mg');
    expect(m.calcium).toBe('part: 100 of 1,000 mg, maybe more');
  });
  it('explains what about and not known mean', () => {
    const note = microNote(microList(vec({ kcal: 1 }), new Set(['phosphorus'] as const), new Set(['iron'] as const)));
    expect(note).toMatch(/About/);
    expect(note).toMatch(/Not known/);
    expect(note).not.toMatch(/Maybe more/);
  });
  it('counts a vitamin as at target when the amount shown has reached the target shown', () => {
    S.profile!.age = 29;
    // 2.47 mg of riboflavin shows as "2.5 of 2.5 mg": at target, in green, and counted.
    const v = vec({ kcal: 2000, riboflavin: 2.47, vitB6: 2.34 }),
      list = microList(v);
    expect(said(v).riboflavin).toBe('ok: 2.5 of 2.5 mg');
    // 2.34 mg of vitamin B6 shows as "2.3 of 2.4 mg": still short.
    expect(said(v).vitB6).toBe(': 2.3 of 2.4 mg');
    // On the tiles: one is lit and says so, the other is never rounded up to full.
    const tiles = microTiles(list, VITAMINS);
    expect(tiles).toMatch(/<button class="mt ok" data-act="nutr" data-k="riboflavin">.*?<small class="num">Reached<\/small>/);
    expect(tiles).toMatch(/<button class="mt" data-act="nutr" data-k="vitB6">.*?<small class="num">95%<\/small>/);
    expect(reachedOf(list)).toEqual({ on: 1, of: 20 });
    expect(reachedOf(microList(vec({ kcal: 2000, riboflavin: 2.44 }))).on).toBe(0);
  });
  it('marks a limit as passed only when the amount shown is past it', () => {
    // At the limit is not past it: orange, as within a tenth of it, never red.
    expect(said(vec({ kcal: 2000, sodium: 2000.4 })).sodium).toBe('near: 2,000 mg, limit 2,000 mg');
    expect(said(vec({ kcal: 2000, sodium: 1500 })).sodium).toBe(': 1,500 mg, limit 2,000 mg');
    expect(said(vec({ kcal: 2000, sodium: 2000.6 })).sodium).toBe('over: 2,001 mg, limit 2,000 mg');
  });
  it('writes thousands the same way for every unit', () => {
    expect(fmtAmount(1026, 'µg')).toBe('1,026');
    expect(fmtAmount(1000, 'µg')).toBe('1,000');
    expect(fmtAmount(1794, 'mg')).toBe('1,794');
    expect(fmtAmount(999.6, 'g')).toBe('1,000');
    expect(fmtAmount(2240, 'kcal')).toBe('2,240');
    // Smaller amounts read as before.
    expect(fmtAmount(999.4, 'µg')).toBe('999');
    expect(fmtAmount(160, 'mg')).toBe('160');
    expect(fmtAmount(15, 'µg')).toBe('15');
    expect(fmtAmount(2.47, 'mg')).toBe('2.5');
    expect(fmtAmount(0.42, 'mg')).toBe('0.42');
    expect(fmtAmount(0, 'mg')).toBe('0');
    // In the list: vitamin A beside potassium.
    const rows = said(vec({ kcal: 2000, vitA: 1000, potassium: 1794 }));
    expect(rows.vitA).toBe('ok: 1,000 of 1,000 µg');
    expect(rows.potassium).toBe(': 1,794 of 3,800 mg');
  });
});

describe('old saves and odd values', () => {
  it('loads entries without an estimate, and drops a broken one', () => {
    const s = migrate({
      days: {
        '2026-11-29': {
          e: [
            { id: 'a', slot: 'b', name: 'A', fid: null, g: null, v: [100], t: 1 },
            { id: 'b', slot: 'b', name: 'B', fid: null, g: null, v: [100], t: 2, est: { from: 'Poha', k: ['iron', 'nonsense'] } },
            { id: 'c', slot: 'b', name: 'C', fid: null, g: null, v: [100], t: 3, est: 'x' },
          ],
        },
      },
    });
    const [a, b, c] = s.days['2026-11-29'].e;
    expect(a.est).toBeUndefined();
    expect(b.est).toEqual({ from: 'Poha', k: ['iron'] });
    expect(c.est).toBeUndefined();
    expect(estimatedIn([b]).has('iron')).toBe(false); // no number for iron, so nothing estimated to show
  });
});
