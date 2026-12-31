import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { numEms } from '../src/views/todaybits';

// How the app is set, since 31 December 2026 in one typeface: Mona Sans, large and sturdy, a little wider for titles, buttons and
// big numbers. The owner wants no thin and no small letters ("thin", "dull and hard to read", 24 December), and likes big numbers.
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), body: m[2] }));
/** Everything the stylesheet says about exactly this selector, wherever it stands in a list. */
const said = (sel: string) => rules.filter((r) => r.sel.split(',').some((s) => s.trim() === sel)).map((r) => r.body).join(';');

describe('the typeface', () => {
  const faces = [...css.matchAll(/@font-face\{([^}]*)\}/g)].map((m) => m[1]);
  const of = (name: string) => faces.filter((f) => f.includes(`font-family:${name};`));
  const file = (face: string) => 'src/' + face.match(/url\(\.\/([^)]+)\)/)?.[1];
  it('is one file for every word and every number, in two widths, and nothing else', () => {
    expect(css).toContain('--ui:Text,Signs,system-ui,sans-serif;--disp:Figures,Signs,system-ui,sans-serif;');
    expect(faces.map((f) => f.match(/font-family:(\w+)/)![1])).toEqual(['Text', 'Figures', 'Signs', 'Signs']);
    expect(file(of('Text')[0])).toBe('src/fonts/text.woff2');
    expect(file(of('Figures')[0])).toBe('src/fonts/text.woff2');
    // the width is said where the family is: no rule has to ask for it, and a browser that is asked for 100% takes the nearest there is
    expect(of('Text')[0]).toContain('font-stretch:104%');
    expect(of('Figures')[0]).toContain('font-stretch:112%');
    for (const f of faces) {
      expect(readFileSync(file(f)).subarray(0, 4).toString(), file(f)).toBe('wOF2');
      expect(f).toContain('font-weight:540 700');
      expect(f).toContain('font-display:swap');
    }
    expect(readdirSync('src/fonts').sort()).toEqual(['micro.woff2', 'rupee.woff2', 'text.woff2']);
    expect(Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).filter((d) => d.startsWith('@fontsource'))).toEqual([]);
    for (const f of ['src/styles.css', 'src/main.ts', 'src/pages/delete.ts', 'index.html', 'delete-account.html', 'README.md', 'package.json', 'scripts/readme-art.mjs']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/archivo|red-hat|google sans|figtree|fontsource/i);
  });
  it('is cut down to what the app writes: the first screen needs less than 55 KB of type', () => {
    expect(readFileSync('src/fonts/text.woff2').length).toBeLessThan(55_000);
    expect(readFileSync('scripts/build_fonts.py', 'utf8')).toContain("AXES = {'wdth': (104, 104, 112), 'wght': (540, 600, 700)}"); // how it was made, and can be again
  });
  it('has the rupee sign and the µ of µg, or each phone would put its own in front of a price', () => {
    expect(of('Signs').map((f) => f.match(/unicode-range:([^;]+)/)![1])).toEqual(['U+20B9', 'U+B5']);
    for (const f of of('Signs')) expect(readFileSync(file(f)).length).toBeLessThan(2000);
  });
  it('is asked for with the page, so the first screen is drawn in it', () => {
    for (const page of ['index.html', 'delete-account.html']) {
      const pre = [...readFileSync(page, 'utf8').matchAll(/<link rel="preload" as="font" type="font\/woff2" crossorigin href="\/([^"]+)">/g)].map((m) => m[1]);
      expect(pre, page).toEqual(['src/fonts/text.woff2']);
    }
  });
  it('has its licence with it, as it asks, does not carry the name the licence keeps, and has a line in the credits', () => {
    const page = readFileSync('public/licences.html', 'utf8');
    for (const x of ['The Mona Sans Project Authors', 'Reserved Font Name', 'Cals Text', 'SIL OPEN FONT LICENSE Version 1.1', 'THE FONT SOFTWARE IS PROVIDED']) expect(page).toContain(x);
    expect(readFileSync('scripts/build_fonts.py', 'utf8')).toContain("NAME = 'Cals Text'");
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/<dt>Typeface<\/dt><dd>Mona Sans, <a class="about-link" href="licences\.html">/);
    expect(readFileSync('README.md', 'utf8')).toContain('github/mona-sans');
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
  it('has four steps for words and one for big figures, each a token, and none of them thin', () => {
    const w = new Set([...css.matchAll(/font-weight:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^\d+ \d+$/.test(v) && v !== 'inherit'));
    expect([...w].sort()).toEqual(['var(--wb)', 'var(--wm)', 'var(--wn)', 'var(--ws)', 'var(--wt)']);
    const step = (t: string) => Number(css.match(new RegExp(`--${t}:(\\d+);`))![1]);
    // running text, small print, names, titles: small print a little sturdier than text, or it looks thin on a wall
    expect(['wt', 'ws', 'wm', 'wb', 'wn'].map(step)).toEqual([570, 590, 650, 700, 680]);
    // A browser's own <b> is 700: a name or a number in a sentence is one step over the text around it.
    expect(css).toMatch(/\nb,strong\{font-weight:var\(--wm\)\}/);
    expect(said('small')).toContain('font-weight:var(--ws)');
  });
  it('sets titles, buttons and big numbers in the wider cut, and text never', () => {
    for (const sel of ['h1', 'h2', 'h3', '.ct', '.btn', '.seg button', '.big', '.tbig', '.stb b', '.rest b']) expect(said(sel), sel).toContain('font-family:var(--disp)');
    for (const sel of ['body', 'small', '.note', 'label']) expect(said(sel), sel).not.toContain('var(--disp)');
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
    expect(STEPS.map(px(360))).toEqual([13.5, 14.5, 16, 17, 19, 21, 23.5, 30, 69]); // the most common phone in India
    expect(STEPS.map(px(448))).toEqual([14.5, 15.5, 17, 18, 20.5, 23, 26, 34, 80]); // the owner's
    expect(STEPS.map(px(800))).toEqual(STEPS.map(px(448))); // a tablet has no larger letters than a large phone
  });
  it('has nothing smaller than 13 px, and no box to type in under 16, where an iPhone zooms into the page', () => {
    for (const w of [320, 344, 360]) expect(px(w)('label'), String(w)).toBeGreaterThanOrEqual(13);
    expect(px(320)('input')).toBeGreaterThanOrEqual(16);
  });
  it('draws letters closer the larger they are', () => {
    const at = (s: string) => Number(said(s).match(/letter-spacing:(-?[\d.]+)em/)?.[1]);
    const steps = ['body', 'h2', '.sheet-h h2', '.ttl h1', '.big'].map(at);
    expect(steps).toEqual([-0.01, -0.02, -0.03, -0.03, -0.04]); // 16, 19, 23.5, 30 and 69 px
    for (const s of ['.tbig', '.stb b', '.flsum>div:first-child>b', '.nth b', '.dstats b', '.sp1>b', '.wkn b']) expect(at(s), s).toBeLessThanOrEqual(-0.03);
    for (const m of css.matchAll(/letter-spacing:(-?[\d.]+)em/g)) expect(Number(m[1]), m[0]).toBeGreaterThanOrEqual(-0.04);
    expect(css).not.toMatch(/letter-spacing:\.|text-transform:uppercase/); // no letters set apart, no capitals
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
    for (const x of ['color:var(--ink)', 'font-weight:var(--wm)', 'text-decoration-color:var(--field)', 'text-decoration-thickness:2px', 'text-underline-offset:4px']) {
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
      expect(said(s), s).toMatch(/font-weight:var\(--w[ts]\)/);
      expect(said(s), s).toContain('color:var(--mute)');
    }
    // With no number before it, "None yet" starts where the lines over and under it do.
    expect(readFileSync('src/views/nutrition.ts', 'utf8')).toContain('<small class="nonum">${s.logged ? \'Not known\' : \'None yet\'}</small>');
    expect(said('.nth b small.nonum')).toBe('margin-left:0');
  });
});

