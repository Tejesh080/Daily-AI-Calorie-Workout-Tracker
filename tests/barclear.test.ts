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
  it('nor does the button at the foot of a sheet hide what the keyboard is on', () => {
    const foot = css.match(/\.ef input,\.ef button,\.ef summary,[^{]*\{scroll-margin-bottom:calc\((\d+)px \+ var\(--safe-b\)\)\}/)!;
    expect(foot[0]).toMatch(/\.akfix input,\.akfix button,\.aklist button,\.aklist input,\.aklist textarea,\.aklinks button,\.akslot button/);
    // 48 of button, 22 and 28 of room around it; the sheet's own scroll-padding adds 12
    expect(+foot[1] + 12).toBeGreaterThanOrEqual(48 + 28);
  });
  it('a sheet\'s scroll area ends with room below its last control', () => {
    expect(rule('.sheet-b')).toMatch(/padding:6px 16px calc\(\d+px \+ var\(--safe-b\)\)/);
  });
});
