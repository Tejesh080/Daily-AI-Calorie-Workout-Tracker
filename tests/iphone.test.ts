import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../src/state';
import { standIn } from './page';

// The website on an iPhone, in Safari and opened from the Home Screen. Found on 22 December 2026 by using it in Safari's
// own engine: names broke in two with room to spare, the point of "82.3" hung below its line, "Download backup" would
// have locked the Home Screen app, and nothing said that what is typed in Safari does not go along to the Home Screen.
standIn();
let app: typeof import('../src/app');
let native: typeof import('../src/native');
let settings: typeof import('../src/views/settings'), welcome: typeof import('../src/views/welcome');
let food: typeof import('../src/views/food');
let quick: typeof import('../src/views/quick');
beforeAll(async () => {
  app = await import('../src/app');
  native = await import('../src/native');
  settings = await import('../src/views/settings');
  welcome = await import('../src/views/welcome');
  food = await import('../src/views/food');
  quick = await import('../src/views/quick');
});

/** What a browser says about itself. Only browsers on an iPhone or iPad have `standalone`: true from the Home Screen. */
const iphone = { standalone: false, maxTouchPoints: 5 };
const homeScreen = { standalone: true, maxTouchPoints: 5 };
const mac = { standalone: false, maxTouchPoints: 0 };
const android = { maxTouchPoints: 5, vibrate: () => true };
const on = (nav: Record<string, unknown>) => void vi.stubGlobal('navigator', nav);
const css = readFileSync('src/styles.css', 'utf8');
const plain = (h: string) => h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

beforeEach(() => {
  const s = defaultState();
  s.profile = { sex: 'm', age: 30, heightCm: 178, startKg: 100, goalKg: 90, activity: 1.55, pace: 0.5, diet: 'veg' };
  app.setState(s);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  standIn();
});

describe('drawn in Safari', () => {
  it('keeps a name on one line when it fits', () => {
    // Safari's `pretty` evens out every line of a text, not only the last: "Upper body A" over its day read "Upper / body A".
    // hanging-punctuation is known to Safari alone, so other browsers keep a name from ending on one lone word.
    expect(css).toContain('@supports (hanging-punctuation:first){li,small,b{text-wrap-style:auto}.cues li{text-wrap-style:pretty}}');
    expect(css.indexOf('@supports (hanging-punctuation:first)')).toBeGreaterThan(css.indexOf('p,li,.note,.hint,small,b{text-wrap-style:pretty}'));
  });
  it('puts the point and the unit of a big number on the line of its digits', () => {
    // A digit hides what is above and below it, and an inline-block that hides something has its line at its bottom edge.
    expect(css).toMatch(/\n\.dcol\{[^}]*display:inline-flex/);
    expect(css).not.toMatch(/\n\.dcol\{[^}]*display:inline-block/);
  });
});

