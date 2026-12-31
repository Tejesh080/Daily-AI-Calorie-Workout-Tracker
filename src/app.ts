import { merge } from './merge';
import { loadState, migrate, savedElsewhere, writeState, type State } from './state';
import { $, backSvg, esc, today, xSvg } from './util';
import { MAX_MS, flash, flyIn, makeEntry, reduced, settle } from './motion';
import { tumblers } from './tumbler';
import { follow, glide, places } from './effects';
import { dropMove } from './glass';
import { crashWanted, letCrashReports, noteError, noteScreen } from './crash';
import { haptic, isNative, setHaptics } from './native';
import { trackView } from './analytics';

/** The single app state object. Views read it, actions mutate it and call save() + render(). */
export let S: State;
export const setState = (s: State) => {
  S = s;
  followPrefs();
};
/** What acts outside the screens goes by the settings, now and not at the next start: vibration and error reports. */
export function followPrefs() {
  setHaptics(S.prefs?.haptics !== false);
  letCrashReports(crashWanted(S));
}
/** Told when other data takes the place of this phone's, so that nothing half done with the old data is left. */
export const replaced: (() => void)[] = [];
/** Told when something came down from the account: what this phone does with the settings and the day may change. */
export const pulled: (() => void)[] = [];
/** Told when another window of the website's save comes into this page, with what was here before. */
export const adopted: ((before: State) => void)[] = [];
function adopt(next: State) {
  const before = S;
  setState(next);
  adopted.forEach((f) => f(before));
}
/** Draws what another window saved, or another phone. When it deleted everything, or somebody began there, this one changes to the welcome or away from it: no screen can be drawn for nobody. */
export function drawAdopted() {
  if (!S.profile === (tab === 'welcome')) return render();
  closeGuard = null;
  if (sheet) closeSheet();
  route();
}
/** A backup is restored, or everything on this phone is deleted (clearPhone()). */
export function replaceState(s: State) {
  setState(s);
  replaced.forEach((f) => f());
}

type Action = (k: string, el: HTMLElement, e: Event) => void;
export const ACT: Record<string, Action> = {};
export const FORMS: Record<string, (f: HTMLFormElement) => void> = {};
export const act = (a: Record<string, Action>) => Object.assign(ACT, a);
/** What a tap is on: the button around it, or for the app's picture at the start of a row (linePic()) the row's own button. */
export const actOn = (at: HTMLElement) => ((at.closest('.ofrow')?.nextElementSibling as HTMLElement | null) ?? at).closest<HTMLElement>('[data-act]');
/**
 * What a tap on a button does, or null for nothing. Until the saved data is read only "Try again" works: on the website
 * the + is on the screen before that, and its menu could not be drawn.
 */
export const actionFor = (k: string | undefined): Action | null => (k && (S || k === 'reload') && ACT[k]) || null;
act({ undo: () => runUndo() });
export const forms = (a: Record<string, (f: HTMLFormElement) => void>) => Object.assign(FORMS, a);

// ---------- persistence ----------
let saveTimer: number | undefined;
let afterSave: ((s: State) => void) | undefined;
/** Runs after every successful save, for things outside the page that show the data (the home screen widget). */
export const setAfterSave = (f: (s: State) => void) => {
  afterSave = f;
};
let saveWarned = false;
/** The data as this page last read or wrote it, so a page that changed nothing never writes. */
let saved = '';
/** Notes that what is in memory is what is stored: called once the data has been read at start-up. */
export const markSaved = () => {
  saved = JSON.stringify(S);
};
async function persist(): Promise<boolean> {
  // The phone can hide the app before the saved data has been read. There is nothing to save yet, and writing
  // then would fail on an empty state.
  if (!S) return true;
  const json = JSON.stringify(S);
  // Hiding the app saves too. A tab of the website that was only looked at must not write its older data back.
  if (json === saved) return true;
  const wrote = await writeState(S, json),
    ok = wrote === true;
  // Another window of the website saved in the same moment: what was changed here goes into its data, not over it.
  const theirs = wrote === 'newer' ? await loadState([]).catch(() => null) : null;
  if (theirs) {
    const was = saved ? (JSON.parse(saved) as State) : null;
    // Everything was deleted in the other window: what was still waiting here is not put back into it.
    // And deleted here, what the other window saved meanwhile goes as well.
    const wiped = (s: State) => !!s.wiped && s.wiped !== was?.wiped;
    if (!wiped(S)) adopt(wiped(theirs) ? theirs : migrate(merge(was, S, theirs)));
    saved = JSON.stringify(theirs);
    drawAdopted();
    return persist();
  }
  if (ok) {
    saved = json;
    afterSave?.(S);
  }
  if (!ok && !saveWarned) {
    saveWarned = true;
    toast('Couldn’t save on this phone. Save a backup from Settings.');
  }
  return ok;
}
/**
 * Takes the data another tab of the website saved since this page last read it, unless this page has a change of its
 * own waiting. True when it did, and the screen should be drawn again.
 */
