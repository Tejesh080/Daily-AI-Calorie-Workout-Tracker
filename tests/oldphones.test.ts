import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testerTransport } from '../src/ai';
import { lookupBarcode } from '../src/foods';
import { checkTester } from '../src/tester';

// Phones whose browser part (Android System WebView) was never updated. Found on 22 December 2026 by using the app in
// Chrome 88 and 104: a long sheet filled the page past the top of the screen, search box and Close with it, and nothing
// scrolled. The sheet's height was in dvh, which came with Chrome 108, and the line before it in vh did not step in: a
// line with a var() in it that turns out wrong is not skipped, it leaves the property with nothing at all.

interface Rule { at: string[]; sel: string; decls: [string, string][] }
/** Every rule of the stylesheet, with the at-rules around it. */
function rules(css: string): Rule[] {
  const out: Rule[] = [], open: { prelude: string; body: string }[] = [];
  let word = '', quote = '';
  for (const c of css) {
    if (quote) { word += c; if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") { word += c; quote = c; continue; }
    if (c === '{') { open.push({ prelude: word.slice(word.lastIndexOf(';') + 1).trim(), body: '' }); word = ''; continue; }
    if (c !== '}') { word += c; continue; }
    const r = open.pop()!;
    const decls = word.split(/;(?![^(]*\))/).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()] as [string, string]).filter(([p, v]) => p && v);
    if (decls.length && !r.prelude.startsWith('@')) out.push({ at: open.map((o) => o.prelude), sel: r.prelude, decls });
    word = '';
  }
  return out;
}
const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const all = rules(css);
const value = (sel: string, prop: string, at = '') => all.filter((r) => r.sel === sel && (r.at.at(-1) ?? '') === at).flatMap((r) => r.decls).filter(([p]) => p === prop).map(([, v]) => v);

describe('a phone whose browser part was never updated', () => {
  it('keeps the top of a long sheet on the screen before Chrome 108, which brought dvh', () => {
    expect(value(':root', '--vh')).toEqual(['100vh']);
    expect(value(':root', '--vh', '@supports (height:100dvh)')).toEqual(['100dvh']);
    expect(value('.sheet-p', 'max-height')).toEqual(['calc(var(--vh) - 48px - var(--safe-t))']);
    expect(value('body.kbd .sheet-p', 'max-height')).toEqual(['calc(var(--vh) - var(--kb,0px) - 16px - var(--safe-t))']);
  });

  it('puts a size those browsers do not know behind a question whether they do', () => {
    const bare = all.filter((r) => !r.at.some((a) => a.startsWith('@supports ('))).flatMap((r) => r.decls.filter(([, v]) => /\d(?:[dsl]v[hwib]|[dsl]vmin|[dsl]vmax|cq[hwib]|cqmin|cqmax)\b/.test(v)).map(([p, v]) => `${r.sel} {${p}:${v}}`));
    expect(bare).toEqual([]);
  });

  it('still draws every ring, bar and button before Chrome 111, which brought color-mix', () => {
    // Words keep the colour of the words around them, which reads fine; a fill or a line would not be drawn at all.
    const drawn = /^(background|background-color|background-image|stroke|fill)$/;
    const none = '@supports not (color:color-mix(in srgb,red,blue))';
    const back = new Set(all.filter((r) => r.at.at(-1) === none).flatMap((r) => r.sel.split(',').flatMap((s) => r.decls.map(([p, v]) => (expect(v).not.toContain('color-mix('), `${s.trim()} {${p}}`)))));
    const need = all.filter((r) => !r.at.some((a) => a.startsWith('@supports'))).flatMap((r) => r.decls.filter(([p, v]) => drawn.test(p) && v.includes('color-mix(')).flatMap(([p]) => r.sel.split(',').map((s) => `${s.trim()} {${p}}`)));
    expect(need.length).toBeGreaterThan(10);
    expect(need.filter((x) => !back.has(x))).toEqual([]);
  });
});

describe('asking a server before Chrome 103, which brought AbortSignal.timeout', () => {
  const made = AbortSignal.timeout;
  beforeEach(() => {
    vi.useFakeTimers();
    (AbortSignal as { timeout?: unknown }).timeout = undefined;
  });
  afterEach(() => {
    AbortSignal.timeout = made;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const answer = (status: number, body: unknown) => (() => Promise.resolve(new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;
  // Never answers. When its time is up an older browser says AbortError, whatever the reason was.
  const never = ((_u: unknown, init?: RequestInit) => new Promise((_ok, no) => init?.signal?.addEventListener('abort', () => no(new DOMException('The user aborted a request.', 'AbortError'))))) as typeof fetch;

  it('reads a meal, and says when the AI took too long: both read as "You\'re offline"', async () => {
    const roti = { name: 'Roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high' };
    expect((await testerTransport('u', 'k', 'c', answer(200, { items: [roti], left: 4 }))({ text: '2 rotis' })).items).toHaveLength(1);
    const slow = expect(testerTransport('u', 'k', 'c', never)({ text: '2 rotis' })).rejects.toMatchObject({ code: 'provider', message: 'The AI took too long to answer. Try again, or search instead.' });
    await vi.advanceTimersByTimeAsync(70_000);
    await slow;
  });

  it('checks a tester code: a right one read as "No connection"', async () => {
    expect(await checkTester('open-sesame-4821', answer(400, { error: 'input' }), 'u', 'k')).toEqual({ r: 'ok' });
    const slow = checkTester('open-sesame-4821', never, 'u', 'k');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await slow).toEqual({ r: 'failed' });
  });

  it('gives up on a barcode after 15 seconds, instead of "Looking up…" for minutes', async () => {
    vi.stubGlobal('fetch', never);
    const slow = expect(lookupBarcode('8901058000290')).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(15_000);
    await slow;
  });
});

describe('what phone browsers learned later than Chrome 80, the oldest the app is built for', () => {
  // The build turns newer ways of writing into older ones, but adds no missing calls.
  const NEWER = /\bAbortSignal\.(?:timeout|any)\b|\bstructuredClone\(|\.randomUUID\b|\.replaceAll\(|\.at\(-|\bObject\.(?:hasOwn|groupBy)\b|\.findLast(?:Index)?\(|\.to(?:Sorted|Reversed|Spliced)\(|\bPromise\.(?:any|withResolvers)\b|\.checkVisibility\(|\.replaceChildren\(/;
  it('is used only through src/util.ts, which has an older way for it', () => {
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : f.name.endsWith('.ts') ? [`${d}/${f.name}`] : []));
    const used = files('src').filter((f) => f !== 'src/util.ts').flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l, i) => (NEWER.test(l.replace(/\/\/.*$/, '')) ? `${f}:${i + 1}` : '')).filter(Boolean));
    expect(used).toEqual([]);
  });
});
