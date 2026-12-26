// The page's security policy (index.html, which the Android app relies on) must allow every outside service the
// app talks to, and the website's header (vercel.json) must allow the same, or features break silently: web
// crash reports were blocked this way until 28 November 2026.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG_URL } from './csp-helpers';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const meta = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] };
const header = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy')!.value;

const directive = (csp: string, name: string) => (csp.split(';').map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name) ?? []).slice(1);
const allows = (sources: string[], url: string) => {
  const host = new URL(url).hostname;
  return sources.some((s) => s === `https://${host}` || (s.startsWith('https://*.') && host.endsWith(s.slice('https://*'.length))));
};

describe('the security policy', () => {
  it('is in the page itself, so the Android app has one', () => {
    expect(meta).toMatch(/default-src 'self'/);
    // No inline or outside scripts. The barcode reader of src/scan.ts is WebAssembly, which has to be allowed by name.
    for (const csp of [meta, header]) expect(directive(csp, 'script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
    expect(directive(meta, 'object-src')).toEqual(["'none'"]);
  });

  it.each(CONFIG_URL)('lets the app reach %s', (url) => {
    expect(allows(directive(meta, 'connect-src'), url)).toBe(true);
    expect(allows(directive(header, 'connect-src'), url)).toBe(true);
  });

  it('lets technique videos play, on the website and through the Android relay page', () => {
    for (const u of ['https://www.youtube-nocookie.com/embed/x', 'https://calsandreps.vercel.app/yt.html']) expect(allows(directive(meta, 'frame-src'), u)).toBe(true);
    expect(allows(directive(header, 'frame-src'), 'https://www.youtube-nocookie.com/embed/x')).toBe(true);
  });

  it('allows the same outside services on the website as in the app', () => {
    expect(directive(header, 'connect-src')).toEqual(directive(meta, 'connect-src'));
  });
});
