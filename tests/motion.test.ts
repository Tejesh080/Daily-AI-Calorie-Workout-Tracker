import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_MS, flash, reduced, scrollBehavior } from '../src/motion';

// Motion must feel quick and never get in the way: every transition and animation in the stylesheet ends within
// MAX_MS (delays included), loading shimmers are the only loops, and reduced motion turns it all off.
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
      for (const t of times(d.v)) expect(t, `${d.sel} { transition:${d.v} }`).toBeLessThanOrEqual(MAX_MS);
    }
  });

  it('ends every animation within the limit, its delay included, apart from loading loops', () => {
    for (const d of decls('animation')) {
      if (/\binfinite\b/.test(d.v) || /^\s*none/.test(d.v)) continue;
      const [dur = 0, delay = 0] = times(d.v);
      expect(dur + delay, `${d.sel} { animation:${d.v} }`).toBeLessThanOrEqual(MAX_MS);
    }
    const longest = Math.max(...decls('animation-delay').flatMap((d) => times(d.v)));
    // the staggered screen entry: last child's delay plus the rise itself
    const rise = times(decls('animation').find((d) => d.v.startsWith('rise'))!.v)[0];
    expect(longest + rise).toBeLessThanOrEqual(MAX_MS);
  });

  it('only loops loading indicators', () => {
    const loops = decls('animation').filter((d) => /\binfinite\b/.test(d.v));
    for (const d of loops) expect(d.v, d.sel).toMatch(/^(sweep|breathe)\b/);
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
