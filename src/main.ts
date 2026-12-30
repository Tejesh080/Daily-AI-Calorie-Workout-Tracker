import { readThen } from './comeback';
import { tidyPhotos } from './photos';
import './styles.css';
import { FORMS, S, actOn, actionFor, beforeSettings, dayChanged, drawAdopted, flushSave, go, hashMoved, stepMoved, markSaved, markScrolled, render, reportError, route, setAfterSave, setState, sheet, sheetBack, storeFailed, tab, takeNewer, inner } from './app';
import { bounced } from './bounce';
import { submitForm } from './feedback';
import { pushWidget } from './widget';
import { signedInHere, syncChanged, syncRunning } from './sync/hook';
import { fromGoogle } from './sync/google';
import { codeHere } from './sync/handover';
import { cancelRestAlert, hideSplash, initNative, isNative, scheduleRestAlert, showPresses } from './native';
import { restAlert } from './session';
import { noteClosed, startCrashReports } from './crash';
import { lookAtNumbers } from './datacheck';
import { applyTextScale } from './textscale';
import { setGlass } from './glass';
import { initKeyboard } from './keyboard';
import { glideFrom, noteTap } from './motion';
import { follow, noteFood } from './effects';

import { pruneSignedOut } from './clear';
import { loadDB } from './foods';
import { syncReminders } from './views/remind';
import { loadState, requestPersist, type State } from './state';
import { dropOldCode, followAi } from './aiaccount';
import { selectOnFocus, today } from './util';
import { onTabTap, seeDiary } from './views/today';
import './views/food';
import './views/foodlog';
import { lookForHealth, syncHealth } from './views/healthconnect';
import { menu } from './menu';
import { mealsBack, mealsInside } from './views/meals';
import { trainBack, trainInside } from './views/traindays';
import { restNow, resumeRest } from './views/train';
import { openProgress } from './views/progress';
import { askReports, backFromGoogle, fromSafari, reportsLater, canGoBack, welcomeBack } from './views/settings';
import './views/mealmove';
import './views/nutrition';
import './views/quick';
import './views/recipe';
import './views/pro';

// The second half of a double tap, landing on something nobody aimed at (src/bounce.ts): nothing on the page hears it.
document.addEventListener(
  'click',
  (e) => {
    if (!bounced(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  },
  true,
);
document.addEventListener('click', (e) => {
  const link = (e.target as HTMLElement).closest<HTMLElement>('.tabs a, .gear');
  // The lit Meals tab goes back to where Meals begins, as the lit Today tab goes back to today.
  if (link?.dataset.k === 'meals' && S && tab === 'meals') mealsBack();
  if (link && S) onTabTap(link.dataset.k ?? (link.classList.contains('gear') ? 'settings' : ''));
  const el = actOn(e.target as HTMLElement);
  if (!el || (el as HTMLButtonElement).disabled) return;
  const fn = actionFor(el.dataset.act);
  if (!fn) return;
  if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
  const glide = glideFrom(el);
  noteTap(el);
  noteFood(el);
  fn(el.dataset.k ?? '', el, e);
  glide?.();
});
document.addEventListener('submit', (e) => {
  const f = e.target as HTMLFormElement;
  const fn = FORMS[f.dataset.form ?? ''];
  if (!fn) return;
  e.preventDefault();
  submitForm(f, fn);
});
document.addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  if ((e.key === 'Enter' || e.key === ' ') && el.getAttribute?.('role') === 'button' && el.dataset.act) {
    e.preventDefault();
    el.click();
  }
});
// A number box selects what is in it when it takes focus (a tap, or a sheet that focuses its box), so the first key
// typed replaces the old number. It waits for the tap to place the caret first, and skips a box that lost focus
// meanwhile. select() works on number boxes in Android WebView, where setSelectionRange does not. Nothing here
// stops the event, so other focus listeners still see the box as it was.
// Coming back to the app (from the notification shade or another app) gives the box that had focus its focus back:
// what was being typed there is left alone, so a half-typed "62" is not replaced by the next key.
let refocus: Element | null = null;
addEventListener('blur', (e) => {
  if (e.target === window) refocus = document.activeElement;
});
document.addEventListener('focusin', (e) => {
  const el = e.target,
    back = el === refocus;
  refocus = null;
  if (back || !(el instanceof HTMLInputElement) || el.dataset.back != null || !selectOnFocus(el)) return;
  setTimeout(() => document.activeElement === el && el.select(), 0);
});

