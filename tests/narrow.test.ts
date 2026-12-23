import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { chipText } from '../src/foods';
import { applyTextScale } from '../src/textscale';
import { figEms, headDate } from '../src/views/todaybits';
import { datesFit } from '../src/trend';
import { withUnits } from '../src/util';

/* Android's display size setting makes the page of a phone as narrow as 320 px, and its text size makes letters up to twice
   as big. Seen there: the last digit of the calories left cut in half, "9,88 / 9" steps, "Remov / e", "Groceri / es". */
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
/** What the last rule for exactly this selector says, over all its rules. */
const rule = (sel: string) =>
  [...css.matchAll(/(?:^|\})\s*([^{}@]+)\{([^{}]*)\}/gm)]
    .filter((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').some((s) => s.trim() === sel))
    .map((m) => m[2])
    .join(';');

describe('font sizes that follow the screen', () => {
  it('take the phone text size back out, because Android makes them bigger too', () => {
    // 12vw became 86 px at the largest text: "7,225" filled the card and "steps" stood a line below it.
    const own = [...css.matchAll(/font-size:([^;}]*\d(?:vw|cqi|cqw)[^;}]*)/g)].map((m) => m[1]);
    expect(own.length).toBeGreaterThan(0);
    for (const f of own) expect(f, f).toMatch(/^calc\(.*\/ var\(--ts,1\)\)$/);
  });
});

