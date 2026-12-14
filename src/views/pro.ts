import { act, forms, openSheet, renderSheet, sheetView, toast } from '../app';
import { checkTester, setTester, testerOn } from '../tester';
import { aiReady } from '../ai';
import { haptic } from '../native';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';

/** The AI sheet loads the first time it is opened, not with the app (it is fetched in idle time after start). */
const openAi = (...a: Parameters<typeof import('./ai').openAi>) => import('./ai').then((m) => m.openAi(...a));

// Cals and Reps Pro: what it adds and what it costs. Billing is not live yet, so the button says so; once Play
// Billing exists it starts the purchase, and demo builds let you try AI logging from here.

export const PRO_PRICE = '₹30';
export const PRO_DAILY_AI = 30;

const tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const spark =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.6 8 18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5 10.4 8Z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/></svg>';

export const PRO_PERKS = ['Describe a meal in your own words', 'Snap a photo of your plate', 'You check every item before it is saved', `Up to ${PRO_DAILY_AI} AI logs a day`];

sheetView('pro', () => ({
  title: 'Cals and Reps Pro',
  sub: 'Log a meal in one sentence',
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">"2 rotis and a bowl of paneer curry"</p>
    <div class="prorow"><span><b>Chapati/roti × 2</b><small>72 g</small></span><span class="num">145 kcal</span></div>
    <div class="prorow"><span><b>Paneer curry</b><small>1 bowl, 202 g</small></span><span class="num">358 kcal</span></div>
    <div class="prosum"><span class="prospark">${spark}</span>Check it, then save<b class="num">503 kcal · 20 g protein</b></div>
  </div>
  <ul class="properks" style="margin-top:14px">${PRO_PERKS.map((p) => `<li>${tick}${p}</li>`).join('')}</ul>
  <div class="proprice"><b class="num">${PRO_PRICE}</b><small>a month</small></div>
  ${aiReady() ? `<button class="btn wide aigo" data-act="protry">${spark}Try AI logging</button>` : '<button class="btn wide" disabled>Coming soon</button>'}
  <p class="note" style="text-align:center;margin-top:10px">Billed through Google Play. Cancel any time. Everything else stays free.</p>
  ${testerHtml()}`,
}));

// Testers can turn AI logging on with a code while sign-in and billing are still being built.
let testerOpen = false;
let testerBusy = false;
function testerHtml() {
  if (testerOn()) return `<div class="card protester"><span><b>AI logging is on for this phone</b><small>Turned on with a tester code.</small></span><button class="link" data-act="protesteroff">Remove</button></div>`;
  if (!testerOpen) return `<div class="row" style="justify-content:center"><button class="link" data-act="protester">Have a tester code?</button></div>`;
  return `<form data-form="tester" class="form card protester"><label class="full">Tester code<input name="code" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="80" required></label><button class="btn wide"${testerBusy ? ' disabled' : ''}>${testerBusy ? 'Checking...' : 'Turn on AI logging'}</button></form>`;
}

export const openPro = () => {
  haptic('tap');
  openSheet('pro');
};

forms({
  async tester(f) {
    const code = String(new FormData(f).get('code') || '').trim();
    if (code.length < 12) return refuse('That code is too short. Check it and try again.');
    testerBusy = true;
    renderSheet();
    const r = await checkTester(code);
    testerBusy = false;
    if (r.r === 'ok') {
      await setTester(code);
      testerOpen = false;
      toast('AI logging is on for this phone');
    } else toast(r.r === 'wrong' ? r.why : 'No connection. Try again when you are online.');
    renderSheet();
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
    renderSheet();
  },
  pro: () => openPro(),
  protry: () => openAi('describe', slotNow(), logDay()),
});
