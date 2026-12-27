// What Today's calorie card opens: "Protein, carbs and fat", "Micronutrients", and from there a page for each nutrient with the food
// it came from. One tap on a food changes it.
import { act, openSheet, renderSheet, S, sheet, sheetView, showMore } from '../app';
import { dayEst, dayGaps, dayTotals, peekDay } from '../logic';
import { META, fmtAmount, microTargets, shownAmount, type NKey } from '../nutrients';
import { SLOT_NAME, type Entry } from '../state';
import { DAYS, clamp, dayLabel, dowOf, esc, fmt, grams, nice, today, withUnits } from '../util';
import { amountSaid, dbReady, entryName, loadDB } from '../foods';
import { knownAmount, macroFacts, nutrientSeries } from '../foodlog';
import { emptyState } from '../illustrations';
import { listNames } from '../names';
import { sourcesOf } from '../sources';
import { tw, twAttr } from '../motion';
import { foodUrl, lined, linePic, rowPic } from './dishpic';
import { openLog, showFood, startLog } from './food';
import { mealRows } from './foodlog';
import { MINERALS, VITAMINS, lowTiles, microDial, microList, microNote, microTiles, reachedOf, type Micro, type MicroKey } from './micro';
import { NO_BAR, rangeSeg, seg } from './statblock';
import { macroRows, slotNow, viewDay } from './today';

