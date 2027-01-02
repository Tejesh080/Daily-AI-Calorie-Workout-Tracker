import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { standIn } from './page';
import { defaultState } from '../src/state';
import { MAX_KG, MIN_KG } from '../src/trend';
import { addDays, today } from '../src/util';

// The weigh-in: the scale with the number on it, last time's weight filled in, and − and + (owner's plan of 2 January 2027, part 3).
const page = standIn();
const app = await import('../src/app');
const { weightBody, openWeight } = await import('../src/views/weight');
const { scaleOf } = await import('../src/views/things');
const css = readFileSync('src/styles.css', 'utf8');
const T = today();
const box = (h: string) => /<input name="kg"[^>]*>/.exec(h)![0];
const shown = (h: string) => /<g class="lcd"[^>]*>(.*?)<\/g><\/svg>/.exec(h)![1];

beforeEach(() => {
  app.setState(defaultState());
  app.S.profile = { sex: 'f', age: 30, heightCm: 165, startKg: 80, goalKg: 65, activity: 1.55, pace: 0.5, diet: 'veg' };
});

describe('the weigh-in sheet', () => {
  it('has the last weight in the box, as what the app proposes, and on the scale', () => {
    app.S.weights = { [addDays(T, -9)]: 74, [addDays(T, -2)]: 72.6 };
    const h = weightBody(T);
    expect(box(h)).toContain('value="72.6"');
    expect(box(h)).toContain('class="sug"');
    expect(shown(h)).toBe(shown(scaleOf(72.6)));
    expect(h).toContain('>Save</button>');
  });
  it('has the weight of the day itself when that is changed, which is no proposal', () => {
    app.S.weights = { [addDays(T, -2)]: 72.6, [T]: 72.1 };
    expect(box(weightBody(T))).toContain('value="72.1"');
    expect(box(weightBody(T))).not.toContain('sug');
  });
  it('has an empty box with its example before the first weigh-in, and where the day is asked for', () => {
    expect(box(weightBody(T))).toMatch(/value="" placeholder="e\.g\. 80"/);
    app.S.weights = { [addDays(T, -2)]: 72.6 };
    const ask = weightBody(T, true);
    expect(box(ask)).toMatch(/value="" placeholder="e\.g\. 72\.6"/); // the weight of today is not the one of the day that is picked
    expect(ask).toContain('name="date"');
    expect(ask).toContain('class="wscale hinted"');
  });
});

describe('− and + of the weigh-in', () => {
  const step = (value: string, f: 'less' | 'more', placeholder = 'e.g. 80') => {
    const cls = new Set(['sug']),
      lcd = { innerHTML: '' },
      told: string[] = [],
      b = { value, placeholder, classList: { remove: (c: string) => void cls.delete(c) }, closest: () => null, dispatchEvent: (e: Event) => void told.push(e.type) },
      plain = page.doc.querySelector;
    page.doc.querySelector = (q: string) => (q.includes('[name="kg"]') ? (b as never) : q.includes('.lcd') ? (lcd as never) : plain(q));
    app.ACT.kgstep('', { dataset: { f } } as never, {} as Event);
    page.doc.querySelector = plain;
    return { value: b.value, sug: cls.has('sug'), lcd: lcd.innerHTML, told };
  };
  it('change it by 0.1 kg, without the crumbs of a computer, and the scale follows', () => {
    expect(step('72.6', 'more')).toMatchObject({ value: '72.7', sug: false, told: ['input'] });
    expect(step('72.6', 'less').value).toBe('72.5');
    expect(step('70', 'less').value).toBe('69.9');
    expect(step('72.25', 'more').value).toBe('72.4');
    expect(shown(scaleOf(72.7))).toContain(step('72.6', 'more').lcd);
    expect(step('72.6', 'more').lcd).not.toBe('');
  });
  it('begin at the example where the box is empty', () => {
    expect(step('', 'more').value).toBe('80.1');
    expect(step('', 'less', 'e.g. 72.6').value).toBe('72.5');
  });
  it('stay between the lightest and the heaviest weight that can be saved', () => {
    expect(step(`${MIN_KG}`, 'less')).toMatchObject({ value: `${MIN_KG}`, told: [] });
    expect(step(`${MAX_KG}`, 'more')).toMatchObject({ value: `${MAX_KG}`, told: [] });
    expect(step('3', 'more').value).toBe(`${MIN_KG}`);
    expect(step('900', 'less').value).toBe(`${MAX_KG}`);
  });
});

describe('Save', () => {
  it('writes one weight, for today, and leaves the others', () => {
    const was = { [addDays(T, -2)]: 72.6 };
    app.S.weights = { ...was };
    openWeight();
    const plain = globalThis.FormData;
    Object.assign(globalThis, { FormData: class { get = (k: string) => (k === 'kg' ? '72.4' : null); } }); // prettier-ignore
    app.FORMS.wsheet({} as never);
    Object.assign(globalThis, { FormData: plain });
    expect(app.S.weights).toEqual({ ...was, [T]: 72.4 });
  });
});

describe('the look of it', () => {
  it('has − and + of 48 px and more, and a scale that gives way to the keyboard', () => {
    expect(css).toMatch(/\.sstep button\{[^}]*min-height:50px/);
    expect(css).toMatch(/\.wscale \.th-scale\{[^}]*--kb/);
  });
});