export async function takeNewer(): Promise<boolean> {
  if (!S || !(await savedElsewhere())) return false;
  const next = JSON.stringify(S) === saved ? await loadState([]).catch(() => null) : null;
  if (!next || JSON.stringify(S) !== saved) return false;
  adopt(next);
  markSaved();
  return true;
}
export function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void persist(), 250);
}
export const flushSave = () => {
  clearTimeout(saveTimer);
  return persist();
};

// ---------- errors ----------
// Kept in memory, for a look at what went wrong while the app is open.
const errors: { t: number; msg: string }[] = [];
let errorShown = false;
export const recentErrors = () => errors.slice();
/** Something went wrong. `uncaught`: it was heard on the window, nothing had caught it. */
export function reportError(e: unknown, uncaught = false) {
  noteError(e, uncaught);
  const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  errors.push({ t: Date.now(), msg: msg.slice(0, 300) });
  if (errors.length > 20) errors.shift();
  if (!errorShown) {
    errorShown = true;
    toast('That didn’t work. Your data is safe, so try again.');
  }
}

// ---------- routing and rendering ----------
export const TABS = ['today', 'meals', 'train', 'progress', 'dishes', 'settings', 'welcome'] as const;
export type Tab = (typeof TABS)[number];
export let tab: Tab = 'today';
/** What the header shows for a screen: the title, a small line under it, and optional extra HTML (a pill). */
export interface Head {
  sub?: string;
  title: string;
  extra?: string;
  /** What `extra` holds leads back, and stands before the title. */
  lead?: boolean;
}
const views: Partial<Record<Tab, () => string>> = {};
const after: Partial<Record<Tab, () => void>> = {};
const heads: Partial<Record<Tab, () => Head>> = {};
export const view = (t: Tab, fn: () => string, afterRender?: () => void, head?: () => Head) => {
  views[t] = fn;
  if (afterRender) after[t] = afterRender;
  if (head) heads[t] = head;
};
/** The screens that are part of Meals and lead back to it: a list of dishes. */
const IN_MEALS: Tab[] = ['dishes'];
/** Meals, or a screen that is opened from it. */
export const inMeals = (t: Tab) => t === 'meals' || IN_MEALS.includes(t);
// Slots of the tab bar: the round + sits in slot 2, so the pill skips it. While a screen of Meals is open the Meals tab
// is the one lit.
export const TAB_INDEX: Partial<Record<Tab, number>> = { today: 0, meals: 1, train: 3, progress: 4, dishes: 1 };
/**
 * Where each tab's middle is, in halves of the bar either side of the +: Today and Meals share the left half, Train
 * and Progress the right one, so the + sits in the exact middle of the screen (`.tabs` in src/styles.css).
 */
export const TAB_X: Partial<Record<Tab, number>> = { today: 1 / 4, meals: 3 / 4, train: 1 + 1 / 4, progress: 1 + 3 / 4, dishes: 3 / 4 };

/** From which side a tab comes in: 1 from the right, -1 from the left, 0 for a screen that has no place in the bar. */
export const sideOf = (was: Tab, next: Tab): number => (TAB_X[was] == null || TAB_X[next] == null ? 0 : Math.sign(TAB_X[next]! - TAB_X[was]!));

export function renderHead() {
  const h = heads[tab]?.() ?? { title: 'Cals and Reps' };
  const set = (sel: string, html: string) => {
    const el = $(sel);
    if (el && el.innerHTML !== html) el.innerHTML = html;
  };
  set('#ttitle', esc(h.title));
  set('#tsub', h.sub ? esc(h.sub) : '');
  // How many letters the title has: a long one is drawn smaller, so it stays on one line (.ttl h1 in styles.css).
  $('#ttitle')?.style.setProperty('--n', String(h.title.length));
  set('#tpill', h.extra ?? '');
  $('.top')?.classList.toggle('lead', !!h.lead);
  const tabs = $('.tabs');
  const i = TAB_INDEX[tab];
  if (tabs) {
    tabs.style.setProperty('--ti', String(i ?? 0));
    const x = TAB_X[tab] ?? 0;
    const was = tabs.style.getPropertyValue('--tx');
    if (was !== '' && i != null && !tabs.classList.contains('noind')) dropMove(tabs, x - +was);
    // The icon of the tab that was chosen moves once, each in its own way (`.tabs a.just` in src/styles.css).
    if (was !== '' && +was !== x) flash(tabs.querySelector(`a[data-k="${IN_MEALS.includes(tab) ? 'meals' : tab}"]`));
    tabs.style.setProperty('--tx', String(x));
    tabs.style.setProperty('--tg', x > 1 ? 'var(--slot)' : '0px');
    tabs.classList.toggle('noind', i == null);
  }
}

/** The wall comes over the page under the header once it has scrolled more than this many px. */
export const SCROLLED_PX = 4;
export const headScrolled = (y: number) => y > SCROLLED_PX;
let wasScrolled = false;
/** Cheap: touches the class only when the answer changes. */
export function markScrolled() {
  const s = headScrolled(window.scrollY);
  if (s === wasScrolled) return;
  wasScrolled = s;
  document.querySelector('.top')?.classList.toggle('scrolled', s);
}

