import { act, openSheet, sheet, sheetView } from '../app';
import { aiReady } from '../ai';
import { accountsHere } from '../sync/hook';
import { noteFault } from '../crash';
import { logDay, slotNow } from './today';
import { refuse } from '../feedback';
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

const DEMO = ['2 rotis and a bowl of paneer curry', [['Roti', '2 pieces, 72 g', '145 kcal'], ['Paneer curry', '1 bowl, 202 g', '358 kcal']], '503 kcal, 20 g protein'] as const;
sheetView('pro', () => ({
  title: 'AI logging',
  sub: 'Log a meal in one sentence',
  body: `<div class="card prodemo" aria-hidden="true">
    <p class="proq">“${DEMO[0]}”</p>
    ${DEMO[1].map(([name, what, n]) => `<div class="prorow"><span><b>${name}</b><small>${what}</small></span><span class="num">${n}</span></div>`).join('')}
    <div class="prosum">Check it, then save<b class="num">${DEMO[2]}</b></div>
  </div>
  <p class="prosay">Write what you ate, or take a photo of your plate. You check everything before it’s saved. It’s free, up to ${FREE_DAILY_AI} meals a day.</p>
  ${aiReady() ? `<button class="btn wide aigo" data-act="protry">Try AI logging</button>` : accountsHere() ? '<button class="btn wide" data-act="signin">Continue with Google</button><p class="note" style="margin-top:10px">AI logging needs an account, so that everyone gets their share. Your account also keeps a copy of your log.</p>' : ''}`,
}));

/** The meal somebody without an account was about to log: once they are signed in, that is where they are again. */
export type Want = { slot: Slot; date: string };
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
