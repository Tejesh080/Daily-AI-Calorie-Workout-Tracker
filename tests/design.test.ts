import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// Found in the screen-by-screen check at 360 and 393 px, light and dark, 100%, 130% and 150% text (NEXT.md item 7).
// Android's text size grows fonts but not px boxes, so text in a fixed box must wrap, or size itself with --ts.
const css = readFileSync('src/styles.css', 'utf8');
// The size tokens written out as px, so a rule reads as "calc(20px * min(...))" in the checks below.
/** The sizes on a page 360 px wide, the most common in India: they grow a little with the width of the page. */
const tokenPx: Record<string, string> = Object.fromEntries([...css.matchAll(/--fs-([a-z]+):clamp\(([\d.]+)px,([\d.]+)px \+ ([\d.]+)vw,([\d.]+)px\)/g)].map((m) => [m[1], Math.round(Math.min(Math.max(+m[2], +m[3] + +m[4] * 3.6), +m[5]) * 2) / 2 + 'px']));
const cssPx = css.replace(/var\(--fs-([a-z]+)\)/g, (_, n) => tokenPx[n]);
const rule = (sel: string) => {
  const i = cssPx.indexOf(sel + '{');
  expect(i, sel).toBeGreaterThan(-1);
  return cssPx.slice(i, cssPx.indexOf('}', i));
};

