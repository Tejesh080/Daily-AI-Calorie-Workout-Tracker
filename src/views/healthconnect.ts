import { S, act, closeSheet, render, renderSheet, save, sheet, sheetTyped, tab, toast } from '../app';
import { refuse } from '../feedback';
import { askHealth, canRead, healthAvailable, KINDS, openHealthSettings, readSteps, readWeights, readWorkouts, type Kind } from '../health';
import { DAYS_BACK, takeWeights, takeWorkouts } from '../healthin';
import { haptic, isNative, onIos } from '../native';
import { applySteps } from '../steps';
import { daysBetween, today, xSvg } from '../util';
import { goSvg } from './menudish';

// Health Connect: the card that offers it on Today, its page in Settings, its card in the steps sheet, and the reading itself.

/** Whether Health Connect is on this phone, as last asked: null before that. */
let avail: boolean | null = null;
/** What may be read, as last asked. */
let may: Kind[] | null = null;
let busy = false;
const here = () => isNative() && !onIos();

/** Asks whether Health Connect is there. Asked again each time: the person may have just installed or updated it. */
export async function lookForHealth() {
  if (!here()) return;
  const v = await healthAvailable();
  if (v === avail) return;
  avail = v;
  redraw();
}

/**
 * Reads what is new when the person has connected Health Connect. If they have since taken every permission back, the app
 * quietly goes back to what is typed. A question Health Connect did not answer (it is being updated, or still starting)
 * says nothing about that: the next look asks again. Returns how many weigh-ins and workouts came in.
 */
export async function syncHealth(): Promise<{ weights: number; workouts: number }> {
  const came = { weights: 0, workouts: 0 };
  if (!S?.prefs.health || !here() || busy) return came; // S is not there yet if the phone wakes the app mid start-up
  busy = true;
  // Signing out or restoring a backup puts another log in the place of this one, and that gets nothing of what was asked for it.
  const s = S,
    was = String(may),
    still = () => S === s && !!s.prefs.health;
  let changed = false;
  try {
    const got = await canRead();
    if (!still()) return came;
    if (got && !got.length) {
      delete s.prefs.health;
      changed = true;
    }
    may = got ?? may;
    const by = got?.includes('steps') ? await readSteps() : null;
    if (by && still() && applySteps(s.days, by)) changed = true;
    const kg = still() && got?.includes('weight') ? await readWeights(DAYS_BACK) : null;
    if (kg && still()) came.weights = takeWeights(s, kg);
    // From the last look on, and three days before it: a watch may hand over a workout late.
    const at = s.hc?.at,
      days = at ? Math.min(DAYS_BACK, Math.max(1, daysBetween(at, today()) + 4)) : DAYS_BACK,
      list = still() && got?.includes('workouts') ? await readWorkouts(days) : null;
    if (list && still()) {
      came.workouts = takeWorkouts(s, list);
      if (at !== today()) {
        s.hc!.at = today();
        changed = true;
      }
    }
    if (still() && (changed || came.weights || came.workouts)) {
      save();
      render();
    } else if (changed && S === s) save();
  } finally {
    busy = false;
    redraw(String(may) !== was);
  }
  return came;
}
/** Draws the steps sheet and, when what is known has changed, Today or Settings, unless something is being typed there. */
function redraw(screen = true) {
  if (sheet === 'steps' && !sheetTyped()) renderSheet();
  if (screen && S?.profile && (tab === 'today' || tab === 'settings') && !sheet) render();
}

const WORDS: Record<Kind, [name: string, why: string]> = {
  steps: ['Steps', 'For your daily goal'],
  weight: ['Weight', 'Your weigh-ins, from a scale or another app'],
  workouts: ['Workouts', 'Walks, runs and sports from a watch or another app'],
  distance: ['Distance', 'How far each of them went'],
  calories: ['Calories burned', 'Shown with each of them. Your calorie target stays the same'],
};
const reads = (k: Kind) => !!S.prefs.health && (may ?? (k === 'steps' ? ['steps'] : [])).includes(k);