describe('the calories left', () => {
  it('are only as big as the room beside the ring, so the last digit is never cut', () => {
    expect(rule('.hero .hl')).toContain('container-type:inline-size');
    expect(css).toMatch(/@supports \(width:1cqi\)\{\.hero \.big,\.wrh \.big\{font-size:calc\(min\(var\(--fs-hero\), 100cqi \/ var\(--w,2\.74\)\) \/ var\(--ts,1\)\)\}\}/);
    // How wide it is comes with the number (numEms()): "470", "1,470" and "12,470" each get the size that fits.
    // Today's, another day's, and the one that counts down as today goes over its target.
    expect(src('views/today.ts').match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(3);
    expect(src('views/today.ts').match(/class="big"/g)).toHaveLength(3);
    // The daily target of the welcome stands beside the same ring.
    expect(rule('.wrh .hl')).toContain('container-type:inline-size');
    expect(src('views/settings.ts').match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(1);
  });
  it('get a row for "Calories" and one for "Food log" at the two largest text sizes', () => {
    expect(rule('.hugetext .htop')).toContain('grid-template-areas:"lab lab" "hl ring" "go go"');
  });
});

describe('a name with something beside it', () => {
  // The body breaks long words anywhere, which lets a name shrink to a letter: the number then keeps its place and the name
  // is broken in two. Here the name is as wide as its longest word, and what is beside it goes under it when both do not fit.
  it.each([
    ['.exh', '.exh .exw'],
    ['.akhd', '.akn'],
    ['.mfood', '.mfood .mn'],
    ['.exl li', '.exl li>span:first-child'],
  ])('%s: the name keeps its words whole', (row, name) => {
    expect(rule(row)).toContain('flex-wrap:wrap');
    const d = rule(name) + (/ \.exw$/.test(name) ? rule('h2') : '');
    for (const want of ['flex:1 1 auto', 'width:min-content', 'min-width:0', 'overflow-wrap:break-word']) expect(d, want).toContain(want);
  });
  it('a day in a lift’s history stays whole, and what was lifted goes under it when both do not fit', () => {
    // "Toda / y" at 150% text on a 320 px page, for an hour on 22 December 2026
    expect(rule('.lh')).toContain('flex-wrap:wrap');
    expect(rule('.lhd')).toContain('white-space:nowrap');
    expect(rule('.lhe')).toContain('margin-left:auto');
  });
  it('the arrow of a food the AI found stays beside its calories', () => {
    expect(src('views/ai.ts')).toMatch(/<span class="akk"><b id="aik\$\{i\}">[^\n]*<\/b><span class="sr"> calories<\/span><i class="akch">/);
    expect(rule('.akk')).toContain('flex:none');
  });
  it('the number of steps, "Remove" and "Ingredients" are never broken either', () => {
    expect(rule('.stsum>div:first-child>b')).toContain('white-space:nowrap');
    expect(rule('.stsum')).toContain('flex-wrap:wrap');
    expect(rule('.famt')).toContain('flex-wrap:wrap');
    expect(rule('.akx')).toContain('white-space:nowrap');
    expect(rule('.sec2')).toContain('flex-wrap:wrap');
    // "1 / 9 of 19 sets" at the largest text on a 360 px phone
    expect(rule('.sp1')).toContain('flex-wrap:wrap');
    expect(rule('.sp1>b')).toContain('white-space:nowrap');
    expect(rule('.sp1>span')).toContain('white-space:nowrap');
  });
});

describe('a meal with nothing logged yet', () => {
  /** Whether a row `w` px wide inside puts the button under the name, from the rule's own clamp(). */
  const under = (css: string, w: number, ts: number) => {
    const [, px, perText] = css.match(/clamp\(0px,\((\d+)px \+ (\d+)px \* var\(--ts,1\) - 100%\) \* 99,100% - 36px\)/)!.map(Number);
    return px + perText * ts > w;
  };
  it('open: the button goes under "Breakfast" when both do not fit, and fills the row there', () => {
    // At 320 px with the text one step larger "Log breakfast" lay over the end of "Breakfast".
    expect(rule('.mhd')).toContain('flex-wrap:wrap');
    for (const d of ['flex:999 1 auto', 'width:min-content']) expect(rule('.mtt'), d).toContain(d);
    expect(rule('.mhd>button')).toContain('flex:1 0 auto');
    // the calories of a logged meal go to the right when they get a line of their own
    expect(rule('.mtot')).toContain('margin-left:auto');
  });
  it('the buttons go under the names in every row at once, before "Breakfast" is broken in two', () => {
    const css = rule('.mhd.tolog>.mtt');
    // Measured: the drawing 26 px, "Breakfast" 92, "Log breakfast" 78 and 26 of button around it, 10 between the three.
    const need = (ts: number) => 26 + (92 + 78) * ts + 26 + 2 * 10;
    for (const w of [250, 274, 290, 322, 342]) for (const ts of [1, 1.15, 1.3, 1.5, 1.8, 2]) if (need(ts) > w) expect(under(css, w, ts), `${w} px at ${ts}`).toBe(true);
    for (const [w, ts] of [[250, 1], [274, 1.15], [322, 1.3], [342, 1.5]]) expect(under(css, w, ts), `${w} px at ${ts}`).toBe(false);
  });
  it('what is under a meal lines up with its name only while there is room for that', () => {
    // Measured: "Log it", "Swap" and "Hide" with the card around them take 100 px and 91 more for each step of the text size.
    // With the 36 px of the drawing and its gap less, "Hide" stood alone on a second line at 320 px.
    const [, px, perText] = css.match(/--ind:clamp\(0px,\(100% - (\d+)px - (\d+)px \* var\(--ts,1\)\) \* 99,36px\)/)!.map(Number);
    const ind = (w: number, ts: number) => Math.max(0, Math.min(36, (w - px - perText * ts) * 99));
    for (const w of [250, 274, 290, 323, 342, 530]) for (const ts of [1, 1.15, 1.3, 1.5, 1.8, 2]) expect(ind(w, ts), `${w} px at ${ts}`).toBe(100 + 91 * ts + 36 <= w ? 36 : 0);
    expect(css).toContain('.mlist .mfoods,.mlist .macts,.mlist .sug{margin-left:var(--ind)}');
  });
});

describe('a section label with a note beside it', () => {
  it('"03 / Training" stays on one line: the note goes under it when both do not fit', () => {
    expect(rule('.sec')).toContain('flex-wrap:wrap');
  });
});

describe('a food in the search and quick lists', () => {
  it('has its calories under the name at the two largest text sizes ("Chapati/Roti" broke before its last letters)', () => {
    expect(rule('.hugetext .rq .ri')).toContain('grid-template-columns:minmax(0,1fr)');
    for (const d of ['grid-row:auto', 'grid-column:1', 'text-align:left']) expect(rule('.hugetext .rq .ri .num'), d).toContain(d);
    // the unit stands beside its number, as in the food log: "82" over "kcal" was the only place that drew it so
    expect(rule('.ri .num small')).not.toContain('display:block');
    expect(rule('.ri .num')).toContain('white-space:nowrap');
    for (const f of ['food', 'foodlog']) expect(src(`views/${f}.ts`)).toContain("'kcal'))}<small>&nbsp;kcal</small></span>");
    expect(src('views/food.ts')).not.toContain('style="display:block');
  });
});

describe('the line under the calories', () => {
  it('is made smaller where "2,100 kcal" does not fit beside the ring (it broke as "2,100 kc / al target")', () => {
    expect(rule('.hero .hl>small')).toContain('font-size:var(--fs-note)'); // for a browser that does not know cqi
    expect(css).toContain('@supports (width:1cqi){.hero .hl>small{font-size:calc(min(var(--fs-note) * var(--ts,1), 19cqi) / var(--ts,1))}}');
  });
});

describe('a row of choices', () => {
  it('gives each one the width of its longest word: "Home workouts" ran into "Gym" on the welcome', () => {
    expect(rule('.seg button')).toContain('min-width:min-content');
    expect(rule('.seg')).toContain('flex-wrap:wrap');
  });
});

describe('the choices over a nutrient chart', () => {
  it('"Calories" gets the width it needs, instead of running into "Protein" at 320 px', () => {
    expect(rule('.ntrend .seg button')).toContain('min-width:min-content');
  });
});

describe('the card on top of Edit food', () => {
  it('keeps its calories whole ("182" stood on three lines at the largest text), as the other big numbers do', () => {
    expect(src('views/edit.ts')).toContain('<p class="hnum num"><span class="big">');
    expect(rule('.big')).toContain('font-size:calc(var(--fs-hero) / var(--ts,1))');
    expect(rule('.big')).toContain('display:flex');
  });
  it('says the protein, carbs and fat once, in their boxes under it', () => {
    expect(src('views/edit.ts')).not.toContain('macroFacts');
    expect(src('foodlog.ts')).toContain("n.replace(' ', '&nbsp;')");
  });
});

describe('two boxes beside each other', () => {
  it('stay level when the label over one of them takes two lines', () => {
    // "Servings" and "Cooked / weight (g)" at large text: the second box stood lower than the first.
    for (const g of ['.form', '.rgrid', '.edit', '.pexf']) expect(css, g).toMatch(new RegExp(`(^|,)\\${g}>label[,{][^}]*justify-content:flex-end`, 'm'));
  });
});

describe('a line of the grocery list', () => {
  it('has its price under the name at the two largest text sizes, not beside "Vegetable / s"', () => {
    expect(rule('.hugetext .si')).toContain('grid-template-columns:32px minmax(0,1fr)');
    expect(rule('.hugetext .pr')).toContain('grid-column:2');
  });
  it('keeps "200 g packs" and "1 L pouches" together', () => {
    expect(src('views/shop.ts')).toMatch(/<small>\$\{esc\(withUnits\(/);
    expect(withUnits('1.25 L, 1 L pouches')).toBe('1.25\u00a0L, 1\u00a0L pouches');
  });
});

describe('the numbers of a label, as tiles', () => {
  // A tile is as wide as a quarter of the row, or half of it once a quarter is under 75 px: never three and one below.
  const cols = (row: number, ts = 1) => {
    const [, px, gaps] = css.match(/\.evals\{[^}]*minmax\(clamp\(calc\(25% - 6px\),calc\(\((\d+)px \* var\(--ts,1\) \* 4 \+ (\d+)px - 100%\) \* 999\),calc\(50% - 4px\)\),1fr\)\)/)!.map(Number);
    const least = Math.min(Math.max(row / 4 - 6, (px * ts * 4 + gaps - row) * 999), row / 2 - 4);
    return Math.floor((row + 8) / (least + 8));
  };
  it('stand four in a row on a phone, and two by two where the page is narrow or the text large', () => {
    expect([416, 328].map((w) => cols(w))).toEqual([4, 4]);
    expect([cols(308), cols(288)]).toEqual([2, 2]); // pages of 340 and 320 px
    expect([cols(328, 1.3), cols(416, 1.5), cols(328, 2)]).toEqual([2, 2, 2]);
  });
  it('have room for the word "Saturated" at every width: an older Safari broke it in two ("Saturate / d fat")', () => {
    const [, least, base, vw, most] = css.match(/--fs-label:clamp\(([\d.]+)px,([\d.]+)px \+ ([\d.]+)vw,([\d.]+)px\)/)!.map(Number);
    const [, , right, , left] = rule('.evals>label').match(/padding:(\d+)px (\d+)px (\d+)px (\d+)px/)!.map(Number);
    for (let page = 356; page <= 480; page += 4) {
      const tile = (page - 32 - 24) / 4;
      if (cols(page - 32) < 4) continue;
      const word = 4.66 * Math.min(Math.max(least, base + (vw * page) / 100), most); // ems, as measured
      expect(tile - left - word, `${page} px`).toBeGreaterThanOrEqual(2); // and never at the very edge of its tile
    }
    // What stands under it keeps the same distance on both sides.
    expect(rule('.evals .nbx')).toContain(`margin-right:${left - right}px`);
  });
  it('have their names at the top and their numbers in one line at the bottom, whatever takes two lines', () => {
    expect(rule('.evals>label')).toContain('justify-content:space-between');
    expect(rule('.evals em')).toContain('overflow-wrap:normal');
  });
  it('have room for the longest number: milligrams stand in the label, not beside "1800"', () => {
    expect(src('views/ai.ts')).toContain("['sodium', 'Sodium (mg)', '']");
    // 76 px less 10 at both sides; four figures at the size a 360 px page gives them
    expect(figEms('1800') * 21).toBeLessThanOrEqual(76 - 20);
  });
  it('give each figure the room it is drawn in, so the unit stands right behind the last one', () => {
    // With every figure counted alike there was a hole behind the 7 of "17 g".
    expect(figEms('17')).toBeLessThan(figEms('28') - 0.25);
    expect(figEms('10')).toBeLessThan(figEms('20'));
  });
});

describe('the numbers of a food', () => {
  it('are written as in Edit food: "2,52 / 5" stood in a box of its own on a 360 px phone', () => {
    expect(src('views/food.ts')).toContain('<div class="card aitot ftot">');
    expect(src('views/food.ts')).toContain('factLine(macroFacts(v))');
    expect(css).not.toMatch(/\.nutri\b/);
  });
});

describe('boxes to type in', () => {
  it('the amount of a food is one capsule as wide as the sheet, and "Remove" stands over it, beside "How much"', () => {
    // Beside it there was no room for both at 320 px, and "140" was cut off at twice the text size.
    expect(rule('.estv')).toContain('flex:1');
    expect(src('views/ai.ts')).toMatch(/<div class="famt"><label for="aig\$\{i\}">How much<\/label>[^\n]*data-act="aidrop"/);
  });
  it('end a hint that does not fit with dots, not in the middle of a letter', () => {
    expect(rule('input:placeholder-shown')).toContain('text-overflow:ellipsis');
  });
});

describe('a group of choices on two rows', () => {
  /** A size of the app's on a page `page` px wide: they grow a little with it. */
  const size = (token: string, page: number) => {
    const [, a, b, c, d] = css.match(new RegExp(`--fs-${token}:clamp\\(([\\d.]+)px,([\\d.]+)px \\+ ([\\d.]+)vw,([\\d.]+)px\\)`))!.map(Number);
    return Math.min(Math.max(a, b + (c * page) / 100), d);
  };
  /**
   * How many choices land on each row, by the rule's clamp(): nothing while all fit, else a share of the row. `words`: how
   * wide they are in ems, measured in the font, the chosen one bold. `off` is what the page is wider than the group inside.
   */
  const rows = (rule: string, words: number[], page: number, off: number, ts: number, gap = 3) => {
    const [, px, ems, token, pct] = rule.match(/clamp\(0%,\((\d+)px \+ ([\d.]+) \* var\(--fs-(\w+)\) \* min\(var\(--ts,1\),1\.5\) - 100%\) \* 99,(\d+)%\)/)!,
      w = page - off,
      letters = size(token, page) * Math.min(ts, 1.5),
      least = Math.max(0, Math.min((+px + +ems * letters - w) * 99, (w * +pct) / 100)),
      pad = +rule.match(/padding:2px (\d+)px/)![1];
    const out: number[] = [];
    let used = Infinity;
    for (const x of words) {
      const wide = Math.max(least, x * letters + 2 * pad);
      if (used + gap + wide > w) [used] = [wide, out.push(0)];
      else used += gap + wide;
      out[out.length - 1]++;
    }
    return out;
  };
  const each = (at: [number, number][], css: string, words: number[], off: number, want: number[], gap = 3) => {
    for (const [page, ts] of at) expect(rows(css, words, page, off, ts, gap), `${page} px at ${ts}`).toEqual(want);
  };
  it('the measures on Trends are 5 or 3 and 2, never 4 and "Water" on its own', () => {
    const words = [3.43, 3.9, 3.46, 2.67, 2.93]; // Weight, Calories, Protein, Steps, Water
    each([[360, 1], [375, 1], [393, 1], [448, 1], [448, 1.15]], rule('.tseg button'), words, 78, [5], 2);
    each([[320, 1], [344, 1], [360, 1.3], [412, 1.3]], rule('.tseg button'), words, 78, [3, 2], 2);
    each([[320, 1.5], [320, 2]], rule('.tseg button'), words, 78, [2, 3], 2);
    expect(rule('.tseg')).toContain('gap:2px');
  });
  it('the pace in Settings is 4 or 2 and 2, never 3 and "1 kg" on its own', () => {
    const words = [3.45, 2.9, 3.41, 1.8]; // 0.25 kg, 0.5 kg, 0.75 kg, 1 kg
    each([[320, 1], [360, 1], [448, 1.3]], rule('#pacegrp button'), words, 76, [4]);
    each([[320, 1.15], [360, 1.3], [360, 1.5], [360, 2], [320, 2]], rule('#pacegrp button'), words, 76, [2, 2]);
  });
  it('the diet is 4 or 2 and 2, never "Jain" on its own', () => {
    const words = [1.87, 4.72, 4.02, 1.98]; // Veg, Veg + egg, Non-veg, Jain
    each([[344, 1], [360, 1], [412, 1.15]], rule('.seg.eats button'), words, 74, [4]);
    each([[320, 1], [360, 1.15], [360, 1.5], [360, 2], [320, 2]], rule('.seg.eats button'), words, 74, [2, 2]);
  });
  it('the way of moving is 3 in a row, or one under the other, never "Gym" on its own', () => {
    // "Home workouts" may take two lines, so "workouts" is its longest word.
    const words = [3.83, 4.65, 2.26];
    each([[320, 1], [360, 1.3], [448, 1.5]], rule('.seg.moves button'), words, 74, [3]);
    each([[320, 1.5], [320, 2], [360, 1.5]], rule('.seg.moves button'), words, 74, [1, 1, 1]);
  });
  it('the days someone trains are 4 and 3 in equal cells, so Sunday is never alone and a tick moves nothing', () => {
    expect(src('views/settings.ts')).toContain('class="chips wrapc tdays" role="group" aria-label="Days you train"');
    expect(rule('.chips.tdays')).toContain('grid-template-columns:repeat(4,minmax(0,1fr))');
    expect(css).toContain('\n.chips.tdays>.chip,.chips.tdays>.chip[aria-pressed=true]{padding:0 2px}');
    // 57 px a cell at 320 px: the tick leaves there and at large text, the outline and the bold name stay
    expect(rule('.chips.tdays>.chip')).toContain('white-space:nowrap');
    expect(rule('.tight .chips.tdays>.chip::before')).toBe('display:none');
  });
  it('the days of the week on Meals are 4 and 3 at large text, not two by two with Sunday on its own', () => {
    // The two columns were meant for the few choices of the log sheet, and took the week on Meals along.
    expect(src('views/meals.ts')).toContain('class="chips wrapc wdays" role="group" aria-label="Day"');
    expect(rule('.bigtext .chips.wrapc.wdays')).toContain('grid-template-columns:repeat(4,minmax(min-content,1fr))');
  });
});

describe('the week on Train', () => {
  it('has seven equal days: the calendar button of the week on Today is not there', () => {
    // An empty eighth column stopped the strip short of the cards, and at 320 px pushed the ticked days into each other.
    expect(rule('.wk.tw')).toContain('grid-template-columns:repeat(7,minmax(0,1fr))');
  });
});

describe("the date under Today's title", () => {
  it('has a short month too on the narrowest phones', () => {
    expect(headDate('2026-12-22', 320)).toBe('Tue, 22\u00a0Dec');
    expect(headDate('2026-09-23', 344)).toBe('Wed, 23\u00a0Sep');
    expect(headDate('2026-09-23', 360)).toBe('Wed, 23\u00a0Sep');
    expect(headDate('2026-09-23', 448)).toBe('Wed, 23\u00a0September');
  });
  it('and at large text, where "Tue, 22 December" broke in two beside the pill', () => {
    // At 320 px and twice the text size it went on two lines between the day and the month: "Tue, 22" and "Dec".
    expect(headDate('2026-12-22', 320)).toBe('Tue, 22\u00a0Dec');
    expect(src('views/today.ts')).toContain('headDate(d, isBigText() ? 320 : window.innerWidth)');
  });
});

describe('what counts as large text', () => {
  afterEach(() => vi.unstubAllGlobals());
  function marks(px: number, width: number) {
    const on = new Set<string>();
    vi.stubGlobal('document', { body: {}, documentElement: { style: { setProperty() {} }, classList: { toggle: (c: string, v: boolean) => (v ? on.add(c) : on.delete(c)) } } });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: `${px}px` }));
    vi.stubGlobal('innerWidth', width);
    applyTextScale();
    return [...on].sort().join(' ');
  }
  it('depends on the room as well: 1.5 times on 320 px is as tight as 1.7 on 360', () => {
    expect(marks(24, 320)).toBe('bigtext hugetext tight');
    expect(marks(24, 360)).toBe('bigtext tight');
    expect(marks(24, 412)).toBe('bigtext tight');
  });
  it('is never set at the normal text size, however narrow the phone', () => {
    expect(marks(16, 320)).not.toContain('big');
    expect(marks(16, 280)).not.toContain('big');
  });
  it('gives the rest bar two rows where one hides what comes next ("Rest, then…")', () => {
    // Beside the clock and the two buttons the label had 47 px at 320 px, and 29 px with slightly larger text.
    expect(marks(16, 320)).toBe('tight');
    expect(marks(18.4, 360)).toBe('tight');
    expect(marks(16, 360)).toBe('');
    // a wide phone, or one held sideways, has room for it in one row
    expect(marks(18.4, 412)).toBe('');
    expect(marks(20.8, 800)).toBe('bigtext');
  });
  it('is worked out again when the screen turns or is split in two', () => {
    expect(src('main.ts')).toContain("window.addEventListener('resize', applyTextScale)");
  });
});

describe('the dates under the Trends chart', () => {
  it('leave the middle one out where the three would run into each other', () => {
    const d = ['23 Nov', '7 Dec', '22 Dec'];
    expect(datesFit(d, 280, 1)).toBe(true);
    expect(datesFit(d, 239, 2)).toBe(true); // 360 px wide, the largest text
    expect(datesFit(d, 199, 2)).toBe(false); // 320 px wide: "23 Nov7 Dec22 Dec"
  });
});

describe('a number and its unit', () => {
  it('stay on one line', () => {
    expect(withUnits('Poha 220 g, curd 210 g, milk 1.5 kg, 200 ml')).toBe('Poha 220\u00a0g, curd 210\u00a0g, milk 1.5\u00a0kg, 200\u00a0ml');
    expect(withUnits('rest 3 min · 45 s')).toBe('rest 3\u00a0min · 45\u00a0s');
  });
  it('also in the lines a day is full of', () => {
    // "about 1,470 calories and 92 / g protein left"
    for (const [file, line] of [['today', 'class="nmh num"'], ['today', 'class="nmt"'], ['meals', 'class="ownn"'], ['settings', 'calories and ${t.protein}'], ['food', 'data-act="fpick" data-k="${i}"']]) {
      const l = src(`views/${file}.ts`).split('\n').find((x) => x.includes(line))!;
      expect(l, line).toMatch(/&nbsp;g(?: |&nbsp;)protein/);
      expect(l, line).not.toMatch(/\} g protein/);
    }
    expect(src('views/checkin.ts').match(/<p class="ckw">\$\{withUnits\(w\)\}<\/p>/g)).toHaveLength(2);
  });
  it("also in the targets of the three bars, yesterday's meal and the finisher", () => {
    expect(src('views/today.ts')).toContain('</b> <span class="of">/ ${max}&nbsp;g</span></span>');
    expect(src('views/today.ts')).toMatch(/Same as \$\{[^}]*\} \(\$\{[^}]*\}&nbsp;kcal\)/);
    expect(src('views/train.ts')).toContain('about 5&nbsp;km/h');
  });
  it('and in the sentences around the targets', () => {
    // "under your 2,100 / kcal target", "a good pace. 1 / kg a week", "1 large mug (250 ml) 250 / g"
    expect(src('views/today.ts')).toContain('your ${fmt(T.kcal)}&nbsp;kcal target');
    expect(src('views/today.ts').match(/\}&nbsp;kg to goal/g)).toHaveLength(2);
    expect(src('views/settings.ts')).toContain('0.5&nbsp;kg a week is a good pace. 1&nbsp;kg a week is hard to keep up.');
    expect(src('views/settings.ts')).toMatch(/return `<p class="note">\$\{withUnits\(/);
    expect(src('views/train.ts')).toContain('Use ${kg}&nbsp;kg for');
    expect(src('views/today.ts')).toContain("${Math.round(val(m.v, 'protein'))}&nbsp;g protein</small></span></span>");
    expect(src('views/recipe.ts')).toMatch(/return withUnits\(`\$\{fmt\(val\(v, 'kcal'\)\)\} kcal, /); // also written as plain text, so never &nbsp;
    expect(rule('.chip small')).toContain('white-space:nowrap');
    // The buttons of a food's amounts, in both sheets.
    for (const f of ['food', 'edit']) expect(src(`views/${f}.ts`), f).toContain('${chipText(l, g)}</button>');
    expect(chipText('1 large mug (250 ml)', 250)).toBe('1 large mug (250\u00a0ml) <small>250 g</small>');
    expect(src('views/food.ts')).toMatch(/const plusAmount = \(f: Food\) => withUnits\(/);
    expect(src('views/progress.ts').match(/\(\$\{p\.(start|goal)Kg\}&nbsp;kg\)/g)).toHaveLength(2);
  });
  it('and nothing else is joined', () => {
    expect(withUnits('2 garlic naan, 3 sets, 4 mint leaves')).toBe('2 garlic naan, 3 sets, 4 mint leaves');
  });
});

