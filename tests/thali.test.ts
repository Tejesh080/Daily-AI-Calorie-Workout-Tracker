import { beforeEach, describe, expect, it } from 'vitest';
import { setState, S } from '../src/app';
import type { Food } from '../src/foods';
import { NKEYS } from '../src/nutrients';
import { grams } from '../src/util';
import { defaultState, type Entry, type Fav } from '../src/state';
import { amountOn, kcalOf, keyOf, laidAs, lay, less, logAll, numberOn, off, take, vecOf, type Laid } from '../src/thali';

// What is taken in the log sheet lies on a thali until one button puts all of it into the log (owner, 31 December 2026, on the look that
// works this way: "Yes this looks good").

const food = (id: string, name: string, kcal: number, portions: [string, number][] = []): Food => ({ id, name, src: 'r', v: NKEYS.map((k) => (k === 'kcal' ? kcal : 1)), portions });
const chapati = food('c', 'Chapati/Roti', 203, [['1 chapati', 36]]),
  rice = food('r', 'Rice', 130);
const entry = (name: string, kcal: number): Omit<Entry, 'id' | 't' | 'slot'> => ({ name, fid: null, g: 100, v: NKEYS.map((k) => (k === 'kcal' ? kcal : 1)) }) as Omit<Entry, 'id' | 't' | 'slot'>;
const usual = { id: 'fav1', name: 'My breakfast', es: [entry('Toast', 120), entry('Egg', 80)] } as unknown as Fav;
let on: Laid[];
beforeEach(() => {
  setState(defaultState());
  on = [];
});

describe('what is taken', () => {
  it('is one helping the first time and one piece more with every tap', () => {
    take(on, chapati, 72);
    expect(on).toHaveLength(1);
    expect(amountOn(on[0])).toBe('2 chapatis');
    take(on, chapati, 72);
    expect(amountOn(on[0])).toBe('3 chapatis');
    expect(numberOn(on[0])).toBe('3');
    take(on, rice, 150);
    expect(on.map((l) => l.k)).toEqual([keyOf(chapati), keyOf(rice)]);
    expect(numberOn(on[1])).toBe(grams(150)); // not counted in pieces: its number is its grams
  });
  it('gives a piece back with the −, and leaves the thali with the last one', () => {
    take(on, chapati, 72);
    expect(less(on, keyOf(chapati))).toBe(false);
    expect(amountOn(on[0])).toBe('1 chapati');
    expect(less(on, keyOf(chapati))).toBe(true);
    expect(on).toEqual([]);
    expect(less(on, 'f:nothing')).toBe(false);
  });
  // A second tap on 100 g of paneer bhurji added 10 g (31 December 2026).
  it('is one more helping of a food that is not counted in pieces, and the − takes a helping off', () => {
    const bhurji = food('b', 'Paneer bhurji', 223, [['1 plate', 150]]);
    take(on, bhurji, 100);
    take(on, bhurji, 100);
    expect(amountOn(on[0])).toBe(grams(200));
    take(on, bhurji, 100);
    expect(on[0]).toMatchObject({ g: 300 }); // two plates by weight, and still counted by its helping
    take(on, bhurji, 100);
    expect(on[0]).toMatchObject({ g: 400 });
    for (let i = 0; i < 3; i++) expect(less(on, keyOf(bhurji))).toBe(false);
    expect(on[0]).toMatchObject({ g: 100 });
    expect(less(on, keyOf(bhurji))).toBe(true); // a food tapped by mistake is off again with one −
    expect(on).toEqual([]);
    take(on, rice, 12.25);
    take(on, rice, 12.25);
    expect(less(on, keyOf(rice))).toBe(false);
    expect(less(on, keyOf(rice))).toBe(true);
  });
  // Four taps on a bhurji with a 150 g plate read 100 g, 200 g, "2" and 400 g: to the eye the count dropped (31 December 2026).
  it('says a food taken by helpings in grams at every tap, also where they come to whole plates', () => {
    const bhurji = food('b', 'Paneer bhurji', 223, [['1 plate', 150]]);
    for (const g of [100, 200, 300, 400]) {
      take(on, bhurji, 100);
      expect([amountOn(on[0]), numberOn(on[0])]).toEqual([grams(g), grams(g)]);
    }
    lay(on, bhurji, 150); // a helping set on the amount screen that is a plate is counted in plates again
    take(on, bhurji, 150);
    expect([amountOn(on[0]), numberOn(on[0])]).toEqual(['2 plates', '2']);
  });
  it('takes the amount set on its screen as the helping from then on', () => {
    take(on, rice, 100);
    lay(on, rice, 180);
    take(on, rice, 100);
    expect(on[0]).toMatchObject({ g: 360 });
    less(on, keyOf(rice));
    expect(on[0]).toMatchObject({ g: 180 });
    expect(less(on, keyOf(rice))).toBe(true);
  });
  it('counts a favourite by how many times it is had', () => {
    take(on, usual);
    expect(numberOn(on[0])).toBe('1');
    expect(amountOn(on[0])).toBe('');
    take(on, usual);
    expect(amountOn(on[0])).toBe('2 times');
    expect(kcalOf(on)).toBe(400);
    expect(less(on, keyOf(usual))).toBe(false);
    expect(kcalOf(on)).toBe(200);
    expect(off(on, keyOf(usual))).toBe(true);
    expect(on).toEqual([]);
  });
  it('has the amount its amount screen gave it, once and not twice', () => {
    take(on, chapati, 36);
    lay(on, chapati, 100);
    expect(on).toHaveLength(1);
    expect(laidAs(on, chapati)).toMatchObject({ g: 100 });
    lay(on, rice, 80);
    expect(on).toHaveLength(2);
  });
  it('adds up to what the rows say: every food rounded by itself, so the button is never one off', () => {
    const a = food('a', 'A', 10.4),
      b = food('b', 'B', 10.4);
    lay(on, a, 100);
    lay(on, b, 100);
    expect(kcalOf(on)).toBe(20); // 10 and 10, not 20.8
    expect(vecOf(on[0])[0]).toBeCloseTo(10.4);
  });
  it('goes into the log together, in the order it was taken, and each amount is remembered for the next time', () => {
    take(on, usual);
    take(on, usual);
    lay(on, chapati, 72);
    const logged = logAll(on, '2026-12-31', 'd');
    expect(logged.map((e) => e.name)).toEqual(['Toast', 'Egg', 'Toast', 'Egg', 'Chapati/Roti']);
    expect(S.days['2026-12-31'].e).toHaveLength(5);
    expect(S.days['2026-12-31'].e.every((e) => e.slot === 'd')).toBe(true);
    expect(S.used.c[1]).toBe(72);
  });
});
