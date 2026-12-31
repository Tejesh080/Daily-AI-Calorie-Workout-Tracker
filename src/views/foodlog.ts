import { emptyState } from '../illustrations';
import { S, act, closeSheet, go, renderSheet, sheetView, showMore } from '../app';
import { entryName } from '../foods';
import { factLine, logDays, macroFacts, weekSummary, type Fact, type LogDay } from '../foodlog';
import { peekDay, totals } from '../logic';
import { byMeal, mealLines, type MealLine } from '../dish';
import { dishBox, dishCount } from './dish';
import { linePic, lined } from './dishpic';
import { val, type NVec } from '../nutrients';
import { SLOT_NAME, type Entry } from '../state';
import { DAYS, addDays, clock12, dayLabel, dayWord, dowOf, esc, fmt, today } from '../util';
import { showDay, slotNow } from './today';
import { openLog } from './food';
import { amountText } from './todaybits';
import { letters, pills } from './pills';
import { aim, bigNum } from './progress';
import { swipeLine } from './swipe';

// The food log sheet: the last week at a glance, then every day with what was eaten and when.
// Tap a food to edit it, or a day to open it on Today.

const STEP = 14;
/** A day counts as over its calorie target from 5% above it, as everywhere in the app. */
const OVER = 1.05;
let shown = STEP;

const chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** A food eaten this much later than its meal began says its own time. */
const LATER = 30 * 60000;

const own = (t: number, began: number) => (Math.abs(t - began) >= LATER ? clock12(t) : '');
/** The calories at the end of a row, and under them a line with what it gave, if there is one. */
const rowEnd = (v: NVec, line: string) => `<span class="num">${fmt(val(v, 'kcal'))}<small>&nbsp;kcal</small></span>${line ? `<span class="facts">${line}</span>` : ''}`;

/** The row of a food by itself, with its photo or the app's picture of it if there is one, to be pulled for more (src/views/swipe.ts). */
export function foodLine(e: Entry, row: string) {
  const pic = linePic([e]);
  return swipeLine([e], pic + row, !!pic);
}
/** One logged food as a row that opens it for editing: name and amount, calories, and a line with what it gave. */
const entryRow = (e: Entry, line: string, began: number) => {
  const small = [amountText(e), own(e.t, began)].filter(Boolean).join(', ');
  return `<button class="ri fle" data-act="entry" data-k="${esc(e.id)}"><b><span class="sr">Edit: </span>${esc(entryName(e))}${small ? ` <small>${small}</small>` : ''}</b>${rowEnd(e.v, line)}</button>`;
};

/**
 * A day's foods by meal: the meal and its time are said once, over its foods, and a meal read as one is one row that opens
 * to them. `facts` picks what is told about each; `inside` tells it about the foods of an opened meal too, where the sheet
 * is about that and not about what was eaten.
 */
export const mealRows = (es: readonly Entry[], facts: (v: NVec) => Fact[] = macroFacts, inside = false) =>
  byMeal(es)
    .map((m) => {
      const line = ({ dish, es }: MealLine) => {
        if (!dish) return foodLine(es[0], entryRow(es[0], factLine(facts(es[0].v)), m.t));
        const v = totals(es),
          t = own(es[0].t, m.t);
        return dishBox(dish, es, 'log', 'ri fle', `<b>${esc(dish.n)} <small>${dishCount(es, t && `, ${t}`)}</small></b>${rowEnd(v, factLine(facts(v)))}`, (e) => entryRow(e, inside ? factLine(facts(e.v)) : '', es[0].t));
      };
      const rows = mealLines(m.es).map(line).join('');
      return `<div class="flm${lined(rows)}"><p>${SLOT_NAME[m.slot]}, ${clock12(m.t).replace(' ', '&nbsp;')}</p>${rows}</div>`;
    })
    .join('');

function dayHtml(d: LogDay, t: string) {
  return `<section class="fld"><button class="fldh" data-act="flday" data-k="${esc(d.date)}"><b>${esc(dayLabel(d.date, t))}</b><span class="num">${fmt(d.kcal)}&nbsp;kcal, ${Math.round(d.protein)}&nbsp;g protein</span><span class="sr">. Open this day on Today</span>${chev}</button>
  <div class="res flms">${mealRows(d.entries)}</div></section>`;
}

/** The last seven days as tubes of liquid with the target through them, each a button that opens its day. */
function weekHtml(t: string, all: LogDay[]) {
  const by = new Map(all.map((d) => [d.date, d.kcal]));
  const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const say = (i: number) => {
    const d = days[i],
      k = by.get(d);
    return esc(`${dayLabel(d, t).startsWith(DAYS[dowOf(d)]) ? dayLabel(d, t) : `${DAYS[dowOf(d)]}, ${dayWord(d, t)}`}, ${k ? fmt(k) + ' calories' : 'nothing logged'}`);
  };
  const figure = pills(days.map((d) => by.get(d) || null), { kind: 'eat', target: S.targets.kcal, over: OVER, say, tap: (i) => `data-act="flday" data-k="${days[i]}"` });
  return `<div class="shfig">${figure}</div>${letters(days.map((d) => DAYS[dowOf(d)][0]))}`;
}

export const foodLogSheet = () => {
  const t = today();
  const all = logDays();
  if (!all.length) return { title: 'Food log', body: emptyState('food', 'Nothing logged yet. Every food you log shows up here, day by day, and you can change any of it later.', { label: 'Log food', act: 'fllog' }) };
  const w = weekSummary(t);
  const eating = !!peekDay(t)?.e.length;
  const avg = w.days ? bigNum('flavg', fmt(w.kcal), `calories a day${aim('target', S.targets.kcal)}`) : bigNum('flavg', '', eating ? 'Your average starts tomorrow, once today is over.' : 'Nothing logged this week.');
  const note = w.days ? `<p class="shline num">${w.protein}&nbsp;g protein, logged ${w.days} of 7 days</p>${eating ? '<p class="shline">Today is not counted yet.</p>' : ''}` : '';
  const head = `<section class="flsum" aria-label="Last 7 days, daily average">${avg}${weekHtml(t, all)}${note}</section>`;
  const more = all.length > shown ? `<button class="ghost wide" data-act="flmore" style="margin-top:14px">Show older days</button>` : '';
  return { title: 'Food log', sub: 'Tap a food to change it. Swipe it left to log it again.', body: `${head}${all.slice(0, shown).map((d) => dayHtml(d, t)).join('')}${more}` };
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
