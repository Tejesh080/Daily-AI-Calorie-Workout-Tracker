import { S, act, closeSheet, forms, newDay, openSheet, render, renderSheet, save, sheet, sheetDay, sheetTyped, sheetView, toast } from '../app';
import { askSteps, canReadSteps, healthAvailable, openHealthSettings, readSteps } from '../health';
import { dayLog, peekDay } from '../logic';
import { flashLater } from '../motion';
import { haptic, isNative, onIos } from '../native';
import { STEP_GOAL_HELP, applySteps, clearSteps, parseStepGoal, parseSteps, stepGoal, stepWeek, stepsDone, stepsOf, stepsShown } from '../steps';
import { DAYS, addDays, dayLabel, dowOf, esc, fmt, today } from '../util';
import { NO_BAR } from './statblock';
import { stepRing } from './things';
import { refuse } from '../feedback';

// The steps sheet, opened from the Steps tile on Today: the count for the day, the last week and the daily goal.

let date = '';
newDay.push((was, left) => (date = sheetDay(date, was, left)));
/** Whether Health Connect is on this phone, as last asked: null before that. */
let avail: boolean | null = null;
let busy = false;

/** Opens the steps sheet for a day (today unless another day is being looked at). */
export function openSteps(d = today()) {
  date = d;
  openSheet('steps');
  if (!isNative()) return;
  void syncSteps();
  // Asked each time: the person may have just installed or updated it.
  void healthAvailable().then((v) => {
    if (v === avail) return;
    avail = v;
    redraw();
  });
}

/**
 * Reads the last two weeks of steps from the phone when the person has connected Health Connect.
 * If they have since taken the permission back, the app quietly goes back to typed counts. A question Health Connect
 * did not answer (it is being updated, or still starting) says nothing about that: the next look asks again.
 */
export async function syncSteps() {
  if (!S?.prefs.health || !isNative() || busy) return; // S is not there yet if the phone wakes the app mid start-up
  busy = true;
  try {
    const may = await canReadSteps();
    if (may === false) {
      delete S.prefs.health;
      save();
    }
    const by = may ? await readSteps() : null;
    if (by && applySteps(S.days, by)) {
      save();
      render();
    }
  } finally {
    busy = false;
    redraw();
  }
}
/** Draws the steps sheet with what was just read, unless a count is being typed in it. */
const redraw = () => void (sheet === 'steps' && !sheetTyped() && renderSheet());

/** The card that connects or disconnects Health Connect. Only in the Android app. */
function healthCard() {
  if (!isNative()) return '';
  if (S.prefs.health)
    return `<div class="card sthc"><span><b>Steps come from Health Connect</b><small>They update when you open the app. A day you type yourself stays as you typed it.</small></span><button class="link" data-act="sthcoff">Stop</button></div>`;
  if (avail === false) return `<p class="note" style="margin-top:10px">Health Connect can fill in your steps, but it’s not set up on this phone.</p>`;
  return `<div class="card sthc"><span><b>Fill in steps automatically</b><small>From Health Connect. Cals and Reps reads your step count and nothing else.</small></span><button class="btn" data-act="sthcon"${avail ? '' : ' disabled'}>Connect</button></div>`;
}

/** Seven bars for the week ending on the day, each as tall as its share of the goal. */
function weekBars(d: string, goal: number) {
  const week = stepWeek(d, S.days, goal);
  const top = Math.max(goal, ...week.map((x) => x.n ?? 0));
  return `<div class="stbars" style="--g:${(goal / top).toFixed(3)}" role="img" aria-label="${week.filter((x) => x.done).length} of these 7 days reached the goal">${week
    .map((x) => {
      const h = x.n != null ? Math.max(4, (x.n / top) * 100) : x.done ? (goal / top) * 100 : 0;
      return `<span><span>${h ? `<i class="${x.done ? 'on' : ''}" style="height:${h.toFixed(1)}%"></i>` : NO_BAR}</span>${x.date === d ? `<b>${DAYS[dowOf(x.date)][0]}</b>` : DAYS[dowOf(x.date)][0]}</span>`;
    })
    .join('')}</div>`;
}