// Tablets, and phones held sideways: everything from about 640 px wide.
describe('wide screens', () => {
  /** Every declaration block written for exactly this selector, in the order of the file. */
  const blocks = (sel: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((x) => x.trim() === sel)).map((m) => m[2]);

  it('keeps the whole tab bar on the screen', () => {
    // The rule for wide screens from before the floating capsule still pulled it left by half its width: with the
    // phone held sideways "Today" was off the screen, so there was no way back to it.
    const all = blocks('.tabs');
    expect(all.length).toBeGreaterThan(1);
    for (const b of all) expect(b).not.toMatch(/transform:|translate:|left:50%/);
    expect(all.join(';')).toMatch(/max-width:520px;margin-inline:auto/);
  });
  it("cuts a sheet's content off along its rounded corners, not square", () => {
    const wide = css.match(/@media\(min-width:700px\)\{(\.sheet-bg\{.*)\}\n/)![1];
    expect(wide).toContain('.sheet-p{border-radius:var(--r)');
    expect(wide).toMatch(/\.sheet-b\{border-radius:0 0 var\(--r\) var\(--r\)\}/);
  });
  it("keeps clear of the phone's own buttons and the camera, which are at the sides when it is held sideways", () => {
    expect(css).toContain('--safe-l:var(--safe-area-inset-left,env(safe-area-inset-left,0px))');
    expect(css).toContain('--safe-r:var(--safe-area-inset-right,env(safe-area-inset-right,0px))');
    for (const sel of ['.wrap', '.tabs', '.rest', '.toast', '.sheet-bg']) {
      const all = blocks(sel).join(';');
      expect(all, sel).toContain('var(--safe-l');
      expect(all, sel).toContain('var(--safe-r');
    }
  });
});

describe('large text', () => {
  it('keeps the tab bar labels apart: they grow only a little with the text size', () => {
    // and never more than a slot has room for: "Progress" touched the end of the bar at 320 px
    expect(rule('.tabs a')).toMatch(/font-size:calc\(min\(\d+(\.\d+)?px \* min\(var\(--ts,1\), ?1\.15\), 4vw\) \/ var\(--ts,1\)\)/);
  });
  it('keeps the date in the header in whole words beside the pill, up to twice the text size', () => {
    // At 2 times it read "TUESD / AY, / 22 / DECEM / BER": the pill beside it took two thirds of the row.
    for (const s of ['.ttl small', 'header .pill']) expect(rule(s), s).toMatch(/font-size:calc\([\d.]+px \* min\(var\(--ts,1\), ?1\.3\) \/ var\(--ts,1\)\)/);
    expect(rule('.ttl small')).toContain('overflow-wrap:normal');
  });
  it('keeps the rest bar to three lines of small text beside whole buttons: as high as the buttons and the padding', () => {
    expect(rule('.rest .rl')).toContain('-webkit-line-clamp:3');
    expect(rule('.rest .rl')).toContain('min-width:0');
    expect(rule('.rest button')).toContain('flex:none');
  });
  it('lets the weigh-in date take its own row when it does not fit', () => {
    const progress = readFileSync('src/views/progress.ts', 'utf8');
    expect(progress).toContain('<form data-form="weigh" class="wform"');
    expect(progress).not.toContain('grid-template-columns:minmax(0,1.6fr) minmax(0,1fr) auto');
    expect(rule('.wform')).toContain('flex-wrap:wrap');
  });
  it('lets a card with a long button put the button under its text', () => {
    expect(rule('.actcard')).toContain('flex-wrap:wrap');
  });
  // The large text audit at 1.5 times (December 2026): what overlapped or was cut off at 360 and 393 px.
  it('keeps a day name in the food log clear of its totals, which go under it when both do not fit', () => {
    // flex:1 let "Today" shrink below its own width, so "1,490 kcal" was drawn on top of it
    expect(rule('.fldh b')).toMatch(/flex:1 0 auto/);
    // and the arrow stays at the right edge, never on a line of its own under the totals
    expect(rule('.fldh svg')).toContain('position:absolute');
    expect(rule('.fldh')).toMatch(/padding:6px 28px 6px 0/);
    // The words sit in the middle of the button, level with the arrow: they stood 4 px above it.
    expect(rule('.fldh')).toContain('align-content:center');
  });
  it('puts the date and the time one under the other when both do not fit, so the time keeps its am or pm', () => {
    // px times --ts, not em: Android's text size grows the letters but not em lengths (src/textscale.ts)
    expect(rule('.ewhen')).toMatch(/grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,calc\(\d+px \* var\(--ts,1\)\)\),1fr\)\)/);
  });
  it('keeps the calorie ring beside the number: the ring grows only a little, so the card never wraps it under', () => {
    expect(rule('.cring')).toMatch(/width:calc\(108px \* min\(var\(--ts,1\), ?1\.15\)\)/);
    expect(rule('.htop')).toContain('grid-template-columns:minmax(0,1fr) auto');
    // and its label grows no more than the ring, so "112%" never reaches the ring itself at 1.8 or 2 times text
    expect(rule('.cring .c b')).toMatch(/font-size:calc\(21px \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
    expect(rule('.cring .c small')).toMatch(/font-size:calc\(13\.5px \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
  });
  it('keeps protein, carbs and fat on one row', () => {
    expect(rule('.nmac')).toContain('grid-template-columns:repeat(3,minmax(0,1fr))');
    // in a narrow column the unit wraps with its number, never alone
    expect(readFileSync('src/views/today.ts', 'utf8')).toContain('</b> <span class="of">/ ${max}&nbsp;g</span></span>');
  });
  it('keeps each date inside its ring in the week strip, and the screen title on one line', () => {
    expect(rule('.wk .r')).toMatch(/font-size:calc\(13\.5px \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
    // and never wider than the room beside the pill: "Groceries" was "Grocerie / s" at 320 px. renderHead() counts the
    // letters into --n. Measured, "Home A" takes .60 of its size a letter and "Today" .57, the most of all titles: set by less, it was "Toda / y" at large text.
    expect(rule('.ttl h1')).toMatch(/font-size:calc\(min\(33px \* min\(var\(--ts,1\),1\.3\), 9vw\) \/ var\(--ts,1\)\)/);
    expect(css).toContain('@supports (width:1cqi){.ttl h1{font-size:calc(clamp(var(--fs-head), 100cqi / (var(--n,8) * .61), var(--fs-big) * min(var(--ts,1),1.3)) / var(--ts,1))}}');
    expect(readFileSync('src/app.ts', 'utf8')).toContain("setProperty('--n', String(h.title.length))");
  });
  it('gives the rest bar label a row of its own at large text, so the exercise is never cut to "Rest, then..."', () => {
    expect(rule('.tight .rest')).toContain('flex-wrap:wrap');
    expect(rule('.tight .rest .rl')).toContain('order:3');
    expect(rule('.tight .rest .rl')).toContain('flex-basis:100%');
  });
  it('keeps room for the whole rest bar at the end of the page, at normal and at large text', () => {
    // The bar's height from its rules: padding, the clock or the buttons, and at large text the label's row under them.
    const px = (text: string, re: RegExp) => {
      const m = text.match(re);
      expect(m, String(re)).not.toBeNull();
      return Number(m![1]);
    };
    const v = (n: string) => px(css, new RegExp(`--${n}:(\\d+)px`));
    const bottom = v('tab-h') + v('bar-gap'); // .rest sits on the tab bar (tests/barclear.test.ts checks the rule uses these)
    const pad = 2 * px(rule('.rest'), /padding:(\d+)px/);
    const clock = px(rule('.rest b'), /font-size:calc\((\d+)px \* min\(var\(--ts,1\), ?1\.15\)/) * 1.15 * px(rule('.rest b'), /line-height:([\d.]+)/);
    const row = Math.max(clock, px(rule('.rest button'), /min-height:(\d+)px/));
    const rl = rule('.rest .rl');
    const label = 2 * px(rl, /font-size:calc\(([\d.]+)px \* min\(var\(--ts,1\), ?1\.2\)/) * 1.2 * px(rl, /line-height:([\d.]+)/);
    const top = bottom + pad + row; // one row: the label sits beside the clock (144 px up at 1.5 times text)
    const bigTop = top + px(rule('.tight .rest'), /row-gap:(\d+)px/) + label; // two lines of label under the clock (187 px up)
    expect(bigTop).toBeGreaterThan(top + 40);
    // the last button on the page can be scrolled above the bar; a message stands over it by these heights (tests/barclear.test.ts)
    expect(v('rest-h') + bottom).toBeGreaterThanOrEqual(top - 1);
    expect(v('rest-h-big') + bottom).toBeGreaterThanOrEqual(bigTop - 1);
    expect(v('tab-h') + v('rest-h') + v('bar-gap') + v('end-gap')).toBeGreaterThanOrEqual(top + 12);
    expect(v('tab-h') + v('rest-h-big') + v('bar-gap') + v('end-gap')).toBeGreaterThanOrEqual(bigTop + 12);
  });
  it('wraps small chip groups onto a second row instead of scrolling a chip out of sight', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    // the meal chips hid Dinner, and the chosen meal with it, in the log, AI, edit and move sheets
    for (const f of ['food', 'ai', 'edit', 'mealmove']) {
      expect(src(f), f).toMatch(/class="chips wrapc[^"]*" role="group" aria-label="Meal"/);
      expect(src(f), f).not.toMatch(/class="chips( full)?" role="group" aria-label="Meal"/);
    }
    expect(src('edit')).toContain('class="chips amt" role="group" aria-label="Change the amount"');
    // "90 days" was cut to "90 da" on Progress; now both charts have the one row of choices, which wraps
    expect(src('progress')).toContain("rangeSeg('trange', range)");
    expect(src('today')).toContain("rangeSeg('nrange', nRange)");
    expect(css).toMatch(/\n\.seg\{display:flex;flex-wrap:wrap;/);
  });
  it('wraps every fixed chip row that used to scroll choices out of sight (audit WRAP)', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    expect(src('meals')).toContain('class="chips wrapc wdays" role="group" aria-label="Day"');
    expect(src('train')).toContain('class="chips wrapc" role="group" aria-labelledby="actq"');
    expect(src('food')).toContain('class="chips wrapc tools" role="group" aria-label="Other ways to add"');
    expect(src('food')).toContain('class="chips wrapc" role="group" style="margin-top:8px" aria-label="Portions"');
    expect(src('edit')).toContain('class="chips wrapc" role="group" aria-label="Portions"');
    // no other row of plain scrolling chips, except the long example sentences in the AI sheet
    for (const f of ['meals', 'train', 'food', 'edit', 'mealmove', 'progress', 'settings']) {
      for (const m of src(f).matchAll(/class="chips(?![^"]*wrapc)[^"]*"/g)) expect(m[0], f).toMatch(/ (?:fday|amt)"/); // drawn as equal cells, so nothing scrolls
    }
  });
  it('keeps the Pace choices short enough for their box, with the advice in a note under it', () => {
    const settings = readFileSync('src/views/settings.ts', 'utf8');
    expect(settings).not.toContain("' (recommended)'");
    expect(settings).not.toContain("' (aggressive)'");
    // and a screen reader hears the advice on the box itself
    expect(settings).toContain('aria-describedby="pacenote"');
    expect(settings).toMatch(/<\/div><\/div>\s*<p class="note full" id="pacenote">[^<]*0\.5&nbsp;kg a week is a good pace/);
  });
});

describe('the hidden attribute', () => {
  it('always hides, even on a label or other element the stylesheet gives its own display', () => {
    // label{display:flex} beat the browser's own [hidden] rule, so "Serving size" showed with "Per 100 g" pressed.
    expect(css).toMatch(/\[hidden\]\{display:none!important\}/);
    const food = readFileSync('src/views/food.ts', 'utf8');
    expect(food).toMatch(/<label id="servwrap" hidden>/);
    // A box that is out of sight is also left out of the form, so a bad number in it cannot block Save food.
    expect(food).toMatch(/<label id="servwrap" hidden>[^<]*<input name="serv"[^>]* disabled>/);
    expect(food).toMatch(/inp\.disabled = k !== 'serv'/);
  });
});

describe('words in a row of narrow buttons', () => {
  // The page breaks a long word anywhere, so nothing a person typed runs off the screen. In a row of equal buttons that
  // also let a button be narrower than its word: "Toda / y" on Meals on a 360 px phone, "barcod / e" at large text.
  it('are never split: the button is at least as wide as its longest word', () => {
    expect(rule('.chips.fday,.chips.wrapc[aria-label="Meal"],.chips.wrapc[aria-label="Day"],.chips.fsort')).toContain('grid-auto-columns:minmax(min-content,1fr)');
    for (const s of ['.chips.fday>.chip,.chips.wrapc[aria-label="Meal"]>.chip,.chips.wrapc[aria-label="Day"]>.chip,.chips.fsort>.chip', '.chips.tools>.chip', '.seg button']) expect(rule(s), s).toContain('overflow-wrap:normal');
    expect(rule('.bigtext .chips.tools')).toContain('repeat(2,minmax(0,1fr))');
  });
  it('gives the third of three choices the whole second row at large text, never half of it', () => {
    // "Today | Yesterday" and then "Another day" on the left with nothing beside it read as a choice gone missing.
    expect(css).toMatch(/\.bigtext \.chips\.fday>\.chip:last-child:nth-child\(odd\)\{grid-column:1 ?\/ ?-1\}/);
  });
});

describe('small buttons', () => {
  // Every small button is position:relative, for its larger tap area. A place of its own (on a photo, in a corner)
  // written with one class only loses to that: "Retake" hung half under the meal photo, dark on dark in dark mode.
  it('keep a place of their own when they have one', () => {
    const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const placed = new Set([...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /(^|;)position:(absolute|fixed)/.test(m[2])).flatMap((m) => m[1].split(',').map((s) => s.trim())));
    expect(placed.size).toBeGreaterThan(20);
    // The controls of the rule itself, so one that joins it is looked at here too.
    const small = /\/\* tap48 \*\/\s*([^{]+)\{/.exec(css)![1].split(',').map((x) => x.trim()).filter((x) => /^\.[\w-]+$/.test(x)).map((x) => [x.slice(1)]);
    expect(small.length).toBeGreaterThan(12);
    const lost = readdirSync('src/views').flatMap((f) =>
      [...readFileSync(`src/views/${f}`, 'utf8').matchAll(/class="([^"]*)"/g)]
        .map((m) => m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/))
        .filter((c) => small.some((s) => s.every((x) => c.includes(x))))
        .flatMap((c) => c.filter((x) => placed.has('.' + x)).map((x) => `${f}: ${x}`)),
    );
    expect(lost).toEqual([]);
    expect(rule('.aishot .ghost.aire')).toContain('position:absolute');
  });
});

describe('toasts', () => {
  it('show at the top while a sheet is open, so they never cover the sheet', () => {
    expect(rule('body.locked .toast')).toMatch(/top:calc\(12px \+ var\(--safe-t\)\)/);
  });
  it('use the width of the screen, not half of it: "250 ml" never breaks between the number and its unit', () => {
    // left:50% leaves a fixed box only the right half of the screen to wrap in
    expect(rule('.toast')).not.toMatch(/left:50%/);
    expect(rule('.toast')).toMatch(/left:calc\(16px \+ var\(--safe-l\)\);right:calc\(16px \+ var\(--safe-r\)\)/);
    expect(rule('.toast')).toMatch(/margin-inline:auto/);
    expect(rule('.toast')).toMatch(/width:fit-content/);
    expect(rule('.toast')).toMatch(/max-width:min\(440px,calc\(100vw - 32px\)\)/);
    expect(css).not.toMatch(/toast(In|Out)\{[^}]*translate\(-50%/);
  });
  it('explain the days logged in the last 7 plainly', () => {
    const today = readFileSync('src/views/today.ts', 'utf8');
    expect(today).toContain("'You logged all of the last 7 days'");
    expect(today).toContain('`You logged ${k} of the last 7 days. Missing a day doesn’t reset it.`');
  });
});

describe('the warm paper design system (Juice direction, December 2026)', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  const tokens = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
  // One family, bundled so the app looks the same offline (tests/type.test.ts says which and how it is set). The small
  // labels were set in a code font, in capitals and numbered ("01 / CALORIES"): the look of a generated page, and hard to read.
  it('brings its own type, so the app looks the same offline and needs no font service', () => {
    expect(css).not.toMatch(/"Inter"|JetBrains|monospace|--mono/);
    expect(css).toMatch(/body\{[^}]*font:var\(--wt\) var\(--fs-body\)\/1\.5 var\(--ui\)/);
    expect(main).not.toMatch(/host-grotesk/);
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/fonts\.googleapis/);
  });
  it('writes every label as people write: no capitals, no spaced-out letters, no numbers in front', () => {
    expect(css).not.toMatch(/text-transform:uppercase/);
    expect(css).not.toMatch(/decimal-leading-zero/);
    expect(css).not.toMatch(/letter-spacing:\.\d/);
  });
  // Liquid glass (owner, 21 December 2026). As in Apple's rule, a live blur only on what floats over the content,
  // so a scroll never repaints a blurred card on a slow phone; cards are frosted (a translucent fill over the still
  // wash behind the page, a rim of light, a soft shadow). Reduce transparency turns it all solid.
  it('puts live glass only on what floats, frosts the cards without a blur, and turns solid with Reduce transparency', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const blurred = [...bare.matchAll(/(?:^|\})\s*([^{}@]+)\{[^}]*backdrop-filter:(?!none)[^;}]+/g)].map((m) => m[1].trim());
    expect(blurred.sort()).toEqual(['.glass,.tabs,.top.scrolled,.toast,.rest,.gear', '.ph', '.refract .tabs,.refract .glass,.refract .gear', '.sheet-p']);
    const card = [...bare.matchAll(/\n\.card,[^{}]*\.skel\{([^}]*)\}/g)].pop()![1];
    expect(card).toContain('background:var(--gl-card)');
    expect(card).toMatch(/box-shadow:inset 0 1px 0 var\(--gl-rim\)/);
    expect(card).not.toMatch(/backdrop-filter/);
    // the wash of data colours lives only behind everything, fixed and untouchable; the one light in a card is the red
    // one of a day over its target (the owner, 23 December 2026)
    expect([...bare.matchAll(/([^{}]+)\{[^}]*radial-gradient/g)].map((m) => m[1].trim()).sort()).toEqual(['.hhot', '.hhot::after', '.pbd', '.pup', '.rh', '.rv', 'body::before']); // and in the glass of a meal, and the light that runs round the phone while it is read
    expect(bare).toMatch(/body::before\{[^}]*position:fixed;inset:0;z-index:-1;pointer-events:none/);
    expect(bare).toMatch(/@media \(prefers-reduced-transparency:reduce\)\{[^@]*backdrop-filter:none/);
    expect(bare).toMatch(/@supports not \(\(backdrop-filter:blur\(1px\)\)/);
  });
  // The second pass the same day ("more liquid glass in a different way, like Apple premium"): the floating glass
  // bends what is behind its edges, every surface has a rim of light, the page has a fine grain, and the calorie
  // card is a glossy slab.
  it('bends what is behind the floating glass at its edges, only where the lens is switched on', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const html = readFileSync('index.html', 'utf8');
    // each piece of glass gets a lens of its own size, built by code into this empty <defs> (lensUp() in src/glass.ts)
    expect(html).toContain('<defs id="lenses"></defs>');
    expect(bare).toMatch(/\.refract \.tabs,\.refract \.glass,\.refract \.gear\{[^}]*backdrop-filter:blur\(\d+px\) var\(--lens,\) saturate/);
    // Reduce transparency turns the lens off too
    expect(bare).toMatch(/@media \(prefers-reduced-transparency:reduce\)\{[^@]*\.refract \.tabs,\.refract \.glass,\.refract \.gear\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
  });
  // The review of 23 December 2026: the tab bar and the label on a photo stayed as they were.
  it('leaves nothing see-through for someone who asked their phone for less of that', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, ''),
      at = bare.indexOf('@media (prefers-reduced-transparency:reduce)'),
      block = bare.slice(at, bare.indexOf('\n', at)),
      sels = (re: RegExp, s: string) => [...s.matchAll(re)].flatMap((m) => m[1].split(',').map((x) => x.trim()));
    const glassy = sels(/([^{}]+)\{[^{}]*[;{]backdrop-filter:(?!none)[^{}]*\}/g, bare.slice(0, at).replace(/\{/g, '{;')),
      off = sels(/([^{}]+)\{-webkit-backdrop-filter:none;backdrop-filter:none\}/g, block),
      ground = sels(/([^{}]+)\{background:(?:var\(--(?:card|bg|ink)\)|#[\dA-F]{6})[;}]/g, block.replace(/(\{background:[^;}]*)\}/g, '$1;}'));
    expect(glassy).toContain('.tabs');
    expect(glassy.filter((s) => !off.includes(s))).toEqual([]);
    // Solid as well as clear of blur. A rule for the glass that bends light is the stronger one, so its bar is named with it.
    expect(['.glass', '.gear', '.sheet-p', '.rest', '.toast', '.top.scrolled', '.refract .tabs', '.ph'].filter((s) => !ground.includes(s))).toEqual([]);
  });
  it('lights the edge of every card and every piece of glass, and puts a fine grain under the page', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(bare).toMatch(/\.card::after,[^{}]*\.skel::after,\.glass::before,\.gear::before,\.sheet-p::before\{[^}]*pointer-events:none;background:linear-gradient\(135deg,var\(--gl-spec\)[^}]*mask-composite:exclude\}/);
    // drawn at 160 and shown at 90: at its own size a sharp phone screen made leather of it, behind small print too
    expect(bare).toMatch(/--grain:url\("data:image\/svg\+xml,[^"]*width='90' height='90' viewBox='0 0 160 160'[^"]*feTurbulence/);
    expect(bare).toMatch(/body::before\{[^}]*,var\(--grain\),radial-gradient[^}]*background-blend-mode:normal,soft-light,normal,normal,normal\}/);
    // the pills keep their ::after for the larger tap area, so glass draws its rim on ::before
    expect(bare).toMatch(/\.pill::after/);
  });
  it('floats the tab bar as a capsule of glass off the screen edges, with the page padded for it', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const tabs = [...bare.matchAll(/\n\.tabs\{([^}]*)\}/g)].pop()![1];
    expect(tabs).toContain('left:calc(12px + var(--safe-l));right:calc(12px + var(--safe-r));bottom:calc(10px + var(--dock))');
    expect(tabs).toContain('border-radius:99px');
    expect(bare).toContain('body{padding-bottom:calc(var(--tab-h) + 54px + var(--safe-b))}');
  });
  it('colours data, not chrome: every data colour has a light and a dark value', () => {
    for (const k of ['pro', 'carb', 'fat', 'fib', 'eaten', 'amber', 'okc', 'over']) expect(tokens, k).toMatch(new RegExp(`--${k}:light-dark\\(#[0-9A-F]{6},#[0-9A-F]{6}\\)`));
  });
  it('docks the + in the exact middle of the tab bar, between Meals and Train, seated in the bar', async () => {
    const html = readFileSync('index.html', 'utf8');
    const nav = html.match(/<nav class="tabs[\s\S]*?<\/nav>/)![0];
    const order = [...nav.matchAll(/<(?:a href="#(\w+)"|button class="(add)")/g)].map((m) => m[1] ?? m[2]);
    // Two tabs either side of the +: the shopping list lives in Meals (15 December 2026).
    expect(order).toEqual(['today', 'meals', 'add', 'train', 'progress']);
    expect(html).not.toMatch(/class="fab"/);
    expect(css).not.toMatch(/\.fab\b/);
    expect(rule('.tabs')).toMatch(/left:0;right:0;bottom:0/);
    // Six equal slots put the + 32 px left of the middle (15 December 2026): now two equal tabs either side of a fixed
    // slot for the +, in the exact middle.
    expect(rule('.tabs')).toContain('grid-template-columns:minmax(0,1fr) minmax(0,1fr) 64px minmax(0,1fr) minmax(0,1fr)');
    expect(rule('.tabs .add')).toMatch(/width:52px;height:52px/);
    // seated in the bar, not raised over it
    expect(rule('.tabs .add')).toMatch(/top:0;/);
    expect(rule('.tabs .ind')).toContain('(100% - 76px) / 2 * var(--tx,0) + var(--tg,0px)');
    const { TAB_INDEX, TAB_X } = await import('../src/app');
    // the shopping list lights the Meals tab, which it belongs to
    expect(TAB_INDEX).toEqual({ today: 0, meals: 1, train: 3, progress: 4, shop: 1 });
    // the middle of each tab, in halves of the bar: a quarter and three quarters of each half
    expect(TAB_X).toEqual({ today: 1 / 4, meals: 3 / 4, train: 1 + 1 / 4, progress: 1 + 3 / 4, shop: 3 / 4 });
  });
  it('keeps the + in the bar on every screen: taken out, it leaves a hole in the middle', () => {
    // It was hidden in Settings and during a workout from the days when it floated over the ticks of the sets.
    expect(css).not.toMatch(/\.tabs \.add[^{]*\{[^}]*(visibility:hidden|display:none|opacity:0)/);
  });
});

describe('Today in the warm paper layout', () => {
  const src = readFileSync('src/views/today.ts', 'utf8');
  // Four small coloured plates of food on grey squares were the last of an older look (Kimi, 23 December 2026).
  it('uses no colour of its own', () => {
    expect(src).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(src).not.toMatch(/light-dark\(/);
  });
  it('gives each meal a line drawing of its own, in the strokes of the tab icons and without a box', async () => {
    const { mealMark } = await import('../src/illustrations');
    const all = (['b', 'l', 's', 'd'] as const).map(mealMark);
    expect(new Set(all).size).toBe(4);
    for (const m of all) {
      expect(m).toMatch(/^<span class="mmk"><svg viewBox="0 0 24 24" aria-hidden="true">/);
      expect(m).not.toMatch(/fill="(?!none)|#[0-9A-Fa-f]{3}|stroke-width/);
    }
    // Two bowls side by side over a line made a face of the lunch plate: no two of its rounds stand at one height.
    const at = [...mealMark('l').matchAll(/cy="([\d.]+)" r="([\d.]+)"/g)].filter((m) => +m[2] < 9).map((m) => m[1]);
    expect(at.length).toBeGreaterThan(1);
    expect(new Set(at).size).toBe(at.length);
    const box = rule('.mmk'),
      line = rule('.mmk svg');
    expect(box).not.toMatch(/background|border|box-shadow/);
    expect(line).toContain('stroke:currentColor');
    expect(line).toContain('stroke-width:1.8');
  });
});

describe("Today's meals card (audit, December 2026)", () => {
  const src = readFileSync('src/views/today.ts', 'utf8');
  const px = (r: string, prop: string) => +(r.match(new RegExp(`(?:^|[{;])${prop}:(\\d+)px`))?.[1] ?? 0);
  it('gives every logged food a whole 44 px row to tap, so the one-tap change never hits the food next to it', () => {
    expect(px(rule('.mfood'), 'min-height')).toBeGreaterThanOrEqual(44);
  });
  it('shows the amount logged on every food, without opening it', () => {
    const row = src.match(/const g = amountText\(e\);\s*return `<button class="mfood"[^\n]*/)?.[0] ?? '';
    expect(row).toContain('<span class="mn">${esc(entryName(e))}${g ? `<small class="num">${g}</small>` : \'\'}</span>');
  });
  it('keeps a tick off the protein line, so it never reads as a target met', () => {
    expect(src).not.toMatch(/class="mpro[^"]*">\$\{checkSvg\}/);
    // The tick is kept only for "Logged" on a plan meal on the Meals tab, where it does mean done.
    expect(src.match(/\$\{checkSvg\}/g) ?? []).toEqual([]);
    expect(readFileSync('src/views/meals.ts', 'utf8')).toContain('<span class="mpro">${checkSvg}Logged</span>');
    expect(rule('.meal .macts .mpro svg')).toMatch(/width:14px/);
  });
  it('leads an empty meal with your own logging: Log breakfast is the filled button, the plan meal a plain one', () => {
    expect(src).toContain("'btn' : 'ghost'} sm\" data-act=\"logslot\"");
    expect(src).toContain('class="ghost sm" data-act="plate"');
    expect(src).not.toContain('class="btn sm" data-act="plate"');
    // A filled button in the meal header is sized like the plain ones beside it, not a 48 px call to action.
    expect(px(rule('.mlist .btn.sm'), 'min-height')).toBeLessThan(48);
  });
});

describe('one solid button per screen (C2, D8)', () => {
  const chosen = rule('.chip[aria-pressed=true],.chip.on');
  it('shows a chosen chip as a soft panel with an ink border, not a solid ink pill', () => {
    expect(chosen).not.toMatch(/background:var\(--ink\)/);
    expect(chosen).toContain('background:var(--panel2)');
    expect(chosen).toContain('border:1.5px solid var(--ink)');
    expect(chosen).toContain('font-weight:var(--wm)');
    expect(chosen).not.toContain('var(--onink)');
  });
  it('puts a tick before the label of a chosen chip, so the state does not rely on colour', () => {
    const tick = rule('.chip[aria-pressed=true]::before,.chip.on::before');
    expect(tick).toContain('content:""');
    expect(tick).toContain('currentColor');
    expect(tick).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
  it('leaves the segmented control as it was', () => {
    expect(rule('.seg button[aria-pressed=true]:not(.wasoff),.seg button.wason')).toContain('background:var(--card)');
  });
  it('keeps the Settings save buttons outline until the form changes, then solid', () => {
    const settings = readFileSync('src/views/settings.ts', 'utf8');
    for (const t of ['Save profile', 'Save targets', 'Save goals']) expect(settings).toContain(`class="ghost savebtn full">${t}`);
    expect(settings).not.toMatch(/class="btn blue full">Save/);
    expect(rule('.savebtn.dirty')).toContain('background:var(--btn)');
    expect(rule('.savebtn.dirty')).toContain('color:var(--btn-ink)');
    expect(rule('.savebtn')).not.toContain('background:var(--ink)');
  });
  it('gives only the next meal by the clock the solid Log button', () => {
    const today = readFileSync('src/views/today.ts', 'utf8');
    expect(today).toContain('nextMealSlot(d)');
    expect(today).toContain('emptyHead(slot, nextMealSlot(d) === slot)');
    expect(today).toContain("main ? 'btn' : 'ghost'");
    expect(today.match(/emptyHead\(/g), 'an empty meal, a folded one, and the function itself').toHaveLength(3);
  });
});

describe('the other screens in the warm paper system', () => {
  // Each starts at a newline, so `.x` never matches a longer selector that ends in it.
  const at = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  it('makes every box of the one card material: lists, exercises, meal ideas and the + menu', () => {
    const all = ['.card', '.ex', '.res', '.rlist', '.ailist', '.aklist', '.skel'];
    // In dark mode the exercises of a workout and the lists in sheets had no edge at all, beside cards that did.
    expect(css).toContain(`${all.join(',')}{background:var(--card);border:1px solid var(--edge);border-radius:var(--r)}`);
    expect(css).toContain(`${all.join(',')}{position:relative;background:var(--gl-card);`);
    for (const sel of all) expect(css, sel).toMatch(new RegExp(`\\${sel}::after[^{}]*\\{content:""`));
    for (const sel of [...all.slice(1), '.meal', '.qfind', '.qcam']) expect(at(sel), sel).not.toMatch(/background|border|box-shadow/);
    expect(readFileSync('src/views/meals.ts', 'utf8')).toContain('class="card meal"');
    expect(readFileSync('src/views/quick.ts', 'utf8')).toContain('class="card led qlist"');
    expect(at('.ghost'), '.ghost').not.toMatch(/box-shadow:(?!none)/);
  });
  it('colours data the same everywhere: calories amber, steps and progress sage, other nutrients grey', () => {
    expect(css).toMatch(/\.tbar\{fill:var\(--eaten\)\}/);
    expect(css).toMatch(/\.tbar\.st\{fill:var\(--pro\)\}/);
    expect(at('.tline')).toMatch(/stroke:var\(--pro\)/);
    expect(at('.stbars i')).toMatch(/background:var\(--pro\)/);
    expect(at('.musc .msbar i.ok')).toMatch(/background:var\(--pro\)/);
    // The nutrients line and the vitamins list: orange at or near a limit, red past it, ink otherwise.
    expect(at('.nline.near .nlt b')).toMatch(/color-mix\(in srgb,var\(--eaten\) \d+%,var\(--ink\)\)/);
    expect(at('.nline.over .nlt b')).toMatch(/color-mix\(in srgb,var\(--over\) \d+%,var\(--ink\)\)/);
    expect(at('.mi i b')).toMatch(/background:color-mix\(in srgb,var\(--ink\)/);
    expect(css).not.toMatch(/\.mi\.low i b\{background/);
    expect(readFileSync('src/views/progress.ts', 'utf8')).not.toMatch(/class="lift"[^\n]*color:var\(--ink\)/);
  });
  it('writes the unit of a big number small and quiet everywhere, a meal on Today included', () => {
    // Today said "33 kcal" all in the display face, Meals "625 kcal" with a quiet unit, for the same thing.
    for (const f of ['today', 'meals']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toMatch(/<b(?: class="num")?>\$\{fmt\(val\((?:tot|m\.v), 'kcal'\)\)\}<span class="sbu"> kcal<\/span><\/b>/);
    expect(at('.mtot b,.meal .mn b')).toMatch(/font-family:var\(--disp\)/);
  });
  it('gives the unit beside a big number a class of its own, so it is set small and grey (tests/type.test.ts)', () => {
    for (const f of ['today', 'foodlog', 'progress', 'water']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).not.toMatch(/<b class="(?:tbig )?num">(?:(?!<\/b>)[^\n])*<span>/);
  });
  it('has one look for the small buttons on Today, in a meal, in a suggestion and in the next meal', () => {
    // "Log breakfast" was a grey pill in thin letters, "Log" above it a white one in bold; "Log it" and "Swap" had the
    // colour of the box they stand in, so they were two stray words.
    expect(at('.sug')).toContain('background:var(--panel)');
    expect(at('.mlist .ghost.sm')).not.toMatch(/background|border|font-weight/);
    expect(css).not.toContain('.suga .ghost');
    expect(css).not.toContain('.led .wbtns .ghost'); // − + Glass + Bottle were flat grey and thin
    // The buttons under a meal are words only: without this a thin line of light stands over "+ Add food".
    expect(at('.mlist .macts .ghost.sm')).toMatch(/background:none;border-color:transparent;box-shadow:none/);
    expect(at('.led .wbtns>button')).not.toMatch(/font-weight:400|box-shadow:none/);
  });
  it('breaks a centred sentence into even lines', () => {
    expect(at('.emptyart .empty')).toContain('text-wrap:balance');
  });
  it('underlines every button that is only a word', () => {
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*\.(?:link|seclink)\b[^{}]*)\{([^{}]*)\}/g)) expect(m[2], m[1].trim()).not.toContain('text-decoration:none');
  });
  it('puts a gap between cards that follow each other, and keeps the muscle bars apart from Today strips', () => {
    expect(css).toContain('section.wrap>.card+.card{margin-top:12px}');
    expect(css).not.toContain('\n.mbar i{');
    expect(css).not.toContain('.mbars{');
    expect(css).not.toContain('.musc .mbar');
  });
  it('shows meal plan meals with the same drawing as Today', () => {
    expect(readFileSync('src/views/meals.ts', 'utf8')).toContain('<div class="mt">${mealMark(SLOTS[i])}<h3>');
    expect(readFileSync('src/views/today.ts', 'utf8').match(/\$\{mealMark\(slot\)\}/g)).toHaveLength(2);
  });
  it('keeps shadows to the glass: what floats, the frosted cards and their controls, rings and the switch knob', () => {
    const SWITCH_ON = ['fday', 'wrapc[aria-label="Meal"]', 'wrapc[aria-label="Day"]', 'fsort'].map((g) => `.chips.${g}>.chip[aria-pressed=true]`).join(',');
    const FLOATS = ['.tabs .add', '.rest', '.toast', '.sheet-p', ':root .sheet-p', '.pb svg', '.switch i::after', 'input:focus,select:focus,textarea:focus', '.ex.cur', '.hero', '.planopt.on', '.exacts .ghost[aria-expanded=true]', '.card,.ex,.res,.rlist,.ailist,.aklist,.skel', '.glass', '.tabs', '.tabs .ind', '.rest,.toast', '.chip,.ghost,.nmadd', SWITCH_ON, '.seg button[aria-pressed=true]:not(.wasoff),.seg button.wason', '.btn,.qask,.wk button.now', '.glass,.gear', '.tpill'];
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const shadowed = [...bare.matchAll(/(?:^|\})\s*([^{}@]+)\{[^}]*box-shadow:(?!none)[^;}]+/g)].map((m) => m[1].trim());
    // The boxes to type in on the meal check are tiles: an edge and a line of light, from tokens, no shadow of their own.
    const edge = new Set([...bare.matchAll(/(?:^|\})\s*([^{}@]+)\{[^}]*box-shadow:(?:var\(--(?:tile|knob)-in\)|inset 0 0 0 [12]px var\(--(?:field|pro)\)|0 2px 0 var\(--pro\))(?=[;}])/g)].map((m) => m[1].trim()));
    const GLASS = ['.pour::after', '.rim', '.aishot', '.aibox:focus-within'];
    expect(shadowed.filter((s) => !FLOATS.includes(s) && !edge.has(s) && !GLASS.includes(s))).toEqual([]);
  });
  it('puts today on a hairline card in the training week, as Today does', () => {
    expect(at('.tw>div.now')).toMatch(/background:var\(--card\)/);
    expect(at('.tw>div.now')).toMatch(/border-color:var\(--line\)/);
  });
});

// Three reviewers, 23 December 2026: in dark mode every button, the chosen day, the workout days and the + were the same
// bright lime, so nothing was a signal any more. The main button has the calorie card's cream there; lime is left for
// the +, for progress and for what is reached.
describe('lime is a signal, not a surface', () => {
  const all = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => m[1].split(',').map((s) => ({ s: s.trim(), b: m[2] })));
  const has = (sel: string, re: RegExp) => all.some((r) => r.s === sel && re.test(r.b));
  it('gives every main button, the chosen day and the round go button one colour of their own', () => {
    for (const s of ['.btn', '.savebtn.dirty', '.qask', '.akask input:not(:placeholder-shown)+.akgo', '.wk button.now', '.player.draw .pb svg']) {
      expect(has(s, /background:var\(--btn\)/), s).toBe(true);
      expect(has(s, /var\(--acc\)/), s).toBe(false);
    }
    expect(has('.tabs .add', /background:var\(--acc\)/)).toBe(true);
  });
  it('has it in every place the colours are written down, so an older phone looks the same', () => {
    expect(css).toContain('--btn:light-dark(#141513,#F1EEE5);--btn-ink:light-dark(#D4FF3A,#141513)');
    expect(css.match(/--btn:#141513;--btn-ink:#D4FF3A/g)).toHaveLength(1);
    expect(css.match(/--btn:#F1EEE5;--btn-ink:#141513/g)).toHaveLength(2);
  });
  it('marks a workout day with a ring and a tick, not with a full disc', () => {
    expect(has('.tw .r.did', /border-color:var\(--okc\)/)).toBe(true);
    expect(has('.tw .r.did', /background:var\(--okc\)/)).toBe(false);
    expect(has('.tw .r svg', /stroke:var\(--okc\)/)).toBe(true);
  });
  it('has no gloss: a flat face, a line of light along its top edge and a small shadow', () => {
    for (const s of ['.btn', '.qask', '.tabs .add', '.wk button.now']) expect(has(s, /background-image:linear-gradient/), s).toBe(false);
    for (const s of ['.btn', '.qask', '.tabs .add', '.wk button.now']) expect(has(s, /box-shadow:inset 0 1px 0 var\(--btn-lit\),0 \dpx \dpx -\dpx var\(--gl-lift\)/), s).toBe(true);
  });
});

describe('contrast and colour as data (audit, December 2026)', () => {
  it('mixes the red of a delete link with ink: on the lighter panel of an edit form it was 4.2 to 1 in dark mode', () => {
    expect(rule('.danger')).toContain('{color:color-mix(in srgb,var(--over) 80%,var(--ink))');
  });
  const at = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  it('darkens the page behind a sheet in dark mode, so the sheet stands out from it', () => {
    expect(at('.sheet-bg')).toContain('background:light-dark(rgba(41,40,30,.4),rgba(0,0,0,.6))');
    expect(at('.sheet-p')).toMatch(/box-shadow:[^;]*light-dark\(rgba\(41,40,30,\.35\),rgba\(0,0,0,\.7\)\)/);
  });
  it('sets a segmented switch into its surface, so the chosen one reads raised in dark mode too', () => {
    expect(at('.seg')).toContain('background:light-dark(var(--panel2),var(--bg))');
    expect(at('.seg button[aria-pressed=true]:not(.wasoff),.seg button.wason')).toContain('background:var(--card)');
  });
  it('draws the search box clear button in the theme, big enough to tap', () => {
    const x = at('input[type=search]::-webkit-search-cancel-button');
    expect(x).toMatch(/(?:^|;)-webkit-appearance:none/);
    expect(x).toMatch(/(?:^|;)background:var\(--mute\)/);
    expect(x).toMatch(/(?:^|;)-webkit-mask:url\("data:image\/svg\+xml,/);
    expect(x).toMatch(/(?:^|;)mask:url\("data:image\/svg\+xml,/);
    expect(+(x.match(/(?:^|;)width:(\d+)px/)?.[1] ?? 0)).toBeGreaterThanOrEqual(24);
    expect(+(x.match(/(?:^|;)height:(\d+)px/)?.[1] ?? 0)).toBeGreaterThanOrEqual(24);
  });
  // A tinted square behind every icon and a sparkle on anything clever are what every generated app has.
  it('draws icons by themselves: no tinted square behind one, no sparkle', () => {
    for (const sel of ['.qlist .qi', '.aishot .qi', '.qask .qi']) expect(rule(sel), sel).not.toMatch(/background|border-radius/);
    const views = readdirSync('src/views').map((f) => readFileSync(`src/views/${f}`, 'utf8')).join('\n');
    expect(views).not.toMatch(/M12 3\.5 13\.6 8/); // the four-pointed star
    expect(views).not.toMatch(/✨|⭐|🤖/u);
  });
  it("draws each nutrient chart in that nutrient's colour: calories amber, protein sage, carbs tan, fat gold, the rest grey", () => {
    expect(at('.ntb i')).toContain('background:var(--c,var(--pro))');
    const today = readFileSync('src/views/today.ts', 'utf8');
    const map = today.match(/const TREND_COLOR[^\n]*/)?.[0] ?? '';
    expect(map).toContain("kcal: 'var(--eaten)'");
    expect(map).toContain("protein: 'var(--pro)'");
    expect(map).toContain("carbs: 'var(--carb)'");
    expect(map).toContain("fat: 'var(--fat)'");
    expect(today).toMatch(/class="ntbars[^\n]*style="--c:\$\{TREND_COLOR\[key\] \?\? 'var\(--fib\)'\}/);
  });
});


// One type scale for the whole app: nine named sizes and nothing else.
describe('type scale', () => {
  const TOKENS = ['label', 'input', 'note', 'body', 'title', 'num', 'head', 'big', 'hero'];
  const HEROES = ['calc(clamp(40px,12vw,52px) / var(--ts,1))'];
  const sizes = [...css.matchAll(/font-size:([^;}]+)/g)].map((m) => m[1].trim());
  const allowed = (v: string): boolean => {
    if (v === 'inherit' || HEROES.includes(v)) return true;
    // A token size that may also shrink to fit the screen (vw) or its box (cqi), the phone's text size taken out of both.
    const fit = v.match(/^calc\(min\((var\(--fs-[a-z]+\)(?: \* .+)?), [^,]*\d(?:vw|cqi)(?: \/ .+)?\) \/ var\(--ts,1\)\)$/);
    if (fit) return TOKENS.some((t) => fit[1] === `var(--fs-${t})` || new RegExp(`^var\\(--fs-${t}\\) \\* (?:min\\(var\\(--ts,1\\), ?[\\d.]+\\)|var\\(--ts,1\\))$`).test(fit[1]));
    // The screen's title: as large as its letters leave room for, between two tokens.
    if (v === 'calc(clamp(var(--fs-head), 100cqi / (var(--n,8) * .61), var(--fs-big) * min(var(--ts,1),1.3)) / var(--ts,1))') return true;
    // The calories left where there is no cqi yet: the room beside the ring, worked out from the page.
    if (v === 'calc(min(var(--fs-hero), (100vw - 84px - 108px * min(var(--ts,1), 1.15)) / var(--w,2.74)) / var(--ts,1))') return true;
    // The calories in the glass of the meal check, beside what is left of the day.
    if (v === 'calc(min(var(--fs-hero), (100vw - 104px - 88px * min(var(--ts,1),1.5)) / var(--w,1.9)) / var(--ts,1))') return true;
    // The three numbers of a workout, there too: a third of the card less its padding and gaps.
    if (v === 'calc(min(var(--fs-big) * min(var(--ts,1), 1.15), (100vw - 68px) / var(--n,3) / var(--w,3.37)) / var(--ts,1))') return true;
    if (v === '16px') return css.includes('\nhtml{font-size:16px;'); // the root's, which only tells how much the phone enlarges text
    if (TOKENS.some((t) => v === `var(--fs-${t})`)) return true;
    return TOKENS.some((t) => v === `calc(var(--fs-${t}) / var(--ts,1))` || new RegExp(`^calc\\(var\\(--fs-${t}\\) \\* min\\(var\\(--ts,1\\), ?[\\d.]+\\) / var\\(--ts,1\\)\\)$`).test(v));
  };
  // input is 16px: an iPhone browser zooms the whole page into any box set smaller.
  it('defines exactly the nine size tokens on :root', () => {
    const root = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
    const names = [...root.matchAll(/--fs-([a-z]+):clamp\([\d.]+px,/g)].map((m) => m[1]);
    expect(names).toEqual(TOKENS);
    expect([...css.matchAll(/--fs-[a-z0-9-]+:/g)].length).toBe(9);
    expect(root).toContain('--fs-input:clamp(16px,'); // never smaller, or an iPhone zooms into the box
  });
  it('uses only the tokens for font-size', () => {
    expect(sizes.filter((v) => !allowed(v))).toEqual([]);
  });
  it('keeps to five line heights, and to a tracking that goes with the size', () => {
    const lh = new Set([...css.matchAll(/line-height:\s*([^;}]+)/g)].map((m) => m[1].trim()));
    expect([...lh].sort()).toEqual(['1', '1.1', '1.25', '1.4', '1.5']);
    const ls = new Set([...css.matchAll(/letter-spacing:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((x) => x !== 'inherit'));
    expect([...ls].sort()).toEqual(['-.01em', '-.02em', '-.03em', '-.04em', '0']);
    // headings balance their lines; paragraphs and small print never end on one lone word
    expect(css).toMatch(/h1,h2,h3,\.ct,\.exname\{[^}]*text-wrap:balance/);
    // Only the style: text-wrap:pretty also says "may wrap", which cancels the nowrap of a number around its unit. On the
    // food log at 360 px "kcal" fell to a line of its own under "1,283".
    // A food's name counts too: "Greek yogurt and cooked bean / sprouts" on Today's dinner card.
    expect(css).toContain('p,li,.note,.hint,small,b{text-wrap-style:pretty}');
    expect(css).not.toContain('text-wrap:pretty');
  });
});

describe('tab bar and header show where you are', () => {
  it('draws a pill behind the active tab that slides in 200 ms and follows the theme through tokens', () => {
    const ind = rule('.tabs .ind');
    expect(ind).not.toContain('display:none');
    expect(ind).toMatch(/width:56px/);
    expect(ind).toMatch(/height:30px/);
    expect(ind).toContain('var(--acc)');
    expect(ind).toContain('var(--tx,0)');
    expect(ind).toMatch(/transition:[^;]*200ms/);
    expect(ind).toContain('pointer-events:none');
    expect(rule('.tabs.noind .ind')).toContain('opacity:0');
  });
  it('has no slide under reduced motion', () => {
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important\}/);
  });
  it('fades a hairline under the header once the page has scrolled past 4 px', async () => {
    const { headScrolled, SCROLLED_PX } = await import('../src/app');
    expect(SCROLLED_PX).toBe(4);
    expect(headScrolled(4)).toBe(false);
    expect(headScrolled(5)).toBe(true);
    expect(rule('.top::after')).toContain('var(--line)');
    expect(rule('.top::after')).toMatch(/transition:opacity 160ms/);
    expect(rule('.top.scrolled::after')).toContain('opacity:1');
  });
});

// A card says what it is in its own title. A heading stands on the page only over several cards: over one it said the
// same twice ("This week" over "Weekly check-in", "Weight" over "Weigh-ins") and added a line to every group.
describe('cards around what was done', () => {
  // Found on 22 December 2026 in the pictures of a finished workout.
  it('the ring of a chosen card is drawn outside it, where the light edge of the glass does not paint over it', () => {
    expect(rule('.planopt.on')).toContain('box-shadow:0 0 0 1.5px var(--ink)');
    expect(rule('.planopt.on')).not.toContain('border');
  });
  it('the exercise to do now stands higher than the others, without a frame', () => {
    expect(rule('.ex.cur')).toContain('background:var(--up)');
    expect(rule('.ex.cur')).not.toMatch(/border|0 0 0 [\d.]+px/);
    expect(css).toContain('--up:light-dark(#FFFFFF,#232527)');
    expect(css.match(/--up:#FFFFFF/g)).toHaveLength(1);
    expect(css.match(/--up:#232527/g)).toHaveLength(2);
  });
  it('lets a set that is done step back, and the next one stand out', () => {
    expect(rule('.set.done input')).toContain('color:var(--mute)');
    expect(rule('.set.next>.chk')).toMatch(/border-color:var\(--ink\)/);
  });
  it('draws the tick with one stroke when a set is ticked, in time', () => {
    expect(css).toMatch(/\.chk\.just svg path\{stroke-dasharray:20;animation:tickDraw 220ms/);
    expect(css).toMatch(/@keyframes tickDraw\{from\{stroke-dashoffset:20\}\}/);
  });
  it('a card that is to look different says so in a rule that wins: "Leave without saving?" had lost its red edge', () => {
    // The rule every box shares stands late in the stylesheet, so one that names only the card's own class comes to nothing.
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, ''),
      shared = bare.lastIndexOf('.card,.ex,.res,.rlist,.ailist,.aklist,.skel{position:relative;background:var(--gl-card);border:'),
      files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`src/${f}`, 'utf8')),
      own = new Set(files.flatMap((s) => [...s.matchAll(/class="card([^"]*)"/g)].flatMap((m) => m[1].match(/[a-z]\w+/g) ?? [])));
    expect(shared).toBeGreaterThan(0);
    expect(own).toContain('ediscard');
    const lost = [...bare.slice(0, shared).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => sel.split(',').filter((s) => own.has(s.trim().slice(1)) && s.trim()[0] === '.' && /(^|;)(border|box-shadow)(-color)?:/.test(body)));
    expect(lost).toEqual([]);
    expect(rule('.card.ediscard')).toContain('border-color:var(--over)');
  });
  it('writes the choices under a done set in ink: grey, as the question over them, they looked switched off', () => {
    expect(rule('.rirq .chip')).toContain('color:var(--ink)');
  });
  it('two cards never touch, and a list inside a card has lines, not boxes in a box', () => {
    expect(rule('.dstats+.card')).toContain('margin-top:12px');
    expect(rule('.prs li')).toContain('border-top:1px solid var(--line)');
    expect(rule('.prs li')).not.toContain('background');
    expect(rule('.prs h3 svg')).toContain('stroke:currentColor');
  });
});

describe('headings', () => {
  const over = (html: string) => [...html.matchAll(/<div class="sec"><h2>([^<]*)<\/h2><\/div>/g)].map((m) => m[1]);
  const inCards = (html: string) => [...html.matchAll(/<h2(?: class="full")?>([^<]*)<\/h2>/g)].map((m) => m[1]).filter((t) => !over(html).includes(t));
  async function render() {
    const { setState } = await import('../src/app');
    const { defaultState } = await import('../src/state');
    const s = defaultState();
    s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
    setState(s);
    vi.stubGlobal('document', { addEventListener: () => {} });
    try {
      const { vTrain } = await import('../src/views/train');
      const { vProgress } = await import('../src/views/progress');
      const { vMeals } = await import('../src/views/meals');
      return { train: vTrain(), progress: vProgress(), meals: vMeals() };
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it('stand over several cards only, and every other title is inside its card', async () => {
    const { train, progress, meals } = await render();
    expect(over(train)).toEqual(['Coming up']);
    expect(over(progress)).toEqual([]);
    expect(over(meals)).toEqual(['Meal plan']);
    expect(inCards(train)).toEqual(['Next: Upper body A', 'Other activity']);
    expect(inCards(progress)).toEqual(['Trends', 'Weigh-ins', 'Strength', 'Workouts']);
  });
  it('all have one look, in three sizes: the screen, a sheet or a group of cards, a card', () => {
    const base = rule('h1,h2,h3,.ct,.exname');
    for (const d of ['font-family:var(--ui)', 'font-weight:var(--wb)', 'font-size:19px']) expect(base).toContain(d);
    expect(rule('.sec h2')).toContain('font-size:23.5px');
    expect(rule('.sheet-h h2')).toContain('font-size:23.5px');
    // the name of a meal, where it is the title of its sheet, looks like one
    expect(rule('.akhead')).toMatch(/font-size:calc\(23\.5px \* min\(var\(--ts,1\),1\.4\) \/ var\(--ts,1\)\)/);
    expect(rule('.akhead')).toContain('font-weight:var(--wb)');
    // No heading goes its own way in a rule of its own, and none is set in a template.
    const sizes = [...css.matchAll(/([^{}\n]*\bh[1-3](?:\.[a-z.]+)?)\{([^}]*)\}/g)].filter(([, , d]) => /font-size|font-weight|font-family/.test(d)).map(([, s]) => s.trim());
    expect(sizes.sort()).toEqual(['.card.nextup h2', '.famt>label,.famt>h3' /* "How much" and "Nutrition" over the boxes of a food are of one kind */, '.sec h2', '.sheet-h h2', '.sheet-h h2.long', '.ttl h1', '.ttl h1', 'h2.wzt.big']);
    for (const f of readdirSync('src/views')) expect(readFileSync(`src/views/${f}`, 'utf8'), f).not.toMatch(/<h[1-6][^>]*style="[^"]*font/);
  });
  it('drops a card title that only repeats its label, and the reading cards nobody opens', async () => {
    const { train, progress, meals } = await render();
    expect(progress).not.toContain('Recent workouts');
    expect(train).not.toContain('Your programme');
    expect(train).not.toContain('class="upill"');
    // The gym tips (a bike warm-up, 2.5 kg jumps, an incline walk) were wrong for home plans, and the workout screen
    // already gives warm-ups and what to do next time. The safety line stays, as the screen's last line.
    expect(train).not.toContain('How a workout runs');
    expect(train).toContain('<p class="note endnote">New to this');
    expect(meals).not.toContain('About these numbers');
    expect(meals).toContain('<p class="note endnote">General meal ideas, not medical advice.');
  });
});

describe('one scale of corners and one feel of a press', () => {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // 36 different corners had crept in, from 2 to 34 px, so boxes side by side never matched.
  it('takes every corner from the scale', () => {
    const token = String.raw`(?:0|var\(--(?:r|rm|ri|rs|rp)\)|calc\(var\(--rm\) - 3px\))`;
    const ok = new RegExp(`^(?:${token}(?: ${token}){0,3}|50%|99px|inherit)$`);
    const all = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => [...m[2].matchAll(/border-radius:([^;}]+)/g)].map((v) => ({ sel: m[1].trim(), v: v[1] })));
    expect(all.length).toBeGreaterThan(80);
    // The square of the vegetarian mark is the one drawing with a corner of its own.
    expect(all.filter((x) => !ok.test(x.v))).toEqual([{ sel: '.bstop', v: '2px' }, { sel: '.bend', v: '0 3px 3px 0' }, { sel: '.pl', v: '3px' }, { sel: '.diet', v: '2px' }, { sel: '.rim', v: 'var(--screen-r,44px)' }]) /* the bar with its plates and the veg mark are drawings, and the light runs round the corners of the phone itself */;
  });
  it('is bigger for a bigger thing', () => {
    const px = (t: string) => Number(css.match(new RegExp(`--${t}:(\\d+)px`))![1]);
    expect([px('r'), px('rm'), px('ri'), px('rs')]).toEqual([28, 18, 14, 8]);
    // Smoother corners only where the browser draws them, and then on the rim of light too, or it leaves the edge.
    expect(css).toMatch(/@supports \(corner-shape:superellipse\(1\.4\)\)\{\n:root\{--r:32px\}/);
    expect(css).toMatch(/\.card::after,[^{}]*\.sheet-p::before\{corner-shape:inherit\}/);
  });
  it('presses buttons, small round ones and cards by one depth each', () => {
    const pressed = [...bare.matchAll(/([^{}]*:active[^{}]*)\{([^{}]*)\}/g)].filter((m) => /scale\(/.test(m[2]));
    expect(pressed.length).toBeGreaterThan(10);
    for (const m of pressed) expect(m[2], m[1].trim()).toMatch(/scale\(var\(--press(?:-s|-l)?\)\)/);
    // Down fast, back a little slower.
    expect(bare).toContain('button:active,a:active,label:active{transition-duration:90ms}');
  });
  it("does not draw a chip's rim in the corners of a switch", () => {
    const cells = bare.slice(bare.indexOf('.chip,.ghost,.nmadd{'));
    expect(cells).toMatch(/\.chips\.fsort>\.chip\{background:none;box-shadow:none\}/);
  });
  it('begins the page in the colour of the strip behind an iPhone’s clock, and keeps photos in proportion', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, ''),
      strip = readFileSync('index.html', 'utf8').match(/theme-color" content="(#\w+)"[^>]*light|light[^>]*theme-color[^>]*content="(#\w+)"/);
    // The page's own colour is what the phone paints there; the wash comes up from it, except under the clock of the Android app.
    expect(bare).toContain('--bg:light-dark(#E8E6DE,#0E0F0C)');
    expect(strip?.[1] ?? strip?.[2]).toBe('#E8E6DE');
    expect(bare).toMatch(/--fade:max\(0px,96px - 9\*var\(--safe-t\)\)/);
    expect(bare).toMatch(/body::before\{[^}]*background:linear-gradient\(var\(--bg\),var\(--bg0\) var\(--fade\)\),var\(--grain\)/);
    expect(bare).toMatch(/\.top\.scrolled\{background:linear-gradient\(var\(--bg\),/);
    expect(bare).toMatch(/\.player i\{[^}]*background-size:200% auto/);
  });
  it('sets a folded dish of one line as close under its meal as one of two, and still gives it 48 px to tap', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, ''),
      row = bare.match(/\.mfrow\{([^}]*)\}/)![1],
      tap = bare.match(/\.mfrow::after\{[^}]*top:-(\d+)px;bottom:-(\d+)px\}/)!;
    expect(row).toContain('position:relative');
    expect(+row.match(/min-height:(\d+)px/)![1]).toBeLessThanOrEqual(27); // one line of 13 px at 1.4, and its 4 px above and below
    expect(26 + +tap[1] + +tap[2]).toBeGreaterThanOrEqual(48);
  });
});
