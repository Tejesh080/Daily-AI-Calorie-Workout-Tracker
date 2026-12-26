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
  it('draws all that stands on it in one ink, so a bar or a ring needs no second colour, and a switch and a tick are not lost', () => {
    const on = css.match(/\n\.hero,\.onband,body\[data-band\] \.top\{([^}]*)\}/)![1];
    for (const t of ['--ink', '--pro', '--carb', '--fat', '--water', '--eaten', '--okc', '--acc']) expect(on, t).toContain(`${t}:var(--slab-ink)`);
    expect(on).toContain('--over:var(--slab-warn)'); // what is past its limit is the one other colour there
    expect(css).toMatch(/\.hero \.nw svg\{stroke:var\(--ink\)\}/);
    expect(css).toMatch(/\.hero \.seg\{background:var\(--slab-tint\)\}/);
  });
});

// 27 December 2026, the owner on the soft lights that were here for a day: "AI generated slop in the light theme. The green shade and red
// shade looks like shit". No glow and no lime on black: the top of every tab is one flat block of colour.
describe('the band of colour', () => {
  const hex = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = (h: string) => hex(h).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const token = (k: string) => css.match(new RegExp(`--${k}:([^;]+);`))![1];
  it('can be read on: ink, small print and the red of a limit, on both its colours and on the red of a day over its target', () => {
    const [light, dark] = token('slab0').match(/#[0-9A-F]{6}/g)!;
    for (const c of [light, dark]) for (const k of ['slab-ink', 'slab-mute', 'slab-warn']) expect(ratio(token(k), c), `${k} on ${c}`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('slab-ink'), token('slab-over'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(css.match(/\.hero\.over\{[^}]*--mute:(#[0-9A-F]{6})/)![1], token('slab-over'))).toBeGreaterThanOrEqual(4.5);
  });
  it('is one element that stays while the tabs change, moved by transform alone and flat', () => {
    expect(readFileSync('index.html', 'utf8')).toContain('<div class="band" aria-hidden="true"><i><b></b></i></div>');
    expect(css).toMatch(/\.band i\{[^}]*background:var\(--slab0\);transform:translateY\(var\(--fh,0\)\)\}/);
    expect(css).toMatch(/\.band\.live i\{transition:transform \d+ms var\(--snappy\)\}/);
    expect(css).not.toMatch(/\.sky|radial-gradient/);
  });
  it('ends where the first card of each tab ends, and that card has no box of its own', () => {
    for (const f of ['today', 'train', 'progress', 'checkin', 'settings', 'meals']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toMatch(/data-band[ >]/);
    expect(css).toMatch(/\.hero\[data-band\]\{[^}]*background:none;border:0/);
  });
  it('says so to the header above it, the browser and the clock of the phone', async () => {
    const { fitBand } = await import('../src/band');
    const prop = new Map<string, string>(), cls = new Set<string>(), metas = [{ content: '#FFFFFF' }];
    const was = globalThis.document, win = globalThis.window;
    const last = { offsetHeight: 300, offsetTop: 90, offsetParent: { offsetTop: 40, offsetParent: null }, dataset: {} };
    const body = { dataset: { tab: 'today' } as Record<string, string>, style: {} };
    const doc = { body, documentElement: { dataset: {} as Record<string, string> },
      querySelector: (s: string) => (s === '.band' ? { style: { setProperty: (k: string, v: string) => prop.set(k, v) }, classList: { toggle: (c: string, on: boolean) => (on ? cls.add(c) : cls.delete(c)), contains: () => true } } : s.startsWith('.band') ? {} : null),
      querySelectorAll: (s: string) => (s.includes('data-band') ? [{ offsetHeight: 0 }, last] : metas.map((m) => ({ getAttribute: () => m.content, setAttribute: (_: string, v: string) => (m.content = v) }))) }; // prettier-ignore
    Object.assign(globalThis, { document: doc, window: { scrollY: 0, innerWidth: 390 }, getComputedStyle: () => ({ backgroundColor: 'rgb(255, 176, 31)', getPropertyValue: () => '#1A1306' }) });
    try {
      fitBand();
      expect(prop.get('--fh')).toBe('430px'); // its place in the page, whatever moves it at the moment
      expect(body.dataset.band).toBe('');
      expect(metas[0].content).toBe('rgb(255, 176, 31)');
      expect(cls.has('stay')).toBe(false);
      fitBand();
      expect(cls.has('stay')).toBe(true); // on the same screen the red pours and drains
    } finally {
      Object.assign(globalThis, { document: was, window: win });
    }
  });
});