describe('the boxes of a set', () => {
  it('hold a weight like 102.5 on the narrowest screen and at the largest text', () => {
    // At 320 px and 150% text there was room for "102." and the last digit was cut off.
    const css = readFileSync('src/styles.css', 'utf8');
    const box = css.match(/\n\.set input\{([^}]*)\}/)![1],
      row = css.match(/\n\.set\{([^}]*)\}/)![1],
      big = css.match(/\n\.bigtext \.set\{([^}]*)\}/)?.[1] ?? '';
    const cols = [...row.matchAll(/(?<=[: ])(\d+)px/g)].map((m) => +m[1]);
    expect(cols, 'the number, the tick and the gap').toHaveLength(3);
    const side = +(box.match(/padding:\d+px (\d+)px/) ?? box.match(/padding:(\d+)px/))![1],
      cap = +(box.match(/min\(var\(--ts,1\),\s?([.\d]+)\)/)?.[1] ?? 9);
    for (const w of [320, 344, 360, 412])
      for (const ts of [1, 1.15, 1.3, 1.5, 1.8, 2]) {
        const gap = ts >= 1.3 ? +(big.match(/gap:(\d+)px/)?.[1] ?? cols[2]) : cols[2];
        // The page and the card take 35 px on each side; the box has a 1 px line. "102.5" is 2.6 times its text size wide.
        const room = (w - 70 - cols[0] - cols[1] - 3 * gap) / 2 - 2 - 2 * side;
        expect(16 * Math.min(ts, cap) * 2.6, `${w} px, text x${ts}`).toBeLessThanOrEqual(room);
      }
    // The rest time in the plan editor ("180") lost its last digit the same way.
    expect(css).toMatch(/\n\.pexf input\{[^}]*padding:8px 4px;[^}]*min\(var\(--ts,1\), 1\.55\)/);
  });
});