/** Whether this browser can move a playing video to its new place without starting it again (Chrome 133 and later). */
export const canKeepPlaying = () => typeof Element !== 'undefined' && 'moveBefore' in Element.prototype;
type Mover = { moveBefore(node: Node, before: Node | null): void };
/**
 * Draws `root` again and keeps the video playing in it: the player is put aside, then moved into the place of the new
 * one with the same address. Where the browser cannot do that, the new player starts from the beginning.
 */
export function keepPlaying(root: HTMLElement, draw: () => void) {
  const old = canKeepPlaying() ? [...root.querySelectorAll('iframe')] : [];
  for (const f of old) (document.body as unknown as Mover).moveBefore(f, null);
  draw();
  for (const f of old) {
    const now = [...root.querySelectorAll('iframe')].find((x) => x.src === f.src);
    if (now) {
      (now.parentElement as unknown as Mover).moveBefore(f, now);
      now.remove();
    } else f.remove();
  }
}

type Box = HTMLInputElement | HTMLTextAreaElement;
const sameForm = (a: HTMLFormElement, b: HTMLFormElement) => a.dataset.form === b.dataset.form && a.dataset.k === b.dataset.k;
/**
 * Draws `root` again and keeps every form in it that holds something typed and not saved yet (`data-typed`, set as it is
 * typed): that form goes back in the place of the new one, as it was, and its boxes nobody touched take the new values.
 */
export function keepTyped(root: ParentNode, draw: () => void) {
  const kept = [...root.querySelectorAll<HTMLFormElement>('form[data-typed]')];
  const at = document.activeElement as HTMLElement | null;
  draw();
  putBack(root, kept);
  if (!at || at === document.activeElement || !kept.some((f) => f.contains(at) && f.isConnected)) return;
  at.dataset.back = ''; // the cursor comes back to a half-typed number: do not select it (main.ts)
  at.focus({ preventScroll: true });
  delete at.dataset.back;
}
/** Puts forms with something typed in the places of the new ones, for keepTyped() and for a part of Settings that is opened again. */
export function putBack(root: ParentNode, kept: HTMLFormElement[]) {
  for (const f of kept) {
    const now = [...root.querySelectorAll<HTMLFormElement>('form[data-form]')].find((x) => sameForm(x, f));
    if (!now) continue;
    for (const el of [...f.elements] as Box[]) {
      // A hidden box (a picked activity or pace) never tells a new value from the saved one, so it stays as it is.
      if (!el.name || el.type === 'hidden' || el.value !== el.defaultValue) continue;
      const saved = (now.elements.namedItem(el.name) as Box | null)?.defaultValue;
      if (saved != null && saved !== el.defaultValue) el.value = el.defaultValue = saved;
    }
    now.replaceWith(f);
  }
}
/**
 * Runs a form's handler. What was typed is being saved, so the next redraw draws the form afresh; a handler that refuses
 * leaves the form on the screen, with its text still not saved.
 */
export function send(f: HTMLFormElement, fn: (f: HTMLFormElement) => void) {
  const typed = f.dataset.typed;
  delete f.dataset.typed;
  fn(f);
  if (typed != null && f.isConnected) f.dataset.typed = typed;
}

/** The part of a screen or a sheet that is on show, by its name in the code, for those that have parts. */
export const partOf: Record<string, () => string> = {};
/** The room a screen or a sheet stands in, by its name (src/room.ts). A sheet without one stands in that of the screen behind it. */
export const roomOf: Record<string, () => string> = {};
/** Tells the error reporter which screen is in front: names that stand in the code, never what is on the screen. */
function tell() {
  const named = (k: string) => {
    try {
      return [k, partOf[k]?.()].filter(Boolean).join(' ');
    } catch {
      return k; // what keeps the part from being told keeps the screen from being drawn, which says so itself
    }
  };
  noteScreen(sheet ? `${named(tab)} > ${named(sheet)}` : named(tab));
}