/** Apple lets only apps from its App Store read the steps an iPhone counts, no website. */
const IPHONE = 'Find the number in your iPhone’s Health app, under Steps. Apple doesn’t let a website read it.';

export function stepsSheet() {
  const d = date || today(),
    goal = stepGoal(S.prefs),
    L = peekDay(d),
    n = stepsOf(L),
    ticked = n == null && stepsDone(L, goal), // done before counts existed: no number was ever typed
    // The phone knows the last two weeks (readSteps()).
    typed = !!L?.typed && !!S.prefs.health && isNative() && d > addDays(today(), -14),
    hint = ticked ? 'Ticked as done, without a number. Type one to replace the tick.' : typed ? 'You typed this count. Empty the box and save to go back to the phone’s.' : onIos() ? IPHONE : '';
  return {
    title: 'Steps',
    sub: d === today() ? '' : esc(dayLabel(d)),
    body: `<div class="card hero stsum wsum"><div><small>${d === today() ? 'So far today' : 'That day'}</small><b class="num">${fmt(stepsShown(L, goal))}</b><small class="num">${ticked ? 'Goal reached' : `of ${fmt(goal)} steps`}</small></div>${weekBars(d, goal)}${stepRing('sheet', stepsShown(L, goal) / goal, { count: stepsShown(L, goal), goal })}</div>
    <form data-form="stepsave" class="form" style="margin-top:14px" novalidate><label class="full">Steps on your phone or watch${d === today() ? '' : ' that day'}<input name="n" type="text" inputmode="numeric" autocomplete="off" maxlength="9" value="${n ?? ''}" placeholder="e.g. 7,500"></label><button class="btn wide full">Save</button>${hint ? `<p class="note full" style="margin:0">${hint}</p>` : ''}</form>
    <form data-form="stepgoal" class="form stgoal" novalidate><label>Daily goal<input name="goal" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="${goal}"></label><button class="ghost">Set goal</button></form>
    ${healthCard()}`,
  };
}
sheetView('steps', stepsSheet);

forms({
  stepsave(f) {
    const raw = String(new FormData(f).get('n') || '').trim();
    const d = date || today();
    if (!raw) {
      clearSteps(peekDay(d));
    } else {
      const n = parseSteps(raw);
      if (n == null) return refuse('Enter a whole number of steps, like 7500');
      const L = dayLog(d);
      L.st = n;
      L.typed = 1;
      delete L.steps; // a real count replaces an old tick
    }
    save();
    closeSheet();
    if (raw) flashLater(() => [document.querySelector('#view .th-shoe')]); // it takes a step
    render(true);
    haptic('success');
    toast(raw ? 'Steps saved' : 'Steps cleared');
    if (!raw) void syncSteps(); // the phone's own count comes back
  },
  stepgoal(f) {
    const n = parseStepGoal(String(new FormData(f).get('goal') || ''));
    if (n == null) return refuse(STEP_GOAL_HELP);
    S.prefs.stepGoal = n;
    save();
    render(true);
    openSheet('steps');
    haptic('success');
    toast(`Goal set to ${fmt(n)} steps a day`);
  },
});

act({
  async sthcon() {
    if (!(await askSteps())) return refuse('Steps were not allowed. You can still type them.');
    S.prefs.health = true;
    save();
    haptic('success');
    toast('Connected. Your steps will fill in by themselves.');
    await syncSteps();
    if (sheet === 'steps') renderSheet();
  },
  sthcoff() {
    delete S.prefs.health;
    save();
    renderSheet();
    toast('Stopped reading steps. Health Connect opens next if you also want to remove the permission.');
    void openHealthSettings();
  },
});
