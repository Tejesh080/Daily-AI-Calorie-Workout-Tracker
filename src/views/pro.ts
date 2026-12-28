import { act, arm, drawSheet, forms, isArmed, openSheet, renderSheet, sheet, sheetView, toast } from '../app';
import { SHORT_CODE, checkTester, codeBox, setTester, testerOn } from '../tester';
import { aiReady } from '../ai';
import { TELL_WORKOUT } from '../config';
import { accountsHere } from '../sync/hook';
import { noteFault } from '../crash';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';
import { haptic } from '../native';
import { cleanCode } from '../../supabase/functions/ai-food/sanitize';
import type { Slot } from '../state';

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

// AI logging: free for whoever is signed in, up to FREE_DAILY_AI meals a day (owner, 26 December 2026: "why the hell do we
// need AI testers code logging ... even after signing up"). The sheet says what it does and how to turn it on, and nothing
// about a price.

export const PRO_DAILY_AI = 30;
/** As AI_FREE_DAILY on the server (supabase/functions/ai-food). */
export const FREE_DAILY_AI = 10;
/** Whether the way into AI logging shows: it is on, or an account can turn it on here. */
export const aiOffered = () => aiReady() || accountsHere();

const DEMO = {
  meal: ['2 rotis and a bowl of paneer curry', [['Roti', '2 pieces, 72 g', '145 kcal'], ['Paneer curry', '1 bowl, 202 g', '358 kcal']], '503 kcal, 20 g protein'],
  workout: ['Bench 40 kg 3 sets of 8, then a 20 min walk', [['Barbell bench press', '40 kg, 8 reps each', '3 sets'], ['Walk', 'Saved as an activity', '20 min']], '3 sets, 960 kg'],
} as const;
sheetView('pro', () => ({
  title: 'AI logging',
  sub: `Log a ${about} in one sentence`,
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">“${DEMO[about][0]}”</p>
    ${DEMO[about][1].map(([name, what, n]) => `<div class="prorow"><span><b>${name}</b><small>${what}</small></span><span class="num">${n}</span></div>`).join('')}
    <div class="prosum">Check it, then save<b class="num">${DEMO[about][2]}</b></div>
  </div>
  <p class="prosay">${about === 'workout' ? 'Write or say what you did, in your own words.' : 'Write what you ate, or take a photo of your plate.'} You check everything before it’s saved. It’s free, up to ${testerOn() ? 40 : FREE_DAILY_AI} ${TELL_WORKOUT ? 'meals and workouts' : 'meals'} a day.</p>
  ${aiReady() ? `<button class="btn wide aigo" data-act="protry">Try AI logging</button>` : accountsHere() ? '<button class="btn wide" data-act="signin">Continue with Google</button><p class="note" style="margin-top:10px">AI logging needs an account, so that everyone gets their share. Your account also keeps a copy of your log.</p>' : ''}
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

/** The meal somebody without an account was about to log: once they are signed in, that is where they are again. */
export interface Want { slot: Slot; date: string }
let want: Want | null = null;
export const wanted = () => (sheet === 'pro' ? want : null);
/** What the sheet shows as its example: where somebody came from. */
let about: 'meal' | 'workout' = 'meal';
export const openPro = (w: Want | null = null, what: typeof about = 'meal') => {
  want = w;
  about = what;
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
