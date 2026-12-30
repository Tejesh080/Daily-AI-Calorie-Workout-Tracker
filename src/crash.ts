// Error reports with Sentry, so that a fault on somebody's phone is seen and mended. They are off until the person turns
// them on. What a report may say is decided in src/crash-clean.ts, which builds it from nothing. This file is loaded with
// the app: it knows whether anything may be sent, which screens were looked at, and what went wrong before the reporter
// itself was loaded.
import type { Moment, What } from './crash-clean';

const DSN = (import.meta.env?.VITE_SENTRY_DSN as string | undefined) ?? 'https://e70799f8fd9bb065a9ee0e51846c41b4@o4512123750055936.ingest.us.sentry.io/4512493584187392';

// Chrome keeps ten lines of a stack, often too few to see where it began.
Error.stackTraceLimit = 50;

let lib: typeof import('./crash-sdk') | null = null;
let loading = false;
type Kind = 'android' | 'web';
/** Whether the person said yes; null until their settings are read. */
let wanted: boolean | null = null;
/** The kind of phone, once the app has started and reports may begin. */
let app: Kind | null = null;
/** The screens looked at, and what went wrong before the reporter was there: whether anything caught it, and the screens then. In memory only. */
let screens: string[] = [];
let early: [e: unknown, uncaught: boolean, screens: string[], what?: What][] = [];
/** The kinds of silent fault that were reported in this run: one of each is enough. */
const told = new Set<What>();
/** That the person said yes, once more beside the database: the one fault that hides their answer is a database that does not open. */
const YES = 'cutto90.reports';
/** Reports that wait for a connection (src/crash-sdk.ts). */
export const WAITING = 'cutto90.waiting';
/** localStorage, or null where the browser allows none. */
function noted<T>(f: (l: Storage) => T): T | null {
  try {
    return f(localStorage);
  } catch {
    return null;
  }
}

/**
 * Whether this person wants errors reported: only when they said so. Who was never asked has not said yes, and with no
 * profile the welcome is about to ask.
 */
export const crashWanted = (s: { profile?: unknown; prefs?: { crash?: boolean } }) => !!s.profile && s.prefs?.crash === true;

/** What the build wrote into the page: its version, where it runs, and the number of an Android build (vite.config.ts). */
const build = () => (document.querySelector('meta[name=build]')?.getAttribute('content') ?? '').split(' ');
/** Whether a report could be sent from here at all: from what people really use, not from a preview or a copy on a computer. */
/** Where this build runs: production, test-app, preview or development (vite.config.ts). */
export const stage = () => build()[1];
export const canReport = () => ['production', 'test-app'].includes(stage());

/** The screen in front, by its name in the code ("progress food", "today > weight"). The last ten say how an error was reached. */
export function noteScreen(name: string) {
  if (wanted === false || screens[screens.length - 1] === name) return;
  screens.push(name);
  if (screens.length > 10) screens.shift();
}

/** What the app knows of the moment, or null while nothing may be sent. */
function now(): Moment | null {
  if (!wanted || !app) return null;
  const [release, env, dist] = build();
  return { release, env, dist, app, screens: screens.slice(), base: location.origin + location.pathname.replace(/[^/]*$/, ''), agent: navigator.userAgent, online: navigator.onLine !== false };
}

/** Loads the reporter once the app has started and the person has said yes. */
function load() {
  if (!wanted || !app || loading || !canReport()) return;
  loading = true;
  import('./crash-sdk')
    .then((S) => {
      S.initSentry(DSN, now, WAITING);
      lib = S;
      const since = screens;
      for (const [e, uncaught, then, what] of early) {
        screens = then;
        S.report(e, uncaught, what);
      }
      screens = since;
      early = [];
    })
    .catch(() => {
      // Reporting must never break the app. A file that did not arrive is asked for again with the next yes.
      loading = !!lib;
    });
}
/** The app has started: reports may begin, for who wants them. */
export function startCrashReports(kind: Kind) {
  app = kind;
  load();
}
/**
 * The saved data did not open, so the person's answer cannot be read. It is the fault that matters most: it goes by the yes
 * that is noted beside the database.
 */
export function noteClosed(e: unknown, kind: Kind) {
  if (!noted((l) => l.getItem(YES))) return;
  wanted = true;
  noteFault('database', e);
  startCrashReports(kind);
}
/** Goes by the person's settings, at the start, from the switch and with other data. A no stops sending at once and forgets what waited. */
export function letCrashReports(on: boolean) {
  wanted = on;
  if (on) noted((l) => l.getItem(YES) || l.setItem(YES, '1'));
  else {
    early = [];
    screens = [];
    noted((l) => (l.removeItem(YES), l.removeItem(WAITING)));
  }
  load();
}

/**
 * Reports an error: kept until reporting has loaded (at most five), sent straight away after that. This is the only way
 * in: the Sentry client listens to nothing by itself. `uncaught`: nothing in the app caught it.
 */
export function noteError(e: unknown, uncaught = false, what?: What) {
  if (wanted === false) return;
  if (lib) lib.report(e, uncaught, what);
  else if (early.length < 5) early.push([e, uncaught, screens.slice(), what]);
}
/**
 * A fault that the person hardly notices, or that the app has answered in its own way: a save the database refused, a part
 * that did not load. One of each kind in a run. On the website without a connection nothing can load, which is no fault.
 */
export function noteFault(what: What, e: unknown) {
  if (wanted === false || told.has(what)) return;
  if ((what === 'part' || what === 'foods') && app !== 'android' && navigator.onLine === false) return;
  told.add(what);
  noteError(e, false, what);
}
