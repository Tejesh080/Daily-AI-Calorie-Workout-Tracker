// Stage 4 (the owner, 25 December 2026: "banger, visuals and in Apple level quality in each section, it should all feel
// ultra rich and premium"): the look he likes on Today, a slab with the one thing that matters, in every part of the app,
// and small drawings made of the person's own numbers.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { setDB } from '../src/foods';
import { val } from '../src/nutrients';
import { resetTweens, settle } from '../src/motion';
import { defaultState } from '../src/state';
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

const parts = (svg: string) => [...svg.matchAll(/stroke="var\(--(\w+)\)"[^>]*stroke-dasharray="([\d.]+) ([\d.]+)"/g)].map((m) => ({ c: m[1], on: +m[2], off: +m[3] }));

describe('the ring of a dish', () => {
  it('shows protein, carbs and fat by the calories they give, once round and never over', () => {
    const all = 2 * Math.PI * 17.5;
    for (const d of menu.menu().slice(0, 60)) {
      const p = parts(em.dishRing(d));
      expect(p.length, d.title).toBeGreaterThan(0);
      for (const x of p) expect(x.on + x.off, d.title).toBeCloseTo(all, 1);
      expect(p.reduce((a, x) => a + x.on, 0), d.title).toBeLessThanOrEqual(all);
    }
  });
  it('gives the most of the ring to what gives the most calories', () => {
    const [d] = menu.menu();
    const v = d.meal.v,
      top = ([['pro', val(v, 'protein') * 4], ['carb', val(v, 'carbs') * 4], ['fat', val(v, 'fat') * 9]] as const).slice().sort((a, b) => b[1] - a[1])[0][0];
    expect(parts(em.dishRing(d)).sort((a, b) => b.on - a.on)[0].c).toBe(top);
  });
  it('is a drawing, not food, is silent, and steps aside for the picture of the dish', () => {
    expect(em.dishRing(menu.menu()[0])).toContain('aria-hidden="true"');
    expect(readFileSync('src/views/dishpic.ts', 'utf8')).toContain('picOf(d, cls) || dishRing(d)');
    expect(em.ringKey()).toMatch(/Protein.*Carbs.*Fat/s);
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

describe('the muscles of a week', () => {
  it('are a full ring at ten sets, never more than one', () => {
    const on = (n: number) => +em.muscleRing('Back', n).match(/stroke-dasharray="([\d.]+)/)![1];
    expect(on(5)).toBeCloseTo(Math.PI * 19, 1);
    expect(on(10)).toBeCloseTo(2 * Math.PI * 19, 1);
    expect(on(24)).toBe(on(10));
    expect(em.muscleRing('Back', 10)).toContain('mring ok');
    expect(em.muscleRing('Back', 7.5)).toContain('>7.5</b>');
  });
});

describe('the seven days of Your week', () => {
  it('stand against the target, a day without food as a stub and never as zero', () => {
    const days = [2000, null, 2400, 1000, 2000, 2000, 2000].map((kcal, i) => ({ letter: 'MTWTFSS'[i], kcal, pro: i === 0 }));
    const h = em.weekBars(days, 2000);
    expect(h.match(/class="none"/g)).toHaveLength(1);
    expect(h.match(/class="over"/g)).toHaveLength(1);
    expect(h.match(/<em class="on"/g)).toHaveLength(1);
    const heights = [...h.matchAll(/height:([\d.]+)%/g)].map((m) => +m[1]),
      line = +h.match(/--t:([\d.]+)%/)![1];
    expect(Math.max(...heights)).toBeLessThanOrEqual(100);
    expect(heights[0]).toBeCloseTo(line, 1);
  });
  it('show steps without dots, and never as too many', () => {
    const h = em.weekBars([{ letter: 'M', kcal: 20000, pro: false }, { letter: 'T', kcal: null, pro: false }], 8000, true);
    expect(h).not.toMatch(/over|<em/);
    expect(h).toContain('class="wkbars st"');
  });
});

describe('one slab for each part', () => {
  it('holds what the part is about: the next workout, the set count, the week, each chart, water, steps, the targets', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    expect(src('train').match(/class="card hero (?:nextup|sprog|fslab|walkc)"/g)).toHaveLength(4); // someone who walks has the days walked
    expect(src('checkin')).toContain('class="card hero ckin"');
    expect(src('progress')).toContain('class="card hero trend"');
    for (const f of ['water', 'steps']) expect(src(f)).toContain('class="card hero stsum"');
    expect(src('settings')).toContain('class="hero tslab"');
  });
  it('lets the water stand as high as the day has come, and never over the top', async () => {
    const water = await import('../src/views/water'),
      { today } = await import('../src/util');
    app.S.prefs.waterGoal = 2000;
    const at = (ml: number) => {
      resetTweens();
      app.S.days[today()] = { e: [], w: ml } as never;
      water.waterSheet(); // the first drawing starts empty, the next one from where the last ended
      settle({ querySelector: () => ({ style: { setProperty: (_: string, v: string) => (to = v) } }) } as never);
      return to;
    };
    let to = '';
    expect(at(1000)).toBe('100% 50.0%');
    expect(at(5000)).toBe('100% 100.0%');
    // It fills the slab from the ground up inside the slab's own corners: a box of its own had square ones on a full day.
    expect(css).toMatch(/\.wlevel\{[^}]*border-radius:inherit;[^}]*background-position:0 100%/);
  });
  it('turns the colours of what stands on it with it, or a switch and a tick would be lost on cream', () => {
    const hero = css.match(/\n\.hero\{(--card[^}]*)\}/)![1];
    for (const t of ['--water', '--line', '--pro', '--eaten', '--over']) expect(hero, t).toMatch(new RegExp(`${t}:light-dark\\(`));
    expect(css).toMatch(/\.hero \.nw svg\{stroke:var\(--pro\)\}/);
    expect(css).toMatch(/\.hero \.seg\{background:light-dark\(/);
  });
});

describe('a light of its own for each part', () => {
  const lights = new Map([...css.matchAll(/\n(body(?:\[data-[a-z]+=\w+\])?(?:,body\[data-tab=\w+\])*)\{([^}]*--la:[^}]*)\}/g)].map((m) => [m[1], m[2]]));
  it('is one clean light behind the header, in two colours of the part, which glides to where the tab stands in the bar', () => {
    expect([...lights.keys()]).toEqual(['body', 'body[data-day=over]', 'body[data-tab=meals],body[data-tab=dishes],body[data-tab=shop]', 'body[data-tab=train]', 'body[data-tab=progress]', 'body[data-tab=settings],body[data-tab=welcome]']);
    for (const [sel, d] of lights) expect(d, sel).toMatch(/--la:light-dark\(#[0-9A-F]{6},#[0-9A-F]{6}\);--lb:light-dark\(#[0-9A-F]{6},#[0-9A-F]{6}\)/);
    const at = [...lights].filter(([k]) => !k.includes('day')).map(([, d]) => parseFloat(d.match(/--skx:(-?\d+)vw/)![1]));
    expect(at.slice(0, 4)).toEqual([...at.slice(0, 4)].sort((a, b) => a - b)); // Today on the left, Progress on the right
  });
  it('keeps clear of the colours that turn to mud in the dark: a dim orange or lime is brown or olive', () => {
    for (const [sel, d] of lights) for (const [, hex] of d.matchAll(/light-dark\(#[0-9A-F]{6},(#[0-9A-F]{6})\)/g)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      const hue = hi === lo ? 0 : ((hi === r ? ((g - b) / (hi - lo)) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4) * 60 + 360) % 360;
      expect(hue < 25 || hue > 110, `${sel} ${hex} hue ${hue.toFixed(0)}`).toBe(true);
    }
  });
  it('moves by transform alone and is drawn once, so scrolling costs a slow phone nothing', () => {
    expect(css).toMatch(/\.sky i\{[^}]*transform:translateX\(var\(--skx\)\);transition:transform 700ms var\(--out\),background-color 700ms var\(--out\)\}/);
    expect(readFileSync('index.html', 'utf8')).toContain('<div class="sky" aria-hidden="true"><i></i><i></i></div>');
  });
});

