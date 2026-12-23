import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { numEms } from '../src/views/todaybits';

// How the app is set. Size does the work, not weight (23 December 2026: everything stood in one stretched, extra bold cut,
// so nothing led). A day later the owner found the text "thin", "dull and hard to read, and smaller, very small too",
// and liked only the big numbers. So the figures stayed as they are, and every word got a rounder, sturdier typeface, is
// larger, a step heavier, and the greys are brighter.
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
/** Everything the stylesheet says about exactly this selector, wherever it stands in a list. */
const said = (sel: string) => rules.filter((r) => r.sel.split(',').some((s) => s.trim() === sel)).map((r) => r.body).join(';');

describe('the typeface', () => {
  const face = (name: string) => css.match(new RegExp(`@font-face\\{([^}]*font-family:${name};[^}]*)\\}`))?.[1] ?? '';
  const file = (name: string) => 'src/' + face(name).match(/url\(\.\/([^)]+)\)/)?.[1];
  it('is one for every word and one for the big figures, both the app’s own files, and nothing else', () => {
    expect(css).toContain('--ui:Text,Rupee,system-ui,sans-serif;--disp:Figures,Text,Rupee,system-ui,sans-serif;');
    expect([...css.matchAll(/@font-face\{font-family:(\w+)/g)].map((m) => m[1])).toEqual(['Text', 'Figures', 'Rupee']);
    for (const n of ['Text', 'Figures', 'Rupee']) {
      expect(existsSync(file(n)), file(n)).toBe(true);
      expect(readFileSync(file(n)).subarray(0, 4).toString(), n).toBe('wOF2');
    }
    expect(Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((d) => d.startsWith('@fontsource'))).toEqual([]);
    for (const f of ['src/styles.css', 'src/main.ts', 'src/pages/delete.ts', 'index.html', 'delete-account.html', 'README.md', 'package.json', 'scripts/readme-art.mjs']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/archivo|red-hat-text|fontsource/i);
  });
  it('is cut down to what the app writes: the first screen needs less than 50 KB of type', () => {
    expect(readFileSync(file('Text')).length + readFileSync(file('Figures')).length).toBeLessThan(50_000);
    expect(readFileSync('scripts/build_fonts.py', 'utf8')).toContain("'ROND': 100"); // how it was made, and can be again
  });
  it('sets only figures and the marks in them in the typeface for figures: a word beside them is in the one for words', () => {
    expect(face('Figures')).toContain('unicode-range:U+25,U+2B-2F,U+30-3A,U+BC-BE,U+D7,U+2013,U+2212');
  });
  it('has the rupee sign both lack, or each phone would put its own in front of a price', () => {
    expect(face('Rupee')).toContain('unicode-range:U+20B9');
    expect(face('Rupee')).toContain('font-weight:300 900');
    expect(readFileSync(file('Rupee')).length).toBeLessThan(2000);
  });
  it('is asked for with the page, so the first screen is drawn in it, and the website keeps it for a day without a signal', () => {
    // public/sw.js stores every file the page names (keepPage()). The build gives these the names the stylesheet uses.
    for (const page of ['index.html', 'delete-account.html']) {
      const pre = [...readFileSync(page, 'utf8').matchAll(/<link rel="preload" as="font" type="font\/woff2" crossorigin href="\/([^"]+)">/g)].map((m) => m[1]);
      expect(pre, page).toEqual([file('Text'), file('Figures')]);
    }
  });
  it('has its licence with it, as it asks, and a line in the credits', () => {
    const page = readFileSync('public/licences.html', 'utf8');
    for (const x of ['Copyright 2022 The Google Sans Flex Project Authors', 'Copyright 2024 The Red Hat Project Authors', 'Copyright 2022 The Figtree Project Authors', 'SIL OPEN FONT LICENSE Version 1.1', 'THE FONT SOFTWARE IS PROVIDED']) expect(page).toContain(x);
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<dt>Typefaces<\/dt><dd>Google Sans Flex[^<]*Red Hat Display[^<]*Figtree[^<]*<a class="about-link" href="licences\.html">/);
    for (const x of ['googlefonts/googlesans-flex', 'RedHatOfficial/RedHatFont', 'erikdkennedy/figtree']) expect(readFileSync('README.md', 'utf8')).toContain(x);
  });
  it('has every character the app writes', () => {
    // Read out of the font files: letters and marks beyond plain English that they have, and the rupee sign.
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
  it('has four steps for words and one for big figures, each a token, and one width', () => {
    const w = new Set([...css.matchAll(/font-weight:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^\d+ \d+$/.test(v) && v !== 'inherit'));
    expect([...w].sort()).toEqual(['var(--wb)', 'var(--wm)', 'var(--wn)', 'var(--ws)', 'var(--wt)']);
    const step = (t: string) => Number(css.match(new RegExp(`--${t}:(\\d+);`))![1]);
    // running text, small print, names, titles: small print a little sturdier than text, or it looks thin on a dark card
    expect(['wt', 'ws', 'wm', 'wb', 'wn'].map(step)).toEqual([450, 480, 570, 650, 500]);
    expect(css).not.toContain('font-stretch');
    // A browser's own <b> is 700: a name or a number in a sentence is one step over the text around it.
    expect(css).toMatch(/\nb,strong\{font-weight:var\(--wm\)\}/);
    expect(said('small')).toContain('font-weight:var(--ws)');
  });
  it('keeps the heaviest for titles, the main button and the tab that is open', () => {
    const heavy = rules.filter((r) => /font-weight:var\(--wb\)/.test(r.body)).flatMap((r) => r.sel.split(',').map((x) => x.trim()));
    expect(heavy.sort()).toEqual(['.akhead', '.btn', '.ct', '.exname', '.fldh b', '.planopt b', '.pwait', '.qask b', '.tabs a[aria-current=page]', '.tabs a[aria-current=true]', 'h1', 'h2', 'h2.wzt.big', 'h3']);
  });
  it('sets big numbers in a light hand: size makes them lead', () => {
    const big = rules.filter((r) => /font-family:var\(--disp\)/.test(r.body));
    expect(big.length).toBeGreaterThan(14);
    for (const r of big) expect(r.body, r.sel).toContain('font-weight:var(--wn)');
    // and no title: words are in the typeface for words
    for (const r of rules.filter((x) => /\bh[123]\b|\.ct\b/.test(x.sel))) expect(r.body, r.sel).not.toContain('var(--disp)');
  });
});

describe('the scale', () => {
  /** A size on a page `w` px wide. */
  const px = (w: number) => (t: string) => {
    const [, a, b, c, d] = css.match(new RegExp(`--fs-${t}:clamp\\(([\\d.]+)px,([\\d.]+)px \\+ ([\\d.]+)vw,([\\d.]+)px\\)`))!.map(Number);
    return Math.round(Math.min(Math.max(a, b + (c * w) / 100), d) * 2) / 2;
  };
  const STEPS = ['label', 'note', 'body', 'input', 'title', 'num', 'head', 'big', 'hero'];
  it('goes from small print to the one big number of a screen in clear steps, and grows a little with the page', () => {
    expect(STEPS.map(px(360))).toEqual([13.5, 14.5, 16, 16.5, 19, 21, 23.5, 33, 62]); // the most common phone in India
    expect(STEPS.map(px(448))).toEqual([14.5, 15.5, 17, 17.5, 20.5, 23, 26, 37, 72]); // the owner's
    expect(STEPS.map(px(800))).toEqual(STEPS.map(px(448))); // a tablet has no larger letters than a large phone
  });
  it('has nothing smaller than 13 px, and no box to type in under 16, where an iPhone zooms into the page', () => {
    for (const w of [320, 344, 360]) expect(px(w)('label'), String(w)).toBeGreaterThanOrEqual(13);
    expect(px(320)('input')).toBeGreaterThanOrEqual(16);
  });
  it('draws letters closer the larger they are, and leaves text alone', () => {
    const at = (s: string) => said(s).match(/letter-spacing:([^;]+)/)?.[1];
    expect(at('h2')).toBe('-.01em'); // a card's title, 19 px
    expect(at('.sheet-h h2')).toBe('-.02em'); // 23.5 px
    expect(at('.ttl h1')).toBe('-.03em'); // 33 px
    for (const s of ['.tbig', '.stb b', '.flsum>div:first-child>b', '.nth b', '.dstats b', '.sp1>b', '.wkn b']) expect(at(s), s).toMatch(/^-\.0[34]em$/);
    expect(at('.big')).toBe('-.04em'); // 62 px
    for (const r of rules) if (/letter-spacing:-/.test(r.body)) expect(r.body.includes('var(--disp)') || /\bh[123]\b|\.(?:stb|fldh|planopt|qask) b$|^\.(?:akhead|akhead\.said|pwait|akadd|ak4 b)$/.test(r.sel), r.sel).toBe(true);
  });
});

describe('words', () => {
  it('stand as far apart as the typeface sets them: its space is wide enough in a title too', () => {
    expect(css).not.toContain('word-spacing');
  });
  it('are shared out over the lines of a message: "Added 18 items from your meal / plan" left one alone', () => {
    expect(said('.toast')).toContain('text-wrap:balance');
  });
  it('of a link in a sentence keep to the line they are in, and every link looks the same', () => {
    // The button's own height pushed the lines apart, and its padding stood beside the spaces.
    for (const x of ['min-height:0', 'padding:0', 'font-size:inherit']) expect(said('p .link'), x).toContain(x);
    expect(css).not.toContain('.ailblhint .link');
    // Two kinds stood in one card: green with a thin line, and black with a grey one.
    for (const x of ['color:var(--ink)', 'font-weight:var(--wm)', 'text-decoration-color:var(--line)', 'text-decoration-thickness:2px', 'text-underline-offset:4px']) {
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
    for (const s of ['.sbu', '.lnv small', '.nth b small', '.flsum>div:first-child>b small']) expect(said(s), s).toMatch(/margin-left:[23]px/);
    for (const s of ['.sbu', '.lnv small', '.nth b small', '.flsum>div:first-child>b small', '.tbig>.tu', '.lnum small']) {
      expect(said(s), s).toContain('font-family:var(--ui)');
      expect(said(s), s).toMatch(/font-weight:var\(--w[ts]\)/);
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
    expect(said('.hero .hnum>small')).toContain('font-weight:var(--wm)');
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
    expect(said('.mc em')).toContain('font-weight:var(--ws)');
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
    expect(said('.fldh b')).toContain('font-family:var(--ui)');
    expect(said('.fldh b')).toContain('font-size:var(--fs-title)');
    expect(said('.fldh b')).toContain('letter-spacing:-.01em');
  });
});
