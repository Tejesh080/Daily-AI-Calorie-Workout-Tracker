import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { statBlock, statGrid } from '../src/views/statblock';

const read = (f: string) => readFileSync(f, 'utf8');
const css = read('src/styles.css');

// One way to show a number: the same block on Progress, Meals and Settings (audit C3).
describe('the stat block', () => {
  it('draws number, grey unit and grey label, with a tick only when the target is reached', () => {
    const b = statBlock('5', 'of 7', 'days logged', { hit: true });
    expect(b).toContain('<b class="num">5</b>');
    expect(b).toContain('<span class="sbu"> of 7</span>');
    // after the words and never without the last of them, or it would stand alone on a second line
    expect(b).toMatch(/<small class="sbl">days <span class="nw">logged <svg[^>]*>.*<\/svg><\/span><\/small>/);
    expect(css).toContain('.nw{white-space:nowrap}');
    expect(statBlock('5', 'of 7', 'days logged')).not.toContain('<svg');
    expect(statBlock('5', '', 'x')).not.toContain('sbu');
  });
  it('puts blocks in a grid of 2 or 4 columns', () => {
    expect(statGrid(['<div></div>'], 2)).toContain('class="sbg c2"');
    expect(statGrid([], 4)).toContain('class="sbg c4"');
  });
  // On Progress ten numbers were as large as each other, and the weight, which the screen is about, was one of them
  // (two reviewers, 23 December 2026).
  it('has a quieter size for numbers that are read after the one the screen is about', () => {
    expect(statGrid(['x'], 2, true)).toBe('<div class="sbg c2 q">x</div>');
    expect(css).toMatch(/\n\.sbg\.q \.stb b\{font-size:calc\(var\(--fs-head\) \* min\(var\(--ts,1\),1\.5\) \/ var\(--ts,1\)\);letter-spacing:-\.02em/);
    expect(read('src/views/checkin.ts').match(/\], 2, true\)\}/g)).toHaveLength(1);
    expect(read('src/views/progress.ts').match(/statGrid\(\[.*\], 2, true\)/g)).toHaveLength(1);
    // Where the numbers are what the card is for, they stay large.
    for (const f of ['meals', 'settings']) expect(read(`src/views/${f}.ts`), f).not.toMatch(/, 2, true\)/);
  });
  it('has one rule set: a big number, a small grey unit and label, hairlines, no box', () => {
    const at = (sel: string) => css.match(new RegExp(`\\n${sel.replace(/[.[\]>+()]/g, '\\$&')}\\{([^}]*)\\}`))?.[1] ?? '';
    expect(at('.stb b')).toMatch(/font-size:calc\(min\(var\(--fs-big\), 9vw\) \/ var\(--ts,1\)\)/); // 32 px, a little less on a 320 px page
    expect(at('.sbu')).toMatch(/font-size:calc\(var\(--fs-note\) \* min\(var\(--ts,1\),1\.5\) \/ var\(--ts,1\)\)/);
    expect(at('.sbu')).toMatch(/color:var\(--mute\)/);
    expect(at('.stb')).not.toMatch(/background|border-radius/);
    expect(css).toContain('.sbg.c2>.stb:nth-child(n+3){border-top:1px solid var(--line)}');
  });
});

describe('where numbers are shown', () => {
  const progress = read('src/views/progress.ts'),
    checkin = read('src/views/checkin.ts'),
    meals = read('src/views/meals.ts'),
    settings = read('src/views/settings.ts');
  it('uses the stat block on the weigh-ins card, check-in card, Meals totals and the targets', () => {
    expect(progress).toContain('statGrid(');
    expect(checkin).toContain('statBlock(');
    expect(meals).toContain('statGrid(');
    expect(settings).toContain('statGrid(');
    for (const old of ['class="stats"', 'class="ckgrid"', 'class="nutri"']) {
      expect(progress + checkin + meals + settings, old).not.toContain(old);
    }
  });
  it('says "of", never a slash, between a count and its total', () => {
    expect(checkin).not.toMatch(/<span>\/\$?\{?/);
    expect(checkin).not.toContain('/7');
    expect(checkin).toContain("'of 7'");
  });
  it('uses a real minus sign and a grey unit for weigh-in changes', () => {
    expect(progress).toContain('signedKg(cur - p.startKg)');
    expect(progress).not.toMatch(/`-\$\{/);
  });
  it('leads a meal card with calories, and shows its protein in sage underneath', () => {
    expect(meals).toMatch(/<div class="mn"><b>\$\{fmt\(val\(m\.v, 'kcal'\)\)\}<span class="sbu"> kcal<\/span><\/b>/);
    expect(meals).toContain('class="mp"');
    expect(css).toMatch(/\n\.meal \.mn \.mp\{[^}]*--pro/);
  });
});

describe('one name per thing in the stat blocks', () => {
  it('labels calories as calories, never energy', () => {
    for (const f of ['src/views/meals.ts', 'src/views/settings.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toContain("'energy'");
    }
  });
});
