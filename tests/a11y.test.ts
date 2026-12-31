import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { setState } from '../src/app';
import { defaultState } from '../src/state';
import { dayButtonLabel, weekStrip } from '../src/views/todaybits';
import { WHITE_WORDS, grounds, paint, ratio } from './roomcolours';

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
    const src = readFileSync('src/views/settings.ts', 'utf8') + readFileSync('src/views/welcome.ts', 'utf8');
    expect(src).not.toContain('<label class="ghost"');
    const ids = [...src.matchAll(/<input id="([^"]+)" type="file"/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(['importcsv', 'importf']);
    for (const id of ids) expect(src).toMatch(new RegExp(`<button [^>]*data-act="pickfile" data-k="${id}"[^>]*>([A-Z][^<]+|\\$\\{text\\})</button>`));
    // The backup's button stands on the welcome too, with words of its own in each place.
    expect([...src.matchAll(/pickBackup\('[\w ]+', '([^']+)'\)/g)].map((m) => m[1]).sort()).toEqual(['Restore a backup', 'Restore backup']);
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
  // What every token reaches in every room is in tests/rooms.test.ts; here the parts that bring a ground of their own.
  const css = readFileSync('src/styles.css', 'utf8');
  const rule = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  const prop = (r: string, p: string) => r.match(new RegExp(`(?:^|;)${p}:([^;]+)`))?.[1];
  it('makes the rest over bar readable from across the gym', () => {
    const go = rule('.rest.go'),
      btn = rule('.rest.go button');
    for (const r of WHITE_WORDS) {
      const bg = paint(prop(go, 'background')!, r, r.spot),
        fg = paint(prop(go, 'color')!, r, bg);
      expect(ratio(fg, bg), `the bar in ${r.name}`).toBeGreaterThanOrEqual(7);
      // Close sits on its own tint of the bar and keeps the bar's text colour.
      expect(ratio(fg, paint(prop(btn, 'background')!, r, bg)), `its Close button in ${r.name}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("keeps the tab bar's words readable whatever runs under it: the bar is solid", () => {
    // A clear bar over the calorie card made "Meals" grey on grey, 1.9 to 1 at worst.
    expect(prop(rule('.tabs'), 'background')).toBe('var(--deep)');
    for (const r of WHITE_WORDS) expect(ratio(paint(prop(rule('.tabs a'), 'color')!, r, r.spot), paint('var(--deep)', r, r.spot)), r.name).toBeGreaterThanOrEqual(7);
  });
  it('keeps small words readable on a tint of their own', () => {
    for (const sel of ['.akflag', '.tgt.ok']) for (const r of WHITE_WORDS) for (const [on, ground] of Object.entries(grounds(r))) {
      const bg = prop(rule(sel), 'background') ? paint(prop(rule(sel), 'background')!, r, ground) : ground;
      expect(ratio(paint(prop(rule(sel), 'color')!, r, bg), bg), `${sel} on the ${on} of ${r.name}`).toBeGreaterThanOrEqual(on === 'plate' ? 4.5 : 3);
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
    expect(html).toContain('<button class="add ti"');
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
