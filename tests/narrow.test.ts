import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { chipText } from '../src/foods';
import { applyTextScale } from '../src/textscale';
import { headDate } from '../src/views/todaybits';
import { calories, withUnits } from '../src/util';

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
  it('are only as big as the room beside their words, so the last digit is never cut', () => {
    expect(rule('.hero .hl')).toContain('container-type:inline-size');
    expect(css).toContain('@supports (width:1cqi){.htop .big{font-size:calc(min(var(--fs-day), (100cqi - var(--side)) / var(--w,2.74)) / var(--ts,1))}}');
    // How wide it is comes with the number (numEms()): "470", "1,470" and "12,470" each get the size that fits.
    // The day's, and the one that counts down as today goes over its target.
    expect(src('views/today.ts').match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(2);
    expect(src('views/today.ts').match(/class="big"/g)).toHaveLength(2);
    // The daily target of the welcome has the page to itself, and the one in use its slab in Settings.
    expect(rule('.askcal .big')).toContain('font-size:calc(min(var(--fs-hero) * 1.5, (100vw - 40px) / var(--w,2.74)) / var(--ts,1))');
    expect(src('views/welcome.ts').match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(2);
    expect(src('views/settings.ts').match(/class="big" style="--w:\$\{numEms\(/g)).toHaveLength(1);
  });
  it('have the whole width at large text, with their words under them and "Food log" above', () => {
    expect(css).toContain('.bigtext .htop{--side:0px}');
    expect(rule('.bigtext .htop .hnum')).toContain('flex-direction:column');
    expect(rule('.bigtext .hgo')).toContain('position:static');
  });
});

describe('a name with something beside it', () => {
  // The body breaks long words anywhere, which lets a name shrink to a letter: the number then keeps its place and the name
  // is broken in two. Here the name is as wide as its longest word, and what is beside it goes under it when both do not fit.
  it.each([
    ['.exh', '.exh .exw'],
    ['.akhd', '.akn'],
    ['.mfood', '.mfood .mn'],
    ['.exl li', '.exl li>span:nth-child(2)'],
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
  it('the arrow of a food the AI found keeps its place at the end of the row', () => {
    expect(rule('.akch')).toContain('flex:none');
    expect(rule('.akch')).toContain('align-self:center');
  });
  it('the number of steps, "Remove" and "Ingredients" are never broken either', () => {
    expect(rule('.stsum>div:first-child>b')).toContain('white-space:nowrap');
    expect(rule('.stsum')).toContain('flex-wrap:wrap');
    expect(rule('.akq')).toContain('flex-wrap:wrap');
    expect(rule('.akx')).toContain('white-space:nowrap');
    expect(rule('.sec2')).toContain('flex-wrap:wrap');
    // "1 / 9 of 19 sets" at the largest text on a 360 px phone
    expect(rule('.sp1')).toContain('flex-wrap:wrap');
    expect(rule('.sp1>b')).toContain('white-space:nowrap');
    expect(rule('.sp1>span')).toContain('white-space:nowrap');
  });
});

describe('the macro columns at the largest text', () => {
  it('stand one under the other, each tube with its words under it, so that Protein never breaks in two', () => {
    expect(rule('.hugetext .nmac')).toContain('flex-direction:column');
    expect(rule('.hugetext .mtra span')).toContain('flex-basis:auto'); // "43 of 125 g" has a line to itself again
    expect(rule('.hugetext .mc')).toContain('grid-template-columns:auto minmax(0,1fr)'); // and the dials of an opened dish
  });
});

describe('the four meals and what was eaten', () => {
  it('keep a name in one piece: "Breakfast" broke before its last letter at 320 px, and stand two and two at large text', () => {
    expect(rule('.pln')).toContain('white-space:nowrap');
    expect(rule('.pln')).toMatch(/font-size:calc\(min\(var\(--fs-note\) \* var\(--ts,1\), [\d.]+vw\) \/ var\(--ts,1\)\)/);
    expect(rule('.mealp')).toContain('grid-template-columns:repeat(4,minmax(0,1fr))');
    expect(rule('.bigtext .mealp')).toContain('grid-template-columns:repeat(2,minmax(0,1fr))');
    expect(rule('.bigtext .pln')).toContain('font-size:var(--fs-note)');
  });
  it('give a name the room of the picture at large text, never that of the person’s own photo', () => {
    for (const t of ['.tight', '.bigtext']) expect(rule(`${t} .served .ofrow`), t).toBe('display:none');
  });
});

describe('a section label with a note beside it', () => {
  it('"03 / Training" stays on one line: the note goes under it when both do not fit', () => {
    expect(rule('.sec')).toContain('flex-wrap:wrap');
  });
});

describe('a food in the search and quick lists', () => {
  it('has its calories under the name at every text size ("Chapati/Roti" broke before its last letters)', () => {
    expect(rule('.rq .ri')).toContain('grid-template-columns:minmax(0,1fr)');
    for (const d of ['grid-row:auto', 'grid-column:1', 'text-align:left']) expect(rule('.rq .ri .dots'), d).toContain(d);
    // the number and its unit never part, and in the food log they stand beside each other: "82" over "kcal" was the only place that drew it so
    expect(src('views/food.ts')).toContain("calories(val(v, 'kcal'), '&nbsp;')");
    expect(calories(145, '&nbsp;')).toBe('145&nbsp;calories');
    expect(rule('.ri .num small')).not.toContain('display:block');
    expect(rule('.ri .num')).toContain('white-space:nowrap');
    expect(src('views/foodlog.ts')).toContain("'kcal'))}<small>&nbsp;kcal</small></span>");
    expect(src('views/food.ts')).not.toContain('style="display:block');
  });
});

describe('the line under the calories', () => {
  it('puts what was eaten and the target on two lines where one is too narrow for both, and breaks neither', () => {
    expect(rule('.hends')).toContain('flex-wrap:wrap');
    expect(rule('.hends>span')).toContain('white-space:nowrap');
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
  it('puts the protein, carbs and fat in one line of words under them, never "29 g / carbs"', () => {
    expect(src('views/edit.ts')).toContain('factLine(macroFacts(d.v))');
    expect(src('foodlog.ts')).toContain("n.replace(' ', '&nbsp;')");
  });
});

describe('two boxes beside each other', () => {
  it('stay level when the label over one of them takes two lines', () => {
    // "Servings" and "Cooked / weight (g)" at large text: the second box stood lower than the first.
    for (const g of ['.form', '.rgrid', '.evals', '.pexf']) expect(css, g).toMatch(new RegExp(`(^|,)\\${g}>label[,{][^}]*justify-content:flex-end`, 'm'));
  });
});


describe('the button that adds what the AI found', () => {
  it('has where it goes on a line of its own, under "Add 1,613 calories"', () => {
    expect(rule('.fput .btn small')).toContain('display:block');
    expect(src('views/ai.ts')).toContain('<small>to ${esc(whereLabel(A.slot, dayOf(), today()))}</small></span>`');
  });
});

describe('the numbers of a food', () => {
  it('are written as in Edit food: "2,52 / 5" stood in a box of its own on a 360 px phone', () => {
    for (const f of ['food', 'edit', 'dish']) expect(src(`views/${f}.ts`), f).toMatch(/<small> kcal<\/small><\/p>\s*<p class="akmacl num">\$\{(?:noAmount \? '[^']+' : )?factLine\(macroFacts\((?:d\.)?v\)\)\}<\/p>`/);
    expect(css).not.toMatch(/\.nutri\b/);
  });
});

describe('boxes to type in', () => {
  it('the amount of a food the AI found leaves room for "Remove" at 320 px', () => {
    // It grows with the text, or "140" is cut off at twice the size; at 320 px wide, minus, the box and plus still fit in one row.
    expect(rule('.akq .estep input')).toContain('width:calc(min(96px,28vw) * min(var(--ts,1),1.55))');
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
    // in Settings the second row of three fills its width too
    expect(rule('.hab .chips.tdays')).toContain('grid-template-columns:repeat(12,minmax(0,1fr))');
    expect(rule('.hab .chips.tdays>.chip:nth-child(n+5)')).toBe('grid-column:span 4');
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

describe('Train at a large text size', () => {
  it('gives what was done today the whole width: "about 40 kc / al" broke at 320 px', () => {
    expect(rule('.hugetext .tdone')).toContain('flex-wrap:wrap');
    expect(rule('.hugetext .tdt')).toContain('flex:1 0 100%');
    expect(rule('.hugetext .tdt')).toContain('order:1'); // under the tick and the arrow, which stay beside each other
  });
  it('puts Add set, How to and Change under each other', () => {
    expect(rule('.exdo')).toContain('grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) minmax(0,1fr)');
    expect(rule('.exdo>.ghost')).toContain('min-height:48px');
    expect(rule('.bigtext .exdo')).toContain('grid-template-columns:minmax(0,1fr)');
  });
  // The coach stands under the name of the next workout, so the two never meet (31 December 2026; beside it the name ran over an arm).
  it('gives the next workout its name first, then the coach, then its exercises, whose weights go under their names', () => {
    const src = readFileSync('src/views/nextup.ts', 'utf8');
    expect(src.indexOf('class="tnh"')).toBeLessThan(src.indexOf('class="tnman"'));
    expect(src.indexOf('class="tnman"')).toBeLessThan(src.indexOf('class="tnl"'));
    expect(css).toContain('.bigtext .tnl button{flex-wrap:wrap}');
  });
  it('gives the rest clock of a workout the whole width: beside the coach it ran into the question under it', () => {
    expect(css).toContain('.bigtext .rests .srest{position:relative;width:100%;');
    expect(css).toContain('.bigtext .rests .exstage .manbox,.bigtext .rests .exstage .show{display:none}');
  });
});

describe('a number and its unit', () => {
  it('stay on one line', () => {
    expect(withUnits('Poha 220 g, curd 210 g, milk 1.5 kg, 200 ml')).toBe('Poha 220\u00a0g, curd 210\u00a0g, milk 1.5\u00a0kg, 200\u00a0ml');
    expect(withUnits('rest 3 min · 45 s')).toBe('rest 3\u00a0min · 45\u00a0s');
  });
  it('also in the lines a day is full of', () => {
    // "about 1,470 calories and 92 / g protein left"
    for (const [file, line] of [['menudish', 'export const dishFacts'], ['favrow', 'const facts'], ['settings', 'calories and ${t.protein}']]) {
      const l = src(`views/${file}.ts`).split('\n').find((x) => x.includes(line))!;
      expect(l, line).toMatch(/&nbsp;g(?: |&nbsp;)protein/);
      expect(l, line).not.toMatch(/\} g protein/);
    }
    expect(src('views/checkin.ts').match(/<p class="ckw">\$\{withUnits\(w\)\}<\/p>/g)).toHaveLength(1);
  });
  it("also in the targets of the three dials, a favourite and the finisher", () => {
    expect(src('views/todaybits.ts')).toContain('">of ${max}&nbsp;g</span></span>');
    expect(src('views/favrow.ts')).toContain('&nbsp;kcal</b>');
    expect(src('views/train.ts')).toContain('about 5&nbsp;km/h');
  });
  it('and in the sentences around the targets', () => {
    // "under your 2,100 / kcal target", "a good pace. 1 / kg a week", "1 large mug (250 ml) 250 / g"
    expect(src('views/today.ts')).toContain('withUnits(`${+toGo.toFixed(1)} kg to\\u00a0go`)');
    expect(src('views/settings.ts')).toContain('0.5&nbsp;kg a week is a good pace. 1&nbsp;kg a week is hard to keep up.');
    expect(src('views/settings.ts')).toMatch(/return `<p class="note">\$\{withUnits\(/);
    expect(src('views/train.ts')).toContain('Use ${kg}&nbsp;kg for');
    expect(src('views/recipe.ts')).toMatch(/return withUnits\(`\$\{fmt\(val\(v, 'kcal'\)\)\} kcal, /); // also written as plain text, so never &nbsp;
    expect(rule('.chip small')).toContain('white-space:nowrap');
    // The buttons of a food's amounts, in both sheets.
    for (const f of ['food', 'edit']) expect(src(`views/${f}.ts`), f).toContain('${chipText(l, g)}</button>');
    expect(chipText('1 large mug (250 ml)', 250)).toBe('1 large mug (250\u00a0ml) <small>250 g</small>');
    // "1 glass, 200 / ml", in a row and under a tile
    expect(src('views/food.ts')).toContain('esc(withUnits(amountShort(f!,');
    expect(src('views/progress.ts').match(/ \$\{p\.(start|goal)Kg\}&nbsp;kg</g)).toHaveLength(2);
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
    // At 320 px and 150% text "3+" had a line of its own.
    const css = readFileSync('src/styles.css', 'utf8');
    for (const sel of ['.rirq']) {
      const r = css.match(new RegExp(`\\n${sel.replace(/\./g, '\\.')}(?:,[^{]*)?\\{([^}]*)\\}`))?.[1] ?? '';
      expect(r, sel).toMatch(/display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
      expect(css, sel).toMatch(new RegExp(`${sel.replace(/\./g, '\\.')}[ >]\\.chip\\{min-width:0;`));
    }
  });
  it('and the two people of the first question are cut off at the edge of the screen: a page wider than the phone slides sideways', () => {
    expect(css).toMatch(/\n\.askt\{[^}]*overflow:hidden/);
  });
  it('and the longest words stay whole: a dish’s number goes under its words, and a large heading is held to the width', () => {
    // The device check of 31 December 2026 found “pomegranate” broken in two at 320 px; the same look at 200% text found six more.
    expect(css).toMatch(/@media\(max-width:349px\)\{\.xrt\{display:block\}/);
    for (const at of ['.hugetext .xrn small', '.hugetext .kv', '.hugetext .wfacts,.hugetext .dcard .wfacts', '.bigtext .sheet-h h2:not(.long)'])
      expect(css.split('\n').find((l) => l.startsWith(`${at}{`)), at).toMatch(/font-size:calc\(min\([^)]*\) \* var\(--ts,1\), [\d.]+vw\) \/ var\(--ts,1\)\)/);
  });
});
