import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { standIn } from './page';
import { NKEYS, calculatedTargets, type NKey } from '../src/nutrients';
import { defaultState, type Entry, type Session, type Slot } from '../src/state';
import { PROG } from '../src/data/workouts';
import { addDays } from '../src/util';

// What a designer who had never seen the app stumbled on, looking at pictures of every screen on 22 December 2026:
// buttons as white as the card they stand on, ticks in circles nobody had ticked, choices that looked switched off
// before they were made, the same dinner offered twice on one page.
standIn();
const app = await import('../src/app');
const today = await import('../src/views/today');
const settings = await import('../src/views/settings');
const train = await import('../src/views/train');
const food = await import('../src/views/food');
const steps = await import('../src/views/steps');
const water = await import('../src/views/water');
const weight = await import('../src/views/weight');
const ai = await import('../src/views/ai');
const { foodLogSheet } = await import('../src/views/foodlog');
const { backAction } = await import('../src/native');

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** Everything the stylesheet says about exactly this selector, wherever it stands in a list. */
const said = (sel: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(',').some((s) => s.trim() === sel))
    .map((m) => m[2])
    .join(';');

const T = '2026-12-22'; // a Tuesday
const vec = (o: Partial<Record<NKey, number>>) => NKEYS.map((k) => o[k] ?? 0);
const eat = (d: string, slot: Slot, name: string, kcal: number, protein: number) => {
  const e: Entry = { id: `${d}${slot}${name}`, slot, name, fid: null, g: null, v: vec({ kcal, protein }), t: Date.parse(`${d}T12:00:00`) };
  (app.S.days[d] ??= { e: [] }).e.push(e);
};
const read = (h: string) =>
  h
    .replace(/<svg[\s\S]*?<\/svg>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.])/g, '$1')
    .trim();
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 19, 40), toFake: ['Date'] });
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 85, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' };
  s.targets = { kcal: 2000, protein: 140, carbs: 220, fat: 60, fibre: 30 };
  s.prefs.plan = true;
  app.setState(s);
});

