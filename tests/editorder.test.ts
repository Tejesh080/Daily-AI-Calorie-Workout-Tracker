import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState, type Entry } from '../src/state';
import { NKEYS } from '../src/nutrients';
import { today } from '../src/util';

// The top of Edit food: what it is and what it gives first, then what people change (owner's plan of 2 January 2027, part 4).
standIn();
const app = await import('../src/app');
const { editSheet, openEntry } = await import('../src/views/edit');
const css = readFileSync('src/styles.css', 'utf8');
const V: Record<string, number> = { kcal: 145, protein: 4.2, carbs: 25.6, fat: 2.6 };
const roti: Entry = { id: 'e1', slot: 'l', name: 'Roti (chapati)', fid: null, g: 72, v: NKEYS.map((k) => V[k] ?? 0), t: new Date(`${today()}T13:20`).getTime() };

beforeEach(() => {
  app.setState(defaultState());
  app.S.days[today()] = { e: [{ ...roti }] };
  openEntry('e1');
});

describe('Edit food', () => {
  it('goes from what it is to what is rarely changed: picture and calories, name, amount, meal, day and time, and only then the nutrition', () => {
    const h = editSheet().body,
      at = ['id="esum"', 'name="name"', 'id="eg"', 'aria-label="Meal"', 'name="date"', 'name="time"', '>Nutrition<', 'data-nk="kcal"', 'Micronutrients', 'Save changes', 'data-act="edel"'].map((x) => h.indexOf(x));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('says the calories large and the three macros in one line, and the meal, the day and the time once, under the title', () => {
    const s = editSheet(),
      sum = /id="esum">([^]*?)<\/div>/.exec(s.body)![1].replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); // prettier-ignore
    expect(sum).toBe('145 kcal 4 g protein, 26 g carbs, 3 g fat');
    expect(s.sub).toMatch(/^Lunch, today, 1:20\s?pm$/i);
  });
  it('has the star beside the title, where it takes no room from the calories', () => {
    const s = editSheet();
    expect(s.side).toContain('data-act="efav"');
    expect(s.body).not.toContain('data-act="efav"');
  });
  it('has − and + of 56 px at the amount', () => {
    expect(css).toMatch(/\.ef>\.estep button\{width:56px;height:56px/);
  });
});
