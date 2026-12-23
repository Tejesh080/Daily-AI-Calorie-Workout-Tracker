import { readdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testerTransport } from '../src/ai';
import { lookupBarcode } from '../src/foods';
import { checkTester } from '../src/tester';
import { numEms } from '../src/views/todaybits';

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

// 23 December 2026, after the owner asked why the app looked different on a friend's phone.
describe('the same look on a phone with an older browser', () => {
  it('the calorie card is in the other colour, black on a light page and cream on a dark one', () => {
    // It was kept plain before light-dark() (Chrome 123, iOS 17.5), though the build translates it for older browsers.
    expect(css).not.toContain('@supports (color:light-dark(');
    expect(value('.hero', '--card')).toEqual(['light-dark(#141513,#F1EEE5)']);
    expect(value('.hero', '--ink')).toEqual(['light-dark(#F2F1EA,#141513)']);
  });
  it('the picture and the video of an exercise have a height before Chrome 88 and iOS 15, which brought aspect-ratio', () => {
    // Everything in the box is laid over it, so without that line it was 0 px high and nothing of it showed.
    expect(value('.player', 'aspect-ratio')).toEqual(['16/9']);
    expect(value('.player::before', 'padding-top', '@supports not (aspect-ratio:1)')).toEqual(['56.25%']);
  });
});

// Found on 22 December 2026 by walking through the app in Chrome 80: it reported no error, and drew this wrong.
describe('what Chrome 80 draws differently without a word', () => {
  it('the chart on Progress watches its frame: the size of an empty picture is that of what is in it, so it was never drawn', () => {
    const src = readFileSync('src/views/progress.ts', 'utf8');
    expect(src).toMatch(/ro\.observe\(\$\('#tfig'\)!?\)/);
    expect(src).not.toMatch(/ro\.observe\(s\)/);
  });
  it('the bars of a nutrient stand in a frame with a height of its own, or their share of it is nothing', () => {
    expect(value('.ntbars', '--h')).toEqual(['110px']);
    expect(value('.ntbars', 'height')).toEqual(['var(--h)']);
    expect(value('.ntb>span', 'height')).toEqual(['var(--h)']);
  });
  it('"Log to today" has the whole row: its column had no width, and the words stood letter under letter', () => {
    expect(value('.meal>div:last-child', 'grid-column')).toEqual(['1/-1']);
  });
  it('a heading in a row leaves the space beside it to the row ("Lunch1:15 pm")', () => {
    expect(value('.card .mtt h3', 'margin')).toEqual([]);
    expect(value('.card .mtt h3', 'margin-top')).toEqual(['0']);
    expect(value('.card .mtt h3', 'margin-bottom')).toEqual(['0']);
  });
  it('more room above a label or a heading in Edit food is added to the space of its column, not put in place of it', () => {
    // its own margin above took the space away before Chrome 84: "Amount (g)" stood 4 px under the name's box, not 14
    for (const [s, room] of [['.eamt', '4px'], ['.eh', '10px']]) {
      expect(value(s, 'margin'), s).toEqual([]);
      expect(value(s, 'margin-top'), s).toEqual([]);
      expect(value(s, 'padding-top'), s).toEqual([room]);
    }
  });
  it('the calories left fit beside the ring before Chrome 105, which brought cqi: the last digit was cut at 320 px with large text', () => {
    const size = value('.hero .big,.wrh .big', 'font-size').at(-1)!; // the welcome's daily target stands beside the same ring
    /** The size in px for a page this wide, at this text size, for this number. */
    const at = (vw: number, ts: number, n: string) =>
      runInNewContext(size.replace(/^calc/, '').replace(/var\(--fs-hero\)/g, '60').replace(/var\(--ts,1\)/g, `${ts}`).replace(/var\(--w,2\.74\)/g, `${numEms(n)}`).replace(/([\d.]+)vw/g, (_, x) => `${(+x * vw) / 100}`).replace(/(\d)px/g, '$1'), { min: Math.min }) as number;
    for (const [vw, ts, n] of [[320, 1, '1,470'], [320, 1.5, '1,470'], [320, 2, '12,470'], [360, 2, '1,470'], [360, 1, '12,470']] as [number, number, string][]) {
      const room = vw - 32 - 38 - 14 - 108 * Math.min(ts, 1.15); // the page, the card, the space and the ring
      expect(at(vw, ts, n) * ts * numEms(n), `${vw} px, text ${ts}, ${n}`).toBeLessThanOrEqual(room + 0.5);
    }
    expect(at(448, 1, '1,470')).toBe(60);
  });
  it('nothing counts on a space that may not be there: the letters of the week slipped under the bars', () => {
    expect(value('.ntaxis', 'margin-top')).toEqual([]);
    expect(value('.ntaxis', 'top')).toEqual(['-6px']);
    // what pushes the three bars down to one line is not the bar's own margin, which would take the place of the space
    expect(value('.mc .track', 'margin-top')).toEqual([]);
    expect(value('.mc .num', 'margin-bottom')).toEqual(['auto']);
    // and a number at the end of its row stays there, though the bar comes after it
    expect(value('.mi>small:not(:last-child)', 'margin-right')).toEqual(['0']);
  });
  it('every button that is a grid of several parts has a plain row too: before Chrome 83 a button is no grid', () => {
    // the block asks for selector(), which came with the same version
    const src = [...readdirSync('src/views').filter((f) => f.endsWith('.ts')).map((f) => `src/views/${f}`), 'index.html'].map((f) => readFileSync(f, 'utf8')).join('\n');
    // "<${k ? 'button' : 'div'} class=" is a button too
    const onButtons = new Set([...src.matchAll(/<(?:button|\$\{[^}]*'button'[^}]*\})[^>]*?class="([^"]*)"/g)].flatMap((m) => m[1].replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)));
    const one = all.flatMap((r) => r.sel.split(',').map((sel) => ({ ...r, sel: sel.trim() })));
    const said = (r: Rule, prop: string) => r.decls.filter(([p]) => p === prop).map(([, v]) => v).at(-1);
    const grids = one.filter((r) => !r.at.length && said(r, 'display') === 'grid' && said(r, 'place-items') !== 'center' && /^\.[\w-]+$/.test(r.sel) && onButtons.has(r.sel.slice(1))).map((r) => r.sel);
    expect(grids).toEqual(expect.arrayContaining(['.htop', '.nmac', '.nline', '.ownn', '.lift', '.ri', '.exb']));
    const instead = one.filter((r) => r.at.join() === '@supports not selector(a)');
    for (const g of new Set(grids)) expect(instead.filter((r) => r.sel === g).map((r) => said(r, 'display')).join(''), g).toMatch(/^(?:flex|block)$/);
  });
});

