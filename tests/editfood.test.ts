import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { NKEYS, type NKey } from '../src/nutrients';
import { defaultState, type Entry } from '../src/state';
import type { Food } from '../src/foods';

// The Edit food and Move or copy sheets, found on 22 December 2026: an emptied box saved the last digit that was in it,
// a corrected amount was not offered next time, a long name was cut when only the amount changed, and a move with
// nothing changed gave every food of the meal one time.
const page = standIn();
const app = await import('../src/app');
const edit = await import('../src/views/edit');
const { openMealMove } = await import('../src/views/mealmove');
const { applyDraft, againFrom, clockOf, copyMeal, draftOf, moveMeal, scaleDraft, setDate, setGrams, setItem, setValue, stampOf } = await import('../src/entryedit');
const { findEntry, logFood } = await import('../src/logic');
const { lastGrams } = await import('../src/usage');
const { typedGrams } = await import('../src/foodlog');

const T = '2026-12-21',
  Y = '2026-12-20';
const at = (o: Partial<Record<NKey, number | null>>) => NKEYS.map((k) => (k in o ? (o[k] ?? null) : 0));
const poha: Food = { id: 'u-poha', name: 'Poha', src: 'u', v: at({ kcal: 133.7, protein: 2.93, carbs: 24.1, fat: 3.21, fibre: 1.47 }), portions: [['1 plate', 158]] };
const entry = (o: Partial<Entry>): Entry => ({ id: 'e', slot: 'l', name: 'Dal', fid: null, g: 100, v: at({ kcal: 100, protein: 6 }), t: stampOf(Y, '13:00'), ...o });
const act = (a: string, k = '') => app.ACT[a](k, { closest: () => null } as unknown as HTMLElement, {} as Event);
const save = () => app.FORMS.esave({} as HTMLFormElement);
const kcal = (id: string) => Math.round(findEntry(id)!.e.v[0]!);
const box = (id: string) => page.html().match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))![0].match(/value="([^"]*)"/)![1];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 10, 0), toFake: ['Date'] });
  app.setState(defaultState());
  app.closeSheet();
  page.clear();
});

describe('an emptied box in Edit food', () => {
  it('has no amount to save, and stays empty when another meal is picked', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '3');
    page.type('eg', '');
    expect(page.byId('esum')!.innerHTML).toContain('<span class="big">–</span>'); // not the calories of 3 g
    save();
    expect(page.message()).toContain('Enter an amount');
    expect(findEntry(id)!.e.g).toBe(158);
    act('emeal', 'l');
    expect(box('eg')).toBe('');
    act('eagain');
    expect(app.S.days[T].e).toHaveLength(1);
    page.type('eg', '40');
    save();
    expect(findEntry(id)!.e).toMatchObject({ g: 40, slot: 'l' });
    expect(kcal(id)).toBe(53);
  });
  it('is filled again by a button that sets the amount', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '');
    act('epor', '158');
    expect(box('eg')).toBe('158');
    save();
    expect(findEntry(id)!.e.g).toBe(158);
  });
  it('needs the calories, and leaves any other number as not known', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type({ data: { nk: 'kcal' } }, '');
    save();
    expect(page.message()).toContain('Enter the calories');
    page.type({ data: { nk: 'kcal' } }, '200');
    page.type({ data: { nk: 'fibre' } }, '');
    save();
    expect(kcal(id)).toBe(200);
    expect(findEntry(id)!.e.v[NKEYS.indexOf('fibre')]).toBeNull();
  });
  it('refuses more of one food than anyone eats', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '158000');
    save();
    expect(page.message()).toContain('5 kg');
    expect(findEntry(id)!.e.g).toBe(158);
    page.type('eg', '5000');
    save();
    expect(findEntry(id)!.e.g).toBe(5000);
  });
});

describe('an amount typed digit by digit', () => {
  it('counts for what the box says, whatever stood there on the way', () => {
    for (const keys of [['0', '0.', '0.0', '0.04', '4', '40'], ['0.2', '0.25', '40'], ['4', '40']]) {
      const d = draftOf(T, logFood(T, 'b', poha, 158));
      for (const k of keys) setGrams(d, typedGrams(k));
      expect(d.g).toBe(40);
      expect(d.v[0]).toBeCloseTo(133.7 * 0.4, 1);
    }
    const d = draftOf(T, logFood(T, 'b', poha, 0.5));
    scaleDraft(d, 0.5);
    setGrams(d, 100);
    expect(d.v[0]).toBeCloseTo(133.7, 1);
    expect(typedGrams('0.04')).toBe(0); // shown as 0 g, so it is no amount
    expect(typedGrams('0.05')).toBe(0.05);
  });
});

