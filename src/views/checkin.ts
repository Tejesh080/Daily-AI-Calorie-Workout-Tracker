import { S, act, go, render, save, toast } from '../app';
import { retarget, setTargets, weekCheckIn, type Advice, type CheckIn } from '../checkin';
import { dayTotals, sessions, wEntries } from '../logic';
import { haptic } from '../native';
import { kcalFloor, val } from '../nutrients';
import { moveOf, workoutDays } from '../state';
import { daysBetween, fmt, nice, parseDate, today, withUnits } from '../util';
import { statBlock, statGrid } from './statblock';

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
      return { kcal: val(t, 'kcal'), protein: val(t, 'protein'), n: S.days[d]?.e.length ?? 0 };
    },
    es: wEntries(S.weights),
    workouts: sessions()
      .filter((s) => s.done)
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

const tile = (num: string, unit: string, label: string, hit: boolean) => statBlock(num, unit, label, { hit });

/**
 * What the week did to the weight, in the same words on Today and on Progress. The average itself stands in Trends only:
 * this week ends yesterday, so its average was 0.1 kg off the one a card further down.
 */
const weightWords = (c: CheckIn) => (c.wChange == null ? '' : Math.abs(c.wChange) < 0.05 ? 'Weight the same as last week.' : `Weight ${c.wChange < 0 ? 'down' : 'up'} ${Math.abs(c.wChange).toFixed(1)} kg since last week.`);

export function checkinCard(c: CheckIn) {
  const T = S.targets,
    w = c.wNow == null ? 'No weigh-ins this week.' : weightWords(c);
  return `<div class="card ckin">
  <div class="ckh"><h2>Your week</h2><small class="num">${range(c.from, c.to)}</small></div>
  ${statGrid([
    tile(String(c.logged), 'of 7', 'days logged', c.logged >= 5),
    tile(c.avgKcal == null ? '\u2013' : fmt(c.avgKcal), c.avgKcal == null ? '' : 'kcal', `a day (target ${fmt(T.kcal)})`, c.avgKcal != null && Math.abs(c.avgKcal - T.kcal) <= T.kcal * 0.1),
    tile(String(c.proteinDays), 'of 7', 'days with enough protein', c.proteinDays >= 5),
    c.planned
      ? tile(String(c.workouts), `of ${c.planned}`, 'workouts', c.workouts >= c.planned)
      : tile(String(c.workouts), '', moveOf(S.prefs) === 'walk' ? `day${c.workouts === 1 ? '' : 's'} with a walk or sport` : `workout${c.workouts === 1 ? '' : 's'}`, false),
  ], 2, true)}
  ${w ? `<p class="ckw">${withUnits(w)}</p>` : ''}
  <div class="ckadv">${adviceHtml(c.advice, c)}</div></div>`;
}

/** Today shows the check-in only when it asks for something, and not again for 7 days once it was put away. */
export function todayCheckIn(c: CheckIn | null): boolean {
  if (!c) return false;
  const ago = S.prefs.ckSeen ? daysBetween(S.prefs.ckSeen, c.to) : 7;
  if (ago >= 0 && ago < 7) return false;
  const k = c.advice.k;
  return k === 'raise' || k === 'lower' || k === 'floor' || k === 'over' || k === 'under';
}

/** The short version for Today: the week's weight and the advice. `solid` is false when a meal's Log button is the main action. */
export function checkinMini(c: CheckIn, solid: boolean) {
  const w = weightWords(c);
  return `<div class="card ckin ckmini">
  <div class="ckh"><h2>Your week</h2><small class="num">${range(c.from, c.to)}</small></div>
  ${w ? `<p class="ckw">${withUnits(w)}</p>` : ''}
  <div class="ckadv">${adviceHtml(c.advice, c, solid)}</div>
  <div class="ckfoot"><button class="ghost sm" data-act="ckweek">See the week</button><button class="ghost sm" data-act="ckseen" aria-label="Not now: hide this until next week">Not now</button></div></div>`;
}

act({
  ckweek: () => go('progress'),
  ckseen() {
    const c = checkIn();
    if (!c) return;
    S.prefs.ckSeen = c.to;
    save();
    render(true);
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