/** How far a see-through colour over a plain one stands out from it, as WCAG counts it. */
function stands(alpha: number, over: [number, number, number], ground: [number, number, number]) {
  const lum = (c: number[]) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const mix = ground.map((v, i) => over[i] * alpha + v * (1 - alpha));
  const [a, b] = [lum(mix), lum(ground)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}
/** The two colours of a light-dark(), as [red, green, blue, alpha]. */
const pair = (v: string) => [...v.matchAll(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g)].map((m) => [+m[1], +m[2], +m[3], +m[4]] as [number, number, number, number]);

describe('a button that is not the main one', () => {
  it('has an edge that can be seen on a white card, in both modes', () => {
    // It was the card's own white with an edge of 1.11 to 1: "Log" and "Not now" read as loose bold words.
    const edge = css.match(/--btn-edge:(light-dark\([^;]+\));/)?.[1] ?? '';
    const [light, dark] = pair(edge);
    expect(stands(light[3], [light[0], light[1], light[2]], [251, 250, 246])).toBeGreaterThan(1.35);
    expect(stands(dark[3], [dark[0], dark[1], dark[2]], [23, 24, 22])).toBeGreaterThan(1.35);
    expect(said('.ghost')).toContain('border-color:var(--btn-edge)');
    expect(said('.chip')).toContain('border-color:var(--btn-edge)');
    expect(said('.nmadd')).toContain('border-color:var(--btn-edge)');
  });
  it('fills its row with its neighbours in an open workout, so none stands alone under the others', () => {
    expect(said('.exacts>.ghost')).toMatch(/flex:1 1 0/);
    expect(said('.exacts>.ghost')).toMatch(/min-width:max-content/);
  });
});

describe('a circle to tick', () => {
  it('is empty until it is ticked: with a grey tick in it, a set still to do looked done', () => {
    expect(said('.chk svg')).toMatch(/stroke:transparent/);
    // A ring and a tick in the colour of what is reached, as a workout day has: a full disc outweighed the set still to do.
    for (const s of ['.done>.chk', '.have>.chk']) {
      expect(said(s), s).toMatch(/border-color:var\(--okc\)/);
      expect(said(s), s).not.toMatch(/background/);
      expect(said(`${s} svg`), s).toMatch(/stroke:var\(--okc\)/);
    }
  });
  it('has a ring that can be seen, 3 to 1 on its card in both modes', () => {
    const [light, dark] = pair(said('.chk').match(/border:1\.5px solid (light-dark\([^;]+\))/)?.[1] ?? '');
    expect(stands(light[3], [light[0], light[1], light[2]], [251, 250, 246])).toBeGreaterThanOrEqual(3);
    expect(stands(dark[3], [dark[0], dark[1], dark[2]], [23, 24, 22])).toBeGreaterThanOrEqual(3);
  });
});

describe('a question of the welcome that is not answered yet', () => {
  it('shows its choices as boxes to pick from, not as a switch that is off', () => {
    app.S.profile = null;
    const h = settings.vWelcome();
    for (const act of ['psex', 'pdiet', 'pmove']) {
      const seg = h.slice(0, h.indexOf(`data-act="${act}"`)).match(/<div class="(seg[^"]*)"[^>]*>(?:<button[^>]*)?$/)?.[1] ?? '';
      expect(seg, act).toMatch(/\bopen\b/);
    }
    // answered: how fast to lose has a choice from the start
    expect(h).toMatch(/<div class="seg" id="pacegrp"/);
    expect(said('.seg.open button')).toMatch(/color:var\(--ink\)/);
    expect(said('.seg.open button')).toMatch(/border:1px solid var\(--line\)/);
  });
  it('says "e.g." in a box that is still empty, so 30 is not taken for an answer', () => {
    app.S.profile = null;
    const holders = [...settings.vWelcome().matchAll(/placeholder="([^"]*)"/g)].map((m) => m[1]);
    expect(holders.length).toBeGreaterThan(4);
    for (const p of holders) expect(p).toMatch(/^e\.g\. /);
  });
});

describe('the next meal', () => {
  it('is suggested in one place: while its card shows, its row in the list only logs it', () => {
    eat(T, 'l', 'Rajma', 500, 20);
    eat(addDays(T, -3), 'd', 'Paneer bhurji', 400, 30);
    const h = today.vToday();
    const card = h.match(/<section class="card nextm">[\s\S]*?<\/section>/)?.[0] ?? '',
      list = h.match(/<ul class="card mlist"[\s\S]*?<\/ul>/)?.[0] ?? '',
      row = list.slice(list.indexOf('<h3>Dinner</h3>'));
    // the card: the person's own meal, then the dish of the meal plan with everything it could do in the list
    expect(read(card)).toMatch(/Paneer bhurji .* Or from your meal plan/);
    expect(card).toMatch(/data-act="plate" data-k="d"/);
    expect(card).toMatch(/data-act="plswap" data-k="d"/);
    expect(card).toMatch(/data-act="plhide" data-k="d"/);
    // the row: its name and one button
    expect(row).toContain('Log dinner');
    expect(row).not.toMatch(/data-act="(?:plate|plswap|plhide)"/);
    // breakfast still has its own suggestion
    expect(list.slice(0, list.indexOf('<h3>Lunch</h3>'))).toMatch(/data-act="plate" data-k="b"/);
  });
  it('keeps the dish in the list while there is no card for it', () => {
    eat(T, 'l', 'Rajma', 500, 20);
    const h = today.vToday();
    expect(h).not.toContain('class="card nextm"');
    expect(h).toMatch(/data-act="plate" data-k="d"/);
  });
  it('says nothing about the plan once its dish is hidden for the day, or with the plan off', () => {
    eat(addDays(T, -3), 'd', 'Paneer bhurji', 400, 30);
    app.S.days[T] = { e: [], hide: { d: 1 } };
    expect(today.nextMealCard(T, 'd')).not.toMatch(/meal plan/);
    app.S.days[T] = { e: [] };
    app.S.prefs.plan = false;
    expect(today.nextMealCard(T, 'd')).not.toMatch(/meal plan/);
  });
});

