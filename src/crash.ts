// Crash reports with Sentry, so bugs on real phones get seen and fixed.
// Only what's needed to fix a crash is sent: the error, its stack, the app version, the screen and the phone's
// browser. Never food logs, weights, names, typed text or anything personal; scrub() enforces that. Off in
// development and previews, and the user can switch it off in Settings.
import type { ErrorEvent, Breadcrumb } from '@sentry/browser';

const DSN = (import.meta.env?.VITE_SENTRY_DSN as string | undefined) ?? 'https://e70799f8fd9bb065a9ee0e51846c41b4@o4512123750055936.ingest.us.sentry.io/4512493584187392';

type SentryLib = typeof import('./crash-sdk');
let lib: SentryLib | null = null;
let starting: Promise<void> | null = null;
let wanted = true;
/** The app version and kind of phone, once the app has started and reporting may begin. */
let ready: [release: string, platform: 'android' | 'web'] | null = null;
const early: unknown[] = [];

/** Strips anything personal from an event before it leaves the phone. Exported for tests. */
export function scrub(e: ErrorEvent): ErrorEvent | null {
  if (!wanted) return null;
  delete e.user;
  delete e.extra;
  delete e.server_name;
  if (e.request) e.request = { url: pageOnly(e.request.url) };
  if (e.breadcrumbs) e.breadcrumbs = e.breadcrumbs.filter((b) => b.category === 'navigation').map((b) => ({ ...b, data: { from: pageOnly(b.data?.from), to: pageOnly(b.data?.to) } }));
  for (const ex of e.exception?.values ?? []) if (ex.value) ex.value = maskNumbers(ex.value);
  if (e.message) e.message = maskNumbers(e.message);
  return e;
}
/** Keeps only the screen name from an address: "https://x/#today?k=1" becomes "#today". */
export function pageOnly(url: unknown): string {
  if (typeof url !== 'string') return '';
  const hash = url.indexOf('#');
  return hash >= 0 ? url.slice(hash).split('?')[0] : '/';
}
/** Error messages sometimes quote what was typed; long numbers (weights, phone numbers, ids) become "#". */
export const maskNumbers = (s: string) => s.replace(/\d+\.\d+|\d{3,}/g, '#');
const keepCrumb = (b: Breadcrumb) => (b.category === 'navigation' ? b : null);

/**
 * Whether this copy of the app may send reports. The Android app always runs at https://localhost, so localhost
 * only means a development server on the website.
 */
export function reportsAllowed(hostname: string, platform: 'android' | 'web') {
  if (platform === 'android') return true;
  return !/^(localhost|127\.0\.0\.1)$|claude|anthropic/i.test(hostname);
}

/**
 * Whether this phone should send reports. A save from before the switch existed has no choice stored and keeps
 * reporting on; a new install is asked at the end of set-up, so until then (no profile yet) nothing is sent.
 */
export const crashWanted = (s: { profile: unknown; prefs: { crash?: boolean } }) => s.prefs.crash === undefined ? !!s.profile : s.prefs.crash;

/** Starts crash reporting in the background after the app has loaded. Safe to call more than once. */
export function startCrashReports(enabled: boolean, release: string, platform: 'android' | 'web') {
  wanted = enabled;
  ready = [release, platform];
  const host = typeof location !== 'undefined' ? location.hostname : '';
  if (!enabled || !import.meta.env?.PROD || !reportsAllowed(host, platform) || lib || starting) return;
  starting = import('./crash-sdk')
    .then((S) => {
      S.initSentry({ dsn: DSN, release: `cut-to-90@${release}`, environment: platform, beforeSend: scrub, beforeBreadcrumb: keepCrumb });
      lib = S;
      for (const e of early.splice(0)) S.captureException(e);
    })
    .catch(() => {
      /* reporting must never break the app */
    });
}

/** Switches reporting on or off, from Settings or with other data. Off stops sending at once; on waits for start-up. */
export function letCrashReports(on: boolean) {
  wanted = on;
  if (on && ready) startCrashReports(true, ...ready);
}

/**
 * Reports an error: kept until reporting has loaded (at most five), sent straight away after that. One that nothing
 * caught (`uncaught`) the loaded reporter sees by itself, so it is not sent a second time.
 */
export function noteError(e: unknown, uncaught = false) {
  if (!wanted) return;
  if (lib) {
    if (!uncaught) lib.captureException(e);
  } else if (early.length < 5) early.push(e);
}