describe('the card that fills in steps (only in the Android app)', () => {
  it('puts Connect under the words where both do not fit, or "automatically" breaks in two', () => {
    expect(rule('.sthc')).toContain('flex-wrap:wrap');
    expect(rule('.sthc span')).toMatch(/width:min-content;min-width:min-content;overflow-wrap:break-word/);
    expect(rule('.sthc .btn')).toContain('flex:1 0 auto');
  });
});

describe('four short choices', () => {
  it('share one row as equal cells, so the fourth never sits alone under the others', () => {
    // At 320 px and 150% text "3+" and "× 2" had a line of their own.
    const css = readFileSync('src/styles.css', 'utf8');
    for (const sel of ['.rirq', '.chips.amt']) {
      const r = css.match(new RegExp(`\\n${sel.replace(/\./g, '\\.')}(?:,[^{]*)?\\{([^}]*)\\}`))?.[1] ?? '';
      expect(r, sel).toMatch(/display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
      expect(css, sel).toMatch(new RegExp(`${sel.replace(/\./g, '\\.')}[ >]\\.chip\\{min-width:0;`));
    }
    expect(readFileSync('src/views/edit.ts', 'utf8')).toContain('<div class="chips amt" role="group" aria-label="Change the amount">');
  });
});

describe('the water buttons on Today', () => {
  it('put the amount under the word when both do not fit beside each other, instead of running out of the button', () => {
    // At 320 px "500 ml" stood 3 px outside the card.
    expect(rule('.led .wbtns>button')).toMatch(/flex-wrap:wrap;[^}]*gap:0 4px/);
  });
});