describe('Today before the first meal is logged', () => {
  it('has a picture on each of the four meals and says where to start in the card itself', () => {
    const h = today.vToday();
    expect(h).not.toContain('class="quiet"');
    const list = h.match(/<ul class="card mlist"[\s\S]*?<\/ul>/)![0];
    expect([...list.matchAll(/class="mmk"/g)]).toHaveLength(4);
    expect(read(list)).toMatch(/^Nothing logged yet\. Start with dinner\. /);
  });
  it('says it only on the very first day', () => {
    eat(addDays(T, -5), 'd', 'Paneer bhurji', 400, 30);
    expect(today.vToday()).not.toContain('Nothing logged yet. Start with');
  });
});

describe('Settings', () => {
  it('has a way back in its header, to the screen it was opened from, in place of the gear', () => {
    const was = globalThis.location;
    vi.stubGlobal('location', { hash: '#train' });
    app.route();
    vi.stubGlobal('location', { hash: '#settings' });
    app.route();
    const h = settings.settingsHead();
    expect(h.title).toBe('Settings');
    expect(h.extra).toContain('href="#train"');
    expect(read(h.extra!)).toBe('Back to Train');
    expect(said('body[data-tab=settings] .gear')).toContain('display:none');
    // the phone's own back button goes to the same place
    expect(backAction({ sheetOpen: false, tab: 'settings', from: 'train' })).toBe('before');
    expect(backAction({ sheetOpen: true, tab: 'settings', from: 'train' })).toBe('closed-sheet');
    expect(app.beforeSettings()).toBe('train');
    // and from the list of groceries, by the name that screen has
    vi.stubGlobal('location', { hash: '#shop' });
    app.route();
    vi.stubGlobal('location', { hash: '#settings' });
    app.route();
    expect(read(settings.settingsHead().extra!)).toBe('Back to Groceries');
    vi.stubGlobal('location', was);
  });
});

describe('the small charts of a week', () => {
  it('stand on the page without a pillar behind every day: an empty week looked full', () => {
    for (const s of ['.stbars>span>span', '.flbars span', '.ntb>span']) expect(said(s), s).not.toMatch(/background/);
  });
  it('mark a day with nothing logged with a stub on the ground', () => {
    app.S.days[T] = { e: [], st: 4000, w: 500 };
    eat(T, 'l', 'Rajma', 500, 20);
    const stubs = (h: string) => [...h.matchAll(/<i class="none"/g)].length;
    expect(stubs(steps.stepsSheet().body)).toBe(6);
    expect(stubs(water.waterSheet().body)).toBe(6);
    expect(stubs(foodLogSheet().body)).toBe(6);
    expect(stubs(today.nutritionSheet('m').body)).toBe(6);
    for (const s of ['.stbars i.none', '.flbars i.none', '.ntb i.none']) expect(said(s), s).toMatch(/height:4px/);
  });
});

describe('a button that deletes', () => {
  it('has one look everywhere: a red pill of its own width, never a link and never across the sheet', () => {
    const src = ['edit', 'food', 'progress', 'settings', 'shop', 'train', 'weight', 'water', 'recipe', 'savemeal'].map((f) => readFileSync(`src/views/${f}.ts`, 'utf8')).join('\n');
    // ("Use this exercise" turns red to ask once more: that one is the form's own button, not one that deletes)
    const reds = [...src.matchAll(/<button[^>]*class="([^"]*\bdanger\b[^"]*)"/g)].map((m) => m[1]).filter((c) => !c.includes('${'));
    expect(reds.length).toBeGreaterThan(8);
    for (const c of reds) {
      expect(c, c).toMatch(/\bghost\b/);
      if (c !== 'ghost wide danger') expect(c, c).not.toMatch(/\bwide\b/);
    }
    // the one across a sheet is one of two full rows to choose from ("Sign out and remove it from this phone")
    expect(reds.filter((c) => /\bwide\b/.test(c))).toHaveLength(1);
    expect(src).not.toMatch(/class="link[^"]*"[^>]*>(?:\$\{[^}]*\}|[^<])*(?:Delete|Remove) (?:today|that|from)/);
  });
  it('stands on a line of its own at the end, away from what is used every day', () => {
    app.S.weights[T] = 82;
    const h = weight.weightBody(T);
    expect(h).toMatch(/<div class="row del"[^>]*><button[^>]*class="ghost danger"[^>]*data-act="wsdel"/);
  });
});