describe('the calorie card', () => {
  it('gives the calories left the largest type of the app, with what they are beside them in white', () => {
    expect(said('.htop .hnum>small')).toContain('color:var(--ink)');
    expect(said('.htop .hnum>small')).toContain('font-weight:var(--wm)');
    expect(said('.htop .big')).toContain('line-height:1');
    expect(css).toMatch(/--fs-day:clamp\(76px,25\.4vw,124px\)/);
  });
  it('makes the number as big as the room beside its words, by how wide its figures are', () => {
    // A comma is a third of a digit: counted as one, "1,470" was set a fifth smaller than it could be.
    expect(numEms('470')).toBeCloseTo(1.89, 5);
    expect(numEms('1,470')).toBeCloseTo(2.45, 5);
    expect(numEms('12,470')).toBeCloseTo(3.01, 5);
    expect(numEms('–')).toBeGreaterThan(0.5);
    expect(css).toContain('@supports (width:1cqi){.htop .big{font-size:calc(min(var(--fs-day), (100cqi - var(--side)) / var(--w,2.74)) / var(--ts,1))}}');
    const today = readFileSync('src/views/today.ts', 'utf8');
    expect(today.match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(2); // the day’s, and the one that counts down as it goes over
    expect(readFileSync('src/views/settings.ts', 'utf8')).toMatch(/class="big" style="--w:\$\{numEms\(/);
  });
  it('says the grams clearly, their name under them and the target quietly', () => {
    expect(said('.mc em')).toContain('color:var(--ink)');
    expect(said('.dial b')).toContain('font-size:calc(var(--fs-num)');
    expect(said('.dial b')).toContain('font-variant-numeric:proportional-nums');
    expect(said('.mc .of')).toContain('color:var(--mute)');
    expect(said('.mc .of')).toContain('font-size:var(--fs-label)');
  });
});

describe('the ways to sort a search', () => {
  it('have four cells of one width, each word on a line of its own, so that none looks unlike the others', () => {
      expect(said('.chips.fsort')).toContain('grid-auto-columns:minmax(0,1fr)');
      expect(said('.chips.fsort>.chip')).toContain('font-size:var(--fs-label)');
      expect(readFileSync('src/views/food.ts', 'utf8')).toContain("o.label.replace(' ', ' <br>')");
      expect(css).toContain('.bigtext .fsort br{display:none}'); // there they stand two by two, with room for both words
    })
});

describe('a group in a list', () => {
  it('has a title of one kind: a day in the food log is a title like the ones in other sheets', () => {
    expect(said('.fldh b')).toContain('font-family:var(--ui)');
    expect(said('.fldh b')).toContain('font-size:var(--fs-title)');
    expect(said('.fldh b')).toContain('letter-spacing:-.01em');
  });
});
