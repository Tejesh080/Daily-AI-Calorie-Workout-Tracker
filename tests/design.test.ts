import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { progressAll } from './progressall';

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
    // A rule for wide screens once pulled the bar left by half its width: with the phone held sideways "Today" was off the
    // screen, so there was no way back to it.
    const all = blocks('.tabs');
    expect(all.length).toBeGreaterThan(0);
    for (const b of all) expect(b).not.toMatch(/transform:|translate:|left:50%/);
    expect(all.join(';')).toMatch(/max-width:520px;[^}]*margin-inline:auto/);
  });
  it("cuts a sheet's content off along its rounded corners, not square", () => {
    const wide = css.match(/@media\(min-width:700px\)\{(\.sheet-bg\{.*)\}\n/)![1];
    expect(wide).toContain('.sheet-p{border-radius:var(--rp)');
    expect(wide).toMatch(/\.sheet-b\{border-radius:0 0 var\(--rp\) var\(--rp\)\}/);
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
    expect(rule('.tabs a')).toMatch(/font-size:calc\(min\(\d+(\.\d+)?px \* min\(var\(--ts,1\), ?1\.1\), 3\.7vw\) \/ var\(--ts,1\)\)/);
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
  it('puts the word of the calories beside the number, and under it at large text, where it would leave the number no room', () => {
    expect(css).toContain('\n.htop{--side:calc(var(--fs-num) * 4.55)}');
    expect(css).toMatch(/\n\.htop \.hnum>small\{[^}]*font-size:var\(--fs-num\)/);
    expect(css).toContain('.bigtext .htop{--side:0px}');
    expect(rule('.bigtext .htop .hnum')).toContain('flex-direction:column');
  });
  it('keeps protein, carbs and fat on one row', () => {
    expect(rule('.nmac')).toContain('{display:flex');
    expect(rule('.mtr')).toMatch(/flex:1 1 0;min-width:0/);
    // the unit stays with its number
    expect(readFileSync('src/views/todaybits.ts', 'utf8')).toContain('</b> <span>of ${fmt(max)}&nbsp;g</span>');
  });
  it('keeps each date inside its ring in the week strip, and the screen title on one line', () => {
    expect(rule('.wk .r')).toMatch(/font-size:calc\(13\.5px \* min\(var\(--ts,1\), ?1\.15\) \/ var\(--ts,1\)\)/);
    // and never wider than the room beside the pill: "Groceries" was "Grocerie / s" at 320 px. renderHead() counts the
    // letters into --n. Measured, "Home A" takes .66 of its size a letter and "Today" .60, the most of all titles: set by less, it was "Toda / y" at large text.
    expect(rule('.ttl h1')).toMatch(/font-size:calc\(min\(30px \* min\(var\(--ts,1\),1\.3\), 9vw\) \/ var\(--ts,1\)\)/);
    expect(css).toContain('@supports (width:1cqi){.ttl h1{font-size:calc(clamp(var(--fs-head), 100cqi / (var(--n,8) * .66), var(--fs-big) * min(var(--ts,1),1.3)) / var(--ts,1))}}');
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
    for (const f of ['when', 'mealmove']) expect(src(f), f).toMatch(/class="chips wrapc[^"]*" role="group" aria-label="Meal"/);
    for (const f of ['food', 'ai', 'edit', 'dish', 'when', 'mealmove']) expect(src(f), f).not.toMatch(/class="chips( full)?" role="group" aria-label="Meal"/);
    // Where food is logged they are the head of the sheet, or stand in two rows on top of it at large text.
    expect(src('food')).toContain('class="seg fmeals${cls}" role="group" aria-label="Meal"');
    expect(css).toMatch(/\.bigtext \.fmeals\.in\{flex-wrap:wrap\}\n\.bigtext \.sheet-b \.fmeals button\{flex:1 1 40%;/);
    // "90 days" was cut to "90 da" on Progress; now both charts have the one row of choices, which wraps
    expect(src('progress')).toContain("rangeSeg('trange', range, far)");
    expect(src('nutrition')).toContain("rangeSeg('nrange', nRange)");
    expect(css).toMatch(/\n\.seg\{display:flex;flex-wrap:wrap;/);
  });
  it('wraps every fixed chip row that used to scroll choices out of sight (audit WRAP)', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    // The meal of an opened dish is the switch of the four meals, which goes two by two at large text (31 December 2026).
    expect(src('menudish')).toContain("mealTabs('dslot', D.slot, ' in')");
    expect(css).toContain('.bigtext .fmeals.in{flex-wrap:wrap}');
    expect(css).toMatch(/\.bigtext \.xtop \.fmeals button\{flex:1 1 40%/);
    expect(src('train')).toContain('class="chips wrapc" role="group" aria-labelledby="actq"');
    expect(src('food')).toMatch(/class="chips wrapc[^"]*" role="group"[^>]* aria-label="Portions"/);
    expect(src('edit')).toContain('class="chips wrapc" role="group" aria-label="Portions"');
    // no other row of plain scrolling chips, except the long example sentences in the AI sheet
    for (const f of ['meals', 'menudish', 'saved', 'explore', 'train', 'food', 'edit', 'mealmove', 'progress', 'settings']) {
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
    for (const s of ['.chips.fday>.chip,.chips.wrapc[aria-label="Meal"]>.chip,.chips.wrapc[aria-label="Day"]>.chip,.chips.fsort>.chip', '.fway', '.seg button']) expect(rule(s), s).toContain('overflow-wrap:normal');
    expect(rule('.bigtext .fways,.bigtext .fextra,.bigtext .fextra.two')).toContain('grid-template-columns:minmax(0,1fr)');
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
  // The button is 48 px wide and 12 px from the edge: a tap on it was a tap on Undo at 320 px, and the food just logged was gone (31 December 2026).
  it('stand beside the round button that closes the sheet, not over it', () => {
    expect(+css.match(/max-width:699px\)\{body\.locked \.toast\{right:calc\((\d+)px \+ var\(--safe-r\)\)/)![1]).toBeGreaterThanOrEqual(12 + 48 + 8);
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
});

describe('the materials of Molten Sun (31 December 2026)', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  const tokens = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
  // One family, bundled so the app looks the same offline (tests/type.test.ts says which and how it is set). The small
  // labels were set in a code font, in capitals and numbered ("01 / CALORIES"): the look of a generated page, and hard to read.
  it('brings its own type, so the app looks the same offline and needs no font service', () => {
    expect(css).not.toMatch(/"Inter"|JetBrains|monospace|--mono/);
    expect(css).toMatch(/body\{[^}]*font:var\(--wt\) var\(--fs-body\)\/1\.4 var\(--ui\)/);
    expect(main).not.toMatch(/host-grotesk/);
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/fonts\.googleapis/);
  });
  it('writes every label as people write: no capitals, no spaced-out letters, no numbers in front', () => {
    expect(css).not.toMatch(/text-transform:uppercase/);
    expect(css).not.toMatch(/decimal-leading-zero/);
    expect(css).not.toMatch(/letter-spacing:\.\d/);
  });
  // The owner, of the prototype this comes from: "that glass getting placed on the answers they've selected is super cool and
  // nice", and of a background that answered the finger: "too distracting".
  it('lays glass on what is chosen and nowhere else, and blurs nothing', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(bare).not.toContain('backdrop-filter');
    const glassy = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /background:var\(--gl\)/.test(m[2])).flatMap((m) => m[1].split(',').map((x) => x.trim()));
    expect(glassy.filter((x) => !/aria-pressed=true|\.on$|\.wason$|\.cur$|^\.mealp button\[aria-expanded=true\]/.test(x)).sort()).toEqual(['.askg', '.fcell::before', '.sgl', '.tabs .ind']); // .askg: the number the wheel of the welcome turns
    // on a tile of the log sheet it lies unseen until the food is on the thali
    expect(rule('.fcell::before')).toContain('opacity:0');
    expect(bare).toContain('.fcell.has::before{opacity:1}');
    // it needs its clear edge, 3 or 4 px wide, wherever it lies, and the light that goes with it
    for (const m of bare.matchAll(/([^{}]+)\{([^{}]*background:var\(--gl\)[^{}]*)\}/g)) expect(m[2], m[1].trim()).toContain('box-shadow:var(--gl-sh)');
  });
  it('draws glass with nothing an old phone lacks: two pictures of light and a shadow, no filter over what lies behind', () => {
    expect(css).toMatch(/--gl:linear-gradient\(var\(--pane\),var\(--pane\)\) padding-box,linear-gradient\([^;]*\) border-box;/);
    expect(css).toMatch(/--gl-sh:inset 0 1px 0 rgba\(255,255,255,\.5\),/);
    expect(readFileSync('index.html', 'utf8')).not.toContain('lenses');
    expect(readFileSync('src/glass.ts', 'utf8')).not.toMatch(/feDisplacementMap|<filter/);
  });
  it('leaves nothing see-through for someone who asked their phone for less of that', () => {
    const at = css.indexOf('@media (prefers-reduced-transparency:reduce)'),
      block = css.slice(at, css.indexOf('\n', at));
    expect(at).toBeGreaterThan(0);
    // a plate is then the dark colour of its room, and glass a lighter piece of that
    expect(block).toContain('--plate:var(--deep);--card:var(--deep);');
    expect(block).toMatch(/--gl:linear-gradient\([^;]*linear-gradient\(var\(--deep\),var\(--deep\)\) border-box/);
  });
  // "Titanium is good too it will be good for selecting too but too much of it hurts eyes we have to use it sparingly" (the owner).
  it('has titanium on small things only, and no grain, sweep of light or glow anywhere', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const metal = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /background:var\(--metal\)/.test(m[2])).map((m) => m[1].trim());
    expect(metal).toEqual(['.ti', '.tabs .add']);
    expect(bare).not.toMatch(/feTurbulence|background-blend-mode|mix-blend-mode/);
    // the main button, a question and the day that is chosen are plain
    for (const flat of ['.btn', '.qask', '.wk button.now']) expect([...bare.matchAll(/([^{}]+)\{([^{}]*linear-gradient[^{}]*)\}/g)].filter((m) => m[1].split(',').some((x) => x.trim() === flat)).map((m) => m[1].trim()), flat).toEqual([]);
  });
  it('floats the tab bar off the screen edges in the darkest colour of the room, with the page padded for it', () => {
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const tabs = [...bare.matchAll(/\n\.tabs\{([^}]*)\}/g)].pop()![1];
    expect(tabs).toContain('left:calc(12px + var(--safe-l));right:calc(12px + var(--safe-r));bottom:calc(10px + var(--dock))');
    expect(tabs).toContain('border-radius:99px');
    expect(tabs).toContain('background:var(--deep)'); // solid: words that ran under a clear bar could not be read (Apple's own guidance)
    expect(bare).toMatch(/body\{[^}]*padding-bottom:calc\(var\(--tab-h\) \+ 40px \+ var\(--safe-b\)\)/);
  });
  it('colours data, not chrome: one colour for each thing that is counted, the same in every room', () => {
    for (const k of ['pro', 'carb', 'fat', 'fib', 'water', 'eaten', 'amber', 'okc', 'over']) expect(tokens, k).toMatch(new RegExp(`--${k}:#[0-9A-F]{6};`));
    expect(css).not.toMatch(/light-dark\(|color-mix\(|data-theme/); // one look, whatever the phone says about light and dark
  });
  it('docks the + in the exact middle of the tab bar, between Meals and Train, seated in the bar', async () => {
    const html = readFileSync('index.html', 'utf8');
    const nav = html.match(/<nav class="tabs[\s\S]*?<\/nav>/)![0];
    const order = [...nav.matchAll(/<(?:a href="#(\w+)"|button class="(add) ti")/g)].map((m) => m[1] ?? m[2]);
    // Two tabs either side of the +: the shopping list lives in Meals (15 December 2026).
    expect(order).toEqual(['today', 'meals', 'add', 'train', 'progress']);
    expect(html).not.toMatch(/class="fab"/);
    expect(css).not.toMatch(/\.fab\b/);
    // Six equal slots put the + 32 px left of the middle (15 December 2026): now two equal tabs either side of a fixed
    // slot for the +, in the exact middle.
    expect(rule('.tabs')).toContain('grid-template-columns:minmax(0,1fr) minmax(0,1fr) var(--slot) minmax(0,1fr) minmax(0,1fr)');
    expect(rule('.tabs .add')).toMatch(/width:64px;height:64px/);
    // seated in the bar, not raised over it
    expect(rule('.tabs .add')).not.toMatch(/top:|margin|translate/);
    expect(rule('.tabs .ind')).toContain('var(--pad) + (100% - 2 * var(--pad) - var(--slot)) / 2 * var(--tx,0) + var(--tg,0px)');
    const { TAB_INDEX, TAB_X } = await import('../src/app');
    // a list of dishes lights the Meals tab, which it belongs to
    expect(TAB_INDEX).toEqual({ today: 0, meals: 1, train: 3, progress: 4, dishes: 1 });
    // the middle of each tab, in halves of the bar: a quarter and three quarters of each half
    expect(TAB_X).toEqual({ today: 1 / 4, meals: 3 / 4, train: 1 + 1 / 4, progress: 1 + 3 / 4, dishes: 3 / 4 });
  });
  it('keeps the + in the bar on every screen: taken out, it leaves a hole in the middle', () => {
    // It was hidden in Settings and during a workout from the days when it floated over the ticks of the sets.
    expect(css).not.toMatch(/\.tabs \.add[^{]*\{[^}]*(visibility:hidden|display:none|opacity:0)/);
  });
});

describe('Today in the warm paper layout', () => {
  const src = readFileSync('src/views/today.ts', 'utf8');
  // The plate drawings keep their food colours; everything else on Today takes the theme's tokens.
  const rest = src.replace(/const PLATES[\s\S]*?\n};/, '');
  it('uses no colour of its own outside the plate drawings', () => {
    expect(rest).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
    expect(rest).not.toMatch(/light-dark\(/);
  });
});

describe("Today's meals card (audit, December 2026)", () => {
  const src = readFileSync('src/views/today.ts', 'utf8');
  const px = (r: string, prop: string) => +(r.match(new RegExp(`(?:^|[{;])${prop}:(\\d+)px`))?.[1] ?? 0);
  it('gives every logged food a whole 44 px row to tap, so the one-tap change never hits the food next to it', () => {
    expect(px(rule('.mfood'), 'min-height')).toBeGreaterThanOrEqual(44);
  });
  it('shows the amount logged on every food, without opening it, and a little less and more of it beside it', () => {
    expect(src).toContain('<span>${amountShort({ portions: portionsOf(e.fid) }, e.g)}<span class="sr">, </span></span>');
    expect(src).toContain('data-act="eless" data-k="${id}" aria-label="Less ${name}"');
    expect(src).toContain('data-act="emore" data-k="${id}" aria-label="More ${name}"');
  });
  it('keeps a tick off the protein line, so it never reads as a target met', () => {
    expect(src).not.toMatch(/class="mpro[^"]*">\$\{checkSvg\}/);
    // The tick is kept only for "Logged" on the Meals tab, where it does mean done.
    expect(src.match(/\$\{checkSvg\}/g) ?? []).toEqual([]);
    for (const f of ['saved', 'menudish']) for (const m of readFileSync(`src/views/${f}.ts`, 'utf8').matchAll(/\$\{checkSvg\}(\w*)/g)) expect(m[1], f).toBe('Logged');
  });
});

describe('one solid button per screen (C2, D8)', () => {
  const chosen = rule('.chip[aria-pressed=true],.chip.on');
  it('shows a chosen chip as a piece of glass with a tick, white words on it, not a solid pill', () => {
    expect(chosen).toContain('background:var(--gl)');
    expect(chosen).toContain('box-shadow:var(--gl-sh)');
    expect(chosen).toContain('color:var(--ink)');
    expect(chosen).toContain('font-weight:var(--wb)');
    expect(rule('.chip[aria-pressed=true]::before,.chip.on::before')).toContain('rotate(45deg)');
    // the glass has a wider edge than the line it takes the place of: the padding gives it back, or the words would move
    const [line, glass] = [rule('.chip').match(/padding:0 ([\d.]+)px[^}]*border:([\d.]+)px/) ?? rule('.chip').match(/padding:0 ([\d.]+)px/)!, chosen.match(/border:([\d.]+)px[^}]*padding:0 ([\d.]+)px/)!];
    expect(Number(glass[1]) + Number(glass[2])).toBe(Number(line[1]) + 1.5);
  });
  it('puts a tick before the label of a chosen chip, so the state does not rely on colour', () => {
    const tick = rule('.chip[aria-pressed=true]::before,.chip.on::before');
    expect(tick).toContain('content:""');
    expect(tick).toContain('currentColor');
    expect(tick).not.toMatch(/#[0-9a-f]{3,6}/i);
  });
  it('marks the chosen part of a switch with the same glass, as the day and the meal that are open on Today', () => {
    const glass = css.match(/\n([^\n{]*)\{background:var\(--gl\);box-shadow:var\(--gl-sh\)\}/)![1].split(',');
    for (const g of ['.seg button[aria-pressed=true]', '.wk button[aria-pressed=true]', '.mealp button[aria-expanded=true]']) expect(glass, g).toContain(`${g}:not(.wasoff)`);
    for (const g of ['.seg', '.wk', '.mealp']) expect(glass, g).toContain(`${g} button.wason`); // for the moment before it glides
  });
  it('has each Settings save button as the cream main button, and the long profile keeps it in reach', () => {
    const settings = readFileSync('src/views/settings.ts', 'utf8');
    expect(settings).toContain('class="btn wide savebtn">Save profile');
    for (const t of ['Save targets', 'Save goals']) expect(settings).toContain(`class="btn wide savebtn full">${t}`);
    expect(css).toContain('.setform>.savebtn{position:-webkit-sticky;position:sticky;bottom:calc(var(--tab-h)');
    expect(css).toContain('body.kbd .setform>.savebtn{position:relative;bottom:0}');
  });
});

describe('the other screens', () => {
  // Each starts at a newline, so `.x` never matches a longer selector that ends in it.
  const at = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  it('makes every box of the one card material: lists, exercises, meal ideas and the foods the AI found', () => {
    const all = ['.card', '.ex', '.res', '.rlist', '.ailist', '.aklist'];
    expect(css).toContain(`${all.join(',')}{position:relative;background:var(--card);border-radius:var(--r)}`);
    for (const sel of all.slice(1)) expect(at(sel), sel).not.toMatch(/background|border(?!-radius)|box-shadow/);
    // what can be tapped has a line round it, what only holds something has none
    expect(css).toContain('button.card,a.card{box-shadow:inset 0 0 0 1.5px var(--line)}');
    expect(at('.ghost'), '.ghost').toContain('border:1.5px solid var(--line)');
  });
  it('colours data the same everywhere: calories amber, steps and progress sage, other nutrients grey', () => {
    // The same liquid as in the meters, in the pills and in the lines (Molten Sun, 31 December 2026).
    const progress = readFileSync('src/views/progress.ts', 'utf8');
    expect(progress).toContain("{ w: 'pro', k: 'eat', p: 'pro', s: 'pro', h: 'wat' }");
    const tube = (k: string) => css.match(new RegExp(`\\n\\.pls \\.${k}\\{([^}]*)\\}`))![1];
    expect(['eat', 'pro', 'wat', 'over'].map((k) => tube(k).match(/--lm:(#\w+)/)![1])).toEqual(['#FF6A28', '#CDEF3A', '#4FD3E6', '#FF4766']);
    for (const [f, k] of [['water', 'wat'], ['steps', 'pro']]) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toContain(`kind: '${k}', target: goal`);
    // The nutrients line and what to keep low: orange at or near a limit, red past it, grey otherwise. A jar is lime once it is full.
    expect(at('.ndot')).toContain('background:var(--eaten)');
    expect(at('.nfoot.over .ndot')).toBe('background:var(--over)');
    const micro = readFileSync('src/views/micro.ts', 'utf8');
    expect(micro).toContain("m.kind === 'min' ? 'pro' : m.state === 'near' ? 'eat' : 'neu'");
    expect(micro).toContain("{ over: m.state === 'over' }");
    // "lime all over the Micronutrients sheet hurts my eyes": no tile is a lime block, reached or not. Its tube says it, and a tick.
    expect(css).not.toMatch(/\.mt(\.ok)?( i)?\{[^}]*background:var\(--(v-|pro|jar|okc)/);
    expect(readFileSync('src/views/progress.ts', 'utf8')).not.toMatch(/class="lift"[^\n]*color:var\(--ink\)/);
  });
  it('writes no unit under a meal on Today, where four numbers of one kind stand beside each other, and says it to a screen reader', () => {
    expect(readFileSync('src/views/today.ts', 'utf8')).toContain('<b class="num">${fmt(val(totals(es), \'kcal\'))}<span class="sr"> calories</span></b>');
    expect(at('.mealp b')).toMatch(/font-family:var\(--disp\)/);
  });
  it('gives the unit beside a big number a class of its own, so it is set small and grey (tests/type.test.ts)', () => {
    for (const f of ['today', 'foodlog', 'progress', 'water']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).not.toMatch(/<b class="(?:tbig )?num">(?:(?!<\/b>)[^\n])*<span>/);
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
  it('shows the picture of a dish wherever it stands: found, opened and saved', () => {
    for (const f of ['explore', 'menudish', 'saved']) expect(readFileSync(`src/views/${f}.ts`, 'utf8'), f).toMatch(/(?:\$\{(?:d \? )?|cover: )(?:picOf|faceOf)\(d/);
    // A meal of the day is what was eaten, on its plate; one of which there is no picture has the drawing of its hour.
    expect(readFileSync('src/views/today.ts', 'utf8')).toContain('${mealFaces(es) || mealMark(slot)}');
  });
  it('keeps shadows to what floats, to glass and metal, and to the lines round what can be tapped', () => {
    const SWITCH = ['fday', 'wrapc[aria-label="Meal"]', 'wrapc[aria-label="Day"]', 'fsort'].map((g) => `.chips.${g}`);
    const FLOATS = ['.tabs', '.tabs .add', '.rest', '.toast', '.sheet-p', '.aishot .ghost.aire', '.fxfood', '.btn', '.switch i::after', '.ti'],
      GLASS = ['.sgl', '.askg', '.askc button[aria-pressed=true]', '.coachs [aria-pressed=true]::after', '.mtag[aria-pressed=true]', '.fcell::before', '.tabs .ind', '.chip[aria-pressed=true],.chip.on', SWITCH.map((g) => `${g}>.chip[aria-pressed=true]`).join(','), ['.seg button[aria-pressed=true]', '.wk button[aria-pressed=true]', '.mealp button[aria-expanded=true]', '.xpick button[aria-pressed=true]', '.askt button[aria-pressed=true]', '.askr button[aria-pressed=true]', '.tnl button[aria-pressed=true]'].map((x) => `${x}:not(.wasoff),${x.replace(/\[.*/, '')}.wason`).join(',')],
        // A meter is a glass tube with a liquid in it (31 December 2026): the shadow of the tube, the light the liquid throws, the line of the target.
        TUBE = ['.tube', '.tube>i', '.tube>u', '.pls i', '.pls.slim i,.pls.thin i', '.tbead', '.tbead.cap'],
      // .xpick and .xall: the plates of the tiles under the large dish (31 December 2026).
      // The rows of the next workout, the exercises of an open one, and the wheel in its frame (Train, 31 December 2026).
      // The answers of the welcome: the line round a plate, and the ring that fills in the chosen one.
      LINES = ['.askt button::before,.askr button::before', '.askc button::before', '.askr button::after', '.askr button[aria-pressed=true]::after', '.tnl button::before,.tls .tladd::before', '.wheel', '.sbox input:focus', '.xpick button::before,.xall::before', 'button.card,a.card', SWITCH.join(','), '.seg', '.seg.open button', '.switch i', '.card.ediscard', '.fcell', '.planopt.on', 'input:focus,select:focus,textarea:focus', 'input[aria-invalid=true],textarea[aria-invalid=true]', 'input[aria-invalid=true]:focus,textarea[aria-invalid=true]:focus'];
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const shadowed = [...bare.matchAll(/(?:^|\})\s*([^{}@]+)\{[^}]*box-shadow:(?!none)[^;}]+/g)].map((m) => m[1].trim());
    expect(shadowed.filter((s) => ![...FLOATS, ...GLASS, ...TUBE, ...LINES].includes(s))).toEqual([]);
  });
  it('puts today on a hairline card in the training week, as Today does', () => {
    expect(at('.tw>div.now')).toMatch(/background:var\(--card\)/);
    expect(at('.tw>div.now')).toMatch(/border-color:var\(--line\)/);
  });
});

describe('contrast and colour as data (audit, December 2026)', () => {
  it('writes words of warning in a light red: the red of the data is 2 to 1 on some of the walls', () => {
    expect(rule('.danger')).toContain('{color:var(--bad)');
    expect(css).toContain('--bad:#FFE9EC');
  });
  const at = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
  it('darkens the page behind a sheet, so the sheet stands out from it', () => {
    expect(at('.sheet-bg')).toContain('background:rgba(0,0,0,.5)');
    expect(at('.sheet-p')).toMatch(/box-shadow:0 -18px 44px -14px rgba\(0,0,0,\.6\)/);
  });
  it('sets a segmented switch into the wall with a line round it, so every choice is seen to be one', () => {
    expect(at('.seg')).toContain('background:var(--plate);box-shadow:inset 0 0 0 1.5px var(--line)');
    expect(at('.seg button')).toContain('color:var(--ink)'); // the ones not chosen are as white as the chosen one
  });
  it('draws the search box clear button in the theme, big enough to tap', () => {
    const x = at('input[type=search]::-webkit-search-cancel-button');
    expect(x).toMatch(/(?:^|;)-webkit-appearance:none/);
    expect(x).toMatch(/(?:^|;)background:var\(--dark\)/); // the box is cream
    expect(x).toMatch(/(?:^|;)-webkit-mask:url\("data:image\/svg\+xml,/);
    expect(x).toMatch(/(?:^|;)mask:url\("data:image\/svg\+xml,/);
    expect(+(x.match(/(?:^|;)width:(\d+)px/)?.[1] ?? 0)).toBeGreaterThanOrEqual(24);
    expect(+(x.match(/(?:^|;)height:(\d+)px/)?.[1] ?? 0)).toBeGreaterThanOrEqual(24);
  });
  // A tinted square behind every icon and a sparkle on anything clever are what every generated app has.
  it('draws icons by themselves: no tinted square behind one, no sparkle', () => {
    for (const sel of ['.fway svg', '.fsnap svg', '.ffield button']) expect(rule(sel), sel).not.toMatch(/background:(?!none)/);
    // The one with something behind it is the button to take a photo: round, in the colour of every main button.
    expect(rule('.aishot .qi')).toMatch(/border-radius:50%;background:var\(--acc\);color:var\(--acc-ink\)/);
    const views = readdirSync('src/views').map((f) => readFileSync(`src/views/${f}`, 'utf8')).join('\n');
    expect(views).not.toMatch(/M12 3\.5 13\.6 8/); // the four-pointed star
    expect(views).not.toMatch(/✨|⭐|🤖/u);
  });
  it("draws each nutrient chart in that nutrient's liquid: calories orange, protein lime, carbs amber, fat blue-violet, the rest white", () => {
    const sheet = readFileSync('src/views/nutrition.ts', 'utf8');
    expect(sheet).toContain("{ kcal: 'eat', protein: 'pro', carbs: 'carb', fat: 'fat' }");
    expect(sheet).toContain("kind: TREND_LIQUID[key] ?? 'neu'");
    for (const k of ['eat', 'pro', 'carb', 'fat', 'neu']) expect(css, k).toMatch(new RegExp(`\\n\\.pls \\.${k}\\{--la:`));
  });
});


// One type scale for the whole app: eleven named sizes and nothing else. The eleventh is the calories left on Today, the largest thing in the app
// (31 December 2026).
describe('type scale', () => {
  const TOKENS = ['label', 'input', 'note', 'body', 'btn', 'title', 'num', 'head', 'big', 'day', 'hero'];
  // The name of the app in the opening, for somebody new.
  const HEROES = ['calc(clamp(40px,12vw,52px) / var(--ts,1))', 'calc(min(var(--fs-hero) * 2, 25vw) / var(--ts,1))'];
  // The root keeps 16 px, which nothing uses: only the phone's own text size is read from it (src/textscale.ts).
  const sizes = [...css.replace('\nhtml{font-size:16px;', '\nhtml{').matchAll(/font-size:([^;}]+)/g)].map((m) => m[1].trim());
  const allowed = (v: string): boolean => {
    if (v === 'inherit' || HEROES.includes(v)) return true;
    // A token size that may also shrink to fit the screen (vw) or its box (cqi), the phone's text size taken out of both.
    // The weight of a set is as large as its own figures leave room for beside the reps (--roomy).
    const fit = v.replace('vw, var(--roomy))', 'vw)').match(/^calc\(min\((var\(--fs-[a-z]+\)(?: \* .+)?), [^,]*\d(?:vw|cqi)(?: \/ .+)?\) \/ var\(--ts,1\)\)$/);
    if (fit) return TOKENS.some((t) => fit[1] === `var(--fs-${t})` || new RegExp(`^var\\(--fs-${t}\\) \\* (?:min\\(var\\(--ts,1\\), ?[\\d.]+\\)|var\\(--ts,1\\))$`).test(fit[1]));
    // The screen's title: as large as its letters leave room for, between two tokens.
    if (v === 'calc(clamp(var(--fs-head), 100cqi / (var(--n,8) * .66), var(--fs-big) * min(var(--ts,1),1.3)) / var(--ts,1))') return true;
    // The calories left: the room beside their words, --side, in the box or worked out from the page.
    // The number over a chart on Progress: a little smaller than the one on Today, and never wider than the page.
    if (v === 'calc(min(var(--fs-day), (100vw - 32px) / var(--w,2.74)) * .9 / var(--ts,1))') return true;
    if (['100vw - 32px', '100cqi'].some((room) => v === `calc(min(var(--fs-day), (${room} - var(--side)) / var(--w,2.74)) / var(--ts,1))`)) return true;
    // The count of the steps sheet: as large as there is room for beside the shoe.
    if (v === 'calc(min(var(--fs-hero) * min(var(--ts,1),1.2), 17vw, (100vw - 50px - var(--shoe)) / var(--w,1)) / var(--ts,1))') return true;
    // The target and the calories on the start page: as large as the page is wide.
    if (v === 'calc(min(var(--fs-hero) * 1.5, (100vw - 40px) / var(--w,2.74)) / var(--ts,1))') return true;
    // The three numbers of a workout, there too: a third of the card less its padding and gaps.
    if (v === 'calc(min(var(--fs-big) * min(var(--ts,1), 1.15), (100vw - 68px) / var(--n,3) / var(--w,3.37)) / var(--ts,1))') return true;
    if (TOKENS.some((t) => v === `var(--fs-${t})`)) return true;
    return TOKENS.some((t) => v === `calc(var(--fs-${t}) / var(--ts,1))` || new RegExp(`^calc\\(var\\(--fs-${t}\\) \\* min\\(var\\(--ts,1\\), ?[\\d.]+\\) / var\\(--ts,1\\)\\)$`).test(v));
  };
  it('defines exactly the eleven size tokens on :root', () => {
    const root = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
    const names = [...root.matchAll(/--fs-([a-z]+):clamp\([\d.]+px,/g)].map((m) => m[1]);
    expect(names).toEqual(TOKENS);
    expect([...css.matchAll(/--fs-[a-z0-9-]+:/g)].length).toBe(11);
    expect(root).toContain('--fs-input:clamp(16.5px,'); // never under 16, or an iPhone zooms the whole page into the box
  });
  it('sets a long step count small enough to be seen beside the shoe', () => {
    // 25,000 was cut to “25,00” on a phone 360 wide.
    expect(css).toMatch(/\.stbox input\{[^}]*\(100vw - 50px - var\(--shoe\)\) \/ var\(--w,1\)/);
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
  it('lays glass over the sign of the open tab, which glides over in 280 ms', () => {
    const ind = rule('.tabs .ind');
    expect(ind).not.toContain('display:none');
    expect(ind).toMatch(/width:62px;height:40px/);
    expect(ind).toContain('background:var(--gl);box-shadow:var(--gl-sh)');
    expect(ind).toContain('var(--tx,0)');
    expect(ind).toMatch(/transition:left 280ms/);
    expect(ind).toContain('pointer-events:none');
    expect(rule('.tabs.noind .ind')).toContain('opacity:0');
  });
  it('has no slide under reduced motion', () => {
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\*,\*::before,\*::after\{animation:none!important;transition:none!important\}/);
  });
  it('lays the wall over what scrolls under the title once the page has moved 4 px', async () => {
    const { headScrolled, SCROLLED_PX } = await import('../src/app');
    expect(SCROLLED_PX).toBe(4);
    expect(headScrolled(4)).toBe(false);
    expect(headScrolled(5)).toBe(true);
    expect(rule('.top .room')).toMatch(/mask:linear-gradient\(#000 calc\(100% - 26px\),transparent\)/); // a soft lower edge, no line
    expect(rule('.top .room')).toMatch(/opacity:0;visibility:hidden;transition:opacity 160ms/);
    expect(rule('.top.scrolled .room')).toContain('opacity:1');
  });
});

// A card says what it is in its own title. A heading stands on the page only over several cards: over one it said the
// same twice ("This week" over "Weekly check-in", "Weight" over "Weigh-ins") and added a line to every group.
describe('cards around what was done', () => {
  // Found on 22 December 2026 in the pictures of a finished workout.
  it('the chosen plan is glass, as everything that is chosen', () => {
    expect(rule('.planopt.on')).toContain('background:var(--gl);box-shadow:var(--gl-sh)');
  });
  it('a card that is to look different says so in a rule that wins: "Leave without saving?" had lost its red edge', () => {
    // A rule that names only the card's own class loses to the one every box shares, if it stands before it.
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, ''),
      shared = bare.lastIndexOf('button.card,a.card{box-shadow:'),
      files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`src/${f}`, 'utf8')),
      own = new Set(files.flatMap((s) => [...s.matchAll(/class="card([^"]*)"/g)].flatMap((m) => m[1].match(/[a-z]\w+/g) ?? [])));
    expect(shared).toBeGreaterThan(0);
    expect(own).toContain('ediscard');
    const lost = [...bare.slice(0, shared).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => sel.split(',').filter((s) => own.has(s.trim().slice(1)) && s.trim()[0] === '.' && /(^|;)(border|box-shadow)(-color)?:/.test(body)));
    expect(lost).toEqual([]);
    expect(rule('.card.ediscard')).toContain('box-shadow:inset 0 0 0 2px var(--over)');
  });
  it('writes the choices under a done set in ink: grey, as the question over them, they looked switched off', () => {
    expect(rule('.rirq .chip')).toContain('color:var(--ink)');
  });
  it('two cards never touch, and a list inside a card has lines, not boxes in a box', () => {
    expect(rule('.dstats+.card')).toContain('margin-top:12px');
    expect(rule('.prs li')).toContain('border-top:1px solid var(--rule)');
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
      const progress = await import('../src/views/progress');
      const { vMeals } = await import('../src/views/meals');
      return { train: vTrain(), progress: progressAll(progress), meals: vMeals() };
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it('stand over several cards only, and every other title is inside its card', async () => {
    const { train, progress, meals } = await render();
    expect(over(train)).toEqual([]);
    expect(over(progress)).toEqual([]);
    expect(over(meals)).toEqual([]); // on Explore the headings are the choices themselves
    expect(inCards(train)).toEqual(['My workouts', 'Choose a workout']);
    expect(inCards(progress)).toEqual(['Body size', 'Strength', 'All workouts']); // the week and the charts stand on the wall, each with its name for a screen reader
  });
  it('all have one look, in three sizes: the screen, a sheet or a group of cards, a card', () => {
    const base = rule('h1,h2,h3,.ct,.exname');
    for (const d of ['font-family:var(--disp)', 'font-weight:var(--wb)', 'font-size:19px']) expect(base).toContain(d);
    expect(rule('.sec h2')).toContain('font-size:23.5px');
    expect(rule('.sheet-h h2')).toContain('font-size:23.5px');
    // No heading goes its own way in a rule of its own, and none is set in a template.
    const sizes = [...css.matchAll(/([^{}\n]*\bh[1-3](?:\.[a-z.]+)?)\{([^}]*)\}/g)].filter(([, , d]) => /font-size|font-weight|font-family/.test(d)).map(([, s]) => s.trim());
    // The week of Train stands on the wall without a card: its title is a card's title all the same.
    // A part of the dishes ("Kinds of dish") heads a group of cards, and has that size.
    expect(rule('.xsec>h2').match(/font-size:[^;}]+/)![0]).toBe(rule('.sec h2').match(/font-size:[^;}]+/)![0]);
    expect(sizes.sort()).toEqual(['.card.nextup h2', '.sec h2', '.send>h2', '.sheet-h h2', '.sheet-h h2.long', '.sttl h2', '.top.lead .ttl h1', '.ttl h1', '.ttl h1', '.wkw h2', '.xsec>h2', '[data-room=target] body[data-tab=welcome] .top.lead h1', 'body[data-tab=welcome] .top h1', 'body[data-tab=welcome] .top.lead h1'].sort());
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
    const token = String.raw`(?:0|var\(--(?:r|rm|ri|rs|rp)\))`;
    const ok = new RegExp(`^(?:${token}(?: ${token}){0,3}|50%|99px|inherit)$`);
    const all = [...bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => [...m[2].matchAll(/border-radius:([^;}]+)/g)].map((v) => ({ sel: m[1].trim(), v: v[1] })));
    expect(all.length).toBeGreaterThan(80);
    // Three drawings have corners of their own: the line of the target in a tube, the square of the vegetarian mark, and the loaded end of a barbell.
    expect(all.filter((x) => !ok.test(x.v)).map((x) => x.sel)).toEqual(['.tube>u', '.bsh', '.bco', '.bsl', '.pl', '.diet']);
  });
  it('is bigger for a bigger thing', () => {
    const px = (t: string) => Number(css.match(new RegExp(`--${t}:(\\d+)px`))![1]);
    expect([px('rp'), px('r'), px('rm'), px('ri'), px('rs')]).toEqual([31, 26, 20, 16, 8]);
    expect(css).not.toContain('corner-shape'); // round in every browser, so glass, lines and plates keep to one another
  });
  it('presses buttons, small round ones and cards by one depth each', () => {
    const pressed = [...bare.matchAll(/([^{}]*:active[^{}]*)\{([^{}]*)\}/g)].filter((m) => /scale\(/.test(m[2]));
    expect(pressed.length).toBeGreaterThan(10);
    for (const m of pressed) expect(m[2], m[1].trim()).toMatch(/scale\(var\(--press(?:-s|-l)?\)\)/);
    // Down fast, back a little slower.
    expect(bare).toContain('button:active,a:active,label:active{transition-duration:90ms}');
  });
  it("does not draw a chip's line in the corners of a switch", () => {
    expect(rule('.chips.fday>.chip,.chips.wrapc[aria-label="Meal"]>.chip,.chips.wrapc[aria-label="Day"]>.chip,.chips.fsort>.chip')).toContain('border:4px solid transparent;border-radius:var(--rp);background:none');
  });
  it('begins the page in the colour of the strip behind an iPhone’s clock, with nothing between', () => {
    // Safari paints that strip in theme-color, and src/room.ts gives it the colour the room's picture has along its top.
    const strip = readFileSync('index.html', 'utf8').match(/<meta name="theme-color" content="(#\w+)">/)?.[1];
    expect(readFileSync('src/rooms.css', 'utf8')).toContain(`--top:${strip}`);
    expect(readFileSync('src/room.ts', 'utf8')).toMatch(/theme-color[\s\S]*--top/);
  });
});