describe('the plan editor', () => {
  it('moves an exercise with two arrows beside its name, so its row has one button', () => {
    const { body } = train.progSheet('LA');
    const first = body.slice(body.indexOf('class="pex"'), body.indexOf('class="pex"', body.indexOf('class="pex"') + 9));
    expect(first).toMatch(/<div class="pexh"><b>[^<]+<span class="sr">, exercise 1 of \d+<\/span><\/b>[\s\S]*?class="rbtn"[^>]*data-act="xmove"[\s\S]*?class="rbtn"[^>]*data-act="xmove"[\s\S]*?<\/div>\s*<div class="pexf">/);
    expect([...first.matchAll(/class="ghost"/g)]).toHaveLength(1);
    // said aloud with the name, as before
    expect(first).toMatch(/aria-label="Move down: [^"]+ later"/);
    // the name of the workout has its button beside it, like every other box with one
    expect(body).toMatch(/<form data-form="prename" class="form stgoal" novalidate>/);
  });
});

describe('the sheet for one food', () => {
  it('writes its numbers as Edit food does, in one card, never in four boxes that look like fields', () => {
    const src = readFileSync('src/views/food.ts', 'utf8') + readFileSync('src/views/recipe.ts', 'utf8');
    expect(src).not.toContain('class="nutri"');
    expect(css).not.toMatch(/\.nutri\b/);
    const h = food.foodTotal(vec({ kcal: 549, protein: 16, carbs: 97, fat: 9.7 }));
    expect(read(h)).toBe('549 kcal 16 g protein, 97 g carbs, 10 g fat');
  });
});

describe('asking what was done', () => {
  it('puts the question over all its answers, the nine to tap and the box', () => {
    const { body } = train.activitySheet(T);
    const q = body.indexOf('What did you do?');
    expect(q).toBeGreaterThan(0);
    expect(q).toBeLessThan(body.indexOf('data-act="actpick"'));
    expect(body).toMatch(/role="group" aria-labelledby="actq"/);
    expect(body).toMatch(/<input name="name"[^>]*aria-labelledby="actq"/);
    expect(body).toContain('placeholder="e.g. 45"');
  });
});

describe('Estimate calories without a photo', () => {
  it('is not greyed out: a tap says what is missing', () => {
    ai.openAi('photo', 'd');
    const { body } = ai.aiSheet();
    expect(body).toMatch(/<button class="btn wide aigo" data-act="aiask" style/);
    const src = readFileSync('src/views/ai.ts', 'utf8');
    expect(src).toContain('Take a photo first, or choose one from your phone');
  });
});

