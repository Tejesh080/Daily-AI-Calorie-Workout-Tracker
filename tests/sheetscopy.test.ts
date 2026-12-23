import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { S, setState } from '../src/app';
import { defaultState } from '../src/state';
import { today } from '../src/util';

// Opening a sheet draws into the page, which a test has none of.
vi.mock('../src/app', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return new Proxy(m, { get: (t, k) => (k === 'openSheet' ? () => {} : t[k as string]) });
});

let mod: typeof import('../src/views/food');
beforeAll(async () => {
  vi.stubGlobal('document', { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, activeElement: null });
  mod = await import('../src/views/food');
  vi.stubGlobal('window', {}); // only for the barcode check, which asks whether the camera can scan
});
beforeEach(() => setState(defaultState()));

const read = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');

describe('the small sheets', () => {
  it('Quick add names the box and hints once, with no long note', () => {
    const body = mod.quickBody();
    expect(body).toContain('Name (optional)');
    expect(body).toContain('e.g. Samosa');
    expect(body).toContain('Name a food to estimate its vitamins');
    expect(body).not.toContain("Dinner at a friend's");
    expect(body).not.toContain('estimated from that food in the database');
  });

  it('Add from label shows the kJ tip only with dollars', () => {
    expect(mod.customBody()).toContain('Numbers on the pack are');
    // One name per thing: Calories, never Energy, on both forms.
    for (const b of [mod.customBody(), mod.quickBody()]) {
      expect(b).toContain('Calories (kcal)');
      expect(b).not.toContain('Energy');
    }
    expect(mod.customBody()).not.toContain('Values from the nutrition label');
    expect(mod.customBody()).not.toContain('kJ');
    S.prefs.currency = 'AUD';
    expect(mod.customBody()).toContain('kJ on the pack? Divide by 4.2');
  });

  it('Scan a barcode says it once', () => {
    const body = mod.scanBody();
    // No camera that can scan: the box says where the number is, and nothing is said above it.
    expect(body).toContain('<div id="scanbox" role="status"></div>');
    expect(body).toContain('>Number under the barcode<input');
    expect(body).toContain('Product data: Open Food Facts.');
    expect(body).toContain('>Food label</button>');
    expect(body).not.toContain('in this browser');
    expect(body).not.toContain('add it from the label');
    expect(mod.noProductText('8901234')).toBe('No product found for 8901234.');
  });

  it('Swap meal drops the note and spells out protein', () => {
    mod.openSwap('d', today());
    const { body } = mod.foodSheet();
    expect(body).not.toContain('or log something else entirely');
    expect(body).not.toContain('g P<');
    expect(body).toContain('&nbsp;g protein<');
    expect(body).toContain('(today)');
    expect(body).not.toContain("(today's plan)");
    expect(body).toContain('Log something else');
  });

  it('Home recipe: short empty line, short search hint, note under the cooked weight', () => {
    const s = read('recipe');
    expect(s).toContain('Add your first ingredient');
    expect(s).toContain('placeholder="Search ingredients"');
    expect(s).toContain('For exact servings, weigh the cooked food without the pot.');
    expect(s).not.toContain('No ingredients yet');
    expect(s).not.toContain('toor dal, ghee, onion');
    expect(s).not.toContain('truest servings');
  });

  it('Save as meal: short title and toast, no note', () => {
    const s = read('savemeal');
    expect(s).toContain("title: 'Save as meal'");
    expect(s).toContain("toast('Saved to your meals')"); // the log sheet's 'Your meals' section, where it waits
    expect(s).not.toContain('It will be with your own foods');
    expect(s).not.toContain('Save as a meal');
  });

  it('Edit food: times chips, every number of a label at once, short notes', () => {
    const s = read('edit');
    for (const c of ['× ½', '× ¾', '× 1½', '× 2']) expect(s).toContain(`'${c}'`);
    for (const old of ["'Half'", "'1½ times'", "'Double'"]) expect(s).not.toContain(old);
    expect(s).not.toContain('<details'); // the owner, 23 December 2026: "show all the nutrition right away ... instead of tapping button"
    expect(s).toContain('Logged without a weight');
    expect(s).toContain('These update when you change a food above.');
    expect(s).not.toContain('recounts');
    expect(s).not.toContain('Fibre, sugars, saturated fat and sodium');
  });

  it('AI sheets: one example, a shorter privacy line, no tin size', () => {
    const s = read('ai');
    expect(s).toContain("EXAMPLE = '2 rotis, dal tadka and cucumber raita'");
    expect(s).toContain("WORDS_TITLE = 'What did you eat?'"); // the question is the title, so the box can show an example
    expect(s).not.toContain('For example: 2 rotis, a bowl');
    expect(s).toContain('Only your words go to the AI, never your name or weight.');
    expect(s).not.toContain('Only what you type is sent');
    expect(s).not.toContain('415 g');
    // the check screen says "about 180 g" for a guessed amount instead of a warning line under everything
    expect(s).not.toContain('AI can be off on oil and portions');
    expect(s).toContain("about ' : ''");
  });
});
