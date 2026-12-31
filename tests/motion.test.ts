import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CROSS_MS, flash, FLY_MS, makeEntry, MAX_MS, picKey, reduced, resetTweens, ROOM_MS, scrollBehavior, settle, tw } from '../src/motion';

// Motion must feel quick and never get in the way: every transition and animation in the stylesheet ends within
// MAX_MS (delays included), only the wait for the AI loops, and reduced motion turns it all off. One moment may
// take up to CROSS_MS, as the owner asked on 23 December 2026: today goes over its calorie target (.cross).
const css = readFileSync('src/styles.css', 'utf8');

const ms = (t: string) => (t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000);
const times = (v: string) => [...v.matchAll(/(?<![\w-])(\d*\.?\d+m?s)\b/g)].map((m) => ms(m[1]));
/** Every declaration of the property with the rule's selector, from the whole stylesheet. */
function decls(prop: string) {
  return [...css.matchAll(new RegExp(`([^{}]*)\\{[^{}]*?(?<![\\w-])${prop}:([^;}]+)`, 'g'))].map((m) => ({ sel: m[1].trim(), v: m[2] }));
}

describe('motion timing', () => {
  it('keeps every transition within the limit', () => {
    expect(MAX_MS).toBeLessThanOrEqual(300);
    for (const d of decls('transition')) {
      // The bar along the bottom takes on the colour of the next room as slowly as the room itself comes: nothing waits for it.
      const slow = d.sel.replace(/\/\*[\s\S]*?\*\//g, '').trim() === '.tabs' && d.v === `background-color ${ROOM_MS}ms`;
      for (const t of times(d.v)) expect(t, `${d.sel} { transition:${d.v} }`).toBeLessThanOrEqual(slow ? ROOM_MS : MAX_MS);
    }
  });

  it('ends every animation within the limit, its delay included, apart from loading loops', () => {
    for (const d of decls('animation')) {
      if (/\binfinite\b/.test(d.v) || /^\s*none/.test(d.v)) continue;
      // Several on one element are each looked at by themselves; a curve's own commas do not part them.
      for (const one of d.v.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, (x) => x.replace(/,/g, ';')).split(',')) {
        const [dur = 0, delay = 0] = times(one);
        expect(dur + delay, `${d.sel} { animation:${one} }`).toBeLessThanOrEqual(d.sel.startsWith('.cross ') ? CROSS_MS : d.sel.startsWith('.sky.breath ') ? MAX_MS : MAX_MS);
      }
    }
    const longest = Math.max(...decls('animation-delay').flatMap((d) => times(d.v)));
    // the staggered screen entry: last child's delay plus the rise itself
    const rise = times(decls('animation').find((d) => d.v.startsWith('rise'))!.v)[0];
    expect(longest + rise).toBeLessThanOrEqual(MAX_MS);
  });

  it('lets only the crossing of the target take longer, on parts that take no tap and are made for it', () => {
    expect(CROSS_MS).toBeLessThanOrEqual(900);
    const long = [...decls('animation'), ...decls('animation-duration')].filter((d) => !/\binfinite\b/.test(d.v) && times(d.v).some((t) => t > MAX_MS));
    expect(long.length).toBeGreaterThan(0);
    for (const d of long) for (const s of d.sel.replace(/\/\*[\s\S]*?\*\//g, '').split(',')) expect(s.trim()).toMatch(/^\.cross /);
    expect(MAX_MS).toBeLessThanOrEqual(700);
    expect(decls('pointer-events').find((d) => d.sel.endsWith('.hwas'))?.v).toBe('none'); // the number of before lies on top of the one of now
    // The last digits run a little longer than the others: they too have to be done in time.
    const start = 320;
    for (const d of decls('animation-duration').filter((x) => x.sel.startsWith('.cross '))) for (const t of times(d.v)) expect(start + t, d.sel).toBeLessThanOrEqual(CROSS_MS);
  });

  it('only loops the liquid that shows that the AI is reading', () => {
    const loops = decls('animation').filter((d) => /\binfinite\b/.test(d.v));
    expect(loops.map((d) => [d.sel, d.v.split(' ')[0]])).toEqual([['.wait .tube>i', 'flow']]);
  });

  it('turns everything off for reduced motion', () => {
    expect(css).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important\}\}/);
  });
});