describe('an item of a plan meal', () => {
  it('stays at a gram when it is set to less, and goes only at 0', () => {
    const items: [string | number, number][] = [['i-ASC215', 280], [168415, 60]];
    const d = draftOf(Y, entry({ id: 'a', items, g: 340 }));
    setItem(d, 1, 0.3);
    expect(d.items).toEqual([['i-ASC215', 280], [168415, 1]]);
    expect(d.g).toBe(281);
    setItem(d, 1, 0);
    expect(d.items).toHaveLength(1);
  });
});

describe('a number typed over', () => {
  it('is the person\'s own, not "at least"', () => {
    const d = draftOf(Y, entry({ x: ['fibre', 'iron'] }));
    setValue(d, 'fibre', 6);
    expect(d.x).toEqual(['iron']);
    setValue(d, 'iron', 2);
    expect(d.x).toBeUndefined();
  });
});

describe('the amount offered next time', () => {
  it('is the one eaten last, corrected or not', () => {
    const old = logFood(Y, 'b', poha, 100),
      { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '250');
    save();
    expect(lastGrams(app.S.used, poha)).toBe(250);
    // Correcting an older one says nothing about the last time.
    edit.openEntry(old.id);
    page.type('eg', '80');
    save();
    expect(findEntry(old.id)!.e.g).toBe(80);
    expect(lastGrams(app.S.used, poha)).toBe(250);
  });
  it('counts a food logged again, or copied with its meal, as eaten', () => {
    app.S.days[Y] = { e: [entry({ id: 'a', fid: 'u-poha', g: 90 })] };
    const d = draftOf(Y, app.S.days[Y].e[0]);
    againFrom(d, T);
    expect(app.S.used['u-poha'].slice(0, 2)).toEqual([1, 90]);
    copyMeal({ date: Y, slot: 'l' }, { date: T, slot: 'd' }, T);
    expect(app.S.used['u-poha'].slice(0, 2)).toEqual([2, 90]);
  });
});

describe('a name', () => {
  const long = 'Milk, reduced fat, fluid, 2% milkfat, with added nonfat milk solids and vitamin A and vitamin D';
  it('is cut only when it was typed', () => {
    app.S.days[Y] = { e: [entry({ id: 'a', name: long })] };
    const d = draftOf(Y, app.S.days[Y].e[0]);
    setGrams(d, 50);
    expect(againFrom(d, T)!.name).toBe(long);
    expect(applyDraft(d, T)).toBeNull();
    expect(app.S.days[Y].e[0].name).toBe(long);
    const own = draftOf(Y, app.S.days[Y].e[0]);
    own.name = 'x'.repeat(200);
    applyDraft(own, T);
    expect(app.S.days[Y].e[0].name).toHaveLength(long.length);
  });
});

describe('the day', () => {
  it('is checked only when it is changed, so a food from 13 months ago can be corrected', () => {
    const old = '2025-12-05';
    app.S.days[old] = { e: [entry({ id: 'a', t: stampOf(old, '13:00') })] };
    const d = draftOf(old, app.S.days[old].e[0]);
    setGrams(d, 50);
    expect(applyDraft(d, T)).toBeNull();
    expect(app.S.days[old].e[0].g).toBe(50);
    expect(moveMeal({ date: old, slot: 'l' }, { date: old, slot: 'd' }, T)).toBe(1);
    expect(copyMeal({ date: old, slot: 'd' }, { date: old, slot: 's' }, T)).toBe(1);
    openMealMove(old, 'd');
    expect(page.html()).toContain(`min="${old}"`);
    d.date = '2025-12-04';
    expect(applyDraft(d, T)).toBe('Pick a day in the last year');
  });
  it('cleared, says nothing odd and is asked for', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    const date = { name: 'date', value: '', dataset: {}, closest: (q: string) => (q === '.ef' ? {} : null) };
    page.fire('input', { target: date });
    act('emeal', 'l');
    expect(page.html()).not.toMatch(/undefined|NaN/);
    save();
    expect(page.message()).toContain('Pick a valid date');
  });
});

