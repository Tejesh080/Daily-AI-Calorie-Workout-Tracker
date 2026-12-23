import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles.css', 'utf8');
const rule = (sel: string) => css.split('\n').find((l) => l.startsWith(sel + '{')) ?? '';
const root = css.slice(css.indexOf(':root{'), css.indexOf('}', css.indexOf(':root{')));
const px = (name: string) => +(new RegExp(`--${name}:\\s*(\\d+)px`).exec(css)?.[1] ?? NaN);

describe('page end clears the fixed bars', () => {
  it('names the bar heights as variables', () => {
    for (const n of ['tab-h', 'rest-h', 'rest-h-big', 'bar-gap']) expect(px(n), n).toBeGreaterThan(0);
    expect(root).toContain('--tab-h');
  });
  it('the tab bar variable covers the tab bar (min-height 52 + padding 12 + border 1)', () => {
    expect(px('tab-h')).toBeGreaterThanOrEqual(65);
  });
  it('the page end padding is built from the variables, not magic numbers', () => {
    expect(rule('body')).toMatch(/padding-bottom:calc\(var\(--tab-h\)[^;]*var\(--safe-b\)\)/);
    expect(rule('body.resting')).toMatch(/var\(--rest-top\)/);
    expect(rule('.tight body.resting')).toMatch(/var\(--rest-top-big\)/);
  });
  it('the rest bar sits on the tab bar and the end of the page clears the rest bar at normal and big text', () => {
    expect(css).toMatch(/--rest-top:calc\(var\(--tab-h\) \+ var\(--rest-h\)[^;]*\)/);
    expect(css).toMatch(/--rest-top-big:calc\(var\(--tab-h\) \+ var\(--rest-h-big\)[^;]*\)/);
    expect(px('rest-h-big')).toBeGreaterThan(px('rest-h'));
    expect(rule('.rest')).toContain('bottom:calc(var(--tab-h) +');
  });
  /** What the page keeps free at the bottom when something is scrolled into view, over the tab bar's height and the phone's own bar. */
  const free = +css.match(/html\{scroll-padding:80px 0 calc\(var\(--tab-h\) \+ (\d+)px \+ var\(--safe-b\)\)/)![1];
  it('whatever is scrolled into view, by a tick or by the keyboard, stops clear of the tab bar', () => {
    // The capsule floats 10 px off the edge, and a focus ring reaches 4 px out of its control.
    expect(css).toMatch(/\n\.tabs\{[^}]*bottom:calc\(10px/);
    expect(free).toBeGreaterThanOrEqual(10 + 4 + 8);
  });
  it('and of the rest bar while it shows, sets, the reps question and Finish included', () => {
    for (const [pre, top, h] of [['', 'rest-top', 'rest-h'], ['.tight ', 'rest-top-big', 'rest-h-big']] as const) {
      const all = ['#view button', '#view input', '#view a', '.set', '.rirq', '.sfin'].map((s) => `${pre}body.resting ${s}`).join(',');
      expect(css).toContain(`${all}{scroll-margin-bottom:calc(var(--${top}) - var(--tab-h) - 10px)}`);
      const end = +root.match(/--end-gap:(\d+)px/)![1];
      // over the tab bar: the bar's own two gaps and its height, against the page's free room and this margin
      expect(free + px(h) + px('bar-gap') + end - 10).toBeGreaterThanOrEqual(px('bar-gap') + 10 + px(h) + 12);
    }
  });
  /** What counts in the end: the last value a selector gets for a property, as pixels with the variables worked out. */
  const lastPx = (sel: string, prop: string) => {
    const all = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === sel));
    const value = all.map((m) => m[2].match(new RegExp(`(?:^|;)${prop}:([^;]+)`))?.[1]).filter(Boolean).pop();
    expect(value, `${sel} ${prop}`).toMatch(/^calc\([^*/]*\)$/);
    return [...value!.matchAll(/var\(--([\w-]+)\)|(\d+)px/g)].reduce((n, m) => n + (m[2] ? +m[2] : m[1].startsWith('safe-') || m[1] === 'dock' ? 0 : px(m[1])), 0);
  };
  it('a message during a rest stands clear of the rest bar', () => {
    // Found on 22 December 2026: the bar had moved up 10 px with the floating tab bar and the messages had not, so
    // they were 2 px apart. Measured from where the bar stands now, at its full height.
    const bar = lastPx('.rest', 'bottom');
    expect(bar).toBe(86); // 66 of tab bar, which floats 10 over the edge, and 10 between the two
    expect(lastPx('body.resting .toast', 'bottom') - (bar + px('rest-h'))).toBeGreaterThanOrEqual(8);
    expect(lastPx('.tight body.resting:not(.locked) .toast', 'bottom') - (bar + px('rest-h-big'))).toBeGreaterThanOrEqual(8);
  });
  it('on an iPhone the tab bar, the rest bar and the messages stand nearer to the edge together, and the page keeps its room', () => {
    // An iPhone gives 34 px to its home bar. On top of all of it, half a line of text showed under the tab bar.
    expect(css.indexOf('--dock:var(--safe-b);'), 'the usual place comes before the one for iPhones').toBeGreaterThan(-1);
    expect(css.indexOf('--dock:max(')).toBeGreaterThan(css.indexOf('--dock:var(--safe-b);'));
    expect(css).toMatch(/@supports \(hanging-punctuation:first\)\{:root\{--dock:max\(0px,var\(--safe-b\) - 20px\)\}\}/);
    for (const sel of ['.tabs', '.rest', 'body.resting .toast', '.tight body.resting:not(.locked) .toast']) {
      const last = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(',').some((s) => s.trim() === sel) && /(?:^|;)bottom:/.test(m[2])).pop()!;
      expect(last[2], sel).toMatch(/(?:^|;)bottom:calc\([^;]*var\(--dock\)\)/);
    }
    expect(css).toContain('body{padding-bottom:calc(var(--tab-h) + 54px + var(--safe-b))}');
  });
  it('the rest bar keeps its buttons beside the clock, so it is never higher than that', () => {
    // Found on 22 December 2026: at 200% text the buttons were as large as 30 px. On a page 320 px wide "Skip" went to
    // a row of its own, and with a rest of 10 minutes ("10:00") it did from 130% up: a bar of 141 px, under the message.
    // They grow with the text to 1.5 times, and with the page: 5.6% of it is 18 px at 320, which leaves 13 px beside "10:00".
    expect(rule('.rest button')).toContain('font-size:calc(min(var(--fs-body) * min(var(--ts,1), 1.5), 5.6vw) / var(--ts,1))');
  });
  it('nor does the button at the foot of a sheet hide what the keyboard is on', () => {
    const foot = css.match(/\.ef input,\.ef button,\.ef summary,[^{]*\{scroll-margin-bottom:calc\((\d+)px \+ var\(--safe-b\)\)\}/)!;
    expect(foot[0]).toMatch(/\.akfix input,\.akfix button,\.aklist button,\.aklist input,\.aklist textarea,\.evals input,\.estep input,\.estep button,\.ailbl input,\.akslot button/);
    // 48 of button, 22 and 28 of room around it; the sheet's own scroll-padding adds 12
    expect(+foot[1] + 12).toBeGreaterThanOrEqual(48 + 28);
  });
  it('a sheet\'s scroll area ends with room below its last control', () => {
    expect(rule('.sheet-b')).toMatch(/padding:6px 16px calc\(\d+px \+ var\(--safe-b\)\)/);
  });
});
