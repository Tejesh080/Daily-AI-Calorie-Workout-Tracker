import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CROSS_MS, MAX_MS, POUR_MS, SLIDES, flash, makeEntry, makeLoop, reduced, resetTweens, scrollBehavior, settle, slideFrom, startsAt, tw } from '../src/motion';

// Motion must feel quick and never get in the way: every transition and animation in the stylesheet ends within
// MAX_MS (delays included), loading shimmers are the only loops, and reduced motion turns it all off. One moment may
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
      for (const t of times(d.v)) expect(t, `${d.sel} { transition:${d.v} }`).toBeLessThanOrEqual(d.sel.trim() === '.plv' ? POUR_MS : MAX_MS);
    }
  });

  it('ends every animation within the limit, its delay included, apart from loading loops', () => {
    for (const d of decls('animation')) {
      if (/\binfinite\b/.test(d.v) || /^\s*none/.test(d.v)) continue;
      // Several on one element are each looked at by themselves; a curve's own commas do not part them.
      for (const one of d.v.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, (x) => x.replace(/,/g, ';')).split(',')) {
        const [dur = 0, delay = 0] = times(one);
        const sel = d.sel.replace(/\/\*[\s\S]*?\*\//g, '').trim();
        expect(dur + delay, `${sel} { animation:${one} }`).toBeLessThanOrEqual(sel.startsWith('.cross ') ? CROSS_MS : sel.startsWith('.pour.go ') ? POUR_MS : MAX_MS);
      }
    }
    const longest = Math.max(...decls('animation-delay').flatMap((d) => times(d.v)));
    // the staggered screen entry: last child's delay plus the rise itself
    const rise = times(decls('animation').find((d) => d.v.startsWith('rise'))!.v)[0];
    expect(longest + rise).toBeLessThanOrEqual(MAX_MS);
  });

  it('rolls the digits one after the other from the last, like a counter, and is done in time', () => {
    const all = decls('transition-delay').filter((d) => /\.dstack$/.test(d.sel));
    expect(all.map((d) => [d.sel.replace(/\/\*[\s\S]*?\*\//g, '').trim(), times(d.v)[0]])).toEqual([['.dcol:nth-last-child(2) .dstack', 18], ['.dcol:nth-last-child(3) .dstack', 36], ['.dcol:nth-last-child(n+4) .dstack', 54]]);
    const [dur] = times(decls('transition').find((d) => d.sel === '.dstack')!.v);
    expect(dur + 54).toBeLessThanOrEqual(MAX_MS);
  });

  it('lets only the crossing of the target and the liquid in the glass take longer, on parts that take no tap and are made for it', () => {
    expect(CROSS_MS).toBeLessThanOrEqual(900);
    expect(POUR_MS).toBeLessThanOrEqual(1200);
    const long = [...decls('animation'), ...decls('animation-duration')].filter((d) => !/\binfinite\b/.test(d.v) && times(d.v).some((t) => t > MAX_MS));
    expect(long.length).toBeGreaterThan(0);
    for (const d of long) for (const s of d.sel.replace(/\/\*[\s\S]*?\*\//g, '').split(',')) expect(s.trim()).toMatch(/^\.(?:cross|pour\.go) /);
    for (const s of ['.hhot', '.hwas', '.cross .cring::before', '.plv']) expect(decls('pointer-events').find((d) => d.sel.endsWith(s))?.v, s).toBe('none');
    // The last digits run a little longer than the others: they too have to be done in time.
    const start = 320;
    for (const d of decls('animation-duration').filter((x) => x.sel.startsWith('.cross '))) for (const t of times(d.v)) expect(start + t, d.sel).toBeLessThanOrEqual(CROSS_MS);
  });

  it('only loops loading indicators', () => {
    const loops = decls('animation').filter((d) => /\binfinite\b/.test(d.v));
    // the shimmers, and while the AI reads a meal the three dots, the drifting surface of the glass and the light round the phone
    for (const d of loops) expect(d.v, d.sel).toMatch(/^(sweep|dots|drift|rimup|rimalong)\b/);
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

describe('the exercise photo slideshow', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const make = (over: Partial<{ has: boolean; hidden: boolean; reduced: boolean }> = {}) => {
    const st = { has: true, hidden: false, reduced: false, ...over };
    let ticks = 0;
    const loop = makeLoop(1300, { has: () => st.has, hidden: () => st.hidden, reduced: () => st.reduced, tick: () => ticks++ });
    return { st, loop, ticks: () => ticks };
  };
  it('runs one interval while a photo is on screen', () => {
    const { loop, ticks } = make();
    loop.sync();
    loop.sync();
    vi.advanceTimersByTime(2600);
    expect(ticks()).toBe(2);
    expect(vi.getTimerCount()).toBe(1);
  });
  it('leaves no interval once the photo is gone after a re-render', () => {
    const { st, loop } = make();
    loop.sync();
    st.has = false;
    loop.sync();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('stops itself on a tick that finds no photo', () => {
    const { st, loop } = make();
    loop.sync();
    st.has = false;
    vi.advanceTimersByTime(1300);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('never starts with reduced motion, and stops in the background', () => {
    const a = make({ reduced: true });
    a.loop.sync();
    expect(vi.getTimerCount()).toBe(0);
    const b = make();
    b.loop.sync();
    b.st.hidden = true;
    b.loop.sync();
    expect(vi.getTimerCount()).toBe(0);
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
    expect(css).toMatch(/\.seg button\[aria-pressed=true\]:not\(\.wasoff\),\.seg button\.wason\{/);
  });
  it('plays it from the click, for every switch and segmented button', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toMatch(/glideFrom\(el\)/);
  });
  it('raises the rest bar when it appears', () => {
    expect(css).toMatch(/\.rest\{[^}]*animation:rise 200ms/);
  });
});


// The owner, 24 December 2026: "the whole app should feel its smooth and liquidy". The ground of a chosen day, meal or
// measure went out in one place and came up in another. Now the same drop slides over, as the one in the tab bar does.
describe('the ground of what is chosen', () => {
  it('starts where the old choice was, in its size', () => {
    expect(startsAt({ x: 3, y: 3, w: 80, h: 44 }, { x: 170, y: 3, w: 100, h: 44 })).toBe('translate(-167px,0px) scale(0.8,1)');
    expect(startsAt({ x: 3, y: 50, w: 100, h: 44 }, { x: 3, y: 3, w: 100, h: 44 })).toBe('translate(0px,47px) scale(1,1)');
  });
  /** A group of buttons on a page, `at` of them chosen, that is drawn anew by the tap. */
  function page(at: number) {
    const log: { from: string; ms: number }[] = [];
    const group = (chosen: number) => {
      const g = { isConnected: true, kids: [] as unknown[], cls: new Set<string>(), getBoundingClientRect: () => ({ left: 10, top: 20 }), prepend: (x: unknown) => void g.kids.unshift(x), querySelector: () => null, classList: { add: (c: string) => g.cls.add(c), remove: (c: string) => g.cls.delete(c) }, clientLeft: 0, clientTop: 0, scrollLeft: 0, scrollTop: 0 } as Record<string, unknown> & { kids: unknown[]; cls: Set<string>; isConnected: boolean };
      const btn = (i: number) => ({ dataset: { act: 'day', k: String(i) }, style: {}, animate() {}, getAttribute: () => String(i === chosen), closest: (q: string) => (q === SLIDES ? g : null), getBoundingClientRect: () => ({ left: 10 + i * 50, top: 20, width: 48, height: 40 }) });
      g.all = [0, 1, 2].map(btn);
      g.querySelectorAll = () => (g.all as { getAttribute(): string }[]).filter((b) => b.getAttribute() === 'true');
      return g;
    };
    let now = group(at);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('getComputedStyle', () => ({}));
    vi.stubGlobal('document', {
      querySelectorAll: () => [now],
      createElement: () => ({ style: {}, setAttribute() {}, remove() {}, animate: (f: { transform: string }[], o: { duration: number }) => (log.push({ from: f[0].transform, ms: o.duration }), {}) }),
    });
    return { log, now: () => now as never as { all: HTMLElement[]; kids: unknown[]; isConnected: boolean }, draw: (i: number) => ((now.isConnected = false), (now = group(i))) };
  }
  afterEach(() => vi.unstubAllGlobals());
  it('slides over to the new choice once the screen is drawn again, in time', () => {
    const p = page(0),
      go = slideFrom(p.now().all[2])!;
    p.draw(2);
    go();
    expect(p.log).toEqual([{ from: 'translate(-100px,0px) scale(1,1)', ms: expect.any(Number) }]);
    expect(p.log[0].ms).toBeLessThanOrEqual(MAX_MS);
    expect(p.now().kids).toHaveLength(1);
  });
  it('stays where it is when the choice did not change, or nothing was chosen before', () => {
    const p = page(1),
      go = slideFrom(p.now().all[1])!;
    p.draw(1);
    go();
    expect(p.log).toEqual([]);
    expect(slideFrom(page(-1).now().all[0])).toBeNull();
  });
  it('does not move at all with Reduce motion', () => {
    const p = page(0);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(slideFrom(p.now().all[2])).toBeNull();
  });
  it('takes no tap, and gives way to the button it belongs to when it has arrived', () => {
    expect(css).toMatch(/\.sld\{[^}]*pointer-events:none/);
    expect(css).toContain('.sliding button{transition:none!important}\n.sliding [aria-pressed=true]{background:none!important;border-color:transparent!important;box-shadow:none!important}');
    expect(readFileSync('src/main.ts', 'utf8')).toContain('const glide = slideFrom(el) ?? glideFrom(el);');
  });
});

describe('a press', () => {
  it('goes down at once and springs back, on every button alike', () => {
    expect(css).toContain('button:active,a:active,label:active{transition-duration:90ms}');
    expect(css).not.toMatch(/transition:[^;}]*transform 160ms var\(--out\)/);
    expect((css.match(/transform 280ms var\(--bouncy\)/g) ?? []).length).toBeGreaterThan(15);
  });
});