describe('moving or copying a meal', () => {
  const form = (v: Record<string, string>) => {
    vi.stubGlobal('FormData', class { get = (k: string) => v[k] ?? null; });
    app.FORMS.mealmove({} as HTMLFormElement);
  };
  const times = (d: string) => (app.S.days[d]?.e ?? []).map((e) => clockOf(e.t));
  const snacks = () => {
    app.S.days[Y] = { e: [entry({ id: 'a', slot: 's', name: 'Tea', t: stampOf(Y, '16:30') }), entry({ id: 'b', slot: 's', name: 'Nuts', t: stampOf(Y, '22:15') })] };
    openMealMove(Y, 's');
  };
  it('says "moves" of one food and "move together" of more', () => {
    snacks();
    expect(page.html()).toContain('2 foods move together');
    app.S.days[Y].e.pop();
    openMealMove(Y, 's');
    expect(page.html()).toContain('1 food in this meal');
    expect(page.html()).not.toContain('move together');
  });
  it('changes no time when nothing was changed', () => {
    snacks();
    form({ date: Y, time: '16:30' });
    expect(times(Y)).toEqual(['16:30', '22:15']);
    expect(page.message()).toContain('Nothing changed');
  });
  it('keeps each food\'s own time on another day, and gives the typed one to all', () => {
    const X = '2026-12-19';
    snacks();
    act('mmday', X);
    form({ date: X, time: '16:30' });
    expect(times(X)).toEqual(['16:30', '22:15']);
    openMealMove(X, 's');
    form({ date: X, time: '18:00' });
    expect(times(X)).toEqual(['18:00', '18:00']);
    expect(page.message()).toContain('Snacks are now at 6:00 pm');
  });
  it('takes the new meal\'s time in another meal', () => {
    snacks();
    act('mmslot', 'd');
    form({ date: Y, time: '20:00' });
    expect(times(Y)).toEqual(['20:00', '20:00']);
  });
  it('copies with each food\'s own time', () => {
    const X = '2026-12-19';
    snacks();
    act('mmcopy', '1');
    act('mmday', X);
    form({ date: X, time: '16:30' });
    expect(times(X)).toEqual(['16:30', '22:15']);
    expect(times(Y)).toEqual(['16:30', '22:15']);
  });
  it('never gives food put on today a time that has not come', () => {
    snacks(); // it is 10:00 on the 21st
    act('mmday', T);
    expect(page.html()).toContain('value="10:00"');
    form({ date: T, time: '10:00' });
    expect(times(T)).toEqual(['10:00', '10:00']);
    expect(app.S.days[T].e.map((e) => e.name)).toEqual(['Tea', 'Nuts']);
    app.S.days[Y] = { e: [entry({ id: 'c', name: 'Roti', t: stampOf(Y, '13:00') }), entry({ id: 'd', name: 'Dal', t: stampOf(Y, '13:00') + 1 })] };
    copyMeal({ date: Y, slot: 'l' }, { date: T, slot: 'l' }, T);
    const c = app.S.days[T].e.filter((e) => e.slot === 'l');
    expect(c.map((e) => [e.name, clockOf(e.t)])).toEqual([['Roti', '10:00'], ['Dal', '10:00']]);
    expect(c[1].t).toBeGreaterThan(c[0].t); // sorted by time, they keep their order
    const d = draftOf(Y, app.S.days[Y].e[0]);
    setDate(d, T);
    expect(d.time).toBe('10:00');
    setDate(d, '2026-12-18');
    expect(d.time).toBe('13:00');
  });
});

describe('Edit food closed with changes in it', () => {
  it('asks first, keeps what was typed, and leaves the saved food alone when it is left', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    app.closeSheet();
    expect(app.sheet).toBeNull(); // nothing changed, nothing to ask

    edit.openEntry(id);
    page.type('eg', '316');
    app.closeSheet();
    expect(app.sheet).toBe('edit');
    expect(page.html()).toContain('Leave without saving?');
    expect(page.html()).toContain('Your changes to this food aren’t saved yet.');
    act('ekeep');
    expect(page.html()).not.toContain('Leave without saving?');
    expect(box('eg')).toBe('316');
    app.closeSheet();
    app.closeSheet(); // closing it once more is no yes: the question goes, the sheet stays
    expect(app.sheet).toBe('edit');
    expect(page.html()).not.toContain('Leave without saving?');
    app.closeSheet();
    act('ediscard');
    expect(app.sheet).toBeNull();
    expect(findEntry(id)!.e.g).toBe(158);
  });
  it('puts the cursor back into the box it was in, though closing had left that box', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '200');
    page.doc.activeElement = { tagName: 'INPUT', id: 'eg', dataset: {}, closest: (q: string) => (q === '#sheet' ? {} : null), blur: () => (page.doc.activeElement = page.doc.body) };
    app.closeSheet();
    expect(page.doc.activeElement).toBe(page.doc.body);
    act('ekeep');
    expect(page.byId('eg')!.calls).toContain('focus');
    page.doc.activeElement = null;
  });
  it('does not ask again the next time when it was saved with the question on screen', () => {
    const { id } = logFood(T, 'b', poha, 158);
    edit.openEntry(id);
    page.type('eg', '316');
    app.closeSheet();
    save();
    expect(app.sheet).toBeNull();
    expect(findEntry(id)!.e.g).toBe(316);
    edit.openEntry(id);
    expect(page.html()).not.toContain('Leave without saving?');
  });
});
