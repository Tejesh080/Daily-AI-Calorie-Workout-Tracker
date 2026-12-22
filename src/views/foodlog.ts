import { emptyState } from '../illustrations';
import { S, act, closeSheet, go, renderSheet, sheetView, showMore } from '../app';
import { entryName } from '../foods';
import { logDays, weekSummary, type LogDay } from '../foodlog';
import { peekDay } from '../logic';
import { val } from '../nutrients';
import { SLOT_NAME, type Entry } from '../state';
import { DAYS, addDays, clock12, dayLabel, dowOf, esc, fmt, today } from '../util';
import { showDay, slotNow } from './today';
import { openLog } from './food';
import { amountText } from './todaybits';

// The food log sheet: the last week at a glance, then every day with what was eaten and when.
// Tap a food to edit it, or a day to open it on Today.

const STEP = 14;
let shown = STEP;

const chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** Protein, carbs and fat of one food as three small coloured chips, in words: never "24 P". */
export const pcf = (e: Pick<Entry, 'v'>) =>
  `<span class="pcf num"><i class="p">${Math.round(val(e.v, 'protein'))} g protein</i><i class="c">${Math.round(val(e.v, 'carbs'))} g carbs</i><i class="f">${Math.round(val(e.v, 'fat'))} g fat</i></span>`;

/** One logged food as a row that opens it for editing: name, time, meal and amount, calories, and a line of chips. */
export const entryRow = (e: Entry, chips = pcf(e)) => {
  const g = amountText(e);
  return `<button class="ri fle" data-act="entry" data-k="${esc(e.id)}"><span class="sr">Edit: </span><b>${esc(entryName(e))}</b><small>${clock12(e.t)} · ${SLOT_NAME[e.slot]}${g ? ` · ${g}` : ''}</small><span class="num">${fmt(val(e.v, 'kcal'))}<small>kcal</small></span>${chips}</button>`;
};

function dayHtml(d: LogDay, t: string) {
  return `<section class="fld"><button class="fldh" data-act="flday" data-k="${esc(d.date)}"><b>${esc(dayLabel(d.date, t))}</b><span class="num">${fmt(d.kcal)} kcal · ${Math.round(d.protein)} g protein</span><span class="sr">. Open this day on Today</span>${chev}</button>
  <div class="res">${d.entries.map((e) => entryRow(e)).join('')}</div></section>`;
}

/** Seven bars for the last week, tallest at the target or the biggest day, whichever is more. */
function barsHtml(t: string, all: LogDay[]) {
  const T = S.targets.kcal;
  const by = new Map(all.map((d) => [d.date, d.kcal]));
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const top = Math.max(T * 1.15, ...days.map((d) => by.get(d) ?? 0));
  return `<div class="flbars" style="--t:${((T / top) * 100).toFixed(1)}%">${days
    .map((d) => {
      const k = by.get(d) ?? 0;
      const label = `${dayLabel(d, t)}, ${k ? fmt(k) + ' kcal' : 'nothing logged'}`;
      return `<button data-act="flday" data-k="${d}" aria-label="${esc(label)}"><span><i class="${k > T * 1.05 ? 'over' : ''}" style="height:${((k / top) * 100).toFixed(1)}%"></i></span>${d === t ? `<b>${DAYS[dowOf(d)][0]}</b>` : DAYS[dowOf(d)][0]}</button>`;
    })
    .join('')}</div>`;
}

export const foodLogSheet = () => {
  const t = today();
  const all = logDays();
  if (!all.length) return { title: 'Food log', body: emptyState('food', 'Nothing logged yet. Every food you log shows up here, day by day, and you can change any of it later.', { label: 'Log food', act: 'fllog' }) };
  const w = weekSummary(t);
  const eating = !!peekDay(t)?.e.length;
  const avg = w.days
    ? `<b class="num">${fmt(w.kcal)}<small> kcal</small></b><small class="num">${w.protein} g protein · ${w.days} of 7 days logged</small>${eating ? '<small>Today is left out until it is over.</small>' : ''}`
    : `<b class="num">\u2013</b><small>${eating ? 'It starts tomorrow, once today is over.' : 'Nothing logged this week.'}</small>`;
  const head = `<div class="card flsum"><div><small>Last 7 days, daily average</small>${avg}</div>${barsHtml(t, all)}</div>`;
  const more = all.length > shown ? `<button class="ghost wide" data-act="flmore" style="margin-top:14px">Show older days</button>` : '';
  return { title: 'Food log', sub: 'Tap a food to change it', body: `${head}${all.slice(0, shown).map((d) => dayHtml(d, t)).join('')}${more}` };
};
sheetView('foodlog', foodLogSheet);

act({
  fllog() {
    closeSheet();
    openLog(slotNow(), today());
  },
  flmore() {
    shown += STEP;
    showMore('.fldh', renderSheet);
  },
  flday(k) {
    shown = STEP;
    showDay(k);
    closeSheet();
    go('today');
    window.scrollTo(0, 0);
  },
});
