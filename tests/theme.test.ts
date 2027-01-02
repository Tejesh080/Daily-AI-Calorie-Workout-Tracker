import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Android WebView can report a light colour scheme even in dark mode, so the app's activity sets
// <html data-theme>. Old WebViews without light-dark() use the fallback colours, which must follow it too.
const css = readFileSync('src/styles.css', 'utf8');
const fallback = css.slice(css.indexOf('@supports not (color:light-dark('));

function varsIn(rule: string) {
  return Object.fromEntries([...rule.matchAll(/(--[\w-]+):([^;}]+)/g)].map((m) => [m[1], m[2].trim()]));
}
function block(selector: string) {
  const start = fallback.indexOf(selector + '{');
  expect(start, `${selector} rule in the old WebView fallback`).toBeGreaterThan(-1);
  return varsIn(fallback.slice(start, fallback.indexOf('}', start)));
}

describe('old WebView colour fallback', () => {
  it('uses the dark colours when the app says the theme is dark', () => {
    const media = block('@media(prefers-color-scheme:dark){:root:not([data-theme=light])');
    expect(Object.keys(media).length).toBeGreaterThan(10);
    expect(block(':root[data-theme=dark]')).toEqual(media);
  });
});