let pending = false;
/** A finger or the mouse button is down: a redraw now would take away the button being pressed. */
let pressing = false;
/** Re-render the current tab. Skipped while the user is typing in the view, unless forced. */
export function render(force = false) {
  if (!S) return; // the data is still being read
  tell();
  // The welcome is drawn once: its answers live in the page until the last step saves them.
  if (tab === 'welcome' && document.body.dataset.tab === 'welcome' && $('#view')?.querySelector('form[data-form=welcome]')) return;
  const ae = document.activeElement as HTMLElement | null;
  if (!force && ae?.closest?.('#view') && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) {
    pending = true;
    return;
  }
  pending = false;
  entry?.rendered();
  const v = $('#view')!,
    was = document.body.dataset.tab === tab ? places(v) : null;
  document.body.dataset.tab = tab;
  try {
    const html = (views[tab] ?? views.today!)();
    keepFocus(() => keepTyped(v, () => keepPlaying(v, () => (v.innerHTML = html))));
    renderHead();
  } catch (e) {
    // Never a blank page, or the last screen under another tab's name.
    reportError(e);
    v.innerHTML = `<section class="wrap"><div class="card stuck" role="alert"><h2>This screen couldn’t be shown</h2><p>Your data is safe on this phone. Save a backup, then try again or open another screen.</p><button class="btn wide" data-act="export">Save a backup</button><button class="ghost wide" data-act="redraw">Try again</button></div></section>`;
  }
  // On a screen of Meals, the Meals tab is the current section ("true"), not the page.
  const section = IN_MEALS.includes(tab) ? 'meals' : tab;
  document.querySelectorAll<HTMLAnchorElement>('.tabs a, .gear').forEach((a) => {
    const k = a.dataset.k ?? (a.classList.contains('gear') ? 'settings' : '');
    a.setAttribute('aria-current', k === tab ? 'page' : k === section ? 'true' : 'false');
  });
  after[tab]?.();
  settle(v);
  if (was) glide(v, was);
  follow();
  tumblers();
  drawn.forEach((f) => f());
}
/** Told when a screen or a sheet has been drawn, before the browser shows it. */
export const drawn: (() => void)[] = [];
act({ redraw: () => render(true) });
/** When the app was last touched. */
let touched = Date.now();
if (typeof document !== 'undefined') {
  const due = () => setTimeout(() => pending && !pressing && render(), 0);
  const press = (down: boolean) => () => {
    pressing = down;
    if (down) touched = Date.now();
    else due();
  };
  document.addEventListener('focusout', due);
  document.addEventListener('pointerdown', press(true), true);
  document.addEventListener('pointerup', press(false), true);
  document.addEventListener('pointercancel', press(false), true);
  document.addEventListener('input', (e) => {
    touched = Date.now();
    const f = (e.target as HTMLElement).closest?.<HTMLFormElement>('#view form[data-form]');
    if (f) f.dataset.typed = '';
  });
}

// ---------- a new day ----------
/** Left alone this long, a sheet still open is no longer about the day it was opened on. */
const LEFT_MS = 60 * 60_000;
/**
 * Told when the date changes with the app open: the day that ended, and whether the app was left alone as it did. A
 * sheet opened for today then belongs to the new day. One being filled in as midnight passes stays with its own day.
 */
export const newDay: ((was: string, left: boolean) => void)[] = [];
/** The day a sheet opened for `d` is for, now that the day `was` has ended. */
export const sheetDay = (d: string, was: string, left: boolean) => (left && d === was ? today() : d);
/** The date is no longer `was`: at midnight, or on coming back to the app the next morning. */
export function dayChanged(was: string) {
  const left = Date.now() - touched > LEFT_MS;
  newDay.forEach((f) => f(was, left));
  render();
  if (sheet && !sheetTyped()) renderSheet();
}

/** The screen Settings was opened from: its header and Android's back lead there again. */
let settingsFrom: Tab = 'today';
export const beforeSettings = () => settingsFrom;
/**
 * Told when another screen (`to`) takes this one's place. The browser's Back with a sheet open only closes the sheet
 * (hashMoved()), so nothing is left then, though the address changed for a moment.
 */
export const leavers: ((left: Tab, to: Tab) => void)[] = [];
/** What of a screen is open, after the ? of the address: "data" of "#settings?data". The browser's Back leads out of it. */
let query = '';
export const inner = () => query;
/** Told when another part of the same screen is about to take this one's place. */
export const movers: (() => void)[] = [];
/** How far down Meals was when a list of dishes was opened from it: back from one, it is there again. */
let mealsAt = 0;
export function route() {
  if (!S) return;
  const [at, q = ''] = location.hash.slice(1).split('?'),
    h = at as Tab;
  const next: Tab = !S.profile ? 'welcome' : (TABS as readonly string[]).includes(h) && h !== 'welcome' ? h : 'today';
  const changed = next !== tab,
    was = tab;
  if (changed && next === 'settings') settingsFrom = tab === 'welcome' ? 'today' : tab;
  if (changed && was === 'meals') mealsAt = IN_MEALS.includes(next) ? window.scrollY : 0;
  tab = next;
  const moved = changed || q !== query;
  if (changed) leavers.forEach((f) => f(was, next));
  else if (moved) movers.forEach((f) => f());
  query = q;
  // A tab to the right comes in from the right, one to the left from the left; a screen inside a tab rises as before.
  document.body.style?.setProperty('--dir', String(changed ? sideOf(was, next) : 0));
  if (moved) enter();
  render(true);
  if (moved) window.scrollTo(0, next === 'meals' && IN_MEALS.includes(was) ? mealsAt : 0);
  trackView(tab);
}
const entry = typeof document !== 'undefined' ? makeEntry(document.body) : null;
/** Plays the screen's entry animation once, on arrival, not on every re-render. */
function enter() {
  entry?.start();
}
/** Where go() is on its way to: the browser says a moment later that the address changed. */
let goingTo: Tab | null = null;
/** Shows a screen. An open sheet closes first, unless it asks about unsaved changes: then nothing moves. */
export function go(t: Tab) {
  closeSheet();
  if (sheet) return;
  if (location.hash === '#' + t) return route();
  goingTo = t;
  location.hash = t;
}
/**
 * The address changed: go(), a tapped tab, or the browser's Back. Back with a sheet open goes one step back in it or closes
 * it, and leaves the screen as it is, as Android's own back does in the app.
 */
