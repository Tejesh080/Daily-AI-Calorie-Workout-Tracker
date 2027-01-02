import { S } from '../app';
import { entryName } from '../foods';
import { isTraining, sessions } from '../logic';
import { ofKind, quarter } from '../menu';
import { lower } from '../names';
import { byMeal, byWeekday, weekFocus, WEEKS_BACK, type Focus } from '../patterns';
import { SLOT_NAME, type Slot } from '../state';
import { DAYN, DAYS, addDays, clamp, esc, fmt, today } from '../util';
import { NO_BAR } from './statblock';

// What the log says about how they eat, drawn: the calories of each day of the week, what each meal comes to, and the one
// thing worth changing, with a way to do it where there is one (src/patterns.ts).

const many: Record<Slot, string> = { b: 'breakfasts', l: 'lunches', s: 'snacks', d: 'dinners' };

/** From how many calories a day the weekend is told from the week: less is what one biscuit more comes to. */
const DIFFERS = 100;
/** Only when the weekend is not like the week: a chart of seven bars of one height said nothing (27 December 2026). */
export function weekdayCard() {
  const w = byWeekday();
  if (!w || Math.abs(w.more) < DIFFERS) return '';
  const T = S.targets.kcal,
    top = Math.max(T, ...w.avg.map((x) => x ?? 0)) * 1.08;
  const bars = w.avg
    .map((x, i) => `<span class="ntb" role="img" aria-label="${DAYN[i]}, ${x == null ? 'nothing logged' : `${fmt(x)} calories`}"><span>${x == null ? NO_BAR : `<i class="${x > T * 1.05 ? 'over' : ''}" style="height:${Math.max(3, (x / top) * 100).toFixed(1)}%"></i>`}</span></span>`)
    .join('');
  const says = `On Saturday and Sunday you eat about ${fmt(Math.abs(w.more))} calories ${w.more > 0 ? 'more' : 'less'} than on other days.`;
  return `<div class="card pat"><h2>Your days of the week</h2><p>${says}</p><div class="ntbars" style="--c:var(--eaten);--t:${((T / top) * 100).toFixed(1)}%">${bars}</div><div class="ntaxis" aria-hidden="true">${DAYS.map((d) => `<span>${d[0]}</span>`).join('')}</div><p class="note">Average calories of the last ${WEEKS_BACK} weeks. The dashed line is your target of ${fmt(T)}.</p></div>`;
}

export function mealsCard() {
  const ms = byMeal();
  if (!ms?.length) return '';
  const top = Math.max(...ms.map((m) => m.kcal), 1);
  const rows = ms
    .map((m) => `<div class="mrow"><div class="mh"><span><b>${SLOT_NAME[m.slot]}</b></span><span class="of num"><b>${fmt(m.kcal)}</b>&nbsp;kcal, ${m.protein}&nbsp;g&nbsp;protein</span></div><div class="track"><i style="--c:var(--eaten);width:${clamp((m.kcal / top) * 100, 0, 100).toFixed(1)}%"></i></div></div>`)
    .join('');
  return `<div class="card pat"><h2>Your meals</h2><p class="note">What each comes to on the days you log it, over the last 4 weeks</p>${rows}</div>`;
}

/** The one thing worth changing, in words, and the way to do it: the app's dishes for a meal, or for more fibre. */
export function focusWords(f: Focus): { text: string; act?: string; k?: string; label?: string } {
  switch (f.k) {
    case 'protein': {
      const text = `Protein was short on ${f.short} of ${f.of} days.${f.slot ? ` Of your main meals, ${SLOT_NAME[f.slot].toLowerCase()} has the least, about ${f.g}&nbsp;g.` : ''}`;
      return f.slot && quarter('protein', [f.slot]).length ? { text, act: 'dishes', k: `protein ${f.slot}`, label: `See high protein ${many[f.slot]}` } : { text };
    }
    case 'satfat':
    case 'sodium':
      return { text: `${f.k === 'satfat' ? 'Saturated fat' : 'Sodium'} was over its limit on ${f.over} of ${f.of} days.${f.food ? ` The most came from ${esc(lower(entryName(f.food)))}.` : ''}` };
    case 'fibre': {
      const text = `You had about ${f.g}&nbsp;g of fibre a day, and the target is ${f.target}&nbsp;g. Beans, dal, fruit and whole wheat roti have the most.`;
      return ofKind('beans').length ? { text, act: 'dishes', k: 'k:beans', label: 'See beans and chana' } : { text };
    }
    case 'weekend':
      return { text: `On Saturday and Sunday you eat about ${fmt(f.more)} calories more than on other days. Plan one of those meals ahead.` };
    case 'steps':
      return { text: `You walked about ${fmt(f.avg)} steps a day, and your goal is ${fmt(f.goal)}. A 15 minute walk is about 1,500.` };
  }
}
export function focusHtml() {
  const f = weekFocus();
  if (!f) return '';
  const w = focusWords(f);
  return `<div class="ckfoc"><p>${w.text}</p>${w.act ? `<button class="ghost wide" data-act="${w.act}" data-k="${w.k}">${w.label}</button>` : ''}</div>`;
}

/** On how many of the last 30 days there was a workout, or for someone who walks a walk or sport, and how many in each of the last four weeks; the two days before those count with the oldest, so the weeks add up to the 30 days. */
export function trained30(t = today()) {
  const days = [...new Set(sessions().filter((s) => isTraining(s) && s.date > addDays(t, -30) && s.date <= t).map((s) => s.date))];
  return { n: days.length, weeks: [3, 2, 1, 0].map((w) => days.filter((d) => d > addDays(t, w === 3 ? -30 : -7 * (w + 1)) && d <= addDays(t, -7 * w)).length) };
}