initKeyboard();
showPresses();

// Benign browser noise that is not our bug: cross-origin "Script error." and ResizeObserver loop notices.
const NOISE = /^(Script error\.?|ResizeObserver loop)/;
window.addEventListener('scroll', markScrolled, { passive: true });
window.addEventListener('scroll', follow, { passive: true });
window.addEventListener('error', (e) => {
  if (!e.error && NOISE.test(e.message ?? '')) return;
  reportError(e.error ?? e.message, true);
});
window.addEventListener('unhandledrejection', (e) => reportError(e.reason, true));

// A new day shows at once: at midnight with the app open, or on coming back to it.
let day = today(),
  midnight: ReturnType<typeof setTimeout> | undefined;
function dayCheck() {
  clearTimeout(midnight);
  const n = new Date();
  midnight = setTimeout(dayCheck, +new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - +n + 100);
  const was = day;
  day = today();
  if (day === was || !S) return;
  dayChanged(was);
  pushWidget(S, day);
}
dayCheck();
/** Goes on syncing with the account whose session is on this phone. */
const resume = () => void import('./sync/account').then((m) => m.resumeSync()).catch(() => {});
/** Another window of the website has saved: show that, and never save older data over it. */
const lookAgain = () => void takeNewer().then((got) => got && drawAdopted());
// Two windows side by side are never hidden, so each tells the others when it has saved.
const windows = isNative() || typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('cutto90');
if (windows) windows.onmessage = lookAgain;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    void flushSave();
    return;
  }
  applyTextScale(); // the phone's text size may have changed while the app was in the background
  void syncHealth(); // pick up what the phone measured since the app was last open
  if (!isNative()) lookAgain(); // another tab may have logged something meanwhile
  if (S && signedInHere() && !syncRunning()) resume(); // or signed in
  dayCheck();
});
window.addEventListener('pagehide', () => void flushSave());
// Turned on its side or in split screen, the same text has more or less room.
window.addEventListener('resize', applyTextScale);
// Only the technique videos need the network.
for (const k of ['online', 'offline']) window.addEventListener(k, () => tab === 'train' && render());
window.addEventListener('hashchange', hashMoved);
window.addEventListener('popstate', stepMoved);