describe('edges that line up', () => {
  it('ends the close button of a sheet where its cards end', () => {
    expect(said('.sheet-h')).toMatch(/padding:8px 16px 8px 16px|padding:8px 16px(?:;|$)/);
  });
  it('starts the switches and labels in a card where its text starts', () => {
    expect(said('.trend .seg')).not.toMatch(/margin:0 -4px/);
    expect(said('.akfix>label')).toMatch(/margin:0 0 6px/);
  });
  it('lights every main button the same', () => {
    expect(css).not.toMatch(/\.btn\.blue/);
    for (const f of ['food', 'progress', 'shop']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).not.toMatch(/class="btn blue/);
  });
});

describe('the small picture beside an exercise', () => {
  const ill = readFileSync('src/illustrations.ts', 'utf8');
  it('shows the person in the middle of the movement: Squat was a man standing, Plank a man kneeling', async () => {
    const { exThumb } = await import('../src/illustrations');
    const { EX } = await import('../src/data/workouts');
    const face = [...ill.matchAll(/^ {2}(\w+): \[(\d+), (\d+), (\d+)\],$/gm)].map((m) => [m[1], +m[2], +m[3], +m[4]] as const);
    expect(face.map((f) => f[0]).sort()).toEqual(Object.keys(EX).sort());
    for (const [k, x, y, side] of face) {
      // the photo is 960 by 320, two moments beside each other: the square stays inside one of them
      expect(x + side <= 480 || x >= 480, `${k} crosses into the other moment`).toBe(true);
      expect(x + side, k).toBeLessThanOrEqual(960);
      expect(y + side, k).toBeLessThanOrEqual(320);
      const style = exThumb(k, '', '').match(/style="([^"]+)"/)![1];
      expect(style).toContain(`url(demos/${k}.jpg)`);
      expect(style).toMatch(/background-size:auto \d+(\.\d+)?%;background-position:\d+(\.\d+)?% \d+(\.\d+)?%$/);
    }
    for (const k of ['squat', 'plank', 'lateral', 'curl', 'hammer', 'knee', 'hipthrust']) expect(face.find((f) => f[0] === k)![1], k).toBeGreaterThanOrEqual(480);
    for (const k of ['deadlift', 'rdl', 'bench']) expect(face.find((f) => f[0] === k)![1], k).toBeLessThan(480);
  });

  it('is of one kind in one workout: among four drawings the plank is drawn too', () => {
    const plan = (x: [string, number, string, number][]) => {
      const s = { id: 's', day: 'x', date: T, t0: Date.now(), done: 0, ex: Object.fromEntries(x.map(([k]) => [k, [{}]])), plan: x };
      app.S.lifts = { s } as never;
      app.S.active = 's';
      return train.vSession(s as never);
    };
    const home = plan([['bwsquat', 1, '10', 60], ['pushup', 1, '5', 60], ['bridge', 1, '12', 45], ['plank', 1, '20-40 s', 45]]);
    expect(home).not.toContain('demos/plank.jpg)');
    expect(home).toMatch(/data-pose="plank"/);
    const gym = plan([['squat', 1, '5-8', 60], ['bench', 1, '5-8', 60], ['plank', 1, '30-45 s', 45]]);
    expect(gym).toContain('demos/plank.jpg)');
  });
});

describe('the ring around what the keyboard is on', () => {
  it('never lies on the words of a food on the check screen', () => {
    // The row is 8 px wider than its text on both sides, and the ring is drawn inside that.
    expect(said('.akhd')).toMatch(/width:calc\(100% \+ 16px\);margin:0 -8px;padding:12px 8px/);
  });
  it('is not cut off by the edge of what scrolls', () => {
    expect(said('.sheet-b')).toMatch(/scroll-padding:\d+px 0/);
    expect(said('.aiex')).toMatch(/padding:4px 16px 8px/);
  });
  it('brings an example that is half off the side of the screen into it: the browser leaves one that shows a little where it is', () => {
    expect(readFileSync('src/views/ai.ts', 'utf8')).toMatch(/addEventListener\('focusin', \(e\) => \{[^}]*closest[^}]*'\.aiex \.chip'[^}]*scrollIntoView\(\{ block: 'nearest', inline: 'start', behavior: scrollBehavior\(\) \}\)/);
  });
});