// Found the same evening in the engine of iOS 17, and in the style sheet an iPhone brings along itself.
describe('an iPhone with an older iOS', () => {
  it('can read the code: before iOS 16.4 one pattern that looks back stops the whole app, which then said "This browser is too old"', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => `src/${f}`); // prettier-ignore
    expect(files.length).toBeGreaterThan(60);
    const back = [...files, 'supabase/functions/ai-food/sanitize.ts'].filter((f) => /\(\?<[=!]/.test(readFileSync(f, 'utf8')));
    expect(back).toEqual([]);
  });
  it('keeps the calories and the ring in their card', () => {
    // The rows were stretched to a height measured before the ring had its size: the number stood over the card below.
    expect(css).toMatch(/\n\.htop\{[^}]*display:grid[^}]*align-content:start/);
  });
  it('draws the boxes to type in as the app does: a date box had a width of its own there, the search box no magnifier and a blue ring', () => {
    // Only in Safari (see "keeps a name on one line"): on Android a date box keeps the arrow the phone draws in it.
    expect(css).toContain('\n@supports (hanging-punctuation:first){input,select,textarea{-webkit-appearance:none;appearance:none}input::-webkit-date-and-time-value{text-align:left}}');
    expect(/\ninput,select,textarea\{([^}]*)\}/.exec(css)![1]).not.toContain('appearance');
    // A list to choose from loses its arrow with that, so each one stands in a `.pick`, which has the app's own, or lies
    // over a pill that shows the choice and an arrow (`.pickp`).
    const views = readdirSync('src/views').map((f) => readFileSync(`src/views/${f}`, 'utf8')).join('');
    expect(views.match(/<select/g)).toHaveLength(1);
    expect(views).toMatch(/<span class="chip pickp"><span aria-hidden="true">[^`]*?\$\{chevDown\}<select/);
  });
  it('turns the calorie card dark or light with the phone', () => {
    // iOS 17 keeps the first colours of a gradient that has light-dark() in it: black letters stood on a dark grey card until
    // the app was opened again. The build writes light-dark() out as colours that change with the phone, but not inside
    // `@supports (color:light-dark(…))`, so nothing may stand in one.
    expect(css).not.toMatch(/@supports \(color:light-dark\([^)]*\)\)\{/);
    // What changes with the mode is one flat colour; the shading over it is the same white and black in both.
    expect(css).toMatch(/\n\.hero\{background:linear-gradient\((?:rgba\([\d.,]+\)(?: \d+%)?,?)+\),light-dark\(#161715,#F3F0E7\);/);
    // The channel of a meter is its own flat colour too, with the same shade over it in both.
    expect(css).toMatch(/\.track\{[^}]*background:linear-gradient\(180deg,rgba\([\d.,]+\),rgba\([\d.,]+\) 60%\),var\(--well\)/);
    expect(css).toMatch(/\n\.hero\{--card:[^}]*--track:var\(--hero-track\)/);
  });
  it('keeps what a food gives inside its card', () => {
    // On iOS 15 a line across a whole row was measured as if it never wrapped when it stood on the baseline of that row:
    // "8.2 g fibre, 1.1 g sugar, 2.4 g saturated fat" ran past the edge of the Nutrients sheet.
    for (const line of ['small', '.facts']) expect(css).toMatch(new RegExp(`\\n\\.ri ${line.replace('.', '\\.')}\\{grid-column:1/-1;align-self:start`)); // prettier-ignore
  });
  it('stands no name of a grid on a baseline: drawn a second time, iOS 15 let it run into the calories beside it', () => {
    // Found on 23 December 2026: opening a meal in the food log drew "Chocolate Flavoured Coconut Water 1,0450 kcal".
    // At the top of the row, with lines of the same height, name and number stand on one line all the same.
    const grids = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*display:grid[^{}]*)\}/g)];
    expect(grids.length).toBeGreaterThan(30);
    expect(grids.filter((m) => /align-(items|content|self):[^;]*baseline/.test(m[2])).map((m) => m[1].trim())).toEqual([]);
    expect(css).toMatch(/\n\.ri\{[^}]*align-items:start/);
    expect(css).toMatch(/\n\.ri b\{[^}]*line-height:1\.25;font-size:var\(--fs-body\)/);
    expect(css).toMatch(/\n\.ri \.num\{font-size:var\(--fs-body\);line-height:1\.25/);
  });
  it('keeps the page as wide as the phone behind an open sheet: the date nobody sees in the calendar button stuck out of it', () => {
    // The box over the button is 42 px wide and its date longer. On iOS 15 the page was 449 px wide on a phone of 390.
    expect(css).toMatch(/\n\.wkpick input\{[^}]*overflow:hidden/);
  });
  it('lets the light on the glass fade to a white nobody sees: Safari before 15.4 mixed in the black of `transparent`, a grey band', () => {
    const fades = css.match(/[a-z-]+-gradient\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g)!;
    expect(fades.length).toBeGreaterThan(20);
    expect(fades.filter((g) => /--gl-(spec|sheen)|rgba\(255,255,255/.test(g) && /\btransparent\b/.test(g))).toEqual([]);
  });
});

describe('a finger on an iPhone', () => {
  it('sees a button go down: Safari shows that only on a page that listens for touches', () => {
    const heard = () => {
      const on: [string, unknown][] = [];
      vi.stubGlobal('document', { addEventListener: (what: string, _f: unknown, o: unknown) => on.push([what, o]) });
      native.showPresses();
      return on;
    };
    on(android);
    expect(heard()).toEqual([]);
    for (const nav of [iphone, homeScreen]) {
      on(nav);
      expect(heard()).toEqual([['touchstart', { passive: true }]]);
    }
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/\nshowPresses\(\);/);
  });
});

describe('a backup and a food log on an iPhone', () => {
  let clicks: string[] = [],
    kept: string[] = [];
  const saved = () => native.saveText('cals-and-reps-backup-2026-12-22.json', '{"v":1}', 'application/json');
  beforeEach(() => {
    clicks = [];
    kept = [];
    vi.stubGlobal('document', { createElement: () => ({ click() { clicks.push((this as { download?: string }).download ?? ''); }, remove() {} }), body: { appendChild() {} } }); // prettier-ignore
    vi.stubGlobal('URL', { createObjectURL: () => (kept.push('blob:1'), 'blob:1'), revokeObjectURL: () => void kept.pop() });
  });
  const share = (answer: () => Promise<void>) => {
    const got: { files: File[]; title?: string }[] = [];
    return { got, canShare: (d: { files?: File[] }) => !!d.files?.length, share: (d: { files: File[] }) => (got.push(d), answer()) };
  };

  it('goes to the share sheet, where "Save to Files" is, as the file it is', async () => {
    const s = share(async () => {});
    on({ ...homeScreen, ...s });
    expect(await saved()).toBe('shared');
    expect(s.got).toHaveLength(1);
    const [f] = s.got[0].files;
    expect([f.name, f.type, await f.text()]).toEqual(['cals-and-reps-backup-2026-12-22.json', 'application/json', '{"v":1}']);
    expect(clicks, 'a download opens over the Home Screen app and leaves no way back').toEqual([]);
  });
  it('takes a closed share sheet for "no", without a word', async () => {
    on({ ...homeScreen, ...share(() => Promise.reject(Object.assign(new Error('closed'), { name: 'AbortError' }))) });
    expect(await saved()).toBe('cancelled');
    expect(clicks).toEqual([]);
  });
  it('says so when the share sheet did not open, instead of downloading over the app', async () => {
    on({ ...homeScreen, ...share(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }))) });
    await expect(saved()).rejects.toThrow('no');
    expect(clicks).toEqual([]);
  });
  it('downloads where files cannot be shared, and everywhere else, and keeps the file until it has been read', async () => {
    vi.useFakeTimers();
    const s = share(async () => {});
    for (const nav of [homeScreen, { ...android, ...s }, { ...mac, ...s }]) {
      on(nav);
      clicks = [];
      kept = [];
      expect(await saved()).toBe('downloaded');
      expect(clicks).toEqual(['cals-and-reps-backup-2026-12-22.json']);
      // Safari asks first, and reads the file after the answer.
      await vi.advanceTimersByTimeAsync(30_000);
      expect(kept).toEqual(['blob:1']);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(kept).toEqual([]);
    }
    expect(s.got).toEqual([]);
  });
  it('the button says what happens', () => {
    on(iphone);
    expect(settings.settingsAll()).toContain('data-act="export">Save backup<');
    on(android);
    expect(settings.settingsAll()).toContain('data-act="export">Download backup<');
  });
});

describe('the arrow of a row', () => {
  // The new card for the Home Screen had one without a size: in Safari it took the whole row (26 December 2026).
  it('has a size of its own wherever it stands', () => {
    expect(readFileSync('src/styles.css', 'utf8')).toMatch(/\nsvg\.go\{flex:none;width:18px;height:18px;/);
  });
});

describe('Safari and the Home Screen app keep their data apart', () => {
  it('the start page has the sign-in and nothing about the Home Screen: signed in, everything comes along there', () => {
    for (const nav of [iphone, homeScreen, android, mac]) {
      on(nav);
      expect(welcome.vWelcome()).not.toContain('Home Screen');
    }
  });
  it('on Today is one row that can be put away: how to keep a log that is in no account, and in Safari the Home Screen', async () => {
    const { homeCard, cookiesCome } = await import('../src/views/homecard');
    on(iphone);
    expect(plain(homeCard())).toMatch(/Sign in to keep your log/); // signed out, nothing would come along
    expect(homeCard()).toContain('data-act="homelater" aria-label="Not now"');
    for (const nav of [homeScreen, android, mac]) {
      on(nav);
      expect(plain(homeCard())).toMatch(/Sign in to keep your log It is on this phone only/);
    }
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'calsandreps-auth' ? '{}' : null), setItem: () => {}, removeItem: () => {} });
    expect(homeCard()).toBe(''); // signed in, there is nothing to say
    on(iphone);
    expect(plain(homeCard())).toMatch(/Put it on your Home Screen/);
    vi.stubGlobal('localStorage', undefined);
    // Apple copies cookies to the Home Screen since iOS 17.2.
    expect(['Version/17.1 Mobile', 'Version/16.6', 'Version/17.2', 'Version/18.0', 'Version/27.2', 'no version'].map((x) => cookiesCome(x))).toEqual([false, false, true, true, true, true]);
  });
  it('promises that they stay signed in only while a code for the Home Screen lies in this browser', async () => {
    const { comesAlong } = await import('../src/views/homecard');
    on(iphone);
    const say = (cookie: string, user = true) => {
      vi.stubGlobal('document', { cookie });
      vi.stubGlobal('localStorage', { getItem: () => (user ? '{}' : null), setItem: () => {}, removeItem: () => {} });
      return comesAlong();
    };
    const code = `other=1; handover=${'ab12'.repeat(16)}`;
    expect(say(code)).toBe('You stay signed in there, and everything you logged comes along.');
    for (const none of ['', 'handover=', 'other=1']) expect(say(none)).toBe('Sign in there with the same Google account, and everything you logged is there.');
    expect(say(code, false)).toBe('What you typed here does not come along, unless you sign in first.');
  });
  it('Settings says how to move what is already there', () => {
    on(iphone);
    expect(plain(settings.settingsAll())).toMatch(/The browser may delete all of it after a week without a visit\. Sign in with Google first: your account keeps it, and the app on your Home Screen has it too\./);
    for (const nav of [homeScreen, android, mac]) {
      on(nav);
      expect(settings.settingsAll()).not.toContain('Home Screen');
    }
  });
  it('says when to back up: a Home Screen app has no browser data to clear, but goes with its icon', () => {
    for (const [nav, when] of [[homeScreen, 'delete the app'], [iphone, 'clear browser data'], [android, 'clear browser data']] as const) {
      on(nav);
      expect(settings.settingsAll()).toContain(`Sign in with Google or save a backup before you change phones or ${when}. The website counts anonymous page views, nothing from your log.`);
    }
  });
  it('the welcome can put a backup back, so nobody has to make up an answer to get to Settings', () => {
    on(android);
    const h = welcome.vWelcome();
    expect(h).toMatch(/<button type="button" class="link" data-act="pickfile" data-k="importf">Restore a backup<\/button>/);
    expect(h).toMatch(/<input id="importf" type="file" accept="application\/json,\.json" hidden>/);
  });
});

describe('only what this phone can do', () => {
  it('offers the vibration switch only where something can vibrate', () => {
    on(android);
    expect(settings.settingsAll()).toContain('data-act="haptoggle"');
    for (const nav of [iphone, homeScreen, mac]) {
      on(nav);
      expect(settings.settingsAll()).not.toContain('data-act="haptoggle"');
    }
  });
  it('has no reminders on an iPhone, where the website cannot show one', () => {
    on(android);
    expect(settings.settingsAll()).toContain('<h2>Reminders</h2>');
    for (const nav of [iphone, homeScreen]) {
      on(nav);
      expect(settings.settingsAll()).not.toContain('<h2>Reminders</h2>');
    }
  });
  it('says "Type barcode" where no camera can read one', () => {
    on(iphone); // without mediaDevices; with a camera it scans with a reader of ours (ownscanner.test.ts)
    expect(quick.quickSheet().body).toContain('Type barcode');
    expect(quick.quickSheet().body).not.toContain('Scan barcode');
    food.setQuery('');
    expect(food.foodSheet().body).toContain('aria-label="Type barcode"');
    vi.stubGlobal('window', Object.assign(window, { BarcodeDetector: class {} }));
    on({ ...android, mediaDevices: { getUserMedia() {} } });
    expect(quick.quickSheet().body).toContain('Scan barcode');
    expect(food.foodSheet().body).toContain('aria-label="Scan barcode"');
  });
});