describe('motion never blocks a tap', () => {
  it('lets taps through a toast', () => {
    const rule = css.match(/\.toast\{[^}]*\}/)![0];
    expect(rule).toContain('pointer-events:none');
    // only the Undo button takes a tap, and not while the message fades out
    expect(css).toMatch(/\.toast-undo\{[^}]*pointer-events:auto/);
    expect(css).toMatch(/\.toast\.out \.toast-undo\{pointer-events:none\}/);
  });
  it('lets taps through a closing sheet', () => {
    expect(css).toMatch(/\.sheet-bg\.out\{[^}]*pointer-events:none/);
  });
});

/** A stand-in element: enough of classList and events for flash(). */
function fakeEl() {
  const cls = new Set<string>();
  const handlers: Record<string, () => void> = {};
  return {
    cls,
    offsetWidth: 1,
    classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c), contains: (c: string) => cls.has(c) },
    addEventListener: (ev: string, f: () => void) => (handlers[ev] = f),
    end: () => handlers.animationend?.(),
  };
}

describe('flash', () => {
  it('plays a one-off highlight and clears it when it ends, so it can play again', () => {
    const el = fakeEl();
    flash(el as unknown as HTMLElement);
    expect(el.cls.has('just')).toBe(true);
    el.end();
    expect(el.cls.has('just')).toBe(false);
  });
  it('does nothing for a missing element', () => {
    expect(() => flash(null)).not.toThrow();
  });
});

// Found on 22 December 2026: + Glass and then − within two frames left the old number on the screen, because the first
// tap's move ran after the second tap had drawn the page.
describe('a value that moves from what was last shown', () => {
  /** A page where each drawn value is an element, and two frames pass when asked. */
  function screen() {
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
    let shown: Record<string, string> = {};
    const root = {
      querySelector: (q: string) => {
        const id = q.match(/data-tw="([^"]+)"/)![1];
        return id in shown ? { style: { setProperty: (_: string, v: string) => void (shown[id] = v) } } : null;
      },
    } as never;
    return {
      draw(o: Record<string, string>) {
        shown = Object.fromEntries(Object.entries(o).map(([id, to]) => [id, tw(id, 'width', to, '0%').slice(6)]));
        settle(root);
      },
      frame: () => frames.splice(0).forEach((f) => f()),
      shown: () => shown,
    };
  }
  beforeEach(resetTweens);
  afterEach(() => vi.unstubAllGlobals());
  it('ends on the newest value when two draws come within two frames', () => {
    const s = screen();
    s.draw({ a: '50%' });
    s.frame();
    s.frame();
    expect(s.shown()).toEqual({ a: '50%' });
    s.draw({ a: '60%' }); // + Glass
    s.draw({ a: '50%' }); // and straight back
    for (let i = 0; i < 4; i++) s.frame();
    expect(s.shown()).toEqual({ a: '50%' });
    s.draw({ a: '60%' });
    s.frame();
    s.draw({ a: '70%' });
    for (let i = 0; i < 4; i++) s.frame();
    expect(s.shown()).toEqual({ a: '70%' });
    s.draw({ a: '70%' });
    expect(s.shown()).toEqual({ a: '70%' });
  });
  it('forgets everything when asked, moves under way too', () => {
    const s = screen();
    s.draw({ a: '50%' });
    resetTweens();
    s.draw({ a: '0%' });
    for (let i = 0; i < 4; i++) s.frame();
    expect(s.shown()).toEqual({ a: '0%' });
  });
});

describe('reduced motion in code', () => {
  it('reads the setting, and assumes motion is fine where it cannot be read', () => {
    expect(reduced()).toBe(false);
    expect(scrollBehavior()).toBe('smooth');
    const g = globalThis as { matchMedia?: unknown };
    g.matchMedia = (q: string) => ({ matches: q.includes('reduce') });
    try {
      expect(reduced()).toBe(true);
      expect(scrollBehavior()).toBe('auto');
    } finally {
      delete g.matchMedia;
    }
  });
});

describe('the screen entry animation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('plays for the render that follows a tab change and is gone before any re-render', () => {
    const el = fakeEl();
    const e = makeEntry(el as unknown as HTMLElement);
    e.start();
    expect(el.cls.has('enter')).toBe(true);
    e.rendered(); // the tab's own render keeps it
    expect(el.cls.has('enter')).toBe(true);
    e.rendered(); // a re-render inside the window would replay the rise
    expect(el.cls.has('enter')).toBe(false);
  });
  it('comes off by itself within the motion limit', () => {
    const el = fakeEl();
    const e = makeEntry(el as unknown as HTMLElement);
    e.start();
    e.rendered();
    vi.advanceTimersByTime(MAX_MS);
    expect(el.cls.has('enter')).toBe(false);
  });
});