export function hashMoved() {
  const back = !!sheet && location.hash !== `#${goingTo}`;
  goingTo = null;
  if (!back) return route();
  sheetBack();
  history.replaceState(history.state, '', `#${tab}${query && `?${query}`}`);
}

/**
 * On the website the browser's Back goes to the page before, and with a sheet open on the first screen that was no page of
 * the app: it closed (27 December 2026). So a screen a sheet is opened on becomes two steps with the same address, and Back from
 * the second to the first closes the sheet. Android's own back never comes here (backAction()).
 */
function keepStep() {
  if (isNative() || typeof history === 'undefined' || !history.pushState || history.state?.step === 2) return;
  try {
    history.replaceState({ ...history.state, step: 1 }, '');
    history.pushState({ step: 2 }, '');
  } catch {
    // Safari takes a hundred of these in half a minute. Back then does what it did.
  }
}
/** Back from the second step of a screen to its first: out of the sheet and forward again, or on to what was before. */
export function stepMoved() {
  if (history.state?.step !== 1) return;
  if (!sheet) return history.back();
  sheetBack();
  history.forward();
}

/**
 * What start-up shows when this phone's data could not be read (StoreError). Nothing was loaded, so nothing can be
 * saved over the data, which is most likely still there.
 */
export function storeFailed() {
  document.body.dataset.tab = 'welcome'; // no tabs and no settings button
  $('#view')!.innerHTML = `<section class="wrap"><div class="card stuck" role="alert"><h2>Your data didn’t open</h2><p>It should still be on this phone, and nothing has been changed. Close the app and open it again, or try now.</p><p class="note">If it keeps happening, restart the phone and check that it has free space.</p><button class="btn wide" data-act="reload">Try again</button></div></section>`;
}
act({ reload: () => location.reload() });

// ---------- toast ----------
let toastTimer: number | undefined;
let toastNo = 0;
/** How long a toast stays: 3.2 s, longer for a long message (about 4 words a second), at most 8 s. */
export function toastMs(msg: string): number {
  const words = msg.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(8000, Math.max(3200, 1500 + words * 250));
}

/** The Undo of the message on screen, and what is said once it ran. A new message drops it; only one shows at a time. */
let undoNow: (() => void) | null = null;
let undoSays = '';
/** Runs the shown message's Undo once, then says so. */
export function runUndo() {
  const f = undoNow;
  undoNow = null;
  if (!f) return;
  const no = toastNo;
  f();
  if (undoSays) return toast(undoSays);
  // "Open again" was the answer: "was not saved" stood on over the meal or workout that was saved right after.
  if (no !== toastNo) return;
  clearTimeout(toastTimer);
  $('#toastbox')!.innerHTML = '';
}
/**
 * `undo`: a button on the message (the only part of it that takes taps); `what` names it for screen readers. The button
 * says Undo, or what else it does (`button`: "Open again"), and then what opens is the answer, with no message after it.
 */
/** `top`: at the top of the screen, for a reason why something cannot be done. Lower down it lay on the button that was tapped. */
export function toast(msg: string, opts?: { undo: () => void; what?: string; button?: string } | null, top = false) {
  const b = $('#toastbox')!;
  undoNow = opts?.undo ?? null;
  undoSays = opts?.button ? '' : 'Undone';
  const btn = opts ? `<button type="button" class="toast-undo" data-act="undo">${opts.button ?? 'Undo'}<span class="sr">: ${esc(opts.what ?? msg)}</span></button>` : '';
  b.innerHTML = `<div class="toast${opts ? ' hasundo' : ''}${top ? ' no' : ''}" role="status">${opts ? `<span>${esc(msg)}</span>` : esc(msg)}${btn}</div>`;
  clearTimeout(toastTimer);
  toastTimer = undefined;
  // How long it stays is counted from when it can be seen: a slow phone can take seconds to draw the screen after a tap,
  // and Undo was gone before anybody could reach it (26 December 2026). Two frames: into the first, and that one is drawn.
  const no = ++toastNo,
    stays = opts ? Math.max(5000, toastMs(msg)) : toastMs(msg);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(() => no === toastNo && leaveAfter(b, stays)));
  else leaveAfter(b, stays);
}
function leaveAfter(b: Element, ms: number) {
  toastTimer = window.setTimeout(() => {
    const t = b.firstElementChild;
    if (!t || reduced()) {
      b.innerHTML = '';
      undoNow = null;
      return;
    }
    // Fade out, then clear, unless a new toast took its place meanwhile.
    t.classList.add('out');
    toastTimer = window.setTimeout(() => {
      if (b.firstElementChild === t) {
        b.innerHTML = '';
        undoNow = null;
      }
    }, 180);
  }, ms);
}

// ---------- bottom sheet ----------
/**
 * `back`: the sheet this one was opened from, said on a round button before the title; Android's back goes there too. `side`: a button beside the
 * title. `cover`: a picture that fills the top of the sheet from edge to edge; the title stands under it then, and the round button lies on it.
 * `page`: it fills a phone's whole screen, as the ways to log food do, so nothing jumps from one of them to the next. `head`: what stands in the header
 * in place of the title, which is then only read out. `foot`: the main button, always in sight under what scrolls.
 */