describe('the targets in use', () => {
  const now = { kcal: 1800, protein: 140, carbs: 220, fat: 60, fibre: 30 };
  // The largest numbers on Settings were the ones nobody had yet: what saving the profile would make of them.
  it('are the large numbers in Settings, and one sentence says what saving the profile changes', () => {
    const p = { ...app.S.profile!, startKg: 85 };
    const h = settings.targetPreview(p, now);
    expect([...h.matchAll(/<b class="num">([\d,]+)/g)].map((m) => m[1])).toEqual(['1,800', '140', '220', '60']);
    expect(read(h)).toMatch(/^Your targets now 1,800 calories a day 140 g protein 220 g carbs 60 g fat Saving your profile changes them to [\d,]+ calories and 152 g protein\. /);
  });
  it('stay when they are the person’s own, and can be swapped for the profile’s', () => {
    const h = read(settings.targetPreview(app.S.profile!, { ...now, custom: true }));
    expect(h).toMatch(/Saving your profile keeps them\. From your profile they would be [\d,]+ calories and 152 g protein\. /);
    expect(h).toMatch(/Use [\d,]+ calories from my profile$/);
  });
  it('are still there while a box of the form is empty', () => {
    const h = read(settings.targetPreview('Enter your start and goal weight in kg', now));
    expect(h).toMatch(/^Your targets now 1,800 calories a day .* Enter your start and goal weight in kg$/);
  });
  it('are said once when saving would change nothing', () => {
    const p = app.S.profile!;
    expect(read(settings.targetPreview(p, calculatedTargets(p)))).not.toContain('Saving your profile');
  });
});

describe('the pill with the days logged', () => {
  /** What a screen reader says: everything in the button but the drawing. */
  const spoken = (h: string) => read(h);
  const seen = (h: string) => read(h.replace(/<span class="sr">[^<]*<\/span>/g, ''));
  it('is spoken with the words that stand on it, on a narrow phone and on a wide one', () => {
    for (let i = 0; i < 7; i++) eat(addDays(T, -i), 'b', 'Poha', 300, 6);
    for (const w of [360, 412]) {
      vi.stubGlobal('innerWidth', w);
      (window as { innerWidth: number }).innerWidth = w;
      const h = today.headToday().extra;
      expect(h, String(w)).not.toContain('aria-label');
      expect(seen(h), String(w)).toBe(w < 400 ? '7 of 7 logged' : '7 of 7 days logged');
      // Someone who steers by voice says what they see: "tap 7 of 7 logged".
      expect(spoken(h).startsWith(seen(h)), spoken(h)).toBe(true);
      expect(spoken(h)).toMatch(/last week/);
    }
  });
});

// ---------- the same designer's confirming look, later that day ----------
/** A workout as the app starts one. */
const workout = (day: string, name: string): Session => {
  const plan = PROG[day].x.map((x) => [...x] as typeof x);
  return { id: `${T}-${day}`, day, date: T, name, plan, ex: Object.fromEntries(plan.map((x) => [x[0], []])), t0: Date.now(), done: 0 };
};
describe('a row that opens or chooses something', () => {
  it('has an arrow: the exercises to swap to and the past workouts looked like plain text', async () => {
    const h = train.exchangeSheet(workout('LA', 'Lower body A'), 'squat').body;
    const rows = h.match(/<button class="ri to" data-act="exto"[\s\S]*?<\/button>/g)!;
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) expect(r).toContain('<svg class="go"');
    expect(read(h)).toContain('These work the same muscles. Tap one to use it instead.');
    const { logActivity } = await import('../src/logic');
    app.setState({ ...app.S, active: null, lifts: {} });
    logActivity(T, 'Walk', 40);
    const { vProgress } = await import('../src/views/progress');
    expect(vProgress()).toMatch(/data-act="pastw"[^>]*>(?:(?!<\/button>)[\s\S])*<svg class="go"/);
  });
});

describe('a box to type in', () => {
  it('has an edge of 3 to 1, as the circle beside it has: in dark mode it was 1.26 to 1', () => {
    const [light, dark] = pair(css.match(/--field:(light-dark\([^;]+\));/)?.[1] ?? '');
    expect(stands(light[3], [light[0], light[1], light[2]], [251, 250, 246])).toBeGreaterThanOrEqual(3);
    expect(stands(dark[3], [dark[0], dark[1], dark[2]], [24, 25, 26])).toBeGreaterThanOrEqual(3);
    expect(said('input')).toContain('border:1px solid var(--field)');
  });
});