// Audit findings 9 and 10 in #237: switches and segmented buttons are drawn again in their new state, so their
// transition never ran, and the rest bar appeared with no motion.
describe('controls that glide', () => {
  it('lets a switch show its old state for a frame, with no transition, so it can slide to the new one', () => {
    expect(css).toMatch(/\.switch\.wason i::after/);
    expect(css).toMatch(/\.switch\[aria-pressed=true\]:not\(\.wasoff\) i::after/);
    expect(css).toMatch(/\.switch\.wason i,\.switch\.wason i::after,\.switch\.wasoff i,\.switch\.wasoff i::after\{transition:none\}/);
  });
  it('does the same for the pressed button of a segmented control', () => {
    expect(css).toMatch(/\.seg button\[aria-pressed=true\]:not\(\.wasoff\),\.seg button\.wason,/);
  });
  it('plays it from the click, for every switch and segmented button', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/glideFrom\(el\)/);
  });
  /** Two answers of a switch beside each other, in a page of their own. */
  const aSwitch = (o: { still?: boolean; rows?: boolean; across?: boolean } = {}) => {
    const now = { on: 0 },
      put: { style: Record<string, string>; cls: string; moves: unknown[][]; gone: boolean; end: () => void }[] = [],
      seg: Record<string, unknown> = {},
      segCls = new Set<string>();
    const names = (set: Set<string>) => ({ add: (...c: string[]) => c.forEach((x) => set.add(x)), remove: (...c: string[]) => c.forEach((x) => set.delete(x)), contains: (c: string) => set.has(c) });
    const button = (i: number) => {
      const cls = new Set<string>();
      return { dataset: { act: 'trpart', k: String(i) }, cls, classList: names(cls), closest: (q: string) => (q.split(',').includes('.seg') ? seg : null), getAttribute: () => String(now.on === i), offsetWidth: 1, animate: () => ({}), getBoundingClientRect: () => ({ left: 10 + 100 * (o.rows ? 0 : i), top: o.rows || o.across ? 50 * i : 0, width: 100, height: 44 }) };
    };
    const buttons = [button(0), button(1)];
    Object.assign(seg, { classList: names(segCls), offsetWidth: 1, getBoundingClientRect: () => ({ left: 10, top: 0, width: 200, height: 44 }), querySelectorAll: (q: string) => (q === '.sgl' ? [] : buttons), append: (x: (typeof put)[0]) => void put.push(x) });
    vi.stubGlobal('CSS', { escape: (x: string) => x });
    vi.stubGlobal('matchMedia', () => ({ matches: !!o.still }));
    vi.stubGlobal('getComputedStyle', () => ({ backgroundColor: 'lime', backgroundImage: 'none', boxShadow: 'none', borderRadius: '99px' }));
    vi.stubGlobal('requestAnimationFrame', (f: () => void) => f());
    vi.stubGlobal('document', {
      querySelectorAll: () => buttons,
      createElement: () => {
        const x = { style: {} as Record<string, string>, className: '', moves: [] as unknown[][], gone: false, isConnected: true, remove: () => void ((x.gone = true), (x.isConnected = false)), animate: (...a: unknown[]) => (x.moves.push(a), { set onfinish(f: () => void) { x.end = f; } }), end: () => {} };
        return x;
      },
    }); // prettier-ignore
    return { now, put, segCls, buttons };
  };
  it('slides the pill from the answer that was chosen to the new one, as one thing, and leaves nothing behind', async () => {
    const { glideFrom } = await import('../src/motion');
    const s = aSwitch();
    const after = glideFrom(s.buttons[1] as unknown as HTMLElement)!;
    s.now.on = 1; // what the tap did
    after();
    expect(s.put).toHaveLength(1);
    expect(s.put[0].style).toMatchObject({ left: '100px', width: '100px', height: '44px' });
    const [frames, how] = s.put[0].moves[0] as [{ transform: string }[], { duration: number }];
    expect(frames.map((f) => f.transform)).toEqual(['translate(-100px,0px) scale(1,1)', 'none']);
    expect(how.duration).toBeLessThanOrEqual(MAX_MS);
    expect(s.segCls.has('glid')).toBe(true); // the button's own ground waits for it
    s.put[0].end();
    expect([s.put[0].gone, ...s.segCls]).toEqual([true]);
    vi.unstubAllGlobals();
  });
  it('is put down on the first one that is chosen, as on a meal that opens: it comes from nowhere else', async () => {
    const { glideFrom } = await import('../src/motion');
    const s = aSwitch();
    s.now.on = -1;
    const after = glideFrom(s.buttons[1] as unknown as HTMLElement)!;
    s.now.on = 1;
    after();
    const [frames, how] = s.put[0].moves[0] as [{ opacity: number; transform: string }[], { duration: number }];
    expect(frames).toEqual([{ opacity: 0, transform: 'translateY(-6px) scale(1.16)' }, { opacity: 1, transform: 'none' }]);
    expect(how.duration).toBeLessThanOrEqual(MAX_MS);
    s.put[0].end();
    expect([s.put[0].gone, ...s.segCls]).toEqual([true]);
    vi.unstubAllGlobals();
  });
  it('lies on the days of the week, the four meals, the tiles of the dishes and the exercises of the next workout and the answers of the welcome too, and sees an open meal as the chosen one', () => {
    const src = readFileSync('src/motion.ts', 'utf8');
    expect(src).toContain("const GROUPS = '.seg,.wk,.mealp,.xpick,.tnl,.askt,.askr';");
    expect(src).toMatch(/aria-pressed'\) === 'true' \|\| b\.getAttribute\('aria-expanded'\) === 'true'/);
  });
  it('slides down a list as along a row, and nothing across two rows, for the answer that is chosen already, or for someone who asked for less motion', async () => {
    const { glideFrom } = await import('../src/motion');
    const list = aSwitch({ rows: true });
    const down = glideFrom(list.buttons[1] as unknown as HTMLElement)!;
    list.now.on = 1;
    down();
    expect((list.put[0].moves[0][0] as { transform: string }[])[0].transform).toBe('translate(0px,-50px) scale(1,1)');
    const rows = aSwitch({ across: true });
    const after = glideFrom(rows.buttons[1] as unknown as HTMLElement)!;
    rows.now.on = 1;
    after();
    expect(rows.put).toEqual([]);
    const same = aSwitch();
    glideFrom(same.buttons[0] as unknown as HTMLElement)!();
    expect(same.put).toEqual([]);
    expect(glideFrom(aSwitch({ still: true }).buttons[1] as unknown as HTMLElement)).toBeNull();
    vi.unstubAllGlobals();
  });
  it('raises the rest bar when it appears', () => {
    expect(css).toMatch(/\.rest\{[^}]*animation:rise 200ms/);
  });
});

