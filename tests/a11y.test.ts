import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import { dayButtonLabel, weekStrip } from '../src/views/todaybits';

// Speech and switch users say what they see ("tap Change"), so a button's spoken name must contain its
// visible words (WCAG 2.5.3, label in name). These read the screens' templates for any button whose
// aria-label leaves out the text shown on it.
const views = ['src/views', 'src'].flatMap((dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => ({ f: `${dir}/${f}`, src: readFileSync(`${dir}/${f}`, 'utf8') })),
);

describe('label in name', () => {
  it('every labelled button with plain visible words says those words', () => {
    const bad: string[] = [];
    for (const { f, src } of views)
      for (const m of src.matchAll(/<button\b[^>]*?\saria-label="([^"]*)"[^>]*>([^<${}]*[A-Za-z][^<${}]*)<\/button>/g)) {
        const [label, shown] = [m[1].toLowerCase(), m[2].trim().toLowerCase()];
        if (!label.includes(shown)) bad.push(`${f}: "${m[2].trim()}" is read as "${m[1]}"`);
      }
    expect(bad).toEqual([]);
  });
});

describe('named groups', () => {
  // A screen reader announces a set of buttons by its group's name ("Sex, group"); a nameless group reads as just "group".
  it('names every group of buttons in the app', () => {
    let n = 0;
    for (const f of readdirSync('src/views')) {
      const src = readFileSync(`src/views/${f}`, 'utf8');
      const groups = [...src.matchAll(/<\w+\b[^>]*\brole="group"[^>]*>/g)].map((m) => m[0]);
      n += groups.length;
      for (const g of groups) {
        expect(g, f).toMatch(/\saria-(label|labelledby)="[^"]+"/);
        // A group named by the words above it must point at an id that is there.
        const id = g.match(/aria-labelledby="([^"]+)"/)?.[1];
        if (id) expect(src, `${f}: ${g} points at id="${id}"`).toContain(`id="${id}"`);
      }
    }
    expect(n).toBeGreaterThan(15);
  });
});

