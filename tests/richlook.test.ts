// Stage 4 (the owner, 25 December 2026: "banger, visuals and in Apple level quality in each section, it should all feel
// ultra rich and premium"): the look he likes on Today, a slab with the one thing that matters, in every part of the app,
// and small drawings made of the person's own numbers.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { defaultState } from '../src/state';
import { letters, pills } from '../src/views/pills';
import { standIn } from './page';

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
let em: typeof import('../src/views/emblems');
let app: typeof import('../src/app');
let menu: typeof import('../src/menu');
beforeAll(async () => {
  standIn();
  app = await import('../src/app');
  menu = await import('../src/menu');
  em = await import('../src/views/emblems');
  setDB(JSON.parse(readFileSync('public/foods.json', 'utf8')));
  app.setState(defaultState());
  app.S.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 90, goalKg: 78, activity: 1.55, pace: 0.5, diet: 'veg' };
  for (const f of ['today', 'train', 'progress', 'water', 'steps', 'settings']) await import(`../src/views/${f}.ts`);
});

// The ring of what a dish is made of went with the new look of Meals (owner, 31 December 2026, on the look with it: "Yes this looks good").
describe('a dish without a picture', () => {
  it('shows the covered bowl in its place, which is silent', async () => {
    const { BOWL, faceOf } = await import('../src/views/dishpic');
    const face = faceOf({ title: 'Something nobody drew' }, 'psm');
    expect(BOWL).toContain('katori');
    expect(face).toContain(`src="${BOWL}" alt=""`);
    for (const d of menu.menu()) expect(faceOf(d, 'psm'), d.title).toContain('<img class="dpic psm"');
  });
});

describe('the sets of a workout', () => {
  it('are a bar each, together by exercise, the done ones filled and the next one marked', () => {
    const h = em.setMeter([4, 3, 2], [4, 1, 0], 1);
    expect(h.match(/<i /g)).toHaveLength(9);
    expect(h.match(/class="on"/g)).toHaveLength(5);
    expect(h.match(/class="next"/g)).toHaveLength(1);
    expect([...h.matchAll(/flex-grow:(\d)/g)].map((m) => +m[1])).toEqual([4, 3, 2]);
  });
  it('move only for the set that was just ticked', () => {
    expect(em.setMeter([3], [2], 0, 0).match(/on new/g)).toHaveLength(1);
    expect(em.setMeter([3], [2], 0)).not.toContain('new');
    // The last set of the first exercise: its bar comes up, and the one to do next is in the second.
    const h = em.setMeter([2, 3], [2, 0], 1, 0);
    expect(h.match(/<span[^>]*>.*?<\/span>/g)!.map((x) => [/on new/.test(x), /next/.test(x)])).toEqual([[true, false], [false, true]]);
  });
});

describe('the seven days of Your week', () => {
  it('stand against the target, a day without food as a stub and never as zero', () => {
    const h = pills([2000, null, 2400, 1000, 2000, 2000, 2000], { kind: 'eat', target: 2000, over: 1.05 });
    expect(h.match(/class="none"/g)).toHaveLength(1);
    expect(h.match(/class="over"/g)).toHaveLength(1);
    const heights = [...h.matchAll(/height:([\d.]+)%/g)].map((m) => +m[1]),
      line = +h.match(/--t:([\d.]+)%/)![1];
    expect(Math.max(...heights)).toBeLessThanOrEqual(100);
    expect(heights[0]).toBeCloseTo(line, 1);
    expect(letters(['M', 'T'], [true, false]).match(/<em class="on"/g)).toHaveLength(1);
  });
  it('show steps without dots, and never as too many', () => {
    expect(pills([20000, null], { kind: 'pro', target: 8000 })).not.toMatch(/over/);
    expect(letters(['M', 'T'])).not.toContain('<em');
  });
});

describe('one slab for each part', () => {
  it('holds what the part is about: the open workout, the set count, the week, each chart, water, steps, the targets', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    expect(src('train').match(/class="card hero (?:nextup|sprog|fslab|walkc)"/g)).toHaveLength(4); // someone who walks has the days walked, and an open workout that was put aside its way back
    // The week and the charts stand on the wall itself (Molten Sun, 31 December 2026).
    for (const f of ['checkin', 'progress']) expect(src(f)).toContain('<section class="pgs');
    for (const f of ['water', 'steps']) expect(src(f)).toMatch(/class="card hero stsum(?: wsum)?(?: stnow)?"/);
    expect(src('settings')).toContain('class="hero tslab"');
  });
  it('holds the water in a glass, full at the goal, in place of a tint behind the words (27 December 2026)', async () => {
    const water = await import('../src/views/water'),
      { today } = await import('../src/util');
    app.S.prefs.waterGoal = 2000;
    const at = (ml: number) => {
      app.S.days[today()] = { e: [], w: ml } as never;
      return Number(water.waterSheet().body.match(/data-id="sheet" data-part="([\d.]+)"/)![1]);
    };
    expect(at(0)).toBe(0);
    expect(at(1000)).toBe(0.5);
    expect(at(5000)).toBe(2.5); // src/tumbler.ts keeps it under the rim
    expect(css).not.toContain('.wlevel');
  });

});

// 27 December 2026: coloured lights behind the page were tried ("The green shade and red shade looks like shit"), then a block of mango over the top
// of every tab with a barbell in 3D ("why are the colors so deep", "It's just staying there with no use"). Neither is wanted.
describe('the page behind the cards', () => {
  it('is one room that keeps still (tests/rooms.test.ts), with no lights, blocks or grain laid over it', () => {
    const html = readFileSync('index.html', 'utf8');
    expect(html.match(/<div class="room"/g)).toHaveLength(2); // behind the page, and the piece of it under the title
    expect(html).not.toMatch(/class="(?:sky|band)"/);
    expect(css).not.toMatch(/\nbody::(?:before|after)\{|--dawn|feTurbulence/);
  });
});