describe('ideas for the next meal', () => {
  it('fill you up first when a lot is left: 209 calories were offered as dinner with 1,470 to go', async () => {
    const { mealIdeas } = await import('../src/views/todaybits');
    eat(addDays(T, -2), 'd', 'Sprouts', 209, 21); // the most protein for its calories
    eat(addDays(T, -3), 'd', 'Paneer curry and 3 rotis', 820, 38);
    eat(addDays(T, -4), 'd', 'Rajma and rice', 760, 30);
    const names = (kcal: number) => mealIdeas(T, 'd', { kcal }, 28, 2, 2).map((m) => m.names[0]);
    expect(names(1470)).toEqual(['Paneer curry and 3 rotis', 'Rajma and rice']);
    expect(names(300)).toEqual(['Sprouts']);
    // a light dinner still comes when nothing else was eaten
    eat(addDays(T, -5), 'l', 'Dal rice', 700, 20);
    expect(mealIdeas(T, 'd', { kcal: 500 }, 28, 2, 2).map((m) => m.names[0])).toEqual(['Sprouts']);
  });
});

describe('a past workout', () => {
  it('has the name its plan has now, not the one from before the plans were put in plain words', async () => {
    const { sessionName } = await import('../src/logic');
    const s = workout('UA', 'Upper A');
    expect(sessionName(s)).toBe('Upper body A');
    // a name the person gave stays
    s.name = 'Push day';
    expect(sessionName(s)).toBe('Push day');
    app.S.prog = { order: ['UA'], s: { UA: { n: 'Upper A', t: 'Mine', x: [['bench', 3, '5-8', 120]] } } } as never;
    s.name = 'Upper A';
    expect(sessionName(s)).toBe('Upper A');
  });
});

describe('the + menu with AI logging on', () => {
  it('has a camera button that looks like the tiles under it and says Photo', async () => {
    const quick = readFileSync('src/views/quick.ts', 'utf8');
    expect(quick).toMatch(/<button class="card qcam" data-act="qsnap">\$\{CAMERA\}<b>Photo<\/b><span class="sr"> of your meal<\/span><\/button>/);
    expect(said('.qcam')).not.toMatch(/background|border:0/); // the card's own
    expect(said('.qask')).toContain('box-shadow:inset 0 1px 0');
    // beside each other at 200% text on a 320 px screen, "keyboard’s" broke in two
    expect(said('.qtop')).toContain('grid-template-columns:minmax(0,1fr) auto');
    // At 130% on a 320 px screen "Scan barcode" in one line took so much room that it broke there too: it goes on two.
    expect(said('.bigtext .qtop')).toContain('grid-template-columns:minmax(0,1fr) minmax(84px,min-content)');
    expect(said('.qcam')).toContain('overflow-wrap:normal'); // or its narrowest is one letter, and "barcode" broke in two
    expect(said('.hugetext .qtop')).toContain('grid-template-columns:minmax(0,1fr)');
    expect(css.indexOf('.hugetext .qtop{')).toBeGreaterThan(css.indexOf('.bigtext .qtop{')); // a huge text is a big one as well
  });
});

describe('Today with a week of food', () => {
  it('has the meals before "Your week": they began on the second screen', () => {
    const src = readFileSync('src/views/today.ts', 'utf8');
    const v = src.slice(src.indexOf('export function vToday'));
    expect(v.indexOf('class="card mlist"')).toBeGreaterThan(0);
    expect(v.indexOf('checkinToday(d)')).toBeGreaterThan(v.indexOf('class="card mlist"'));
  });
});