describe('file pickers on Settings', () => {
  // A label around a hidden file input cannot be reached with a keyboard or a switch; a real button can.
  it('opens each file picker from a button', () => {
    const src = readFileSync('src/views/settings.ts', 'utf8');
    expect(src).not.toContain('<label class="ghost"');
    const ids = [...src.matchAll(/<input id="([^"]+)" type="file"/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(['importcsv', 'importf']);
    for (const id of ids) expect(src).toMatch(new RegExp(`<button [^>]*data-act="pickfile" data-k="${id}"[^>]*>([A-Z][^<]+|\\$\\{text\\})</button>`));
    // The backup's button stands on the welcome too, with words of its own in each place.
    expect([...src.matchAll(/pickBackup\('\w+', '([^']+)'\)/g)].map((m) => m[1]).sort()).toEqual(['Restore a backup', 'Restore backup']);
  });
});

describe('week strip', () => {
  beforeEach(() => setState(defaultState()));
  it('reads each day by the number shown on it, then what was eaten', () => {
    const days = weekStrip('2026-11-28');
    for (const w of days) expect(dayButtonLabel(w)).toMatch(new RegExp(`^${w.day}\u00a0Nov, `));
    expect(dayButtonLabel(days[0])).toBe('22\u00a0Nov, before you started');
    // A label nobody sees says the word people say: read aloud, "kcal" is "kilocalories".
    expect(dayButtonLabel(days[6])).toBe('28\u00a0Nov, today, 0 calories');
  });
});

describe('contrast', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  // Real ratios from the theme's own light and dark values, so a later change to a token is checked too.
  type RGB = number[];
  const root = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
  const MODES = [0, 1].map((m) => Object.fromEntries([...root.matchAll(/--([a-z0-9]+):light-dark\((#[0-9A-F]{6}),(#[0-9A-F]{6})\)/gi)].map((x) => [x[1], x[2 + m]])));
  const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  /** A colour as the theme draws it: a token, or a color-mix of tokens, laid over `under` where it is see-through. */
  const paint = (v: string, t: Record<string, string>, under: RGB): RGB => {
    const mix = v.trim().match(/^color-mix\(in srgb,(.+?) (\d+)%,(.+)\)$/);
    if (mix) {
      const [a, b, p] = [paint(mix[1], t, under), mix[3].trim() === 'transparent' ? under : paint(mix[3], t, under), +mix[2] / 100];
      return a.map((x, i) => x * p + b[i] * (1 - p));
    }
    const k = v.trim().match(/^var\(--([a-z0-9]+)\)$/);
    expect(k && t[k[1]], `a theme colour, not "${v}"`).toBeTruthy();
    return hex(t[k![1]]);
  };
  const lum = (c: RGB) => {
    const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: RGB, b: RGB) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const rule = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  const prop = (r: string, p: string) => r.match(new RegExp(`(?:^|;)${p}:([^;]+)`))?.[1];

  it('makes the rest over bar readable from across the gym, in light and dark, with no raw white', () => {
    const go = rule('.rest.go');
    expect(go).not.toMatch(/#fff/i);
    for (const t of MODES) {
      const bg = paint(prop(go, 'background') ?? '', t, hex(t.bg)),
        fg = paint(prop(go, 'color') ?? '', t, bg);
      expect(ratio(fg, bg), 'the bar').toBeGreaterThanOrEqual(4.5);
      // Close stands on the bar itself, in the bar's own text colour.
      expect(rule('.rest button')).toMatch(/background:none;color:inherit/);
    }
  });

  it("keeps the tab bar's words readable whatever runs under its glass", () => {
    // The black calorie card in light mode and the cream one in dark mode made "Meals" grey on grey, 1.9 to 1 at worst:
    // it is under the bar with the phone held sideways, and at large text on a small phone.
    const words = prop(rule('.tabs a'), 'color') ?? '';
    const pair = (v: string) => [...v.matchAll(/rgba\((\d+),(\d+),(\d+),([.\d]+)\)/g)].map((m) => m.slice(1).map(Number));
    const bar = pair(/\n\.tabs\{[^}]*?background:([^;}]+)/.exec(css)![1]);
    for (const [name, fills] of Object.entries({ bar })) {
      expect(fills.length, name).toBe(2);
      MODES.forEach((t, m) => {
        const [r, g, b, a] = fills[m],
          under = m ? [255, 255, 255] : [0, 0, 0], // the worst that can be under it
          bg = [r, g, b].map((x, i) => x * a + under[i] * (1 - a));
        expect(ratio(paint(words, t, bg), bg), `${name}, ${m ? 'dark' : 'light'} mode`).toBeGreaterThanOrEqual(4.5);
      });
    }
  });

  it('keeps every coloured text readable on the page itself, not only on a card, which is lighter', () => {
    // Today's date in the week strip was orange on the page's grey, 4.3 to 1; the wash behind it took it to 4.1.
    // Not the three big numbers of the welcome's target: 21 px in the heaviest weight is large text, which needs 3 to 1.
    const texts = [...css.matchAll(/\n([^{}\n]*)\{[^{}]*?(?<!-)color:(color-mix\(in srgb,var\(--\w+\) \d+%,var\(--ink\)\))/g)].map((m) => [m[1].trim(), m[2]]).filter(([sel]) => !sel.startsWith('.wmac'))
      // the names of the numbers on a label take the colour of their number: calories, protein, carbs or fat
      .flatMap(([sel, c]) => (c.includes('var(--c)') ? ['eaten', 'pro', 'carb', 'fat'].map((k) => [`${sel} (${k})`, c.replace('var(--c)', `var(--${k})`)]) : [[sel, c]]));
    expect(css).toMatch(/\.evals em\{[^}]*color:color-mix\(in srgb,var\(--c,var\(--mute\)\) 62%,var\(--ink\)\)/); // the same mix
    expect(texts.length).toBeGreaterThan(12);
    const low: string[] = [];
    for (const [sel, color] of texts)
      MODES.forEach((t, m) => {
        const wash = paint('color-mix(in srgb,var(--eaten) 6%,var(--bg))', t, hex(t.bg));
        for (const [on, bg] of Object.entries({ page: wash, card: hex(t.card), panel: hex(t.panel) })) {
          const r = ratio(paint(color, t, bg), bg);
          if (r < 4.5) low.push(`${sel} on the ${on}, ${m ? 'dark' : 'light'}: ${r.toFixed(2)}`);
        }
      });
    expect(low).toEqual([]);
  });

  it('mixes small coloured labels with ink so they reach 4.5:1 on their card in light and dark', () => {
    for (const sel of ['.akflag', '.tgt.ok']) {
      const r = rule(sel),
        color = prop(r, 'color') ?? '';
      expect(r, sel).not.toMatch(/#[0-9A-F]{3,6}\b/i);
      expect(color, sel).toMatch(/^color-mix\(in srgb,var\(--[a-z]+\) \d+%,var\(--ink\)\)$/);
      // The AI check's flag sits on the list's card, and Done on a workout card.
      for (const t of MODES)
        for (const surface of ['card']) {
          const bg = prop(r, 'background') ? paint(prop(r, 'background')!, t, hex(t[surface])) : hex(t[surface]);
          expect(ratio(paint(color, t, bg), bg), `${sel} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
    }
  });
});

describe('labels a screen reader really says', () => {
  it('stand on something with a role: on a plain box the label is never read', () => {
    const lost = readdirSync('src/views').flatMap((f) => [...readFileSync(`src/views/${f}`, 'utf8').matchAll(/<(?:div|span|p)\b[^>]*aria-label=[^>]*>/g)].filter((m) => !/\brole=/.test(m[0])).map((m) => `${f}: ${m[0]}`));
    expect(lost).toEqual([]);
  });
});

describe('sheets and the screen behind them', () => {
  it('names every part of the screen behind a sheet', async () => {
    const { BEHIND_SHEET } = await import('../src/app');
    const html = readFileSync('index.html', 'utf8');
    expect(BEHIND_SHEET).toEqual(['header', '#view', '.tabs', '#restbar']);
    expect(html).toContain('<main id="view">');
    expect(html).toContain('<nav class="tabs');
    expect(html).toContain('<button class="add"');
    expect(html).toContain('<div id="restbar">');
  });

  it('makes the screen behind inert while a sheet is open, and lets it go again', async () => {
    const { setBehindInert } = await import('../src/app');
    const els = new Map<string, { inert: boolean }>();
    const doc = { querySelectorAll: (sel: string) => sel.split(',').map((s) => els.get(s.trim()) ?? els.set(s.trim(), { inert: false }).get(s.trim())!) };
    setBehindInert(true, doc as unknown as Document);
    expect([...els.values()].every((e) => e.inert)).toBe(true);
    expect(els.size).toBe(4);
    setBehindInert(false, doc as unknown as Document);
    expect([...els.values()].some((e) => e.inert)).toBe(false);
  });
});
