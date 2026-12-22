import { act, drawSheet, forms, openSheet, renderSheet, sheet, sheetView, toast } from '../app';
import { checkTester, setTester, testerOn } from '../tester';
import { aiReady } from '../ai';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';
import { esc } from '../util';
import { cleanCode } from '../../supabase/functions/ai-food/sanitize';

/** The AI sheet's code loads the first time it is opened, not with the app (it is fetched in idle time after start). */
export const loadAi = { from: () => import('./ai') };
/** Opens AI logging. On a slow connection its code can take a while: by then it must not open over something else. */
export async function openAi(...a: Parameters<typeof import('./ai').openAi>) {
  const asked = sheet;
  const m = await loadAi.from().catch(() => null);
  if (sheet !== asked) return;
  if (m) m.openAi(...a);
  else refuse("Couldn't open AI logging. Check your connection and try again.");
}

// AI logging, the part of Cals and Reps Pro that is built. Until Play Billing exists it is only for testers: the
// sheet shows what it does and takes a tester code, and says nothing about a price or "coming soon". Once billing is
// live, PRO_PRICE goes on this sheet with the button that starts the purchase.

export const PRO_PRICE = '₹30';
export const PRO_DAILY_AI = 30;

const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const spark =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/></svg>';

export const PRO_PERKS = ['Describe a meal in your own words', 'Snap a photo of your plate', 'You check every item before it is saved', `Up to ${PRO_DAILY_AI} AI logs a day`];

sheetView('pro', () => ({
  title: 'AI logging',
  sub: 'Log a meal in one sentence',
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">"2 rotis and a bowl of paneer curry"</p>
    <div class="prorow"><span><b>Chapati/roti × 2</b><small>72 g</small></span><span class="num">145 kcal</span></div>
    <div class="prorow"><span><b>Paneer curry</b><small>1 bowl, 202 g</small></span><span class="num">358 kcal</span></div>
    <div class="prosum"><span class="prospark">${spark}</span>Check it, then save<b class="num">503 kcal · 20 g protein</b></div>
  </div>
  <ul class="properks" style="margin-top:14px">${PRO_PERKS.map((p) => `<li>${tick}${p}</li>`).join('')}</ul>
  ${aiReady() ? `<button class="btn wide aigo" data-act="protry">${spark}Try AI logging</button>` : '<p class="note">Being tested now. Everything else in the app is free.</p>'}
  ${testerHtml()}`,
}));

// Testers can turn AI logging on with a code while sign-in and billing are still being built.
let testerOpen = false;
let testerBusy = false;
/** The code as typed, so it is still in the box when it was wrong by one letter. */
let testerTyped = '';
function testerHtml() {
  if (testerOn()) return `<div class="card protester"><span><b>AI logging is on for this phone</b><small>Turned on with a tester code.</small></span><button class="link" data-act="protesteroff">Remove</button></div>`;
  if (!testerOpen) return `<div class="row" style="justify-content:center"><button class="link" data-act="protester">Have a tester code?</button></div>`;
  return `<form data-form="tester" class="form card protester"><label class="full">Tester code<input name="code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="80" value="${esc(testerTyped)}" required></label><button class="btn wide"${testerBusy ? ' disabled' : ''}>${testerBusy ? 'Checking…' : 'Turn on AI logging'}</button></form>`;
}

export const openPro = () => {
  openSheet('pro');
};

forms({
  async tester(f) {
    if (testerBusy) return;
    testerTyped = String(new FormData(f).get('code') || '');
    const code = cleanCode(testerTyped);
    if (code.length < 12) return refuse('That code is too short. Check it and try again.');
    // Only the button changes while the code is checked: the box keeps what is in it.
    const button = drawSheet('pro', '.protester .btn');
    testerBusy = true;
    button();
    const r = await checkTester(code);
    testerBusy = false;
    if (r.r !== 'ok') {
      button();
      return refuse(r.r === 'wrong' ? r.why : r.r === 'failed' ? 'The code could not be checked just now. Try again in a moment.' : 'No connection. Try again when you are online.');
    }
    await setTester(code);
    testerOpen = false;
    testerTyped = '';
    toast('AI logging is on for this phone');
    if (sheet === 'pro') renderSheet();
  },
});

act({
  protester() {
    testerOpen = true;
    renderSheet();
  },
  async protesteroff() {
    await setTester('');
    toast('Tester code removed');
    if (sheet === 'pro') renderSheet();
  },
  pro: () => openPro(),
  protry: () => openAi('describe', slotNow(), logDay()),
});
