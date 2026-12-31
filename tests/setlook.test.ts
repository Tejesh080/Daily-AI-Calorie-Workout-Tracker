import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standIn } from './page';
import { defaultState, type Session, type SetRow } from '../src/state';
import { addDays, today } from '../src/util';

// The boxes of a set: what the app proposes, what was typed and what was done looked the same, a black number in a box (owner, 30 December 2026).
const page = standIn();
const app = await import('../src/app');
const train = await import('../src/views/train');
const { fitTabs, lookAt } = await import('../src/views/setstage');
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

describe('the look of a set', () => {
  it('is grey for a proposal, the grey number of the reps too, and white and bold on the wall once it is done', () => {
    expect(css).toContain('.set:not(.done) input.sug,.set:not(.done) input:placeholder-shown{color:#68655C;font-weight:var(--wt)}');
    expect(css).toContain('.set input::placeholder{color:#68655C;font-weight:var(--wt);opacity:1}');
    expect(css).toMatch(/\.set\.done input\{background:var\(--plate\);color:var\(--ink\);[^}]*font-weight:var\(--wb\)\}/);
    expect(css).toContain('.set.done>.chk{background:var(--acc);border-color:var(--acc)}');
    expect(css).toContain('.set.done>.chk svg{stroke:var(--acc-ink)}');
  });
  it('changes in 180 ms, and the tick as before', () => {
    expect(css).toContain('.set.just input{animation:setDone 180ms var(--out)}');
    expect(css).toMatch(/\.chk\{[^}]*transition:background-color 220ms,border-color 220ms/);
  });
});

describe('the workout on a narrow phone', () => {
  it('keeps the two still pictures beside “How to”, not under it', () => {
    expect(css).toContain('.setw:not(.rests) .manbox.still:not(.hold) .manpics{left:calc(100px * min(var(--ts,1), 1.3))}');
    expect(css).toContain('.bigtext .setw:not(.rests) .manbox.still:not(.hold) .manpics{left:0}');
  });
  it('has room for four done sets, so none is cut at the edge', () => {
    expect(css).toContain('.stabs .seg button{flex:1 0 var(--tw,56px);min-height:56px;padding:2px 0;scroll-snap-align:start}');
    expect(css).toContain('@media(max-width:359px){.stabs{gap:4px}.stabs .x{width:48px;height:48px}.stabs .seg button{border-width:2px}}');
  });
  it('gives the box of the reps a tap of 48 px', () => {
    expect(css).toContain('.sreps label.sbox{display:inline-flex;flex-direction:column;align-items:center;gap:3px;min-width:48px}');
  });
  it('puts the chips of a done set under its words where they do not fit beside them', () => {
    expect(css).toContain('.ssay .hint{flex-wrap:wrap}');
    expect(css).toContain('.ssay .hint>span:first-child{flex-basis:5em}');
  });
  it('keeps the button that logs a set above the keyboard, where there is room over it for the boxes', () => {
    expect(css).toContain('@media(min-height:320px){body.kbd .sgo{position:sticky;bottom:calc(var(--kb,0px) + 8px)}}');
    expect(readFileSync('src/keyboard.ts', 'utf8')).toContain("document.querySelector<HTMLElement>('.sgo')"); // and the box typed in is not left under it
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
    expect(css).toContain('.ssay .rirq .chip{flex:none;min-width:50px;font-weight:var(--wb);white-space:nowrap}');
    expect(css).toContain('.ssay .rirq .chip{min-width:48px}}');
  });
});

// A set ticked by mistake could not be taken back while its question stood there, as it could in the old look (31 December 2026).
describe('a set that was just ticked', () => {
  it('goes back with one tap on “Not done”, which stands with the question about it', () => {
    tap('tickset', 'bench|0');
    const html = train.vSession(now());
    expect(html).toMatch(/<div class="rirq"[^>]*>(?:(?!<\/div>).)*data-act="tickset" data-k="bench\|0">Not done<\/button><\/div>/);
    expect(html).toMatch(/class="setw[^"]* rirshown"/);
    const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000); // not the second of two fast taps
    tap('tickset', 'bench|0');
    later.mockRestore();
    expect(now().ex.bench[0].ok).toBe(0);
    expect(train.vSession(now())).not.toContain('class="rirq"');
    expect(css).toContain('.setw.rirshown{--ask:17px}');
  });
});

// On a phone 568 px high “Set 1 done” lay over the wheel and hid the tabs of the sets as the workout opened (31 December 2026).
/** What stands in the media block that begins so, among the rules for a workout. */
const block = (start: string) => {
  const at = css.indexOf(`${start}\nhtml:not(.bigtext) .setw`);
  return at < 0 ? '' : css.slice(at, css.indexOf('\n}', at));
};
describe('a workout on a short phone', () => {
  it('leaves the coach out and keeps “How to” in the row of small pictures', () => {
    expect(block('@media(max-height:620px){')).toContain('html:not(.bigtext) .setw .manbox{display:none}');
    expect(block('@media(max-width:359px),(max-height:620px){')).toContain('.setw .exstage .show{position:absolute;left:auto;right:0;bottom:calc(100% + 5px);visibility:visible}');
    expect(block('@media(max-width:359px),(max-height:620px){')).toContain('.setw:not(.send)>.tlstrip{margin-right:calc(96px * var(--ts,1))}');
  });
});

// At 320 px “How to” lay over the coach in a plank, and the two still pictures stood against the right edge to keep clear of it (31 December 2026).
describe('the coach of a narrow phone', () => {
  it('has the stage to himself: the still pictures stand in the middle again', () => {
    expect(block('@media(max-width:359px),(max-height:620px){')).toContain('html:not(.bigtext) .setw .manbox.still:not(.hold) .manpics{left:0}');
    expect(css).toContain('@media(max-width:359px) and (min-height:701px){html:not(.bigtext) .setw .exstage .show{bottom:calc(100% + 9px)}}');
  });
});