/** Its line in the list of Settings. */
export const healthLine = () => {
  if (!S.prefs.health) return 'Steps, weight and workouts. Not connected';
  const on = (['steps', 'weight', 'workouts'] as const).filter(reads).map((k, i) => (i ? WORDS[k][0].toLowerCase() : WORDS[k][0]));
  return on.length > 1 ? `${on.slice(0, -1).join(', ')} and ${on[on.length - 1]}` : on[0] || 'Connected';
};
export const healthHere = here;
/** Its page: what can be read and what for, before Health Connect's own screen asks. */
export function healthPage(): string {
  const on = !!S.prefs.health,
    all = on && KINDS.every(reads),
    list = `<ul class="hclist">${KINDS.map((k) => `<li><span><b>${WORDS[k][0]}</b><small>${WORDS[k][1]}</small></span>${on ? `<span class="hcs${reads(k) ? ' on' : ''}">${reads(k) ? 'On' : 'Off'}</span>` : ''}</li>`).join('')}</ul>`;
  const buttons =
    avail === false
      ? '<p class="note">Health Connect is not set up on this phone. On Android 13 or older, install it from Google Play first.</p>'
      : on
        ? `<button class="${all ? 'ghost' : 'btn'} wide" data-act="${all ? 'hcopen' : 'sthcon'}">${all ? 'Change in Health Connect' : 'Allow more'}</button><button class="ghost wide" data-act="sthcoff">Stop reading</button>`
        : `<button class="btn wide" data-act="sthcon"${avail ? '' : ' disabled'}>Connect</button>`;
  return `<div class="card"><p class="note">Android keeps what your phone, your watch and other apps measure in Health Connect. This app can fill in:</p>${list}
  <p class="note">${on ? 'You can change this in Health Connect at any time.' : 'You choose which on the next screen.'} The app only reads. What you type yourself always stays.</p><div class="stack12">${buttons}</div></div>`;
}

/** The card in the steps sheet. Only in the Android app. */
export function healthCard() {
  if (!here()) return '';
  if (reads('steps'))
    return `<div class="card sthc"><span><b>Steps come from Health Connect</b><small>They update when you open the app. A day you type yourself stays as you typed it.</small></span><button class="link" data-act="hcpage">Change</button></div>`;
  if (avail === false) return `<p class="note" style="margin-top:10px">Health Connect can fill in your steps, but it’s not set up on this phone.</p>`;
  return `<div class="card sthc"><span><b>Fill in steps automatically</b><small>From Health Connect, with your weight and workouts if you like.</small></span><button class="btn" data-act="sthcon"${avail ? '' : ' disabled'}>Connect</button></div>`;
}

const KEY = 'cutto90.health';
const putAway = () => {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return true;
  }
};
/** Over Today until it is connected or put away for good. Who gave it steps only, before there was more, hears of the rest once. */
export function healthOffer(): string {
  if (!here() || !avail || putAway() || (S.prefs.health && (!may || may.some((k) => k !== 'steps')))) return '';
  return `<div class="card homec"><button type="button" class="homeb" data-act="hcpage"><span><b>${S.prefs.health ? 'More from Health Connect' : 'Fill in automatically'}</b><small>${S.prefs.health ? 'It can fill in your weight and workouts too' : 'Steps, weight and workouts, from Health Connect'}</small></span>${goSvg}</button><button class="x sm" data-act="hclater" aria-label="Not now">${xSvg}</button></div>`;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
act({
  async sthcon() {
    const s = S,
      got = await askHealth();
    if (S !== s) return;
    if (!got.length) return refuse('Nothing was allowed. You can change that in Health Connect, or type it yourself.');
    may = got;
    S.prefs.health = true;
    delete S.hc?.at; // what was just allowed is read from as far back as it goes
    save();
    haptic('success');
    toast('Connected');
    redraw();
    const { weights, workouts } = await syncHealth(),
      n = [weights && plural(weights, 'weigh-in'), workouts && plural(workouts, 'workout')].filter(Boolean);
    if (n.length) toast(`Filled in ${n.join(' and ')}`);
  },
  sthcoff() {
    delete S.prefs.health;
    save();
    redraw();
    toast('Stopped reading. What came in stays. Health Connect opens next if you also want to remove the permission.');
    void openHealthSettings();
  },
  hcopen: () => void openHealthSettings(),
  hcpage() {
    closeSheet();
    if (!sheet) location.hash = 'settings?health';
  },
  hclater() {
    try {
      localStorage.setItem(KEY, today());
    } catch {
      /* it comes back at the next start */
    }
    render(true);
  },
});