type SheetFn = () => { title: string; body: string; sub?: string; back?: { act: string; to: string }; side?: string; cover?: string; page?: boolean; head?: string; foot?: string };
const sheets: Record<string, SheetFn> = {};
export const sheetView = (k: string, fn: SheetFn) => (sheets[k] = fn);
export let sheet: string | null = null;
/** What the open sheet's back button does, or ''. */
let backAct = '';
let lastFocus: HTMLElement | null = null;
let outTimer: number | undefined;

/** Everything on screen outside the sheet. While a sheet is open it is inert: no taps, no focus, and screen readers skip it. */
export const BEHIND_SHEET = ['header', '#view', '.tabs', '#restbar'];
export function setBehindInert(on: boolean, doc: Document = document) {
  doc.querySelectorAll<HTMLElement>(BEHIND_SHEET.join(',')).forEach((el) => {
    el.inert = on;
    // Before Chrome 102 and Safari 15.5 there is no inert: a screen reader is told in the older way, and focus is held by holdFocus().
    if (canInert) return;
    if (on) el.setAttribute('aria-hidden', 'true');
    else el.removeAttribute('aria-hidden');
  });
}
const canInert = typeof HTMLElement === 'undefined' || 'inert' in HTMLElement.prototype;
/** In a browser without inert: focus that leaves an open sheet with the Tab key goes back into it. */
export function holdFocus(e: Event) {
  const to = e.target as HTMLElement;
  if (sheet && to.closest?.(BEHIND_SHEET.join(','))) $('#sheet .x')?.focus();
}
if (!canInert) document.addEventListener('focusin', holdFocus);

/** Asked before the open sheet closes, by any route (X, background, Escape, back button): false keeps it open. */
let closeGuard: ((left: HTMLElement | null) => boolean) | null = null;
/** Lets a sheet question its own closing. Cleared whenever a sheet opens or closes, so it never reaches another sheet. */
export function setCloseGuard(fn: typeof closeGuard) {
  closeGuard = fn;
}