describe('a picture that travels', () => {
  it('knows the small copy in a row and the large one in the sheet as one picture, with and without the letters a build adds', () => {
    expect(picKey('/assets/palak-paneer-D3k_9xQz.webp')).toBe('palak-paneer');
    expect(picKey('https://x.y/src/dishes/palak-paneer.webp?url')).toBe('palak-paneer');
    expect(picKey('/assets/poha-AbC12-x9.webp')).toBe('poha');
    expect(picKey('/assets/palak-paneer-D3k_9xQz.webp')).not.toBe(picKey('/assets/paneer-tikka-D3k_9xQz.webp'));
  });
  it('is there within the limit, over everything, and takes no tap', () => {
    expect(FLY_MS).toBeLessThanOrEqual(MAX_MS);
    expect(css).toMatch(/\.flying\{position:fixed;z-index:80;pointer-events:none/);
  });
});

describe('from which side a tab comes in', () => {
  it('is the side it stands on in the bar, and none for a screen inside a tab', async () => {
    const { sideOf } = await import('../src/app');
    expect(sideOf('today', 'train')).toBe(1);
    expect(sideOf('progress', 'meals')).toBe(-1);
    expect(sideOf('meals', 'dishes')).toBe(0);
    expect(sideOf('today', 'settings')).toBe(0);
    // cut off at the edge, or the page is wider for a moment and the tab bar jumps
    expect(css).toMatch(/@supports \(overflow:clip\)\{body\.enter #view\{overflow-x:clip\}/);
    expect(css).toMatch(/@keyframes come\{from\{opacity:0;transform:translate\(calc\(var\(--dir,0\)\*36px\)/);
  });
});
