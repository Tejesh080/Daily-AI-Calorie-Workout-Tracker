import { act, arm, drawSheet, forms, isArmed, openSheet, renderSheet, sheet, sheetView, toast } from '../app';
import { SHORT_CODE, checkTester, codeBox, setTester, testerOn } from '../tester';
import { aiReady } from '../ai';
import { noteFault } from '../crash';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';
import { haptic } from '../native';
import { cleanCode } from '../../supabase/functions/ai-food/sanitize';

/** The AI sheet's code loads the first time it is opened, not with the app (it is fetched in idle time after start). */
export const loadAi = { from: () => import('./ai') };
/** Opens AI logging. On a slow connection its code can take a while: by then it must not open over something else. */
export async function openAi(...a: Parameters<typeof import('./ai').openAi>) {
  const asked = sheet;
  const m = await loadAi.from().catch((e) => (noteFault('part', e), null));
  if (sheet !== asked) return;
  if (m) m.openAi(...a);
  else refuse('Couldn’t open AI logging. Check your connection and try again.');
}

// AI logging, the part of Cals and Reps Pro that is built. Until Play Billing exists it is only for testers: the
// sheet shows what it does and takes a tester code, and says nothing about a price or "coming soon". Once billing is
// live, PRO_PRICE goes on this sheet with the button that starts the purchase.

export const PRO_PRICE = '₹30';
export const PRO_DAILY_AI = 30;

sheetView('pro', () => ({
  title: 'AI logging',
  sub: 'Log a meal in one sentence',
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">“2 rotis and a bowl of paneer curry”</p>
    <div class="prorow"><span><b>Roti</b><small>2 pieces, 72 g</small></span><span class="num">145 kcal</span></div>
    <div class="prorow"><span><b>Paneer curry</b><small>1 bowl, 202 g</small></span><span class="num">358 kcal</span></div>
    <div class="prosum">Check it, then save<b class="num">503 kcal, 20 g protein</b></div>
  </div>
  <p class="prosay">Write what you ate, or take a photo of your plate. You check everything before it’s saved. You can do this ${PRO_DAILY_AI} times a day.</p>
  ${aiReady() ? `<button class="btn wide aigo" data-act="protry">Try AI logging</button>` : '<p class="note">Being tested now. Everything else in the app is free.</p>'}
  ${testerHtml()}`,
}));

// Testers can turn AI logging on with a code while sign-in and billing are still being built.
let testerOpen = false;
let testerBusy = false;
/** The code as typed, so it is still in the box when it was wrong by one letter. */
let testerTyped = '';
function testerHtml() {
  if (testerOn()) return `<div class="card protester"><span><b>AI logging is on for this phone</b><small>Turned on with a tester code.</small></span><button class="link" data-act="protesteroff">${isArmed('protesteroff') ? 'Tap again to turn it off' : 'Turn off'}</button></div>`;
  if (!testerOpen) return `<div class="row" style="justify-content:center"><button class="link" data-act="protester">Have a tester code?</button></div>`;
  return `<form data-form="tester" class="form card protester" novalidate>${codeBox(testerTyped)}<button class="btn wide"${testerBusy ? ' disabled' : ''}>${testerBusy ? 'Checking…' : 'Turn on AI logging'}</button></form>`;
}

export const openPro = () => {
  openSheet('pro');
};

forms({
  async tester(f) {
    if (testerBusy) return;
    testerTyped = String(new FormData(f).get('code') || '');
    const code = cleanCode(testerTyped);
    if (code.length < 12) return refuse(SHORT_CODE);
    // Only the button changes while the code is checked: the box keeps what is in it.
    const button = drawSheet('pro', '.protester .btn');
    testerBusy = true;
    button();
    const r = await checkTester(code);
    testerBusy = false;
    if (r.r !== 'ok') {
      button();
      return refuse(r.r === 'wrong' ? r.why : r.r === 'failed' ? 'Couldn’t check the code just now. Try again in a moment.' : 'You’re offline. Try again when you have a connection.', '.protester input');
    }
    await setTester(code);
    testerOpen = false;
    testerTyped = '';
    haptic('success');
    toast('AI logging is on for this phone');
    if (sheet === 'pro') renderSheet();
  },
});

act({
  protester() {
    testerOpen = true;
    renderSheet();
  },
  // It forgets the code, which has to be typed again to turn AI logging back on.
  async protesteroff() {
    if (!arm('protesteroff', drawSheet('pro', '[data-act="protesteroff"]'))) return;
    await setTester('');
    toast('AI logging is off for this phone');
    if (sheet === 'pro') renderSheet();
  },
  pro: () => openPro(),
  protry: () => openAi('describe', slotNow(), logDay()),
});