/** Where a sheet was scrolled to when another took its place, for going back to it. */
const scrolled: Record<string, number> = {};
/** Opens a sheet at its top, or with `back` where it was when the sheet on screen took its place. */
export function openSheet(k: string, back = false) {
  closeGuard = null;
  const fresh = !sheet,
    other = sheet !== k;
  if (fresh) lastFocus = document.activeElement as HTMLElement;
  else if (other) scrolled[sheet!] = $('.sheet-b')?.scrollTop ?? 0;
  if (fresh) keepStep();
  sheet = k;
  clearTimeout(outTimer);
  renderSheet(fresh);
  if (fresh) flyIn($('.sheet-p'));
  // Drawn over another sheet it would keep the scroll of that one, with its own main box off the screen.
  const b = other && !fresh ? $('.sheet-b') : null;
  if (b) b.scrollTop = back ? (scrolled[k] ?? 0) : 0;
}
/** Told before the open sheet is drawn again. */
export const redrawing: (() => void)[] = [];
/** Draws the foot of the open sheet again and nothing else: a box being typed in keeps its cursor, and the keyboard stays. */
export function drawFoot() {
  const p = $('#sheet .sheet-p');
  if (!sheet || !p) return;
  const html = sheets[sheet]().foot;
  let f = p.querySelector('.sheet-f');
  p.classList.toggle('foot', !!html);
  if (!html) return f?.remove();
  if (!f) p.append((f = Object.assign(document.createElement('div'), { className: 'sheet-f' })));
  f.innerHTML = html;
}
/** A sheet title with more letters than this (a food's full name) is drawn at the size of a card's title. */
const LONG_TITLE = 26;
/** Draws the open sheet. `fresh` plays the slide-up; a re-render of an open sheet must not replay it. */
export function renderSheet(fresh = false) {
  const el = $('#sheet')!;
  if (!sheet) {
    el.innerHTML = '';
    document.body.classList.remove('locked');
    setBehindInert(false);
    return;
  }
  tell();
  redrawing.forEach((f) => f());
  let s: ReturnType<SheetFn>;
  try {
    s = sheets[sheet]();
  } catch (e) {
    if (fresh) sheet = null; // nothing opened: the next tap starts afresh
    throw e;
  }
  const sub = s.sub ? `<p>${s.sub}</p>` : '';
  backAct = s.back?.act ?? '';
  const scroll = el.querySelector('.sheet-b')?.scrollTop ?? 0,
    was = document.activeElement as HTMLElement | null,
    held = !fresh && was && el.contains(was) ? was : null;
  const words = s.head != null ? `<h2 id="sheet-t" class="sr">${s.title}</h2>${s.head}` : `<div style="flex:1;min-width:0"><h2 id="sheet-t"${s.title.length > LONG_TITLE ? ' class="long"' : ''}>${s.title}</h2>${sub}</div>`,
    side = s.side ?? '',
    room = roomOf[sheet]?.();
  el.innerHTML = `<div class="sheet-bg" data-act="sheetbg" style="${fresh ? '' : 'animation:none'}"><div class="sheet-p${s.cover ? ' covered' : ''}${s.page ? ' page' : ''}${s.foot ? ' foot' : ''}" ${room ? ` data-room="${room}"` : ''} role="dialog" aria-modal="true" aria-labelledby="sheet-t" style="${fresh ? '' : 'animation:none'}">
  <div class="sheet-h"><div>${s.back ? `<button class="x" data-act="${s.back.act}" aria-label="Back to ${s.back.to}">${backSvg}</button>` : ''}${s.cover ? '' : words + side}<button class="x" data-act="closesheet" aria-label="Close">${xSvg}</button></div></div>
  <div class="sheet-b">${s.cover ? `${s.cover}<div class="sttl">${words}${side}</div>` : ''}${s.body}</div>${s.foot ? `<div class="sheet-f">${s.foot}</div>` : ''}</div></div>`;
  if (!fresh) {
    const b = el.querySelector('.sheet-b');
    if (b) b.scrollTop = scroll;
  }
  document.body.classList.add('locked');
  setBehindInert(true);
  // Take focus into the sheet, so a screen reader starts there; sheets that focus a box of their own do so after.
  // A re-render that replaced the focused control puts focus on the one drawn in its place, or else on the sheet.
  const p = el.querySelector<HTMLElement>('.sheet-p')!;
  p.tabIndex = -1;
  if (held && !el.contains(document.activeElement)) twinOf(held, el)?.focus({ preventScroll: true });
  if (!el.contains(document.activeElement)) p.focus({ preventScroll: true });
  settle(el);
  tumblers();
  drawn.forEach((f) => f());
}
/** Android's back button with a sheet open: one step back inside it where there is one, else it closes. */
export function sheetBack() {
  if (sheet && backAct) ACT[backAct]('', document.body, new Event('click'));
  else closeSheet();
}
/** Run when any sheet closes, however it was closed (the camera must stop, for example), with the name of that sheet. */
export const sheetClosers: ((closed: string) => void)[] = [];
export function closeSheet() {
  if (!sheet) return;
  // A box being typed in is left first, as a tap anywhere else would do. Android's back button does not do it, and a
  // box that goes with its sheet never says that it changed.
  const box = document.activeElement as HTMLElement | null;
  if (typing() && box?.closest('#sheet')) box.blur();
  if (closeGuard && !closeGuard(box)) return;
  closeGuard = null;
  const closed = sheet;
  sheet = null;
  tell();
  sheetClosers.forEach((f) => f(closed));
  document.body.classList.remove('locked');
  // Before focus goes back: an inert button cannot take it.
  setBehindInert(false);
  const el = $('#sheet')!;
  const bg = el.firstElementChild as HTMLElement | null;
  if (bg && !reduced()) {
    // A sheet that was drawn again carries `animation:none`, and then it was gone at once instead of sliding down.
    for (const x of [bg, bg.querySelector<HTMLElement>('.sheet-p')]) x?.style?.removeProperty?.('animation');
    bg.classList.add('out');
    bg.style.pointerEvents = 'none';
    outTimer = window.setTimeout(() => !sheet && (el.innerHTML = ''), 260);
  } else el.innerHTML = '';
  // What opened it may have been drawn again meanwhile: a food logged with + changes Today behind the sheet.
  const back = lastFocus?.isConnected === false ? twinOf(lastFocus, $('#view')!) : lastFocus;
  back?.focus?.({ preventScroll: true });
}

// ---------- two-tap buttons ----------
/** How long a button that deletes something waits for its second tap. */
export const ARM_MS = 4000;
/** A second tap sooner than this is a finger that bounced or a key held down, not a yes: the button keeps waiting. */
export const ARM_MIN_MS = 400;
let armed: { key: string; at: number; timer: ReturnType<typeof setTimeout>; redraw: () => void } | null = null;
/** True while the button for `key` waits for its second tap, so it says "Tap again to ...". */
export const isArmed = (key: string) => armed?.key === key;
/** Puts a waiting button back without drawing it, for a sheet about to be drawn anyway. Only keys starting with `start`. */
export function disarm(start = '') {
  if (!armed?.key.startsWith(start)) return;
  clearTimeout(armed.timer);
  armed = null;
}
const inPage = () => typeof document !== 'undefined';
const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '');
/** Something is typed in the open sheet, or the cursor is in it: a redraw nobody asked for has to wait. */
export const sheetTyped = () => (typing() && !!document.activeElement?.closest('#sheet')) || [...($('#sheet')?.querySelectorAll<HTMLInputElement>('input,textarea') ?? [])].some((x) => x.value !== x.defaultValue);

/**
 * Runs `redraw` and keeps focus on the button that had it. A button drawn again is a new element, so focus would
 * fall to the page: a screen reader would not read the button's new "Tap again ..." label, and a keyboard or switch
 * user would have to find the button again within the 4 s. The new button is found by the same data-act and data-k.
 * Focus the redraw put somewhere on purpose is left there.
 */
