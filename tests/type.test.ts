import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { numEms } from '../src/views/todaybits';

// How the app is set (the owner, 23 December 2026: "improvising fonts and typography wherever it feels bad … ultra
// premium"). Everything stood in one stretched, extra bold cut, so nothing led and it looked like a sports poster. Now size
// does the work, not weight: large numbers in a light hand, quiet titles, small print in a cut drawn for small print.
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
  main = readFileSync('src/main.ts', 'utf8'),
  html = readFileSync('index.html', 'utf8');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
/** Everything the stylesheet says about exactly this selector, wherever it stands in a list. */
const said = (sel: string) => rules.filter((r) => r.sel.split(',').some((s) => s.trim() === sel)).map((r) => r.body).join(';');

describe('the typeface', () => {
  it('is Red Hat in its two cuts, one drawn for titles and big numbers and one for small text, and nothing else', () => {
    expect([...main.matchAll(/@fontsource[^'"]*/g)].map((m) => m[0])).toEqual(['@fontsource-variable/red-hat-text/wght.css', '@fontsource-variable/red-hat-display/wght.css']);
    const deps = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies);
    expect(deps.filter((d) => d.startsWith('@fontsource')).sort()).toEqual(['@fontsource-variable/red-hat-display', '@fontsource-variable/red-hat-text']);
    expect(css).toContain('--ui:"Red Hat Text Variable",Rupee,system-ui,sans-serif;--disp:"Red Hat Display Variable",Rupee,system-ui,sans-serif;');
    for (const f of ['src/styles.css', 'src/main.ts', 'index.html', 'README.md', 'package.json', 'scripts/readme-art.mjs']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/archivo/i);
  });
  it('has the rupee sign Red Hat lacks, or each phone would put its own in front of a price', () => {
    const face = css.match(/@font-face\{([^}]*font-family:Rupee[^}]*)\}/)?.[1] ?? '';
    expect(face).toContain('unicode-range:U+20B9');
    expect(face).toContain('font-weight:300 900');
    const file = 'src/' + face.match(/url\(\.\/([^)]+)\)/)?.[1];
    expect(existsSync(file), file).toBe(true);
    const data = readFileSync(file);
    expect(data.subarray(0, 4).toString()).toBe('wOF2');
    expect(data.length).toBeLessThan(2000);
  });
  it('is asked for with the page, so the first screen is drawn in it, and the website keeps it for a day without a signal', () => {
    // public/sw.js stores every file the page names (keepPage()). The build gives these the names the stylesheet uses.
    const pre = [...html.matchAll(/<link rel="preload" as="font" type="font\/woff2" crossorigin href="\/(node_modules\/[^"]+)">/g)].map((m) => m[1]);
    expect(pre.map((p) => p.split('/').pop())).toEqual(['red-hat-text-latin-wght-normal.woff2', 'red-hat-display-latin-wght-normal.woff2']);
    for (const p of pre) expect(existsSync(p), p).toBe(true);
  });
  it('has its licence with it, as it asks, and a line in the credits', () => {
    const page = readFileSync('public/licences.html', 'utf8');
    for (const x of ['Copyright 2024 The Red Hat Project Authors', 'Copyright 2022 The Figtree Project Authors', 'SIL OPEN FONT LICENSE Version 1.1', 'THE FONT SOFTWARE IS PROVIDED']) expect(page).toContain(x);
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<dt>Typefaces<\/dt><dd>Red Hat[^<]*Figtree[^<]*<a class="about-link" href="licences\.html">/);
    for (const x of ['RedHatOfficial/RedHatFont', 'erikdkennedy/figtree']) expect(readFileSync('README.md', 'utf8')).toContain(x);
  });
  it('has every character the app writes', () => {
    // Read out of the font files: letters and marks beyond plain English that both cuts have, and the rupee sign.
    const has = new Set('µ¼½¾×é·–’“”•…−₹\u00a0\u0300');
    const files = [...readdirSync('src').filter((f) => f.endsWith('.ts')).map((f) => `src/${f}`), ...readdirSync('src/views').map((f) => `src/views/${f}`), ...readdirSync('src/data').map((f) => `src/data/${f}`), 'index.html'];
    const other = files.flatMap((f) => {
      const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').replace(/\/[^/\n]*\\p\{[^\n]*/g, '');
      return [...text].filter((c) => c > '~' && c !== '\u036f' && !has.has(c)).map((c) => `${f}: ${c} U+${c.codePointAt(0)!.toString(16)}`);
    });
    expect([...new Set(other)]).toEqual([]);
  });
});

