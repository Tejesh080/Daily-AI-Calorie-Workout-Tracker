import { S, act, render, save, toast } from '../app';
import { retarget, setTargets, weekCheckIn, type Advice, type CheckIn } from '../checkin';
import { ateOn, dayTotals, isTraining, sessions, wEntries } from '../logic';
import { haptic } from '../native';
import { kcalFloor, val } from '../nutrients';
import { moveOf, workoutDays } from '../state';
import { DAYS, addDays, daysBetween, dowOf, fmt, nice, parseDate, tickSvg, today, withUnits } from '../util';
import { focusHtml } from './patterns';
import { letters, pills } from './pills';
import { aim, bigNum, openProgress } from './progress';
import { tube } from './things';

// The weekly check-in card at the top of Progress. It appears once there is at least a week of history.

const range = (a: string, b: string) => (a.slice(0, 7) === b.slice(0, 7) ? `${parseDate(a).getDate()} to ${nice(b)}` : `${nice(a)} to ${nice(b)}`);

export function checkIn(): CheckIn | null {
  const p = S.profile;
  if (!p) return null;
  const end = today();
  const c = weekCheckIn({
    end,
    T: S.targets,
    sex: p.sex,
    eaten: (d) => {
      const t = dayTotals(d);
      return { kcal: val(t, 'kcal'), protein: val(t, 'protein'), n: ateOn(S.days[d]) ? S.days[d].e.length : 0 };
    },
    es: wEntries(S.weights),
    workouts: sessions()
      .filter(isTraining)
      .map((s) => s.date),
    planned: workoutDays(S.prefs).length,
    adjusted: S.prefs.adjusted,
    goalKg: p.goalKg,
  });
  const history = Object.keys(S.days).some((d) => d <= c.from && S.days[d].e.length) || Object.keys(S.weights).some((d) => d <= c.from);
  return history ? c : null;
}

function adviceHtml(a: Advice, c: CheckIn, solid = true) {
  const T = S.targets.kcal;
  const seen = (up?: true) => (up ? 'Your weight has gone up over 3 weeks' : 'No real change in 3 weeks');
  switch (a.k) {
    case 'log':
      return `<p>Log food on 4 or more days to get advice next week.</p>`;
    case 'under':
      return `<p>Your log shows about ${fmt(c.avgKcal ?? 0)} calories a day, which is very little. If that is all you ate, eat closer to ${fmt(T)}. If not, log the rest too.</p>`;
    case 'over':
      return `<p>About ${fmt(a.by)} calories a day over your target. Stay near ${fmt(T)} for a week first.</p>`;
    case 'wait':
      return `<p>Your target changed recently. Give it until ${nice(a.until)}.</p>`;
    case 'raise':
      return `<p>You’re losing over 1.2 kg a week, which can cost muscle. Eat about 150 calories more a day.</p><button class="${solid ? 'btn' : 'ghost'} wide" data-act="ckset" data-k="${a.to}">Raise target to ${fmt(a.to)} calories</button>`;
    case 'lower':
      return `<p>${seen(a.up)}. Weigh your rice and oil for a few days, or eat ${fmt(T - a.to)} calories less.</p><button class="${solid ? 'btn' : 'ghost'} wide" data-act="ckset" data-k="${a.to}">Lower target to ${fmt(a.to)} calories</button>`;
    case 'floor':
      return `<p>${seen(a.up)}, and your target is already the lowest Cals and Reps suggests. Walk more rather than eat less.</p>`;
    case 'few':
      return `<p>There are too few weigh-ins to see whether your target is right. Once a week is enough.</p>`;
    default:
      if (a.k === 'ok' && a.goal) return `<p>You’re at your goal weight. To stay there, eat a little more: raise your target in Settings.</p>`;
      if (c.wNow == null) return `<p>Weigh in this week to see whether your target is right.</p>`;
      return `<p>${c.wChange != null && c.wChange > 0.3 ? 'One week up is often water or salt. Keep the same target and look again next week.' : 'On track. Keep the same target this week.'}</p>`;
  }
}

/**
 * What the week did to the weight, in the same words on Today and on Progress. The average itself stands in Trends only:
 * this week ends yesterday, so its average was 0.1 kg off the one a card further down.
 */
const weightWords = (c: CheckIn) => (c.wChange == null ? '' : Math.abs(c.wChange) < 0.05 ? 'Weight the same as last week.' : `Weight ${c.wChange < 0 ? 'down' : 'up'} ${Math.abs(c.wChange).toFixed(1)} kg since last week.`);