describe('the rest bar', () => {
  it('names the next exercise whole, in up to three lines beside the clock', () => {
    expect(said('.rest .rl')).toContain('-webkit-line-clamp:3');
    expect(readFileSync('src/views/train.ts', 'utf8')).toContain('<span class="rl">Next: ${esc(rest.name)}</span>');
  });
  // 23 December 2026: a tall dark pill with a cloud filling it and two more pills in it, over the pill of the tabs.
  it('is as low as its buttons, with the time running out along its top edge', () => {
    expect(css).toMatch(/--rest-h:54px;/);
    expect(said('.rbar')).toMatch(/top:0;left:0;right:0;height:2px;background:var\(--lime\)/);
    // The bar is dark in both modes, and the green of light mode could not be seen on it.
    expect(css).toContain('--lime:#D4FF3A;');
  });
  it('has two buttons in cells of their own, parted by a line, not pills in a pill', () => {
    expect(said('.rest button')).toMatch(/min-height:48px/);
    expect(said('.rest button')).toMatch(/border-left:1px solid/);
    expect(said('.rest button')).toMatch(/background:none/);
  });
  it('turns the clock lime for the last five seconds, and does not beat', () => {
    expect(said('.rest.last b')).toBe('color:var(--lime)');
    const src = readFileSync('src/views/train.ts', 'utf8');
    expect(src).toContain("live.classList.toggle('last', left <= 5);");
  });
});

describe('a button that deletes, again', () => {
  it('never stands beside the main button: it has a row of its own under it', () => {
    for (const f of ['train', 'progress', 'shop']) {
      const src = readFileSync(`src/views/${f}.ts`, 'utf8');
      for (const m of src.matchAll(/<button (?:type="button" )?class="ghost danger"/g)) {
        const row = src.lastIndexOf('<div class="row', m.index);
        expect(src.slice(row, m.index), `${f}: ${src.slice(m.index, m.index + 90)}`).toMatch(/^<div class="row del(?: full)?">$/);
      }
    }
  });
});

describe('words in a row of choices', () => {
  it('have room around them: "Veg + egg", "Weight" and "Today" had 3 or 4 px on a 360 px phone', () => {
    const pad = (sel: string) => +said(sel).match(/padding:(?:2px|0) (\d+)px/)![1];
    expect(pad('.seg.eats button')).toBeGreaterThanOrEqual(6);
    expect(pad('.tseg button')).toBeGreaterThanOrEqual(5);
    expect(pad('.chips.wrapc.wdays>.chip.now')).toBeGreaterThanOrEqual(7);
    for (const s of ['.seg.eats button', '.tseg button']) expect(said(s), s).toMatch(/flex:1 [01] auto/);
  });
});

describe('gaps', () => {
  it('are the same between all the rows of a form', () => {
    expect(said('.form>.chips.wrapc[aria-label]')).toContain('margin-bottom:0');
  });
  it('are the same under the numbers at the end of a card as above its title', () => {
    expect(said('.card>.sbg:last-child')).toContain('margin-bottom:0');
    expect(said('.card>.sbg.c2:last-child:not(:only-child)>.stb:nth-last-child(-n+2)')).toContain('padding-bottom:0');
  });
  it('begin every tab at the same height: the check-in on Progress stood 12 px lower than the first card of Meals', () => {
    expect(readFileSync('src/views/checkin.ts', 'utf8')).not.toMatch(/class="card ckin" style/);
  });
});

// A designer who had never seen the app looked at its pictures on 23 December 2026.
describe('what a fresh pair of eyes saw', () => {
  it('starts and ends every line of a card at its edge: the minutes of a workout stood 10 px short of it', () => {
    expect(said('.sp1 .spt')).not.toMatch(/background|padding/);
    expect(said('.sp1 .spt')).toContain('margin-left:auto');
  });
  it('leaves room between the main button of the welcome and the line under it', () => {
    expect(said('.wzn+.note')).toMatch(/margin-top:1[2-6]px/);
  });
  it('lets a done set step back: its ring is fainter than its tick, and than the ring of the set to do next', () => {
    expect(said('.set.done>.chk')).toMatch(/border-color:color-mix\(in srgb,var\(--okc\) \d\d%,transparent\)/);
    expect(css).toMatch(/@supports not \(color:color-mix\(in srgb,red,blue\)\)\{[\s\S]*\.set\.done>\.chk\{border-color:var\(--okc\)\}/);
  });
});