describe('weight', () => {
  it('has three steps, and one width', () => {
    const w = new Set([...css.matchAll(/font-weight:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => v !== 'inherit' && v !== '300 900'));
    expect([...w].sort()).toEqual(['400', '500', '600']);
    expect(css).not.toContain('font-stretch');
    // A browser's own <b> is 700: a name or a number in a sentence is one step over the text around it.
    expect(css).toMatch(/\nb,strong\{font-weight:500\}/);
  });
  it('keeps the heaviest for titles, the main button and the tab that is open', () => {
    const heavy = rules.filter((r) => /font-weight:600/.test(r.body));
    expect(heavy.length).toBeGreaterThan(4);
    expect(heavy.filter((r) => !r.body.includes('font-family:var(--disp)')).map((r) => r.sel)).toEqual(['.tabs a[aria-current=page],.tabs a[aria-current=true]', '.btn']);
  });
  it('sets big numbers in a light hand: size makes them lead', () => {
    const big = rules.filter((r) => !/\bh[123]\b/.test(r.sel) && /font-family:var\(--disp\)/.test(r.body) && /font-size:[^;]*(--fs-(?:num|big|hero)|clamp\(40px)/.test(r.body));
    expect(big.map((r) => r.sel).sort()).toEqual(['.big', '.cring .c b', '.dstats b', '.flsum>div:first-child>b', '.mc .num b', '.nth b', '.rest b', '.sp1>b', '.stb b', '.stsum>div:first-child>b', '.tbig', '.tile .tbig', '.wkn b']);
    for (const r of big) expect(r.body, r.sel).toContain('font-weight:500');
  });
});

describe('the scale', () => {
  const px = (t: string) => Number(css.match(new RegExp(`--fs-${t}:([\\d.]+)px`))?.[1]);
  it('goes from small print to the one big number of a screen in clear steps', () => {
    expect(['label', 'note', 'body', 'input', 'title', 'num', 'head', 'big', 'hero'].map(px)).toEqual([12.5, 13.5, 15, 16, 18, 20, 22, 32, 60]);
  });
  it('draws letters closer the larger they are, and leaves text alone', () => {
    const at = (s: string) => said(s).match(/letter-spacing:([^;]+)/)?.[1];
    expect(at('h2')).toBe('-.01em'); // a card's title, 18 px
    expect(at('.sheet-h h2')).toBe('-.02em'); // 22 px
    expect(at('.ttl h1')).toBe('-.03em'); // 32 px
    for (const s of ['.tbig', '.stb b', '.flsum>div:first-child>b', '.nth b', '.dstats b', '.sp1>b', '.wkn b']) expect(at(s), s).toMatch(/^-\.0[34]em$/);
    expect(at('.big')).toBe('-.04em'); // 60 px
    for (const r of rules) if (/letter-spacing:-/.test(r.body)) expect(r.body.includes('var(--disp)') || /\bh[123]\b|\.stb b$/.test(r.sel), r.sel).toBe(true);
  });
});

describe('words', () => {
  it('stand apart in a title: Red Hat’s space is narrow, and the closer letters of a title made it narrower still', () => {
    // "Meal plan" read "Mealplan" at a glance. In small text the space is wide enough as it is.
    for (const s of ['h1', 'h2', 'h3', '.ct', '.exname', '.fldh b', '.planopt b', '.qask b']) expect(said(s), s).toContain('word-spacing:.06em');
    expect(said('body')).not.toContain('word-spacing');
  });
  it('are shared out over the lines of a message: "Added 18 items from your meal / plan" left one alone', () => {
    expect(said('.toast')).toContain('text-wrap:balance');
  });
  it('of a link in a sentence keep to the line they are in, and every link looks the same', () => {
    // The button's own height pushed the lines apart, and its padding stood beside the spaces.
    for (const x of ['min-height:0', 'padding:0', 'font-size:inherit']) expect(said('p .link'), x).toContain(x);
    expect(css).not.toContain('.ailblhint .link');
    // Two kinds stood in one card: green with a thin line, and black with a grey one.
    for (const x of ['color:var(--ink)', 'font-weight:500', 'text-decoration-color:var(--line)', 'text-decoration-thickness:2px', 'text-underline-offset:4px']) {
      expect(said('.link'), x).toContain(x);
      expect(said('.about-link'), x).toContain(x);
    }
  });
});

describe('numbers', () => {
  it('stand as close as they are drawn where they are big, and in columns where they count or stand under each other', () => {
    // With figures of one width the 1 of "1,283" stood in a hole of its own.
    for (const s of ['.big', '.tbig', '.stb b', '.flsum>div:first-child>b', '.stsum>div:first-child>b', '.nth b', '.wkn b', '.dstats b']) expect(said(s), s).toContain('font-variant-numeric:proportional-nums');
    expect(said('.num')).toContain('tabular-nums');
    expect(said('.rest b')).toContain('font-variant-numeric:tabular-nums'); // the clock: every second would move it
  });
  it('have a clear space before their unit, which is small and grey', () => {
    // "43g", "7of 7": the space was as narrow as the small letters it was set in, beside a number three times their size.
    for (const s of ['.sbu', '.tbig small', '.nth b small', '.flsum>div:first-child>b small']) expect(said(s), s).toMatch(/margin-left:[23]px/);
    for (const s of ['.sbu', '.tbig small', '.nth b small', '.flsum>div:first-child>b small', '.tbig>.tu', '.lnum small']) {
      expect(said(s), s).toContain('font-family:var(--ui)');
      expect(said(s), s).toContain('font-weight:400');
      expect(said(s), s).toContain('color:var(--mute)');
    }
    // With no number before it, "None yet" starts where the lines over and under it do.
    expect(readFileSync('src/views/today.ts', 'utf8')).toContain('<small class="nonum">${s.logged ? \'Not known\' : \'None yet\'}</small>');
    expect(said('.nth b small.nonum')).toBe('margin-left:0');
  });
});

describe('the calorie card', () => {
  it('gives the calories left a line of their own, with what they are under them', () => {
    expect(said('.hero .hnum')).toContain('flex-direction:column');
    expect(said('.hero .hnum>small')).toContain('color:var(--ink)');
    expect(said('.hero .hnum>small')).toContain('font-weight:500');
    expect(said('.hero .big')).toContain('line-height:1');
  });
  it('makes the number as big as the room beside the ring, by how wide its figures are', () => {
    // A comma is a third of a digit: counted as one, "1,470" was set a fifth smaller than it could be.
    expect(numEms('470')).toBeCloseTo(1.89, 5);
    expect(numEms('1,470')).toBeCloseTo(2.74, 5);
    expect(numEms('12,470')).toBeCloseTo(3.37, 5);
    expect(numEms('–')).toBeGreaterThan(0.5);
    expect(css).toContain('@supports (width:1cqi){.hero .big,.wrh .big{font-size:calc(min(var(--fs-hero), 100cqi / var(--w,2.74)) / var(--ts,1))}}');
    const today = readFileSync('src/views/today.ts', 'utf8');
    expect(today.match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(3);
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/class="big" style="--w:\$\{numEms\(/);
  });
  it('says protein, carbs and fat quietly and their grams clearly', () => {
    expect(said('.mc em')).toContain('font-weight:400');
    expect(said('.mc em')).toContain('color:var(--mute)');
    expect(said('.mc .num b')).toContain('font-size:var(--fs-num)');
    expect(said('.mc .num')).toContain('font-size:var(--fs-label)');
  });
  it('keeps "208 / 250 g" on one line in the narrowest third of the card, except at large text, where it may break after the slash', () => {
    // At 320 px a third is 76 px wide: 20 px digits need 85 with the rest of the line. Measured, .22 of the column fits.
    expect(css).toMatch(/@supports \(width:1cqi\)\{\.mc\{container-type:inline-size\}\.mc \.num b\{font-size:calc\(min\(var\(--fs-num\) \* var\(--ts,1\), 22cqi\) \/ var\(--ts,1\)\)\}\.bigtext \.mc \.num b\{font-size:var\(--fs-num\)\}\}/);
  });
  it('spaces the slash evenly: the figures around it are as wide as they are drawn', () => {
    // "48/ 140 g": figures of one width give the 1 of 140 a hole of its own.
    expect(said('.mc .num')).toContain('font-variant-numeric:proportional-nums');
    expect(said('.mc .num b')).toContain('margin-right:1px');
  });
});

describe('the ways to sort a search', () => {
  it('stand on one line each at 360 px: "Most protein" and "Fewest calories" broke in cells of one width', () => {
    expect(said('.chips.fsort')).toContain('grid-auto-columns:auto');
    expect(said('.chips.fsort>.chip')).toContain('font-size:var(--fs-label)');
  });
});

describe('a group in a list', () => {
  it('has a title of one kind: a day in the food log is a title like the ones in other sheets', () => {
    expect(said('.fldh b')).toContain('font-family:var(--disp)');
    expect(said('.fldh b')).toContain('font-size:var(--fs-title)');
    expect(said('.fldh b')).toContain('letter-spacing:-.01em');
  });
});