/** The food of the week against the week before, in one sentence. */
function foodWords(c: CheckIn) {
  if (!c.vs) return '';
  const by = (x: number, unit: string, of: string) => `${fmt(Math.abs(x))} ${unit}${of} ${x < 0 ? 'less' : 'more'}`,
    k = Math.round(c.vs.kcal / 10) * 10,
    p = Math.round(c.vs.protein);
  const said = [Math.abs(k) >= 50 && by(k, 'calories', ''), Math.abs(p) >= 5 && by(p, 'g', ' protein')].filter(Boolean);
  return said.length ? `${said.join(' and ')} a day than the week before.` : 'You ate about the same as the week before.';
}
/** Where the target needs nothing from them, there is room for one thing about the food. */
const QUIET = ['ok', 'few', 'wait'];

/** The days the week on show is made of, for the line under the title. */
export function weekOf() {
  const c = checkIn();
  return c && `Your week, ${range(c.from, c.to)}`;
}
/** One of the three things of the week that are counted: a tube, how many of how many, and what. A tick stays with the last word: a hard space does not hold it there. */
const count = (id: string, n: number, of: number, what: string, hit: boolean, dot = '') =>
  `<span class="mtr">${of ? tube(`wk-${id}`, n / of, 'pro') : ''}<span class="mtra num"><b>${n}</b>${of ? ` <span>of ${of}</span>` : ''}</span> <span class="mtrn">${dot}${hit ? what.replace(/\S+$/, (last) => `<span class="nw">${last}&nbsp;${tickSvg}</span><span class="sr"> reached</span>`) : what}</span></span> `;

export function checkinCard(c: CheckIn) {
  const T = S.targets,
    w = [c.wNow == null ? 'No weigh-ins this week.' : weightWords(c), foodWords(c)].filter(Boolean).join(' ');
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(c.from, i),
      t = dayTotals(d),
      has = !!S.days[d]?.e.length;
    return { letter: DAYS[dowOf(d)][0], kcal: has ? val(t, 'kcal') : null, pro: has && val(t, 'protein') >= T.protein * 0.9 - 1e-9 };
  });
  const focus = QUIET.includes(c.advice.k) ? focusHtml() : '',
    near = c.avgKcal != null && Math.abs(c.avgKcal - T.kcal) <= T.kcal * 0.1;
  return `<section class="pgs wkw"><h2 class="sr">Your week</h2>
  ${c.avgKcal == null ? bigNum('pgk', '', 'No food was logged this week') : bigNum('pgk', fmt(c.avgKcal), `calories a day${aim('target', T.kcal, near)}`)}
  <div class="wkfig">${pills(days.map((d) => d.kcal), { kind: 'eat', target: T.kcal, over: 1.05, room: 0.96 })}</div>
  ${letters(days.map((d) => d.letter), days.map((d) => d.pro))}
  <div class="pgt">${count('l', c.logged, 7, 'days logged', c.logged >= 5)}${count('p', c.proteinDays, 7, 'enough protein', c.proteinDays >= 5, '<em class="on"></em>')}${count('w', c.workouts, c.planned, moveOf(S.prefs) === 'walk' && !c.planned ? `day${c.workouts === 1 ? '' : 's'} with a walk or sport` : `workout${c.workouts === 1 ? '' : 's'}`, !!c.planned && c.workouts >= c.planned)}</div>
  ${w ? `<p class="ckw">${withUnits(w)}</p>` : ''}</section>
  <div class="card cknext"><h2>For this week</h2><div class="ckadv">${adviceHtml(c.advice, c)}</div>${focus}</div>`;
}

/** Today shows the check-in only when it asks for something, and not again for 7 days once it was put away. */
export function todayCheckIn(c: CheckIn | null): boolean {
  if (!c) return false;
  const ago = S.prefs.ckSeen ? daysBetween(S.prefs.ckSeen, c.to) : 7;
  if (ago >= 0 && ago < 7) return false;
  const k = c.advice.k;
  return k === 'raise' || k === 'lower' || k === 'floor' || k === 'over' || k === 'under';
}

act({
  // Today's line about the week: opening it puts it away until next week. The card itself stays on Progress.
  ckweek() {
    const c = checkIn();
    if (c) {
      S.prefs.ckSeen = c.to;
      save();
    }
    openProgress('over');
  },
  ckset(k) {
    const p = S.profile;
    const kcal = +k;
    if (!p || !Number.isFinite(kcal) || kcal < kcalFloor(p.sex)) return;
    setTargets(S, retarget(S.targets, kcal), today());
    S.prefs.adjusted = today(); // a small step to the lowest target counts too
    save();
    haptic('success');
    render(true);
    toast(`Target set to ${fmt(kcal)} calories`);
  },
});
