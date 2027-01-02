import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

// The boxes of a set: what the app proposes, what was typed and what was done looked the same, a black number in a box (owner, 30 December 2026).
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const { coachHeight, fitRoom, fitTabs, lookAt } = await import('../src/views/setstage');
const css = readFileSync('src/styles.css', 'utf8');

const tap = (a: string, k = '') => app.ACT[a](k, { closest: () => null, dataset: { k }, querySelectorAll: () => [] } as never, {} as Event);
const set = (kg: number | '', r: number | '' = '', ok: 0 | 1 = 0): SetRow => ({ kg, r, ok });
const now = () => app.S.lifts.now;
/** The workout with each set of the bench on show in turn: there is one at a time (31 December 2026). */
const every = () => now().ex.bench.map((_, i) => (lookAt(now(), 'bench', i), train.vSession(now()))).join('');
/** Every box of the open exercise and whether it is shown as the app's number: "bench|0|kg" is 42.5, proposed. */
const boxes = () => Object.fromEntries([...every().matchAll(/<input([^>]*)data-set="([^"]+)"/g)].map((m) => [m[2], `${/value="([^"]*)"/.exec(m[1])![1]}${/class="sug"/.test(m[1]) ? ' proposed' : ''}`]));
/** Types in a box as a person does: it takes the focus, gets the number, and is left. */
const type = (box: string, value: string) => {
  const target = { dataset: { set: box }, value, classList: { add() {}, remove() {} } };
  page.fire('focusin', { target });
  page.type({ data: { set: box } }, value);
  page.fire('change', { target });
};
beforeEach(() => {
  app.setState(defaultState());
  const past: Session = { id: 'old', day: 'own', name: 'Chest', date: addDays(today(), -3), plan: [['bench', 3, '5-8', 0]], ex: { bench: [set(42.5, 8, 1), set(42.5, 8, 1), set(42.5, 8, 1)] }, t0: 1, done: 1 };
  app.S.lifts = { old: past, now: { ...past, id: 'now', date: today(), ex: { bench: [set(42.5), set(42.5), set(42.5)] }, t0: Date.now(), done: 0 } };
  app.S.active = 'now';
});

describe('a number the app filled in', () => {
  it('is a proposal until it is typed over, and so is one that is carried on to the later sets', () => {
    expect(boxes()).toEqual({ 'bench|0|kg': '42.5 proposed', 'bench|0|r': '', 'bench|1|kg': '42.5 proposed', 'bench|1|r': '', 'bench|2|kg': '42.5 proposed', 'bench|2|r': '' });
    type('bench|0|kg', '45');
    expect(boxes()).toMatchObject({ 'bench|0|kg': '45', 'bench|1|kg': '45 proposed', 'bench|2|kg': '45 proposed' });
    type('bench|1|kg', '47.5');
    expect(boxes()).toMatchObject({ 'bench|0|kg': '45', 'bench|1|kg': '47.5', 'bench|2|kg': '47.5 proposed' });
    type('bench|0|r', '6');
    expect(boxes()['bench|0|r']).toBe('6');
  });
  it('is one again when the app puts another in its place', () => {
    type('bench|2|kg', '40');
    tap('usekg', 'bench|45');
    expect(boxes()).toMatchObject({ 'bench|0|kg': '45 proposed', 'bench|2|kg': '45 proposed' });
    type('bench|2|kg', '40');
    type('bench|2|kg', '45');
    type('bench|0|kg', '50'); // the last set had the weight the first one had, so it goes along
    expect(boxes()).toMatchObject({ 'bench|0|kg': '50', 'bench|2|kg': '50 proposed' });
    tap('addset', 'bench');
    expect(boxes()['bench|3|kg']).toBe('50 proposed');
  });
  it('is none in a set that is done, and the box changes at once while it is typed in', () => {
    tap('tickset', 'bench|0');
    expect(boxes()).toMatchObject({ 'bench|0|kg': '42.5', 'bench|0|r': '8', 'bench|1|kg': '42.5 proposed' });
    const gone: string[] = [];
    page.fire('input', { target: { dataset: { set: 'bench|1|kg' }, value: '4', closest: () => null, classList: { add() {}, remove: (c: string) => gone.push(c) } } });
    expect(gone).toEqual(['sug']);
  });
  it('is not kept: a saved workout has numbers and ticks only', () => {
    type('bench|0|kg', '45');
    for (const x of now().ex.bench) expect(Object.keys(x).sort()).toEqual(['kg', 'ok', 'r']);
  });
});

// “Change this exercise” stands under the workout: the page stayed down there, and the one swapped in was above the screen.
describe('an exercise swapped or removed from the foot of the page', () => {
  it('is on show: the page goes back to its head', () => {
    const scrolled = vi.fn();
    Object.assign(globalThis, { scrollTo: scrolled });
    tap('exchg', 'bench');
    tap('exto', 'squat');
    expect(now().plan!.map((x) => x[0])).toEqual(['squat']);
    expect(scrolled).toHaveBeenLastCalledWith({ top: 0 });
    tap('exadd');
    tap('exto', 'bench');
    app.closeSheet();
    scrolled.mockClear();
    tap('exchg', 'squat');
    tap('exdrop');
    expect(now().plan!.map((x) => x[0])).toEqual(['bench']);
    expect(scrolled).toHaveBeenLastCalledWith({ top: 0 });
    delete (globalThis as { scrollTo?: unknown }).scrollTo;
  });
});

describe('the look of a set', () => {
  it('is thin and dashed for a proposal, the grey number of the reps too, and filled and bold once it is done', () => {
    expect(css).toContain('.set:not(.done) input.sug,.set:not(.done) input:placeholder-shown{border-style:dashed;color:var(--mute);font-weight:var(--wt)}');
    expect(css).toContain('.set input::placeholder{color:var(--mute);font-weight:var(--wt);opacity:1}');
    expect(css).toMatch(/\.set\.done input\{background:var\(--panel\);border-color:transparent;font-weight:var\(--wb\)\}/);
    expect(css).toContain('.set.done>.chk{background:var(--acc);border-color:var(--acc)}');
    expect(css).toContain('.set.done>.chk svg{stroke:var(--acc-ink)}');
  });
  it('changes in 180 ms, and the tick as before', () => {
    expect(css).toContain('.set.just input{animation:setDone 180ms var(--out)}');
    expect(css).toMatch(/\.chk\{[^}]*transition:background-color 220ms,border-color 220ms/);
  });
});

describe('the workout on a narrow phone', () => {
  // On the stage it lay over the hands of a coach who lies down (31 December 2026).
  it('has “How to” at the end of the row of small pictures, which leaves it the room, so nothing lies on the coach', () => {
    expect(css).toContain('.sstage .show{position:absolute;right:0;bottom:calc(100% + 8px);z-index:1;min-height:48px}');
    expect(css).toContain('.setw:not(.send)>.tlstrip{margin-right:calc(43px + 53px * var(--ts,1))}');
    expect(css).not.toMatch(/\.setw[^{}]*\.manpics\{[^}]*left:/);
    // The still picture is as large as its place, or a low one cut off his head.
    expect(css).toContain('.sstage .manbox.still:not(.hold){--h:min(var(--mh),50vw - var(--ask,0px))}');
  });
  it('leaves “rest 2.5 min” out of the line under the name, where it took a second one, and only there', () => {
    const sub = () => train.trainHead().sub.replace(/\u00a0/g, ' ');
    now().plan = [['bench', 3, '5-8', 150]];
    expect(sub()).toBe('3 sets of 5–8 reps, rest 2.5 min');
    document.documentElement.classList.add('tight');
    expect(sub()).toBe('3 sets of 5–8 reps');
    document.documentElement.classList.remove('tight');
  });
  it('gives a hidden word of a box no width, or the page is wider than the phone', () => {
    expect(css).toMatch(/\.sbox span:not\(\.sr\)\{min-width:min-content;/);
    expect(css).not.toMatch(/\.sbox span\{min-width/);
  });
  it('has room for four done sets, so none is cut at the edge', () => {
    expect(css).toContain('.stabs .seg button{flex:1 0 var(--tw,54px);min-height:50px;padding:2px 0;scroll-snap-align:start}');
    expect(css).toMatch(/@media\(max-width:359px\)\{[^@]*\.stabs\{gap:4px\}/);
  });
  it('gives a box, − and + and the buttons of a set a tap of 48 px, with little room too', () => {
    expect(css).toMatch(/label\.sbox\{[^}]*min-height:58px/);
    expect(css).toContain('.lower label.sbox{min-height:48px}');
    expect(css).toMatch(/\.sstep button\{[^}]*min-width:48px;min-height:50px/);
    expect(css).toContain('.lower .sstep button{min-height:48px}');
    expect(css).toContain('.stabs .x{width:48px;height:48px}');
  });
  // At 130% text and more the top of an 8 was cut off by its own box (2 January 2027).
  it('has numbers that fit the height and the width of their box with any text, beside each other', () => {
    expect(css).toContain('font-size:calc(min(var(--fs-hero), var(--tall), var(--roomy)) / var(--ts,1))');
    const boxes = [...css.matchAll(/\.sbox input\{--(?:tall):(\d+)px;[^}]*?height:(\d+)px/g)].map((m) => [+m[1], +m[2]]);
    expect(boxes).toEqual([[70, 54], [60, 46]]); // and with less room
    for (const [tall, high] of boxes) expect(tall * 0.72).toBeLessThan(high); // a figure is .7 of its size high
    expect(css).not.toMatch(/\.bigtext \.snums?\{/);
  });
  it('puts the chips of a done set under its words where they do not fit beside them', () => {
    expect(css).toContain('.ssay .hint,.ssay .hint>.row{display:flex;flex-wrap:wrap;');
    expect(css).toContain('.ssay .hint>span:first-child{flex:1 1 5em;min-width:0}');
  });
  it('keeps the button that logs a set above the keyboard, where there is room over it for the boxes', () => {
    expect(css).toContain('@media(min-height:320px){body.kbd .sgo{position:sticky;bottom:calc(var(--kb,0px) + 8px)}}');
    // That the box typed in is not left under it: tests/keyboard.test.ts.
  });
});

// After four sets with 102.5 kg the row was wider than its place, and the first tab read “02.5 × 5” (31 December 2026).
describe('the tabs of the sets', () => {
  /** A row 236 px wide of `n` tabs, each so wide on one line and so wide with the weight over the reps. */
  const row = (n: number, one: number, two: number) => {
    const cls = new Set<string>(),
      style = new Map<string, string>();
    const el = {
      clientWidth: 236,
      get scrollWidth() {
        return Math.max(236, n * (cls.has('two') ? two : one));
      },
      classList: { add: (c: string) => void cls.add(c), remove: (c: string) => void cls.delete(c) },
      style: { setProperty: (k: string, v: string) => void style.set(k, v), removeProperty: (k: string) => void style.delete(k) },
      querySelectorAll: () => Array.from({ length: n }, () => ({ offsetWidth: cls.has('two') ? two : one })),
    };
    fitTabs(el as never);
    return { two: cls.has('two'), tw: style.get('--tw') };
  };
  it('put the weight over the reps only where one line does not fit, and then show whole tabs only', () => {
    expect(row(4, 56, 56)).toEqual({ two: false, tw: undefined });
    expect(row(4, 66, 56)).toEqual({ two: true, tw: undefined });
    expect(row(8, 66, 56)).toEqual({ two: true, tw: '59px' });
    expect(row(5, 110, 105)).toEqual({ two: true, tw: '118px' });
    expect(css).toContain('.stabs .two small span{display:block}');
  });
  it('have the weight and the reps each in a part of their own', () => {
    Object.assign(now().ex.bench[0], { kg: 102.5, r: 5, ok: 1 });
    expect(every()).toContain('<small class="num"><span>102.5 </span><span>× 5</span></small>');
  });
});

// At the largest text the answer “3+” broke into a 3 with its plus under it (31 December 2026).
describe('the answers under a set', () => {
  it('stay on one line each, and grow with the text', () => {
    expect(css).toContain('.ssay .rirq .chip{flex:none;min-width:50px;min-height:48px;font-weight:var(--wm);white-space:nowrap}');
  });
});

// A set ticked by mistake could not be taken back while its question stood there, as it could in the old look (31 December 2026).
describe('a set that was just ticked', () => {
  it('goes back with one tap on “Not done”, which stands with the question about it', () => {
    tap('tickset', 'bench|0');
    const html = train.vSession(now());
    expect(html).toMatch(/<div class="rirq"[^>]*>(?:(?!<\/div>).)*data-act="tickset" data-k="bench\|0">Not done<\/button><\/div>/);
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000); // not the second of two fast taps
    tap('tickset', 'bench|0');
    later.mockRestore();
    expect(now().ex.bench[0].ok).toBe(0);
    expect(train.vSession(now())).not.toContain('class="rirq"');
  });
});

// “Set 1 done” lay over the numbers and the tabs of the sets as a workout opened: on a phone 568 px high, and on one of 720 px whose own bars take 72 of
// them, which a media query counted as room (31 December 2026). So the page measures.
describe('a workout on every phone', () => {
  type Row = { screen: number; bars?: [number, number]; said?: number; name?: number; man?: boolean; plates?: boolean; coming?: number };
  /** A page of a set as tall as the styles make it, on a screen so high, whose own bars lie over it. Gives how it fits, and where things then stand. */
  const page = ({ screen, bars = [0, 0], said = 52, name = 1, man = true, plates = true, coming = 0 }: Row, was = new Set<string>()) => {
    const box = () => {
        const style = new Map<string, string>(),
          cls = new Set<string>();
        return { style: { setProperty: (k: string, v: string) => void style.set(k, v) }, classList: { toggle: (c: string, on: boolean) => void (on ? cls.add(c) : cls.delete(c)) }, get: (k: string) => parseFloat(style.get(k) ?? ''), cls };
      },
      [el, stage, say] = [box(), box(), box()];
    for (const c of was) el.cls.add(c);
    const low = () => el.cls.has('lower'),
      none = () => el.cls.has('lowest'),
      top = () => bars[0] + 66 + 19 * (name - 1) + (low() ? 67 : 77),
      high = () => (none() ? 0 : man ? stage.get('--mh') || 156 : 66),
      words = () => Math.max(said, low() ? 46 : 52, none() || !man ? say.get('--say') || 46 : 0),
      sets = () => top() + high() + words() + (low() ? (plates ? 193 : 174) : plates ? 237 : 195);
    const parts: Record<string, unknown> = {
      '.sstage': Object.assign(stage, { get offsetHeight() { return high(); } }),
      '.ssay': Object.assign(say, { get offsetHeight() { return words(); } }),
      '.swork': { offsetHeight: 56, getBoundingClientRect: () => ({ bottom: sets() + coming }) },
      '.sgo': { offsetHeight: 56 },
      '.barrow': plates && {},
    }; // prettier-ignore
    // Over the bar of a rest the button stands higher (body.resting .sgo).
    Object.assign(globalThis, { getComputedStyle: () => ({ bottom: `${86 + bars[1] + (document.body.classList.contains('resting') ? 92 : 0)}px`, transform: coming ? `matrix(1, 0, 0, 1, 0, ${coming})` : 'none' }), innerWidth: 360, scrollY: 0 });
    Object.assign(document.documentElement, { clientHeight: screen });
    fitRoom({ ...el, id: `ex-${JSON.stringify([name, man, plates])}`, querySelector: (q: string) => parts[q] || null } as never);
    return { way: none() ? 'lowest' : low() ? 'lower' : '', coach: none() ? 0 : high(), numbers: top() + high() + words(), sets: sets(), free: screen - 86 - bars[1] - 56 - sets(), small: stage.cls.has('low'), cls: el.cls };
  };
  const PHONES: Row[] = [{ screen: 568 }, { screen: 640 }, { screen: 640, bars: [24, 48] }, { screen: 720 }, { screen: 720, bars: [24, 48] }, { screen: 780 }, { screen: 800, bars: [30, 24] }, { screen: 915, bars: [30, 24] }];
  it('has the sets free of the button that logs one, with the phone’s own bars too, a name on two lines, or no coach', () => {
    for (const phone of PHONES.slice(1)) for (const more of [{}, { name: 2 }, { man: false }, { plates: false }]) expect(page({ ...phone, ...more }).free, JSON.stringify({ ...phone, ...more })).toBeGreaterThanOrEqual(4);
  });
  it('gives the coach what is left: more on a higher phone, smaller rows where it is tight, and no coach where he would be a speck', () => {
    expect(PHONES.map((p) => page(p).way).join()).toBe('lowest,lowest,lowest,,lower,,,');
    expect(page({ screen: 915, bars: [30, 24] }).coach).toBeGreaterThan(page({ screen: 800, bars: [30, 24] }).coach);
    for (const p of PHONES) expect(page(p).coach || 106).toBeGreaterThanOrEqual(106);
    // The same page after the phone was turned, or no longer shares its screen.
    expect([page({ screen: 568 }).way, page({ screen: 915 }).way]).toEqual(['lowest', '']);
  });
  it('keeps the numbers and the sets where they are when the question after a set comes and when it goes', () => {
    for (const phone of PHONES) for (const man of [true, false]) {
      const before = page({ ...phone, man }), asked = page({ ...phone, man, said: 69 }, before.cls), after = page({ ...phone, man }, asked.cls);
      expect([asked.numbers, asked.way], JSON.stringify(phone)).toEqual([before.numbers, before.way]);
      expect(after).toEqual(before);
    } // prettier-ignore
    for (let room = 60; room < 700; room += 7) for (const lower of [true, false]) {
      const [said, asked] = [lower ? 46 : 52, 69], a = coachHeight(room, said, lower), b = coachHeight(room - (asked - said), asked, lower);
      expect(a === null ? null : a + said).toBe(b === null ? null : b + asked);
    } // prettier-ignore
  });
  it('makes the clock of a rest smaller where the coach is', () => {
    expect(page({ screen: 780 }).small).toBe(false);
    expect(page({ screen: 760 }).small).toBe(true);
    expect(css).toContain('.low .srin>b,.noman .srin>b,.lowest .srin>b{');
  });
  it('stays as it is while the keyboard is up, which some phones take off the height of the page', () => {
    const open = page({ screen: 800, bars: [30, 24] });
    Object.assign(document, { activeElement: { tagName: 'INPUT' } });
    const typing = page({ screen: 500, bars: [30, 24] });
    Object.assign(document, { activeElement: null });
    expect([typing.way, typing.coach]).toEqual(['', open.coach]);
    expect(page({ screen: 500, bars: [30, 24] }).way).toBe('lowest'); // a window that is as low without a keyboard
  });
  // On another screen the rest is the bar over the tabs, and body.resting still said so as the workout was measured again: the button stood 88 px higher.
  it('is laid out as ever when it is come back to during a rest', () => {
    const was = page({ screen: 780 });
    document.body.classList.add('resting');
    expect(page({ screen: 780 })).toEqual(was);
  });
  // Arriving from Settings the screen rises into place, and was measured 12 px low: a smaller coach, and on some phones smaller rows that then stayed.
  it('is laid out as it will stand while the screen is still coming in', () => {
    for (const phone of PHONES) {
      const there = page(phone), coming = page({ ...phone, coming: 12 });
      expect([coming.way, coming.coach], JSON.stringify(phone)).toEqual([there.way, there.coach]);
    } // prettier-ignore
  });
  it('puts the rest where the small pictures are when there is no coach to stand beside', () => {
    expect(css).toContain('.lowest .manbox{display:none}');
    expect(css).toContain('.lowest.rests>.tlstrip,.lowest.rests .show{visibility:hidden}');
    expect(css).toContain('.lowest.rests .srest{top:auto;bottom:calc(100% + 8px);width:100%}');
  });
  it('asks no media query how high the phone is', () => {
    const blocks = [...css.matchAll(/@media\([^{]*(?:min|max)-height[^{]*\)\{((?:[^{}]*\{[^{}]*\})*)/g)].map((m) => m[1]).join('');
    expect(blocks).toContain('body.kbd .sgo');
    expect(blocks).not.toMatch(/\.setw|\.sstage|\.swork|\.snum|\.stabs|\.ssay|\.manbox/);
  });
});
