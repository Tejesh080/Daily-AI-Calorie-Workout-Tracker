import { act, openSheet, render, sheetView } from '../app';
import { iosTab } from '../native';
import { accountFull, accountsHere, signedInHere, syncRunning } from '../sync/hook';
import { codeLeft } from '../sync/handover';
import { xSvg } from '../util';
import { goSvg } from './menudish';

// In a tab of Safari on an iPhone: put the app on the Home Screen. Safari deletes what a website keeps after 7 days of use
// without a visit, and the app on the Home Screen starts with nothing of Safari's but the sign-in (src/sync/handover.ts). So
// whoever is signed in is told how, and everybody else to sign in before they move.

/** Until when the card stays away once it was put away. In localStorage: it is about this browser, not about the person. */
const KEY = 'cutto90.home';
const WEEK = 7 * 86_400_000;
const later = () => {
  try {
    return Date.now() < +(localStorage.getItem(KEY) ?? 0);
  } catch {
    return false;
  }
};
/** Cookies come along since iOS 17.2. Before that the app on the Home Screen asks for the sign-in once more. */
export const cookiesCome = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) => {
  const [, major, minor] = /Version\/(\d+)\.(\d+)/.exec(ua) ?? [];
  return !major || +major > 17 || (+major === 17 && +minor >= 2);
};
const signedIn = () => syncRunning() || signedInHere();
/** What the app on the Home Screen will have. It promises a sign-in only while there is a code for it (src/sync/handover.ts). */
export const comesAlong = () =>
  !signedIn()
    ? 'What you typed here does not come along, unless you sign in first.'
    : cookiesCome() && codeLeft()
      ? 'You stay signed in there, and everything you logged comes along.'
      : 'Sign in there with the same Google account, and everything you logged is there.';

// Safari's own buttons, drawn as they look there. iOS 27 has the three lines beside the address, iOS 26 had three dots, and
// before that Share stood at the foot of the screen (Apple's iPhone guide, read on 26 December 2026).
const I = (d: string, name: string) => `<span class="skey"><svg viewBox="0 0 24 24" role="img" aria-label="${name}">${d}</svg></span>`;
const MENU = I('<path d="M4 7h16M4 12h16M4 17h10"/>', 'Page Menu, three lines'),
  DOTS = I('<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>', 'three dots'),
  SHARE = I('<path d="M12 15V3.5M8 7l4-3.5L16 7"/><path d="M8.5 10.5H6V20h12v-9.5h-2.5"/>', 'Share, a box with an arrow'),
  PLUS = I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>', 'a box with a plus');

/** One step: what to do, and the buttons it is about in a column of their own. */
const li = (say: string, keys = '') => `<li><span>${say}</span>${keys && `<span class="skeys">${keys}</span>`}</li>`;
sheetView('home', () => ({
  title: 'Put it on your Home Screen',
  body: `<ol class="hsteps">${li('Beside the address, tap one of these', MENU + DOTS)}${li('Tap Share. On some iPhones it is at the foot of the screen', SHARE)}${li('Scroll down and tap Add to Home Screen', PLUS)}${li('Leave Open as Web App on, and tap Add')}</ol>
  <p class="note">${comesAlong()}</p>
  <div class="stack12" style="margin-top:16px"><button class="btn wide" data-act="closesheet">Got it</button></div>`,
}));

/** One row that opens something, in a card of its own. */
const row = (act: string, name: string, say: string, more = '', cls = '') =>
  `<div class="card homec${cls}"><button type="button" class="homeb" data-act="${act}"><span><b>${name}</b><small>${say}</small></span>${goSvg}</button>${more}</div>`;
/** Over Today, in as little room as it can, so that the day stays in sight. */
export function homeCard(): string {
  if (!iosTab() || later()) return '';
  const x = `<button class="x sm" data-act="homelater" aria-label="Not now">${xSvg}</button>`;
  if (signedIn()) return row('homehow', 'Put it on your Home Screen', 'Opens like an app and keeps your log', x);
  return accountsHere() ? row('signin', 'Sign in to keep your log', 'Safari may delete it after a week without a visit', x) : '';
}
/** The account takes nothing more, and only Settings said so. It stays until there is room again. */
export const fullCard = () => (accountFull() ? row('acctpage', 'Your account is full', 'What you log now stays on this phone only') : '');
/** On the first step of the welcome, for who starts without an account. */
export const homeFirst = () =>
  iosTab() && !signedIn() ? row('homehow', 'Put it on your Home Screen first', 'What you type here stays in Safari, which may delete it after a week without a visit', '', ' first') : '';

act({
  homehow: () => openSheet('home'),
  acctpage: () => void (location.hash = 'settings?account'),
  homelater() {
    try {
      localStorage.setItem(KEY, String(Date.now() + WEEK));
    } catch {
      /* it comes back at the next start */
    }
    render(true);
  },
});