describe('a rule a browser cannot read, which it leaves out whole', () => {
  it('is never one that matters: before Chrome 88 there is no :where(), no :is() and no list in :not()', () => {
    // The space between two cards was set with :where(), so on those phones every card touched the next one.
    expect(all.filter((r) => /:where\(|:is\(|:not\([^)]*,/.test(r.sel)).map((r) => r.sel)).toEqual([]);
    expect(value('section.wrap>.card+.card', 'margin-top')).toEqual(['12px']);
  });
  it('and :has(), from Chrome 105, only sets what the screen can do without', () => {
    expect(all.filter((r) => r.sel.includes(':has(')).map((r) => r.sel)).toEqual(['.qgrid:has(.qt:last-child:nth-child(odd))', 'label:has(>input[type=file]:focus-visible)']);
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

// Android 8 to 10 came with a browser part from before Chrome 80, which cannot read the app's code at all. The splash
// screen never hides by itself, so a phone that never updated it showed the logo forever.
describe('a phone whose browser part cannot read the app at all', () => {
  const src = () => readFileSync('public/old.js', 'utf8');
  /** Runs the script in a stand-in page and says what happened. */
  const page = (o: { native?: boolean; modules?: boolean; android?: string; iphone?: boolean; own?: string } = {}) => {
    const heard: ((e: { message: string }) => void)[] = [];
    const native: string[] = [];
    const said = { textContent: '' };
    const view = { innerHTML: '<p class="boot">Loading…</p>', getAttribute: (k: string) => (k === 'data-old' ? (o.own ?? null) : null), getElementsByTagName: (k: string) => (k === 'p' ? [said] : []) };
    const body = { attrs: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attrs[k] = v; } };
    const doc = {
      body,
      createElement: () => (o.modules === false ? {} : { noModule: false }),
      getElementById: (id: string) => (id === 'view' ? view : null),
      querySelector: (q: string) => (q === '#view .boot' && view.innerHTML.includes('class="boot"') ? {} : null),
    };
    const win = {
      addEventListener: (k: string, f: (e: { message: string }) => void) => { if (k === 'error') heard.push(f); },
      ...(o.native ? { Capacitor: { nativePromise: (p: string, m: string) => (native.push(`${p}.${m}`), Promise.resolve()) } } : {}),
    };
    runInNewContext(src(), { window: win, document: doc, navigator: o.iphone ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 12_5 like Mac OS X)', standalone: false } : { userAgent: `Mozilla/5.0 (Linux; Android ${o.android ?? '10'}; K)` } });
    return { view, body, native, said, fail: (message: string) => heard.forEach((f) => f({ message })) };
  };

  it('says what to update, and takes the logo away', () => {
    const p = page({ native: true });
    expect(p.view.innerHTML).toContain('Loading…');
    p.fail('Uncaught SyntaxError: Unexpected token ?');
    expect(p.view.innerHTML).toContain('This phone needs an update first');
    expect(p.view.innerHTML).toContain('Nothing you logged is lost');
    expect(p.view.innerHTML).toContain('https://play.google.com/store/apps/details?id=com.google.android.webview');
    expect(p.native).toEqual(['SplashScreen.hide']);
    expect(p.body.attrs['data-tab']).toBe('welcome'); // no tab bar: none of it works
  });

  it('names Chrome before Android 10, where Chrome draws the screens of other apps', () => {
    const p = page({ native: true, android: '9' });
    p.fail('Uncaught SyntaxError: Unexpected token ?');
    expect(p.view.innerHTML).toContain('https://play.google.com/store/apps/details?id=com.android.chrome');
    expect(p.view.innerHTML).not.toContain('com.google.android.webview');
  });

  it('speaks of the browser on the website, and knows one from before 2017 at once', () => {
    const p = page({ modules: false });
    expect(p.view.innerHTML).toContain('This browser is too old');
    expect(p.view.innerHTML).not.toContain('play.google.com');
    expect(p.native).toEqual([]);
  });

  it('says on an iPhone where its update is: Safari has none of its own', () => {
    const p = page({ iphone: true });
    p.fail('SyntaxError: Invalid regular expression: invalid group specifier name');
    expect(p.view.innerHTML).toContain('This phone needs an update first');
    expect(p.view.innerHTML).toContain('Settings, General, Software Update');
    expect(p.view.innerHTML).toContain('Nothing you logged is lost');
    expect(p.view.innerHTML).not.toMatch(/Android|Chrome|Play Store|browser/);
  });

  // The page for deleting an account is no app: "open Cals and Reps again" and "nothing you logged is lost" say nothing there.
  it('says a page’s own words where the page is not the app, as text and never as code', () => {
    const own = 'This browser is too old to show this page. <b>Update it</b>, or open the page on another phone.';
    const p = page({ own });
    p.fail('Uncaught SyntaxError: Unexpected token ?');
    expect(p.view.innerHTML).toContain('This browser is too old');
    expect(p.view.innerHTML).not.toContain('Nothing you logged is lost');
    expect(p.view.innerHTML).not.toContain('<b>');
    expect(p.said.textContent).toBe(own);
    expect(readFileSync('delete-account.html', 'utf8')).toMatch(/<main id="view" data-old="[^"<>]+">/);
    expect(readFileSync('delete-account.html', 'utf8')).toMatch(/<script src="\/old\.js"><\/script>\s*<script type="module"/);
  });

  it('stays out of the way of an app that runs', () => {
    const p = page({ native: true });
    p.view.innerHTML = '<h2>Today</h2>';
    p.fail('Uncaught SyntaxError: Unexpected token } in JSON at position 4'); // an error in the app itself, much later
    expect(p.view.innerHTML).toBe('<h2>Today</h2>');
    const q = page({ native: true });
    q.fail('Uncaught TypeError: x is not a function');
    expect(q.view.innerHTML).toContain('Loading…');
    expect([...p.native, ...q.native]).toEqual([]);
  });

  it('is a plain script those browsers can read, loaded beside the app and stored for offline', () => {
    expect(readFileSync('index.html', 'utf8')).toMatch(/<script src="\/old\.js"><\/script>\s*<script type="module"/);
    expect(readFileSync('public/sw.js', 'utf8')).toMatch(/const CORE = \[[^\]]*'\.\/old\.js'/);
    const code = src().replace(/'[^'\n]*'/g, "''").replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(/=>|`|\b(?:const|let|class|async)\b|\?\.|\?\?/);
  });
});

describe('the space between things before Chrome 84, which brought it for rows and columns', () => {
  // Two cards touched, "Back to search" and "Edit recipe" read as one word, and "0" stood on "of 19 sets".
  type Rule = { selectorText?: string; style?: Record<string, string>; cssRules?: Rule[] };
  const rule = (selectorText: string, style: Record<string, string>): Rule => ({ selectorText, style });
  const run = (chrome: string, knowsGap: boolean, cssRules: Rule[]) => {
    const added: string[] = [];
    const doc = {
      getElementById: () => null, querySelector: () => null,
      createElement: () => ({ noModule: true, style: {}, scrollHeight: knowsGap ? 1 : 0 }),
      body: { appendChild() {}, removeChild() {}, setAttribute() {} },
      styleSheets: [{ cssRules, insertRule: (r: string, at: number) => { expect(at).toBe(added.length); added.push(r); } }],
    };
    runInNewContext(readFileSync('public/old.js', 'utf8'), { window: { addEventListener() {} }, document: doc, navigator: { userAgent: `Mozilla/5.0 (Linux; Android 10; K) Chrome/${chrome}.0.0.0 Mobile` } });
    return added;
  };
  const sheet = [
    rule('.stack', { display: 'flex', flexDirection: 'column', rowGap: '12px', columnGap: '12px' }),
    rule('.row, .links', { display: 'flex', rowGap: '4px', columnGap: '10px' }),
    rule('.grid', { display: 'grid', rowGap: '8px', columnGap: '8px' }),
    rule('.tight', { display: 'flex', rowGap: '0px', columnGap: '0px' }),
    rule('.pill', { marginLeft: 'auto' }),
    rule('.tile', { display: 'flex', flexDirection: 'column', rowGap: '10px', columnGap: '10px' }),
    rule('.tile:last-child', { display: 'flex', flexDirection: 'row', rowGap: '12px', columnGap: '12px' }), // the last of an odd number lies down
    { cssRules: [rule('.wide', { display: 'flex', columnGap: '5px' })] }, // inside a question about the browser or the screen
  ];

  it('is given as margins, which any rule of the app itself still wins over', () => {
    const added = run('80', false, sheet);
    expect(added).toContain('.stack>*+*{margin-top:12px}');
    expect(added).toContain('.row>*:not(:last-child){margin-right:10px}'); // on the right, so a line that wraps starts at the edge
    expect(added).toContain('.links>*:not(:last-child){margin-right:10px}');
    expect(added.filter((r) => /grid|tight|pill|wide/.test(r))).toEqual([]); // a grid had its space all along
  });

  it('turns with a tile that lies down: "Log an activity" touched its picture and stood lower than it', () => {
    const added = run('80', false, sheet);
    expect(added).toContain('.tile>*+*{margin-top:10px}');
    expect(added).toContain('.tile:last-child>*:not(:last-child){margin-right:12px}');
    expect(added).toContain('.tile:last-child>*+*{margin-top:0}');
    // the script reads one rule at a time, so a rule that turns a column into a row says that it is one, and its space
    const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const turned = [...css.matchAll(/([^{}]+)\{([^{}]*(?:flex-direction:row(?=;|$)|flex-flow:row)[^{}]*)\}/g)];
    expect(turned.length).toBeGreaterThan(5);
    for (const [, s, body] of turned) expect(body, s.trim()).toMatch(/display:(?:inline-)?flex[\s\S]*gap:|gap:[\s\S]*display:(?:inline-)?flex/);
  });
  it('gives a row that is turned into a column its space as well: "kcal left" touched the number over it', () => {
    const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const down = [...css.matchAll(/([^{}]+)\{([^{}]*flex-direction:column[^{}]*)\}/g)].filter(([, , body]) => /(?:^|;)(?:row-)?gap:/.test(body));
    expect(down.length).toBeGreaterThan(20);
    for (const [, s, body] of down) expect(body, s.trim()).toMatch(/display:(?:inline-)?flex/);
  });
  it('keeps the order of the stylesheet, where the later of two equal rules wins', () => {
    const added = run('80', false, [rule('.row', { display: 'flex', columnGap: '10px' }), rule('.sb', { display: 'flex', columnGap: '4px' })]);
    expect(added.indexOf('.row>*:not(:last-child){margin-right:10px}')).toBeLessThan(added.indexOf('.sb>*:not(:last-child){margin-right:4px}'));
  });
  it('gives the lines of a row that wraps their space too: the kinds of activity touched each other', () => {
    const added = run('80', false, [
      rule('.chips', { display: 'flex', rowGap: '8px', columnGap: '8px' }),
      rule('.chips.wrapc', { flexWrap: 'wrap' }), // says neither what it is nor its space
      rule('.legend', { display: 'flex', flexWrap: 'wrap', rowGap: '4px', columnGap: '14px' }),
      rule('.name', { display: 'flex', flexWrap: 'wrap', rowGap: '0px', columnGap: '8px' }),
      rule('.chips.amt', { display: 'grid', rowGap: '8px', columnGap: '8px' }), // four equal cells, with a space of their own
    ]);
    // half above and half below, so a single line stays in the middle
    expect(added).toContain('.chips.wrapc>*{margin-top:calc(8px / 2);margin-bottom:calc(8px / 2)}');
    expect(added).toContain('.legend>*{margin-top:calc(4px / 2);margin-bottom:calc(4px / 2)}');
    expect(added.filter((r) => r.startsWith('.name>*{'))).toEqual([]);
    expect(added).toContain('.chips.amt>*{margin:0}');
  });
  it('puts space between a picture and the words beside it, which are not counted as a part', () => {
    const added = run('80', false, sheet);
    // never smaller for it: where there are no words, as in the button with three dots, the margins squeezed it to a speck
    expect(added).toContain('.row>svg:only-child{margin-left:10px;margin-right:10px;flex-shrink:0}');
    expect(added.filter((r) => /button>svg/.test(r))).toEqual([]); // "+" and "Add a workout" stood at the two ends of the button
  });
  it('finds no bare words beside another part of a row, which no margin can move away: "+ Glass250 ml"', () => {
    // Every screen looked at in Chrome 80: these three were the only ones left, so their words are a part of their own.
    const today = readFileSync('src/views/today.ts', 'utf8');
    for (const w of ['+ Glass', '+ Bottle']) expect(today).toMatch(new RegExp(`data-act="h2oadd"[^>]*><span>\\${w}</span> <small>`));
    expect(readFileSync('src/views/remind.ts', 'utf8')).toContain('<label class="rmat"><span>At</span><input type="time"');
  });
  it('puts an icon back in the middle of its button, which was no grid before Chrome 83', () => {
    expect(run('80', false, [rule('.x', { display: 'grid', justifyItems: 'center', alignItems: 'center' })])).toContain('.x>svg:only-child{margin:auto}');
  });
  it('is left alone where the browser gives it', () => {
    expect(run('84', true, sheet)).toEqual([]);
    expect(run('142', true, sheet)).toEqual([]);
  });
});