export function keepFocus(redraw: () => void) {
  const was = document.activeElement as HTMLElement | null;
  redraw();
  if (!was?.dataset?.act || was.isConnected) return;
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && !now.classList?.contains('sheet-p')) return;
  twinOf(was, (sheet && $('#sheet')) || document)?.focus({ preventScroll: true });
}
/** The button that does now what `was` did before it was drawn again: the same action for the same thing. */
function twinOf({ dataset: { act, k } }: HTMLElement, root: ParentNode) {
  return act ? [...root.querySelectorAll<HTMLElement>('[data-act]')].find((el) => el.dataset.act === act && el.dataset.k === k) : undefined;
}

/**
 * Draws a longer list, then puts focus on the first of its new rows (`rows` finds them all). The button that asked for
 * more goes away on the last page, and focus would fall to the top of the page with it.
 */
export function showMore(rows: string, redraw: () => void) {
  const had = document.querySelectorAll(rows).length;
  redraw();
  document.querySelectorAll<HTMLElement>(rows)[had]?.focus({ preventScroll: true });
}

/**
 * A button that deletes or resets something takes two taps. The first arms `key`, draws the button again with
 * `redraw` (it says "Tap again to ..." while isArmed(key)), gives a warning buzz and returns false. A second tap
 * within 4 s buzzes once and returns true, and the caller goes ahead. After 4 s the button goes back and is drawn again, so it never
 * says "Tap again" when a tap would only arm it again. One button waits at a time: arming another puts the first
 * back. `redraw` is drawTab() or drawSheet(), which draw only the button, never a box that is being typed in.
 */
export function arm(key: string, redraw: () => void): boolean {
  if (armed?.key === key) {
    if (performance.now() - armed.at < ARM_MIN_MS) return false;
    disarm();
    // The tap that really deletes or resets: one firm buzz, the same on every screen. Callers never buzz again.
    haptic('press');
    return true;
  }
  const before = armed?.redraw;
  disarm();
  armed = {
    key,
    at: performance.now(), // not Date.now(): the phone's clock can be set back between two taps
    redraw,
    timer: setTimeout(() => {
      armed = null;
      if (inPage()) keepFocus(redraw);
    }, ARM_MS),
  };
  if (inPage()) {
    haptic('warning');
    keepFocus(() => {
      before?.();
      redraw();
    });
  }
  return false;
}

/**
 * Puts back the parts of `root` that match `sel` from `html`, a fresh render of it, where they changed. The rest is
 * left as it is, so a box keeps what was typed in it, a video keeps playing and the scroll stays put. False when the
 * parts do not pair up one to one.
 */
function patch(root: ParentNode, html: string, sel: string) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const live = root.querySelectorAll(sel);
  const fresh = tpl.content.querySelectorAll(sel);
  if (live.length !== fresh.length) return false;
  live.forEach((el, i) => el.outerHTML !== fresh[i].outerHTML && el.replaceWith(fresh[i]));
  return true;
}
/** A redraw for arm() on screen `t`: draws again what matches `sel` (the button, and a note that goes with it) while that screen shows. */
export const drawTab = (t: Tab, sel: string) => () => {
  const v = $('#view');
  if (tab !== t || !v || patch(v, views[t]!(), sel)) return;
  render(); // waits while a box on the screen is being typed in
};
/** A redraw for arm() in sheet `k`: draws again what matches `sel` while that sheet is open. */
export const drawSheet = (k: string, sel: string) => () => {
  const b = $('#sheet .sheet-b');
  if (sheet !== k || !b) return;
  const s = sheets[k](),
    f = $('#sheet .sheet-f');
  if ((patch(b, s.body, sel) && (!f || patch(f, s.foot ?? '', sel))) || typing()) return;
  renderSheet();
};

act({
  closesheet: () => closeSheet(),
  sheetbg: (_k, el, e) => {
    if (e.target === el) closeSheet();
  },
});
/** Whether a sheet let go `dy` px further down, after `ms`, closes: far enough, or flicked. Up it gives only a little. */
export const shuts = (dy: number, ms: number) => dy > 80 || (dy > 24 && dy / Math.max(1, ms) > 0.5);
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet) closeSheet();
  });
  // Drag the sheet's header down to close it; a short drag springs back.
  let drag: { y: number; t: number; p: HTMLElement } | null = null;
  document.addEventListener('pointerdown', (e) => {
    const h = (e.target as HTMLElement).closest?.('.sheet-h');
    if (!h || (e.target as HTMLElement).closest('button,a,input')) return;
    const p = h.closest<HTMLElement>('.sheet-p')!;
    drag = { y: e.clientY, t: Date.now(), p };
    p.style.transition = 'none';
    p.style.animation = 'none';
    (h as HTMLElement).setPointerCapture?.(e.pointerId);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const raw = e.clientY - drag.y;
    drag.p.style.transform = `translateY(${(raw > 0 ? raw : raw / 6).toFixed(1)}px)`;
  });
  const end = (e: PointerEvent) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.p.style.transition = `transform ${MAX_MS}ms var(--drawer)`;
    // By where the finger left it: on a busy phone its last moves come only with the lift (leftAt() in src/views/swipe.ts).
    if (e.type === 'pointerup' && shuts(e.clientY - d.y, Date.now() - d.t)) {
      d.p.style.transform = 'translateY(105%)';
      closeSheet();
      if (sheet) d.p.style.transform = ''; // it asked to stay open
    } else d.p.style.transform = '';
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}
