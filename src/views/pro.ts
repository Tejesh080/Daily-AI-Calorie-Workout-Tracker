import { act, openSheet, sheet, sheetView } from '../app';
import { aiReady } from '../ai';
import { accountsHere } from '../sync/hook';
import { noteFault } from '../crash';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';
import { isBigText } from '../textscale';
import type { Laid } from '../thali';
import { esc } from '../util';
import type { Slot } from '../state';
import { thaliHtml } from './thali';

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

/** Said wherever typed words are about to be sent. */
export const WORDS_ONLY = 'Only your words go to the AI, never your name or weight.';

/** A meal as the AI reads it, to show what comes of one sentence. */
const DEMO = {
  said: '2 rotis and a bowl of paneer curry',
  on: ['Roti', 'Paneer curry'].map((name): Laid => ({ k: name, fav: { id: name, name, t: 0, es: [{ name, fid: null, g: null, v: [] }] }, n: 1 })),
  kcal: 503,
  gives: '<b>20 g</b> protein, <b>47 g</b> carbs, <b>26 g</b> fat',
};
sheetView('pro', () => {
  const said = want?.text?.trim();
  return {
    title: 'AI logging',
    body: `<div class="prodemo">${said || isBigText() ? '' : thaliHtml(DEMO.on, '')}<p class="aiquote">“${esc(said || DEMO.said)}”</p>${said ? '' : `<p class="hnum num"><span class="big">${DEMO.kcal}</span><small> kcal</small></p><p class="akmacl num">${DEMO.gives}</p>`}</div>
  <p class="prosay">${said ? `The AI works out what is in it, and you check it before it’s saved. ${WORDS_ONLY}` : `Write what you ate, or take a photo of your plate. You check everything before it’s saved. It’s free, up to ${FREE_DAILY_AI} meals a day.`}</p>
  ${aiReady() ? '<button class="btn wide" data-act="protry">Try AI logging</button>' : accountsHere() ? `<button class="btn wide" data-act="signin">Continue with Google</button><p class="note">AI logging needs an account, so that everyone gets their share${said ? `: ${FREE_DAILY_AI} meals a day, free` : ''}. Your account also keeps a copy of your log.</p>` : ''}`,
  };
});

/** The meal somebody without an account was about to log, with the words they had typed: once they are signed in, that is where they are again. */
export type Want = { slot: Slot; date: string; text?: string };
let want: Want | null = null;
export const wanted = () => (sheet === 'pro' ? want : null);
export const openPro = (w: Want | null = null) => {
  want = w;
  openSheet('pro');
};

act({
  pro: () => openPro(),
  protry: () => void openAi('describe', slotNow(), logDay()),
});
