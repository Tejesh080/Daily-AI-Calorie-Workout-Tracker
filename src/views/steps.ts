import { S, closeSheet, forms, newDay, openSheet, render, save, sheetDay, sheetView, toast } from '../app';
import { healthCard, lookForHealth, syncHealth } from './healthconnect';
import { dayLog, peekDay } from '../logic';
import { flashLater } from '../motion';
import { haptic, isNative, onIos } from '../native';
import { STEP_GOAL_HELP, clearSteps, parseStepGoal, parseSteps, stepGoal, stepWeek, stepsDone, stepsOf, stepsShown } from '../steps';
import { $, DAYS, addDays, dayLabel, dayWord, dowOf, esc, fmt, today } from '../util';
import { letters, pills } from './pills';
import { shoe, tube } from './things';
import { numEms } from './todaybits';
import { refuse } from '../feedback';

// The steps sheet, opened from the Steps tile on Today: the count for the day, the last week and the daily goal.

let date = '';
newDay.push((was, left) => (date = sheetDay(date, was, left)));
/** Opens the steps sheet for a day (today unless another day is being looked at). */
export function openSteps(d = today()) {
  date = d;
  openSheet('steps');
  if (!isNative()) return;
  void syncHealth();
  void lookForHealth();
}

/** Seven tubes for the week ending on the day, the goal a line of dots. A day ticked without a number reached it. */
function week(d: string, goal: number) {
  const days = stepWeek(d, S.days, goal);
  return `<div class="wkpls" role="img" aria-label="${days.filter((x) => x.done).length} of these 7 days reached the goal">${pills(
    days.map((x) => x.n ?? (x.done ? goal : null)),
    { kind: 'pro', target: goal },
  )}${letters(days.map((x) => (x.date === d ? `<b>${DAYS[dowOf(x.date)][0]}</b>` : DAYS[dowOf(x.date)][0])))}</div>`;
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
    body: `<form id="stform" data-form="stepsave" novalidate><div class="card hero stsum wsum stnow"><label class="sbox stbox" style="--w:${numEms(n == null ? '0' : fmt(n))}">Steps on your phone or watch${d === today() ? '' : ' that day'}<input name="n" type="text" inputmode="numeric" autocomplete="off" maxlength="9" value="${n == null ? '' : fmt(n)}" placeholder="0"></label>${shoe}<small class="num">${ticked ? 'Goal reached' : `of ${fmt(goal)} steps`}</small></div></form>
    ${tube('stsheet', stepsShown(L, goal) / goal, 'pro', { thick: true })}
    ${hint ? `<p class="note" style="margin:10px 0 0">${hint}</p>` : ''}
    ${week(d, goal)}
    <form data-form="stepgoal" class="form stgoal" novalidate><label>Daily goal<input name="goal" type="text" inputmode="numeric" autocomplete="off" maxlength="7" value="${goal}"></label><button class="ghost">Set goal</button></form>
    ${healthCard()}`,
    foot: '<div class="fput"><button class="btn wide" form="stform">Save</button></div>',
  };
}
sheetView('steps', stepsSheet);

// The big box is as wide as what stands in it.
const wide = (t: HTMLInputElement) => t.closest<HTMLElement>('.stbox')?.style.setProperty('--w', String(numEms(t.value || '0')));
if (typeof document !== 'undefined')
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'n') wide(t);
  });

forms({
  stepsave(f) {
    const raw = String(new FormData(f).get('n') || '').trim();
    const d = date || today();
    // Save stands at the foot of the sheet, under the goal as well: a goal typed there is saved with it, and if the count
    // is as it was, the goal is all that changes.
    const box = $<HTMLInputElement>('#sheet [name="goal"]'),
      goal = box?.value && box.value !== box.defaultValue ? parseStepGoal(box.value) : undefined;
    if (goal === null) return refuse(STEP_GOAL_HELP, '#sheet [name="goal"]');
    // Only the goal changed: the count and its day are left alone.
    if (goal && raw.replace(/[\s,]/g, '') === String(stepsOf(peekDay(d)) ?? '')) {
      S.prefs.stepGoal = goal;
      save();
      closeSheet();
      render(true);
      haptic('success');
      toast(`Goal set to ${fmt(goal)} steps a day`);
      return;
    }
    // Both boxes are read before either is written: a count that is refused leaves the goal as it was.
    const n = raw ? parseSteps(raw) : null;
    if (raw && n == null) return refuse('Enter a whole number of steps, like 7500');
    if (goal) S.prefs.stepGoal = goal;
    if (n == null) {
      clearSteps(peekDay(d));
    } else {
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
    // A day that is not today is said: the sheet may have stood over midnight, and Today behind it shows the new day.
    toast(!raw ? 'Steps cleared' : d === today() ? 'Steps saved' : `Steps saved for ${dayWord(d)}`);
    if (!raw) void syncHealth(); // the phone's own count comes back
  },
  stepgoal(f) {
    const n = parseStepGoal(String(new FormData(f).get('goal') || ''));
    if (n == null) return refuse(STEP_GOAL_HELP);
    S.prefs.stepGoal = n;
    save();
    // A count typed above and not saved yet goes into its box in the sheet drawn again.
    const box = $<HTMLInputElement>('#sheet [name="n"]'),
      typed = box && box.value !== box.defaultValue ? box.value : null;
    render(true);
    openSheet('steps');
    const now = typed == null ? null : $<HTMLInputElement>('#sheet [name="n"]');
    if (now) {
      now.value = typed!;
      wide(now);
    }
    haptic('success');
    toast(`Goal set to ${fmt(n)} steps a day`);
  },
});
