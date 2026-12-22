import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NKEYS } from '../src/nutrients';
import { defaultState } from '../src/state';
import { today } from '../src/util';
import { standIn } from './page';

// The barcode scanner. Found on 22 December 2026: drawing the screen started the camera, so one pack sent several
// lookups and a refused camera redrew the screen for ever, emptying the box; a late answer replaced the food on screen;
// the camera could stay on after the sheet was closed; and it never came back after leaving the app.

const page = standIn();
/** Codes in front of the camera, answers to getUserMedia, and what Open Food Facts was asked. */
let inView: string | null = null;
let ask: () => Promise<unknown>;
let asked: string[] = [];
const answers: ((r: unknown) => void)[] = [];
const cams: { live: boolean }[] = [];
const camera = () => {
  const c = { live: true };
  cams.push(c);
  return { getTracks: () => [{ stop: () => void (c.live = false) }] };
};
const live = () => cams.filter((c) => c.live).length;
let app: typeof import('../src/app');
let food: typeof import('../src/views/food');
beforeAll(async () => {
  Object.assign(window, { BarcodeDetector: class { detect = async () => (inView ? [{ rawValue: inView }] : []); } }); // prettier-ignore
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => ask() } });
  vi.stubGlobal('fetch', (url: string) => {
    const code = url.match(/product\/(\d+)\.json/)?.[1];
    if (!code) return Promise.reject(new Error('offline'));
    asked.push(code);
    return new Promise((done, fail) => answers.push((r) => (r instanceof Error ? fail(r) : done(r))));
  });
  app = await import('../src/app');
  food = await import('../src/views/food');
});
const product = (name: string) => ({ ok: true, status: 200, json: async () => ({ status: 1, product: { product_name: name, nutriments: { 'energy-kcal_100g': 480, proteins_100g: 7 } } }) });
const none = { ok: false, status: 404, json: async () => ({}) };
const tap = (a: string, k = '') => app.ACT[a](k, {} as HTMLElement, {} as Event);
const run = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => {
  vi.useFakeTimers();
  app.closeSheet();
  app.setState(defaultState());
  page.doc.hidden = false;
  asked = [];
  answers.length = cams.length = 0;
  inView = null;
  ask = async () => camera();
});
afterEach(() => {
  app.closeSheet();
  vi.useRealTimers();
});
const box = () => page.byId('bcode')!;
const says = () => page.byId('fmsg')!.innerHTML.replace(/<[^>]*>/g, '');

describe('scanning a pack', () => {
  it('looks it up once while it stays in view, however long the answer takes', async () => {
    food.openScan('b', today());
    await run(100);
    expect(live()).toBe(1);
    inView = '8901234567890';
    await run(3000);
    expect(asked).toEqual(['8901234567890']);
    expect(says()).toBe('Looking up…');
    answers[0](product('Biscuits'));
    await run(50);
    expect(food.selectedFood()?.name).toBe('Biscuits');
    expect(live()).toBe(0);
    await run(3000);
    expect(asked).toHaveLength(1);
    expect(app.S.myFoods.map((f) => f.name)).toEqual(['Biscuits']);
  });
  it('goes on looking after a pack nobody knows, without asking about it again while it is in view', async () => {
    food.openScan('b', today());
    inView = '11111111';
    await run(600);
    answers[0](none);
    await run(5000);
    expect(asked).toEqual(['11111111']);
    expect(says()).toBe('No product found for 11111111.');
    inView = '22222222';
    await run(600);
    expect(asked).toEqual(['11111111', '22222222']);
    // Taken away and shown again: that is a new try, which is what a lost connection needs.
    answers[1](new Error('offline'));
    await run(600);
    expect(says()).toMatch(/Couldn’t reach Open Food Facts/);
    inView = null;
    await run(2600);
    inView = '22222222';
    await run(600);
    expect(asked).toHaveLength(3);
    expect(live()).toBe(1);
  });
  it('never draws the screen again, so a number being typed stays', async () => {
    food.openScan('b', today());
    await run(100);
    box().value = '8901';
    const n = page.draws();
    inView = '11111111';
    await run(600);
    answers[0](none);
    await run(600);
    expect(page.draws()).toBe(n);
    expect(box().value).toBe('8901');
  });
});

describe('a late answer', () => {
  it('never replaces what the person chose meanwhile', async () => {
    food.openScan('b', today());
    inView = '8901234567890';
    await run(600);
    tap('fmode', 'search');
    food.pick({ id: 'u-poha', name: 'Poha', src: 'u', v: NKEYS.map(() => 1), portions: [] });
    answers[0](product('Biscuits'));
    await run(50);
    expect(food.selectedFood()?.name).toBe('Poha');
  });
  it('is dropped when the sheet was closed, and when another number was looked up after it', async () => {
    food.openScan('b', today());
    inView = '8901234567890';
    await run(600);
    app.closeSheet();
    answers[0](product('Biscuits'));
    await run(50);
    expect(app.sheet).toBeNull();
    food.openScan('b', today());
    inView = null;
    await run(100);
    void food.findBarcode('33333333');
    void food.findBarcode('44444444');
    answers[1](product('Older'));
    await run(50);
    expect(food.selectedFood()).toBeNull();
    answers[2](product('Newer'));
    await run(50);
    expect(food.selectedFood()?.name).toBe('Newer');
  });
});

describe('the camera', () => {
  it('that was refused leaves a screen where the number can be typed', async () => {
    let n = 0;
    ask = async () => {
      n++;
      throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
    };
    food.openScan('b', today());
    await run(100);
    const draws = page.draws();
    box().value = '890123';
    await run(5000);
    expect(n).toBe(1);
    expect(page.draws()).toBe(draws);
    expect(box().value).toBe('890123');
    expect(page.byId('scanbox')!.innerHTML).toContain('You can type the number under the barcode instead');
  });
  it('stops when the sheet is closed while it was still starting', async () => {
    let go = () => {};
    ask = () => new Promise((done) => (go = () => done(camera())));
    food.openScan('b', today());
    await run(100);
    app.closeSheet();
    go();
    await run(50);
    expect(cams).toHaveLength(1);
    expect(live()).toBe(0);
  });
  it('stops when the app goes to the back, and starts again when it returns', async () => {
    food.openScan('b', today());
    await run(100);
    expect(live()).toBe(1);
    page.doc.hidden = true;
    page.fire('visibilitychange');
    expect(live()).toBe(0);
    page.doc.hidden = false;
    page.fire('visibilitychange');
    await run(100);
    expect(live()).toBe(1);
    tap('fmode', 'search');
    page.fire('visibilitychange');
    await run(100);
    expect(live()).toBe(0);
  });
});
