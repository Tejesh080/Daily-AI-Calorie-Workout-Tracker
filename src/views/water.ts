import { slosh } from '../effects';
import { tw, twAttr } from '../motion';
import { S, act, closeSheet, forms, newDay, openSheet, render, renderSheet, save, sheet, sheetDay, sheetView, toast } from '../app';
import { dayLog, peekDay } from '../logic';
import { haptic } from '../native';
import { undoable, refuse } from '../feedback';
import { GLASS, MAX_DAY, WATER_GOAL_HELP, addWater, mlText, parseMl, parseWaterGoal, waterDone, waterGoal, waterOf, waterWeek } from '../water';
import { clamp, DAYS, dayLabel, dayWord, dowOf, esc, onDay, today } from '../util';
import { NO_BAR } from './statblock';

// The water sheet, opened from the Water card on Today: the day's water, the last week, any amount, and the goal.

let date = '';
newDay.push((was, left) => (date = sheetDay(date, was, left)));

/** Opens the water sheet for a day (today unless another day is being looked at). */
export function openWater(d = today()) {
  date = d;
  openSheet('water');
}

/**
 * Adds water to a day (a negative amount takes it away) and says so. Used by the Today card's buttons and the
 * sheet, so both behave the same.
 */
export function logWater(d: string, ml: number) {
  const before = waterOf(peekDay(d));
  if (ml < 0 && !before) return;
  if (ml > 0 && before >= MAX_DAY) return refuse(`${mlText(MAX_DAY)} is the most for one day`);
  const where = onDay(d);
  let n = 0;
  const msg = () => (ml > 0 ? `Added ${mlText(n - before)}. ${mlText(n)} ${where}` : `Took away ${mlText(before - n)}. ${mlText(n)} ${where}`);
  // Adding offers Undo; taking water away is itself the fix, so it stays a plain message.
  if (ml > 0) undoable(d, () => (n = addWater(dayLog(d), ml)), msg);
  else {
    n = addWater(dayLog(d), ml);
    toast(msg());
  }
  save();
  render(true);
  if (sheet === 'water') {
    renderSheet();
    const goal = waterGoal(S.prefs);
    slosh(document.querySelector('#sheet .wlevel'), clamp(before / goal, 0, 1), clamp(n / goal, 0, 1));
  }
  haptic(ml > 0 ? 'success' : 'tap');
}

/** Seven bars for the week ending on the day, each as tall as its share of the goal. */
function weekBars(d: string, goal: number) {
  const week = waterWeek(d, S.days, goal);
  const top = Math.max(goal, ...week.map((x) => x.ml));
  return `<div class="stbars wt" style="--g:${(goal / top).toFixed(3)}" role="img" aria-label="${week.filter((x) => x.done).length} of these 7 days reached the goal">${week
    .map((x) => {
      const h = x.ml ? Math.max(4, (x.ml / top) * 100) : 0;
      return `<span><span>${h ? `<i class="${x.done ? 'on' : ''}" style="height:${h.toFixed(1)}%"></i>` : NO_BAR}</span>${x.date === d ? `<b>${DAYS[dowOf(x.date)][0]}</b>` : DAYS[dowOf(x.date)][0]}</span>`;
    })
    .join('')}</div>`;
}

export function waterSheet() {
  const d = date || today(),
    goal = waterGoal(S.prefs),
    ml = waterOf(peekDay(d));
  return {
    title: 'Water',
    sub: d === today() ? '' : esc(dayLabel(d)),
    body: `<div class="card hero stsum"><div><small>${d === today() ? 'So far today' : 'That day'}</small><b class="num">${mlText(ml).replace(/ (\w+)$/, '<span class="sbu"> $1</span>')}</b><small class="num">${waterDone(ml, goal) ? 'Goal reached' : `of ${mlText(goal)}`}</small></div>${weekBars(d, goal)}<i class="wlevel" aria-hidden="true" ${twAttr('wlevel')} style="${tw('wlevel', 'background-size', `100% ${(clamp(ml / goal, 0, 1) * 100).toFixed(1)}%`, '100% 0%')}"></i></div>
    <div class="wbtns" style="margin-top:14px"><button class="ghost" data-act="h2osub"${ml ? '' : ' disabled'} aria-label="Take away a glass, ${GLASS} ml">−</button><button class="btn" data-act="h2oadd" data-k="${GLASS}">+ Glass<small>${GLASS} ml</small></button><button class="ghost" data-act="h2oadd" data-k="500">+ Bottle<small>500 ml</small></button></div>
    <form data-form="h2oamt" class="form stgoal" novalidate><label>Another amount (ml)<input name="ml" type="text" inputmode="decimal" autocomplete="off" maxlength="9" placeholder="e.g. 200"></label><button class="ghost">Add</button></form>
    <form data-form="h2ogoal" class="form stgoal" novalidate><label>Daily goal (ml)<input name="goal" type="text" inputmode="numeric" autocomplete="off" maxlength="6" value="${goal}"></label><button class="ghost">Set goal</button></form>
    ${ml ? `<div class="row del"><button class="ghost danger" data-act="h2oclear">Delete ${d === today() ? 'today’s' : 'that day’s'} water</button></div>` : ''}`,
  };
}
sheetView('water', waterSheet);

forms({
  h2oamt(f) {
    const ml = parseMl(String(new FormData(f).get('ml') || ''));
    if (ml == null) return refuse('Type an amount: 200 for 200 ml, or 1.5 for 1.5 litres');
    logWater(date || today(), ml);
  },
  h2ogoal(f) {
    const n = parseWaterGoal(String(new FormData(f).get('goal') || ''));
    if (n == null) return refuse(WATER_GOAL_HELP);
    S.prefs.waterGoal = n;
    save();
    render(true);
    renderSheet();
    haptic('success');
    toast(`Goal set to ${mlText(n)} a day`);
  },
});

act({
  h2oopen: () => openWater(waterDay()),
  h2oadd: (k) => logWater(sheet === 'water' ? date || today() : waterDay(), Number(k) || GLASS),
  h2osub: () => logWater(sheet === 'water' ? date || today() : waterDay(), -GLASS),
  h2oclear() {
    const d = date || today();
    const ml = waterOf(peekDay(d));
    if (!ml) return;
    haptic('tap');
    closeSheet();
    undoable(d, () => addWater(dayLog(d), -ml), `Water deleted for ${dayWord(d)}`);
    save();
    render(true);
  },
});

/** The day the Today card shows, set by Today when it draws the card. */
let cardDay = '';
export const setWaterDay = (d: string) => (cardDay = d);
const waterDay = () => cardDay || today();