applyTextScale();
setGlass();
/** The design prototypes, each fetched only when its name is asked for: ?look=glass. */
const LOOKS = import.meta.glob<{ start(): void }>(['./proto/*.ts', '!./proto/kit.ts']);
/** The look the address asks for, kept until the tab is closed. ?look= with nothing after it goes back to the app as it is. */
const lookAsked = () => {
  try {
    const asked = new URLSearchParams(location.search).get('look');
    if (asked != null) sessionStorage.setItem('look', asked);
    return asked ?? sessionStorage.getItem('look');
  } catch {
    return null;
  }
};
/** Work the first screen does not need waits until the phone is idle. */
const idle = (f: () => void) => ((window as any).requestIdleCallback ? (window as any).requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 1500));
(async () => {
  let data: State;
  try {
    data = await loadState();
  } catch (e) {
    storeFailed();
    void hideSplash();
    idle(() => noteClosed(e, isNative() ? 'android' : 'web'));
    return;
  }
  setState(data);
  seeDiary(); // food added from here on opens its meal on Today, wherever it was added
  followAi();
  if (!signedInHere()) await pruneSignedOut();
  markSaved();
  // Back from Google on the website: Settings has the line that says who is signed in, and a new phone stays at the welcome
  // until its data is there. The code stays in the address for the library, which is not loaded yet.
  // Coming straight from Google, its note is taken out of the address at once (src/sync/google.ts).
  const note = isNative() ? null : fromGoogle(),
    back = !!note || /[?&](code|error)=/.test(location.search),
    left = back || S.profile || signedInHere() ? '' : codeHere();
  if (back) history.replaceState(null, '', location.pathname + location.search + (S.profile ? (readThen()?.hash ?? '#settings') : ''));
  // A design prototype, only for who asks for it in the address, for as long as the tab is open (src/proto).
  const look = LOOKS[`./proto/${lookAsked()}.ts`];
  if (look) await look().then((m) => m.start()).catch(() => {});
  // The splash screen never hides by itself (capacitor.config.ts), so it goes even if the first screen fails to draw.
  try {
    route();
  } finally {
    void hideSplash();
    // The error reporter, before all that follows, so that a fault in it is reported too (errors before then are kept).
    idle(() => startCrashReports(isNative() ? 'android' : 'web'));
    lookAtNumbers(() => S, idle);
  }
  askReports();
  idle(dropOldCode);
  void lookForHealth();
  void syncHealth();
  requestPersist();
  // The home screen widget shows today's numbers: refresh it on start and after every save.
  // and tell sync, when signed in, that something changed (it uploads 2 seconds later).
  setAfterSave((st) => {
    pushWidget(st, today());
    syncChanged();
    windows?.postMessage('saved');
    lookAtNumbers(() => S, idle);
  });
  // The rest that ran when the app was closed goes on in the app, which then needs no notification at its end.
  if (resumeRest()) void cancelRestAlert();
  pushWidget(S, today());
  void initNative({
    state: () => ({ sheetOpen: !!sheet, tab, step: canGoBack(), from: beforeSettings(), inside: tab === 'settings' ? !!inner() : tab === 'train' ? trainInside() : mealsInside() }),
    closeSheet: sheetBack,
    goStepBack: welcomeBack,
    goToday: () => go('today'),
    goMeals: () => go('meals'),
    goBefore: () => go(beforeSettings()),
    goInside: () => (tab === 'settings' ? go('settings') : tab === 'train' ? trainBack() : void mealsBack()),
    onPause: () => {
      void scheduleRestAlert(restAlert(restNow(), Date.now()));
      void flushSave();
      void syncReminders();
    },
    // Back in the app, its own timer shows the rest again. Notifications may have been switched on or off meanwhile.
    onResume: () => {
      void cancelRestAlert();
      void syncReminders();
    },
    onReminder: (k) => {
      reportsLater();
      if (k === 'weigh') openProgress('body');
      else go(k === 'gym' ? 'train' : 'today');
    },
  });
  void syncReminders();
  // The food database, so search is instant later. It is read in slices (buildDB), so a tap is never held up for long on
  // a cheap phone.
  idle(() => loadDB().catch(() => {}));
  idle(() => void tidyPhotos());
  // Sign-in and sync load only for someone signed in on this phone, or coming back from Google on the website.
  if (back) void backFromGoogle(note);
  else if (left) void fromSafari(left);
  else if (signedInHere()) idle(resume);
  // Code loaded on first use (the AI sheet, importing, the food log export): fetch it now, in
  // idle time, so it is there offline and opens without a wait. The dishes are sized for the person in the same way, so
  // that the first tap on Meals finds them ready.
  idle(() => Promise.all([import('./views/ai'), import('./importcsv'), import('./export')]).catch(() => {}));
  idle(() => S.profile && void menu());
  // The Android app ships its files inside the app, so it needs no service worker.
  if (import.meta.env.PROD && !isNative() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    // What this page loaded before the worker was there, so the app opens offline from the first visit on.
    void navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ cache: performance.getEntriesByType('resource').map((x) => x.name) })).catch(() => {});
  }
  void S;
})();
