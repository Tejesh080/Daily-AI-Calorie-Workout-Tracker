import { S, act, go } from '../app';
import { openActivity } from './train';
import { logSheetDay, openLog } from './food';
import { logDay, slotNow } from './today';
import { sportIcon } from './sporticons';
import { openWeight } from './weight';
import { openWater } from './water';
import { openSteps } from './steps';
import { inProgress } from '../logic';
import { latestWeight } from './todaybits';
import { moveOf } from '../state';
import { scaleOf, shoe, waterPic } from './things';

// The + button opens the log sheet of the next meal (owner, 31 December 2026, on the new look: "Yes this looks good"), and everything else that can be
// logged stands at its end: water, steps and weight as the things they are, then a workout and a walk.

const BAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>';
/** Someone who walks has no workout to start, only activities to log. One that is open is not started again. */
export function extras(): string {
  const kg = latestWeight(day())?.kg ?? S.profile!.startKg;
  return `<div class="fextra" role="group" aria-label="Log something else"><button class="fthing" data-act="qwater">${waterPic}<b>Water</b></button><button class="fthing" data-act="qsteps">${shoe}<b>Steps</b></button><button class="fthing" data-act="qweight">${scaleOf(kg)}<b>Weight</b></button></div>
  <div class="fextra two" role="group" aria-label="Log a workout">${moveOf(S.prefs) === 'walk' ? '' : `<button class="fway" data-act="qtrain">${BAR}<b>${inProgress() ? 'Open workout' : 'Start workout'}</b></button>`}<button class="fway" data-act="qactivity">${sportIcon('Walk')}<b>Log a walk or sport</b></button></div>`;
}

/** The day the log sheet is for while it is open, else the day Today shows. */
const day = () => logSheetDay() ?? logDay();
act({
  quickadd: () => openLog(slotNow(), logDay(), { plus: true }),
  qsearch: () => openLog(slotNow(), logDay(), { search: true }),
  qweight: () => openWeight(day()),
  qwater: () => openWater(day()),
  qsteps: () => openSteps(day()),
  // With food on the thali the log sheet asks first, and then nothing moves.
  qtrain: () => go('train'),
  qactivity: () => openActivity(day()),
});