describe('changing a grocery on a tablet', () => {
  it('has its four boxes in two rows of two: in one row of four "Whole wheat atta" lost its last letter', () => {
    expect(readFileSync('src/styles.css', 'utf8')).toContain('@media(min-width:600px){.edit{grid-template-columns:1fr 1fr}}');
  });
});

// 23 December 2026: weight, steps and water in one card, and the + menu as a list, at 320 px and with text twice as large.
describe('the rows of Today and of the + menu', () => {
  it('put the value under the name when the line is too short for both, never a name in two halves beside it', () => {
    expect(rule('.qn>b')).toMatch(/flex:1 0 auto;max-width:100%/);
    expect(rule('.qv')).not.toMatch(/margin-left:auto/);
  });
  it('keep the arrow last in its row, with the hidden hint before it: Chrome 80 put it on a line of its own at 130% text', async () => {
    // Before Chrome 84 every part of a row but the last gets a margin (public/old.js), and the last was the hidden hint.
    const row = /<button class="lgo" data-act="\$\{act\}">.*?<\/button>/.exec(src('views/today.ts'))![0];
    expect(row).toMatch(/<span class="sr">\. Log or change it<\/span><\/span><span class="lart"/);
    expect(row).toMatch(/\$\{chev\}<\/button>$/);
  });
  it('keep the arrow at the end of the row at large text', () => {
    expect(css).toContain('.bigtext .qlist .lgo{flex-wrap:nowrap}');
  });
  it('let the number grow with the words around it: at twice the text it stood smaller than its own name', () => {
    expect(css).toMatch(/\.lnv\{[^}]*font-size:calc\(var\(--fs-head\) \* min\(var\(--ts,1\),1\.5\) \/ var\(--ts,1\)\)/);
  });
});

describe('the numbers of the week and of the weigh-ins', () => {
  it('stand one under the other at the largest text: "workouts" and its tick stuck 13 px out of the card at 320 px', () => {
    expect(css).toContain('.hugetext .sbg.q{grid-template-columns:minmax(0,1fr)}');
    expect(css).toContain('.hugetext .sbg.q>.stb{padding:10px 0;border-left:0}');
    expect(css).toContain('.hugetext .sbg.q>.stb+.stb{border-top:1px solid var(--line)}');
    // after the rules for two columns, which are as strong
    expect(css.indexOf('.hugetext .sbg.q>.stb{')).toBeGreaterThan(css.indexOf('.sbg.c2>.stb:nth-child(n+3):nth-child(odd){'));
  });
});

describe('the head of a chart in the Macros and Nutrients sheets', () => {
  it('keeps the number right under what it is: at 360 px "1 week, 1 month, 3 months" came between "Daily average, protein" and "123 g"', () => {
    // The words that say how far back go over the label when both do not fit in one line, never under it.
    expect(rule('.nth .trow')).toContain('flex-wrap:wrap-reverse');
  });
});