let nutriMode: 'm' | 'n' = 'm';
// The charts: how far back, on both sheets, and which of the four "Protein, carbs and fat" shows.
let nRange: 7 | 30 | 90 = 7;
let macro: NKey = 'protein';
const MACROS: [NKey, string][] = [['kcal', 'Calories'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']];
// The chart's bars take the nutrient's colour, as on the rest of Today; the other nutrients are grey.
const TREND_COLOR: Partial<Record<MicroKey, string>> = { kcal: 'var(--eaten)', protein: 'var(--pro)', carbs: 'var(--carb)', fat: 'var(--fat)' };
/** What to aim for with a nutrient, and whether it is a target to reach or a limit to stay under. */
function aimFor(key: MicroKey): { v: number; limit: boolean } | null {
  const T = S.targets;
  if (key === 'kcal') return { v: T.kcal, limit: false };
  if (key === 'protein') return { v: T.protein, limit: false };
  if (key === 'carbs') return { v: T.carbs, limit: false };
  if (key === 'fat') return { v: T.fat, limit: false };
  const m = S.profile ? microTargets(S.profile, T).find((x) => x.key === key) : null;
  return m && m.kind !== 'info' ? { v: m.v, limit: m.kind === 'max' } : null;
}
/** The chart card: average, bars for each day (or week), a line at the target, how far back, and with `pick` which of the four. */
function trendCard(key: MicroKey, pick = '') {
  const t = today(),
    unit = META[key].unit,
    label = key === 'kcal' ? 'Calories' : META[key].label,
    // "vitamin B12", never "vitamin b12".
    name = label.charAt(0).toLowerCase() + label.slice(1),
    say = (x: number) => (key in TREND_COLOR ? fmt(Math.round(x)) : fmtAmount(x, unit)),
    s = nutrientSeries(key, nRange, t),
    aim = aimFor(key);
  const top = Math.max(aim?.v ?? 0, ...s.pts.map((p) => p.v ?? 0)) * 1.08 || 1;
  const weekly = nRange === 90;
  const bars = s.pts
    .map((p) => {
      const h = p.v != null ? Math.max(3, (p.v / top) * 100) : 0;
      const over = aim?.limit && p.v != null && shownAmount(p.v, unit) > shownAmount(aim.v, unit);
      const text = `${weekly ? 'Week of ' : ''}${dayLabel(p.d, t)}, ${p.v != null ? `${say(p.v)} ${unit}` : p.blank ? `${name} not known` : 'nothing logged'}`;
      const bar = `<span>${h ? `<i class="${over ? 'over' : ''}" style="height:${h.toFixed(1)}%"></i>` : NO_BAR}</span>`;
      // A day opens on Today when tapped. A week is only a summary.
      return weekly ? `<span class="ntb" role="img" aria-label="${esc(text)}">${bar}</span>` : `<button class="ntb" data-act="flday" data-k="${p.d}" aria-label="${esc(text)}. Open that day">${bar}</button>`;
    })
    .join('');
  // Under the bars: the letter of each day of a week, or where a longer stretch begins and ends.
  const ends = [s.pts[0].d, s.pts[s.pts.length - 1].d];
  const axis = nRange === 7 ? s.pts.map((p) => (p.d === t ? `<b>${DAYS[dowOf(p.d)][0]}</b>` : `<span>${DAYS[dowOf(p.d)][0]}</span>`)).join('') : `<span>${nice(ends[0])}</span><span>${weekly || ends[1] === t ? 'Today' : nice(ends[1])}</span>`;
  return `<section class="card ntrend" aria-label="${label} over time">
  ${pick}
  ${rangeSeg('nrange', nRange)}
  <div class="nth"><small>Daily average, ${name}</small><b class="num">${s.avg != null ? `${say(s.avg)}<small> ${unit}</small>` : `<small class="nonum">${s.logged ? 'Not known' : 'None yet'}</small>`}</b><small class="num">${aim ? `${aim.limit ? 'Limit' : 'Target'} ${say(aim.v)}&nbsp;${unit}, logged` : 'Logged'} ${s.logged} of ${s.total} days${s.known && s.known < s.logged ? `, ${name} known for ${s.known}` : ''}</small>${peekDay(t)?.e.length ? '<small>Today is not counted yet.</small>' : ''}</div>
  <div class="ntbars${weekly ? ' wk13' : nRange === 30 ? ' d30' : ''}" style="--c:${TREND_COLOR[key] ?? 'var(--fib)'};--t:${aim ? ((aim.v / top) * 100).toFixed(1) : '0'}%${aim ? '' : ';--tl:none'}">${bars}</div>
  <div class="ntaxis${nRange === 7 ? '' : ' ends'}" aria-hidden="true">${axis}</div></section>`;
}

const listOf = (d: string) => microList(dayTotals(d), dayGaps(d), dayEst(d));
/** "vitamin D", "iron", "omega-3" inside a sentence. */
const inWords = (m: Micro) => (m.key === 'omega3' ? 'omega-3' : m.name.charAt(0).toLowerCase() + m.name.slice(1));
/** The slab: how many of the twenty the day has reached, drawn as a dial, and the three it has the least of. */
function reachedCard(list: Micro[]) {
  const { on, of } = reachedOf(list),
    least = list
      .filter((m) => m.kind === 'min' && m.state !== 'ok' && m.state !== 'unk')
      .sort((a, b) => a.part - b.part)
      .slice(0, 3)
      .map(inWords);
  return `<section class="card hero mnh" aria-label="Reached so far"><div class="mnt"><b class="num">${on}</b><span>of ${of} reached</span></div>${microDial(list, 'md')}${least.length ? `<p>Least so far: ${listNames(least)}</p>` : ''}</section>`;
}
/** "Protein, carbs and fat" (m) or "Micronutrients" (n), for the day on screen. */
export function nutritionSheet(mode: 'm' | 'n') {
  const d = viewDay(),
    isToday = d === today(),
    es = peekDay(d)?.e ?? [],
    none = emptyState('food', `Nothing logged ${isToday ? 'yet today' : 'on this day'}.`),
    sub = isToday ? '' : esc(dayLabel(d)),
    head = (t: string, side = '') => `<div class="sec"><h3>${t}</h3>${side}</div>`;
  if (mode === 'n') {
    const list = listOf(d),
      count = (keys: MicroKey[]) => {
        const r = reachedOf(list.filter((m) => keys.includes(m.key)));
        return `<small>${r.on} of ${r.of}</small>`;
      };
    // A tile leads to its nutrient: what it came from, how the week was, and what has a lot of it.
    const body = es.length
      ? `${reachedCard(list)}${head('Keep low')}${lowTiles(list)}${head('Vitamins and omega-3', count(VITAMINS))}${microTiles(list, VITAMINS)}${head('Minerals and fibre', count(MINERALS))}${microTiles(list, MINERALS, true)}${list.some((m) => m.gap && m.state !== 'unk') ? '<p class="note">Some of these may be higher: not every food has all its numbers.</p>' : ''}<details class="mnote"><summary>About these numbers</summary><p class="note">${microNote(list)}</p></details>`
      : none;
    return { title: 'Micronutrients', sub, body };
  }
  const food = `${head(isToday ? 'Food today' : 'Food that day', '<button class="link seclink" data-act="nutriadd">Add food</button>')}${es.length ? `<div class="res flms">${mealRows(es, macroFacts, true)}</div>` : none}`;
  return { title: 'Protein, carbs and fat', sub, body: `<section class="card macros nsum" aria-label="Protein, carbs and fat">${macroRows(d)}</section>${trendCard(macro, seg('nkey', MACROS, macro, 'Nutrient'))}${food}` };
}
sheetView('nutrition', () => nutritionSheet(nutriMode));

// ---------- one nutrient ----------
let one: MicroKey = 'fibre';
/** What the day has of it, large, against its target or limit, and what is left to say about that. */
function amountCard(m: Micro) {
  const id = `mo-${m.key}`,
    left = Math.abs(shownAmount(m.target, m.unit) - shownAmount(m.x, m.unit)),
    diff = `${fmtAmount(left, m.unit)}&nbsp;${m.unit}`,
    of = m.kind === 'info' ? 'No target or limit set' : `${m.kind === 'max' ? 'Limit' : 'Target'} ${fmtAmount(m.target, m.unit)}&nbsp;${m.unit} a day`;
  const words =
    m.state === 'unk'
      ? 'No food of this day has a number for it.'
      : [
          m.state === 'ok' ? 'Reached.' : m.state === 'over' ? `${diff} over the limit.` : m.kind === 'max' ? `${left ? `${diff} below the limit.` : 'At the limit.'}` : m.kind === 'min' ? `${diff} to go.` : '',
          m.gap ? 'There may be more: for some foods it is not known.' : m.guess ? 'Partly estimated from a similar food.' : '',
        ]
          .filter(Boolean)
          .join(' ');
  const look = m.kind !== 'max' ? '' : m.state === 'over' ? ' past' : m.state === 'near' ? ' lim near' : ' lim';
  const bar = m.kind === 'info' ? '' : `<div class="track"><i ${twAttr(id)} style="${tw(id, 'width', `${clamp(m.part * 100, 0, 100).toFixed(1)}%`, '0%')}"></i></div>`;
  return `<section class="card hero mno${look}" aria-label="${esc(m.name)}"><div class="mnt"><b class="num">${m.state === 'unk' ? '<small class="nonum">Not known</small>' : `${m.guess ? '<small>about </small>' : ''}${fmtAmount(m.x, m.unit)}<small> ${m.unit}</small>`}</b><span>${of}</span></div>${bar}${words ? `<p>${words}</p>` : ''}</section>`;
}
/** So many foods stand there before "Show more". */
const FEW = 5;
let allFrom = false;
/** The foods of the day that gave it, the most first, each with its part of the whole. */
function cameFrom(es: readonly Entry[], m: Micro) {
  const all = es.map((e) => ({ e, x: knownAmount(e.v, m.key) })),
    has = all.filter((r): r is { e: Entry; x: number } => !!r.x && r.x > 0).sort((a, b) => b.x - a.x),
    blank = all.filter((r) => r.x == null).map((r) => entryName(r.e)),
    top = has[0]?.x ?? 1;
  const shown = allFrom ? has : has.slice(0, FEW);
  const rows = shown.map(({ e, x }) => `<div class="nsr">${linePic([e])}<button data-act="entry" data-k="${esc(e.id)}"><span class="nsn"><b>${esc(entryName(e))}</b><small>${esc(SLOT_NAME[e.slot])}${e.g ? `, ${withUnits(grams(e.g))}` : ''}</small></span><em class="num">${fmtAmount(x, m.unit)}&nbsp;${m.unit}</em><i aria-hidden="true"><u style="width:${((x / top) * 100).toFixed(1)}%"></u></i></button></div>`);
  const unknown = blank.length ? `<p class="note">Not known for ${blank.length > 3 ? `${blank.length} foods` : listNames([...new Set(blank)].map(esc))}.</p>` : '';
  const more = shown.length < has.length ? '<button class="ghost wide" data-act="nmore">Show more</button>' : '';
  return `${rows.length ? `<div class="res nsl${lined(rows.join(''), rows.length)}">${rows.join('')}</div>${more}` : blank.length ? '' : '<p class="note">None of the food logged has any.</p>'}${unknown}`;
}
/** Everyday foods with a lot of it that this person eats. A tap opens the food, ready to log. */
function bestSources(m: Micro) {
  if (m.kind !== 'min') return '';
  if (!dbReady()) {
    void loadDB().then(() => sheet === 'nutrient' && renderSheet(), () => {});
    return '';
  }
  const list = sourcesOf(m.key, m.target, S.profile?.diet ?? 'veg', S.prefs.out),
    rows = list.map((s) => `<div class="nsr">${rowPic(foodUrl({ ...s.f, name: s.called }))}<button data-act="nsrc" data-k="${esc(String(s.f.id))}"><span class="nsn"><b>${esc(s.called)}</b><small>${esc(withUnits(amountSaid(s.f, s.g)))}</small></span><em class="num">${s.pct}%</em></button></div>`);
  return `<div class="sec"><h3>Foods with a lot of it</h3>${rows.length ? '<small>of a day’s target</small>' : ''}</div>${rows.length ? `<div class="res nsl${lined(rows.join(''), rows.length)}">${rows.join('')}</div>` : `<p class="note">None of the everyday foods you eat has much ${esc(inWords(m))}.</p>`}`;
}
export function nutrientSheet(key: MicroKey = one) {
  const d = viewDay(),
    isToday = d === today(),
    m = listOf(d).find((x) => x.key === key)!,
    es = peekDay(d)?.e ?? [];
  const title = key === 'folate' ? 'Folate (vitamin B9)' : key === 'omega3' ? 'Omega-3' : m.name;
  return {
    title,
    sub: isToday ? '' : esc(dayLabel(d)),
    back: { act: 'nutrback', to: 'Micronutrients' },
    body: `${amountCard(m)}<div class="sec"><h3>Where it came from</h3></div>${cameFrom(es, m)}${bestSources(m)}<div class="sec"><h3>Day by day</h3></div>${trendCard(key)}`,
  };
}
sheetView('nutrient', () => nutrientSheet());

act({
  nutri(k) {
    nutriMode = k === 'n' ? 'n' : 'm';
    openSheet('nutrition');
  },
  nutr(k) {
    one = k as MicroKey;
    allFrom = false;
    openSheet('nutrient');
  },
  nutrback() {
    nutriMode = 'n';
    openSheet('nutrition', true);
  },
  nmore() {
    allFrom = true;
    showMore('.nsl [data-act="entry"]', renderSheet);
  },
  nsrc(k) {
    const s = sourcesOf(one, 1, 'nonveg', [], 999).find((x) => String(x.f.id) === k);
    if (!s) return;
    startLog(slotNow(), viewDay());
    showFood(s.f, s.g);
  },
  nutriadd: () => openLog(slotNow(), viewDay()),
  nrange(k) {
    nRange = k === '30' ? 30 : k === '90' ? 90 : 7;
    renderSheet();
  },
  nkey(k) {
    macro = MACROS.find((x) => x[0] === k)?.[0] ?? macro;
    renderSheet();
  },
});
