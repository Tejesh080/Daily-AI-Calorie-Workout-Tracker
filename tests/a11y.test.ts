import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  it('names every group of buttons on Settings', () => {
    const src = readFileSync('src/views/settings.ts', 'utf8');
    const groups = [...src.matchAll(/<div\b[^>]*\brole="group"[^>]*>/g)].map((m) => m[0]);
    expect(groups.length).toBeGreaterThanOrEqual(2);
    for (const g of groups) {
      expect(g).toMatch(/\saria-(label|labelledby)="[^"]+"/);
      // A group named by the words above it must point at an id that is there.
      const id = g.match(/aria-labelledby="([^"]+)"/)?.[1];
      if (id) expect(src, `${g} points at id="${id}"`).toContain(`id="${id}"`);
    }
  });
});

describe('file pickers on Settings', () => {
  // A label around a hidden file input cannot be reached with a keyboard or a switch; a real button can.
  it('opens each file picker from a button', () => {
    const src = readFileSync('src/views/settings.ts', 'utf8');
    expect(src).not.toContain('<label class="ghost"');
    const ids = [...src.matchAll(/<input id="([^"]+)" type="file"/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(['importcsv', 'importf']);
    for (const id of ids) expect(src).toMatch(new RegExp(`<button [^>]*data-act="pickfile" data-k="${id}"[^>]*>[A-Z][^<]+</button>`));
  });
});

describe('week strip', () => {
  beforeEach(() => setState(defaultState()));
  it('reads each day by the number shown on it, then what was eaten', () => {
    const days = weekStrip('2026-11-28');
    for (const w of days) expect(dayButtonLabel(w)).toMatch(new RegExp(`^${w.day} Nov, `));
    expect(dayButtonLabel(days[0])).toBe('22 Nov, before you started');
    expect(dayButtonLabel(days[6])).toBe('28 Nov, today, 0 kcal');
  });
});

describe('prep checklist', () => {
  it('names each tick by its step, so no two read the same', async () => {
    // Today brings in the food sheet, which listens on the page as it loads: a stand-in page lets it load here.
    vi.stubGlobal('document', { addEventListener: () => {} });
    const { prepCard } = await import('../src/views/today').finally(() => vi.unstubAllGlobals());
    for (const currency of ['INR', 'AUD'] as const)
      for (const diet of ['veg', 'egg', 'nonveg', 'jain'] as const) {
        const s = defaultState();
        s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet };
        s.prefs.currency = currency;
        setState(s);
        // Four Sundays, so every week of the plan's prep list is checked.
        for (const sunday of ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']) {
          const labels = [...prepCard(sunday).matchAll(/data-act="prep"[^>]*\saria-label="([^"]*)"/g)].map((m) => m[1]);
          expect(labels.length, `${currency} ${diet} ${sunday}`).toBeGreaterThanOrEqual(4);
          expect(labels.length, `${currency} ${diet} ${sunday}`).toBeLessThanOrEqual(5);
          expect(new Set(labels).size, `${currency} ${diet} ${sunday}: ${labels.join(' | ')}`).toBe(labels.length);
          for (const l of labels) expect(l).toMatch(/^Done: [A-Z]\S*( \S+){2,}$/);
        }
      }
  });
});

describe('contrast', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  it('darkens the small coloured nutrient chips so 11 px text stays readable', () => {
    for (const k of ['p', 'c', 'f', 'fi', 'su', 'sf']) {
      const rule = css.match(new RegExp(`\\.pcf \\.${k}\\{color:([^;]+);`))![1];
      expect(rule, k).toMatch(/^color-mix\(in srgb,var\(--[a-z]+\) \d+%,var\(--ink\)\)$/);
    }
  });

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
    const go = rule('.rest.go'),
      btn = rule('.rest.go button');
    expect(go).not.toMatch(/#fff/i);
    for (const t of MODES) {
      const bg = paint(prop(go, 'background') ?? '', t, hex(t.bg)),
        fg = paint(prop(go, 'color') ?? '', t, bg);
      expect(ratio(fg, bg), 'the bar').toBeGreaterThanOrEqual(4.5);
      // Close sits on its own tint of the bar and keeps the bar's text colour.
      expect(ratio(fg, paint(prop(btn, 'background') ?? '', t, bg)), 'its Close button').toBeGreaterThanOrEqual(4.5);
    }
  });

  it('mixes small coloured labels with ink so they reach 4.5:1 on their card in light and dark', () => {
    for (const sel of ['.tag.est', '.aiflag', '.tag.own', '.tag.lbl', '.tgt.ok', '.ssl']) {
      const r = rule(sel),
        color = prop(r, 'color') ?? '';
      expect(r, sel).not.toMatch(/#[0-9A-F]{3,6}\b/i);
      expect(color, sel).toMatch(/^color-mix\(in srgb,var\(--[a-z]+\) \d+%,var\(--ink\)\)$/);
      // The tags sit on the AI check list's card; the superset line sits on a workout card or a sheet.
      for (const t of MODES)
        for (const surface of sel === '.ssl' ? ['card', 'bg'] : ['card']) {
          const bg = prop(r, 'background') ? paint(prop(r, 'background')!, t, hex(t[surface])) : hex(t[surface]);
          expect(ratio(paint(color, t, bg), bg), `${sel} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
    }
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
