import { isBigText } from '../textscale';
import { emptyState } from '../illustrations';
import { wantsSearchFocus } from '../searchfocus';
import { boxToTop } from '../keyboard';
import { estNote } from '../estimate';
import { aiReady, closestFood } from '../ai';
import { noteFault } from '../crash';
import { ACT, S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, newDay, openSheet, partOf, render, renderSheet, save, sheet, sheetClosers, sheetDay, sheetView, tab, toast } from '../app';
import { SRC_LABEL, amountSaid, defaultGrams, rowTag, stepAmount, chipText, dbReady, forGrams, loadDB, lookupBarcode, portionCount, findFoods, sortFoods, SORTS, type Food, type SortKey } from '../foods';
import { severalOf } from '../portions';
import { joinNames, shortName, shownName } from '../names';
import { everyday } from '../everyday';
import { vegMark } from '../vegmark';
import { favList, logFav } from '../favs';
import { forgetFood, lateNight, logFood, logQuick, night, pickNight, removeEntry } from '../logic';
import { lastGrams, frozenQuickList, slotCounts, usedBefore, type Used } from '../usage';
import { addedSummary, dayChoice, factLine, forDayLabel, gramsIssue, kcalIssue, macroFacts, pickedDay, typedGrams, whereLabel } from '../foodlog';
import { EDIT_DAYS_BACK } from '../entryedit';
import { META, NKEYS, fmtAmount, macroIssue, microAmount, val, type NKey, type NVec } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, addDays, cut, dayLabel, esc, fmt, grams, num, plusSvg, sig, tickSvg, today, uid, withUnits } from '../util';
import { haptic } from '../native';
import { logged, refuse } from '../feedback';
import { flashLater } from '../motion';
import { aiOffered, openAi, openPro } from './pro';
import { showDay, slotNow, viewDay } from './today';
import { aiFirst } from './aifirst';
import { foodUrl, lined, noPics, rowPic, withPic } from './dishpic';
import { favRow } from './favrow';

type Mode = 'search' | 'detail' | 'custom' | 'quick' | 'scan';
/** `when`: the day and the meal are open to be changed. They are one line under the title until then, so the search and the foods come first. */
const F = { when: false, mode: 'search' as Mode, slot: 'b' as Slot, date: '', q: '', sel: null as Food | null, grams: 100, msg: '', added: [] as string[], marks: {} as Record<string, number>, markOf: {} as Record<string, string>, favs: {} as Record<string, number>, wasUsed: {} as Record<string, Used[string] | undefined> };
let results: Food[] = [];
/** How the search results are ordered. Kept only while the sheet is open. */
let sortBy: SortKey = 'best';
/** "Most used" and recents in the order they had when the sheet opened, so rows stay put while adding. */
const quick = frozenQuickList();
let dbError = false;

/** Points the food sheet at a meal and a day, with nothing left over from the last time it was open. */
export function startLog(slot: Slot, date = today()) {
  Object.assign(F, { when: false, mode: 'search', slot, date, q: '', sel: null, msg: '', added: [], marks: {}, markOf: {}, wasUsed: {}, favs: {} });
  sortBy = 'best';
  quick.reset();
  allFoods = searched = false;
  favOrder = null;
}
export function openLog(slot: Slot, date = today(), search = false) {
  startLog(slot, date);
  openSheet('food');
  if (wantsSearchFocus(search ? 'search' : 'open')) focusSoon('#fq');
  if (!dbReady())
    loadDB()
      .then(() => F.mode === 'search' && updateResults())
      .catch(() => {
        dbError = true;
        if (F.mode === 'search') updateResults();
      });
}
/** Opens the log sheet with a search already made: what no dish of the app has may be among all foods, and what the AI could not finish. */
export function searchFoods(q: string, slot = slotNow(), date = today()) {
  startLog(slot, date);
  F.q = q;
  openSheet('food');
  if (!dbReady()) void loadDB().then(updateResults, () => ((dbError = true), updateResults()));
}
/** Opens the food sheet straight on the barcode scanner. */
export function openScan(slot: Slot, date = today()) {
  openLog(slot, date);
  setMode('scan');
}
const focusSoon = (sel: string) => setTimeout(() => $<HTMLInputElement>(sel)?.focus(), 60);
/** A food of this search was added with its +, and when the cursor last left the box (the keyboard is up again then). */
let searched = false,
  leftBox = 0;
/** What is typed next is another search: the words of the one before are marked, and go with the first letter. */
const markWords = () => searched && $<HTMLInputElement>('#fq')?.select?.();
if (typeof document !== 'undefined') {
  const inBox = (e: Event) => (e.target as Element)?.id === 'fq';
  document.addEventListener('focusout', (e) => void (inBox(e) && (leftBox = Date.now())));
  document.addEventListener('click', (e) => {
    // A moment later: a tap on words that are marked puts the cursor between them once it is over.
    if (inBox(e)) setTimeout(() => (markWords(), (searched = false)));
  });
  document.addEventListener('input', (e) => void (inBox(e) && (searched = false)));
}
const toTop = () => {
  const b = $('.sheet-b');
  if (b) b.scrollTop = 0;
};
/** Another screen in the sheet. It opens at its top: a redraw keeps the place, and a search had moved the last screen down. */
function setMode(m: Mode) {
  stopScan();
  F.mode = m;
  F.when = false;
  F.msg = camOff = '';
  look++; // a lookup still under way belongs to the screen being left
  looking = false;
  renderSheet();
  toTop();
  if (m === 'scan') void startScan();
}

newDay.push((was, left) => (F.date = sheetDay(F.date, was, left)));
/** The day the food goes to, changed without leaving the sheet: today, yesterday or any day in the last year. */
const dayChips = () => {
  const t = today(),
    c = dayChoice(F.date, t);
  return `<div class="chips fday" role="group" aria-label="Day"><button class="chip" data-act="fday" data-k="${t}" aria-pressed="${c === 'today'}">Today</button><button class="chip" data-act="fday" data-k="${addDays(t, -1)}" aria-pressed="${c === 'yesterday'}">Yesterday</button><label class="chip datechip${c === 'other' ? ' on' : ''}"><span>${c === 'other' ? esc(dayLabel(F.date, t)) : 'Another day'}</span><input type="date" name="fdate" data-act="fdateopen" aria-label="Pick another day" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" value="${c === 'other' ? F.date : ''}"></label></div>`;
};
function setDay(d: string | null) {
  if (!d) return refuse('Pick a day in the last year, up to today');
  if (d === F.date) return;
  F.date = d;
  renderSheet();
}
/** The meal and day the food is going to, for the message after logging. */
const where = () => whereLabel(F.slot, F.date, today());
/** After logging to a day Today is not showing, show that day, so the food just added is in view. */
function landOnDay() {
  if (tab === 'today' && viewDay() !== F.date) showDay(F.date);
}

/** After midnight: the way to count what is eaten now to the evening before. */
export function nightChip(date: string, act: string) {
  const y = addDays(today(), -1),
    on = date === y && night.day === y;
  if (!lateNight() || (date !== today() && !on)) return '';
  return `<div class="chips wrapc nightc"><button type="button" class="chip" data-act="${act}" aria-pressed="${on}">${on ? 'Counted as yesterday' : 'Count it as yesterday'}</button></div>`;
}

const slotChips = (act = 'fslot') =>
  `<div class="chips wrapc" role="group" aria-label="Meal">${SLOTS.map((s) => `<button class="chip" data-act="${act}" data-k="${s}" aria-pressed="${s === F.slot}">${SLOT_NAME[s]}</button>`).join('')}</div>`;

/**
 * Logs a food while the sheet stays open. It remembers which food the entry was, so its row can say Added (or Added 2),
 * and how that food was used before, so "Undo last" can put that back.
 */
function addHere(f: Food, grams: number) {
  const k = String(f.id),
    was = S.used[k];
  const { id } = logFood(F.date, F.slot, f, grams);
  F.added.push(id);
  F.wasUsed[id] = was;
  F.markOf[id] = k;
  F.marks[k] = (F.marks[k] ?? 0) + 1;
}
const unmark = (entryId: string) => {
  const k = F.markOf[entryId];
  if (k === undefined) return;
  delete F.markOf[entryId];
  if (--F.marks[k] <= 0) delete F.marks[k];
};

/** What the + beside a food logs, in words: the amount eaten last time, or the usual portion of a food that is new. */
const plusAmount = (f: Food) => withUnits(usedBefore(S.used, f) ? amountSaid(f, lastGrams(S.used, f)) : (f.portions[0]?.[0] ?? '100 g'));

/** The picture of a food, or of one of their own meals. */
const picFor = (f: Food) => foodUrl(f, S.myFoods.find((m) => m.id === f.id)?.recipe);

function foodRow(f: Food, i: number) {
  const g = lastGrams(S.used, f),
    v = forGrams(f, g),
    por = esc(plusAmount(f));
  const name = esc(shownName(f)),
    n = F.marks[String(f.id)] ?? 0,
    word = n > 1 ? `Added ${n}` : 'Added';
  const add = n
    ? `<button class="radd done" data-act="fquick" data-k="${i}" data-f="${esc(String(f.id))}" aria-label="${word}: add ${name} again">${tickSvg}<span>${word}</span></button>`
    : `<button class="radd" data-act="fquick" data-k="${i}" data-f="${esc(String(f.id))}" aria-label="Add ${por} of ${name} now">${plusSvg}</button>`;
  // The row opens the amount screen; the + beside it adds the usual portion straight away.
  return `<div class="rq">${rowPic(picFor(f))}<button class="ri" data-act="fpick" data-k="${i}"><b>${dietMark(f)}${name}${f.brand ? ` <small>${esc(f.brand)}</small>` : ''}</b><small>${rowTag(f)}${por}, ${Math.round(val(v, 'protein'))}&nbsp;g protein</small><span class="num">${fmt(val(v, 'kcal'))}<small>&nbsp;kcal</small></span></button>${add}</div>`;
}

/** A usual food as a tile: its picture, its short name, and what the + on it logs at once, with its calories. A tap on the tile opens the amount. */
function foodTile(f: Food, i: number) {
  const g = lastGrams(S.used, f),
    por = esc(plusAmount(f)),
    full = esc(shownName(f)),
    n = F.marks[String(f.id)] ?? 0,
    word = n > 1 ? `Added ${n}` : 'Added',
    url = picFor(f);
  return `<div class="ft1"><button class="ftile" data-act="fpick" data-k="${i}">${url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async">` : `<i aria-hidden="true">${esc(shortName(shownName(f)).slice(0, 1))}</i>`}<b>${esc(shortName(shownName(f)))}</b><small class="num">${por.replace(/ ?\([^()]*\)/g, '')}, ${fmt(val(forGrams(f, g), 'kcal'))}<span class="sr"> kcal</span></small></button><button class="radd${n ? ' done' : ''}" data-act="ftadd" data-k="${i}" data-f="${esc(String(f.id))}" aria-label="${n ? `${word}: add ${full} again` : `Add ${por} of ${full} now`}">${n ? (n > 1 ? `<span class="num">${n}</span>` : tickSvg) : plusSvg}</button></div>`;
}

/** What has been added since the sheet opened, with a way out and a way back. */
function addedHtml() {
  const a = addedSummary(F.added);
  if (!a.n) return '';
  return `<div class="card fadded" role="status"><span><b class="num">${a.n} food${a.n === 1 ? '' : 's'} added, ${fmt(a.kcal)} kcal</b><small>${esc(a.names)}</small></span><button class="link" data-act="fundo">Undo last</button><button class="btn" data-act="closesheet">Done</button></div>`;
}

/** Keeps the keyboard's Search key from leaving results hidden behind the keyboard: it closes the keyboard instead.
 * An Enter that only confirms a word being composed (some Indian language keyboards) leaves it open. */
export const closesKeyboardOn = (key: string, id: string, composing = false) => !composing && key === 'Enter' && ['fq', 'rq', 'exq'].includes(id);

export const loadingNote = (failed: boolean) => (failed ? 'The food list didn’t load. Check your connection. Foods you saved still work.' : 'Loading foods…');
export const noMatchHtml = (q: string, ready: boolean) =>
  `${ready ? emptyState('search', 'No match. Try fewer words.') : '<p class="empty"></p>'}<div class="chips wrapc nomatch" role="group" aria-label="Add it yourself"><button class="ghost" data-act="fmode" data-k="quick">Add “${esc(q.slice(0, 30))}”, calories only</button><button class="ghost" data-act="fmode" data-k="custom">Add “${esc(q.slice(0, 30))}” from a food label</button></div>`;

/** How many of the person's own foods stand under the favourites before "Show more": a list to look through is what the search is for. */
const FEW = 5;
/** So many tiles stand there at first: three rows of three. */
const TILES = 9;
let allFoods = false;
let lastTile: { id: Food['id']; at: number } = { id: '', at: -1e9 };
/** The favourites in the order they had when the sheet opened, so rows stay put while adding. */
let favOrder: string[] | null = null;
function favRows() {
  const all = favList();
  favOrder ??= all.map((f) => f.id);
  const at = (id: string) => (favOrder!.includes(id) ? favOrder!.indexOf(id) : -1);
  return all
    .sort((a, b) => at(a.id) - at(b.id))
    .map((f) => favRow(f, 'favlog', (n) => (n ? `<span class="radd ok" aria-hidden="true">${tickSvg}</span>` : `<span class="radd" aria-hidden="true">${plusSvg}</span>`), F.favs[f.id] ?? 0))
    .join('');
}
function resultsHtml() {
  if (!F.q.trim()) {
    const q = quick.get(S.recent, S.myFoods, S.used, slotCounts(S.days, F.slot, F.date)),
      // A food that is a favourite stands above, not here once more.
      above = new Set((S.favs ?? []).filter((f) => f.es.length === 1).map((f) => String(f.es[0].fid))),
      all = [...q.most, ...q.meals, ...q.rest].filter((f) => !above.has(String(f.id))),
      fav = favRows();
    // At large text a tile has no room for its words: there they are rows, as in a search.
    const big = isBigText(),
      first = big ? FEW : TILES;
    results = allFoods ? all : all.slice(0, first);
    // What is free is filled with everyday foods of this meal, so nobody starts at an empty page.
    const own = results.length,
      has = new Set([...all.map((f) => shortName(shownName(f)).toLowerCase())]);
    if (own < first)
      results = [...results, ...everyday(F.slot, S.profile?.diet ?? 'nonveg', S.prefs.out).filter((f) => !above.has(String(f.id)) && !has.has(shortName(shownName(f)).toLowerCase()))].slice(0, first);
    if (!results.length && !fav) return '<p class="empty">Type any food: roti, dal, paneer, egg, banana. The foods you log will show up here.</p>';
    // One picture among five foods pushed the names of the other four aside: fewer than half, and the list has none.
    const sec = (title: string, rows: string, n: number) => {
      const pics = lined(rows, n);
      return rows ? `<h3 class="eh">${title}</h3><div class="res${pics}">${pics ? rows : noPics(rows)}</div>` : '';
    };
    const none = fav ? '' : '<p class="note favnone">Nothing in your favourites yet. On Today or in the food log, swipe a food to the left and tap Favourite.</p>';
    const usual = big ? sec(own ? 'Your foods' : 'Everyday foods', results.map(foodRow).join(''), results.length) : results.length ? `<h3 class="eh">${own === results.length ? 'Your foods' : own ? 'Usual foods' : 'Everyday foods'}</h3><div class="ftiles">${results.map(foodTile).join('')}</div>` : '';
    const more = results.length < all.length ? '<button class="ghost wide" data-act="fall">Show more</button>' : '';
    return `${sec('Favourites', fav, S.favs?.length ?? 0)}${usual}${more}${none}<div class="row fromlog"><button class="link" data-act="foodlog">Log again from your food log</button></div>`;
  }
  results = sortFoods(findFoods(F.q, S.myFoods, S.recent.map((r) => r.id), 40, S.used), sortBy);
  const note = !dbReady() ? `<p class="note">${loadingNote(dbError)}</p>` : '';
  if (!results.length) return `${note}${noMatchHtml(F.q, dbReady())}`;
  const sort = `<div class="chips wrapc fsort" role="group" aria-label="Sort">${SORTS.map((o) => `<button class="chip" data-act="fsort" data-k="${o.k}" aria-pressed="${o.k === sortBy}">${o.label}</button>`).join('')}</div>${sortBy === 'best' ? '' : '<p class="note" style="margin:0 0 6px">Sorted per 100 g</p>'}`;
  const rows = results.map(foodRow).join('');
  return `${note}${sort}<div class="res${lined(rows, results.length)}">${rows}</div>`;
}
/** Sets the search words and redraws the results. */
export function setQuery(q: string) {
  F.q = q;
  updateResults();
}
function updateResults() {
  const el = $('#fres'),
    more = $('#fmore');
  if (el) el.innerHTML = resultsHtml();
  // The other ways to add step aside while something is typed; where nothing is found, two of them are offered again.
  // The clear button of the search stands where the barcode did.
  for (const x of [more, $('#fai'), $('#fscan')]) if (x) x.hidden = !!F.q.trim();
}

const KEY_MICROS: (NKey | 'omega3')[] = ['fibre', 'sugar', 'satfat', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'vitC', 'vitD', 'vitA', 'vitB12', 'folate', 'omega3'];
/** What an amount of food comes to, as Edit food writes it: the calories large, then the rest in one line of words. */
export const foodTotal = (v: NVec, over = '') =>
  `<div class="card aitot ftot">${over ? `<small>${over}</small>` : ''}<p class="hnum num"><span class="big">${fmt(val(v, 'kcal'))}</span><small> kcal</small></p><p class="akmacl num">${factLine(macroFacts(v))}</p></div>`;
export function nutriKv(v: NVec) {
  const rows = KEY_MICROS.filter((k) => (k === 'omega3' ? v[NKEYS.indexOf('epa')] != null : v[NKEYS.indexOf(k as NKey)] != null))
    .map((k) => `<span>${META[k].label}</span><span>${fmtAmount(microAmount(v, k), META[k].unit)} ${META[k].unit}</span>`)
    .join('');
  return rows ? `<div class="kv">${rows}</div>` : '<p class="note">No vitamin and mineral data for this food.</p>';
}

/** The Indian food-label mark: green dot for veg, red triangle for non-veg, brown dot for egg. */
const DIET_LABEL = { v: 'Veg', e: 'Contains egg', n: 'Non-veg' } as const;
function dietMark(f: Food) {
  const d = vegMark(f);
  if (!d) return '';
  const label = DIET_LABEL[d] + (f.jain ? ', Jain friendly' : '');
  return `<i class="diet d${d}" role="img" aria-label="${label}" title="${label}"></i>`;
}

/** "2 chapatis" beside the word Amount when it is whole portions, else nothing. */
const piecesText = (f: Food, g: number) => {
  const p = portionCount(f, g);
  return p ? esc(withUnits(severalOf(p.n, p.label))) : '';
};

/** What goes into one of their own recipes or meals, each food with its share of the amount on screen. */
function goesIn(f: Food, g: number) {
  const r = S.myFoods.find((m) => m.id === f.id)?.recipe;
  if (!r) return '';
  const share = g / ((f.portions[0]?.[1] || g) * r.servings);
  return `<h3 class="eh">What goes in</h3><ul class="goes">${r.items.map((i) => `<li><span>${esc(shownName(i.f))}</span><span class="num">${grams(i.g * share)}</span></li>`).join('')}</ul>`;
}

function detailBody() {
  const f = F.sel!;
  // A recipe or saved meal is counted in servings, so it has no "100 g" chip.
  const recipe = !!S.myFoods.find((m) => m.id === f.id)?.recipe;
  const chips = [...(recipe ? [] : [['100 g', 100] as [string, number]]), ...f.portions.filter(([l]) => recipe || l !== '100 g')]
    .map(([l, g]) => `<button class="chip" data-act="fpor" data-k="${g}" aria-pressed="${Math.abs(F.grams - g) < 0.01}">${chipText(l, g)}</button>`)
    .join('');
  return `<div class="famt"><label for="fg">Amount (g)</label><small id="fpieces" class="num" aria-live="polite">${piecesText(f, F.grams)}</small></div>
  <div class="estep"><button type="button" data-act="fstep" data-k="-1" aria-label="Less"${stepAmount(f, F.grams, -1) === F.grams ? ' aria-disabled="true"' : ''}>−</button><input id="fg" type="number" inputmode="decimal" min="1" step="any" value="${Math.round(F.grams * 10) / 10}"><button type="button" data-act="fstep" data-k="1" aria-label="More">+</button></div>
  <div class="chips wrapc" role="group" style="margin-top:8px" aria-label="Portions">${chips}</div>
  ${withPic(`<div id="fprev">${foodTotal(forGrams(f, F.grams))}</div>`, picFor(f))}
  ${slotChips()}
  <button class="btn wide" data-act="fadd">Add to ${where()}</button>
  <button class="ghost wide" data-act="faddmore" style="margin-top:8px">Add and pick another</button>
  <div class="row" style="justify-content:center;margin-top:4px"><button class="link" data-act="fmode" data-k="search">Back to search</button>${recipe ? '<button class="link" data-act="redit">Edit recipe</button>' : ''}</div>
  <div id="fgoes">${goesIn(f, F.grams)}</div>
  <h3 class="eh">Micronutrients</h3><div id="fmic">${nutriKv(forGrams(f, F.grams))}</div>
  ${f.src === 'r' ? '<p class="note">Estimate for a typical home recipe.</p>' : ''}
  ${f.src === 'o' ? '<p class="note">From Open Food Facts, added by users. Check it against the pack.</p>' : ''}
  ${f.src === 'n' ? '<p class="note">Measured, from the official Indian food tables. What was not measured is left blank.</p>' : ''}
  ${f.est ? `<p class="note">${esc(estNote(f.est))}</p>` : ''}
  ${f.x?.length ? `<p class="note">Some ingredients have no data for ${f.x.map((k) => META[k].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())).join(', ')}, so there may be more than shown.</p>` : ''}
  ${f.src === 'i' ? '<p class="note">Estimate for a standard recipe (Indian Nutrient Databank). Your oil and ghee may differ. No vitamin B12 data.</p>' : ''}
  ${S.myFoods.some((m) => m.id === f.id) ? `<div class="row del"><button class="ghost danger" data-act="fforget">${isArmed('fforget') ? 'Tap again to delete' : `Delete from your ${recipe ? 'meals' : 'foods'}`}</button></div>` : ''}`;
}

const field = (name: string, label: string, opt = '') => `<label>${label}<input name="${name}" type="number" inputmode="decimal" step="any" min="0" ${opt}></label>`;
export function customBody() {
  return `${F.msg ? `<div role="status">${msgHtml()}</div>` : ''}<form data-form="customfood" class="form" data-keep novalidate>
  <label class="full">Food name<input name="name" required maxlength="80" value="${esc(F.q)}" placeholder="e.g. Amul paneer"></label>
  <div class="full"><small id="cbasisl">Numbers on the pack are</small><div class="seg" role="group" aria-labelledby="cbasisl" style="margin-top:4px"><button type="button" data-act="cbasis" data-k="100" aria-pressed="true">Per 100 g</button><button type="button" data-act="cbasis" data-k="serv" aria-pressed="false">Per serving</button></div></div>
  <label id="servwrap" hidden>Serving size (g)<input name="serv" type="number" inputmode="decimal" step="any" min="1" disabled></label>
  ${field('kcal', 'Calories (kcal)', 'required')}${field('protein', 'Protein (g)', 'required')}${field('carbs', 'Carbs (g)')}${field('fat', 'Fat (g)')}
  ${field('satfat', 'Saturated fat (g)')}${field('sugar', 'Sugar (g)')}${field('fibre', 'Fibre (g)')}${field('sodium', 'Sodium (mg)')}
  <details class="full"><summary>Micronutrients (optional)</summary><div class="form">${field('calcium', 'Calcium (mg)')}${field('iron', 'Iron (mg)')}${field('potassium', 'Potassium (mg)')}${field('magnesium', 'Magnesium (mg)')}${field('zinc', 'Zinc (mg)')}${field('vitC', 'Vitamin C (mg)')}${field('vitD', 'Vitamin D (µg)')}${field('vitA', 'Vitamin A (µg)')}${field('vitB12', 'Vitamin B12 (µg)')}${field('folate', 'Folate (µg)')}</div></details>
  <button class="btn wide full">Save food</button></form>
  <div class="row" style="justify-content:center"><button class="link" data-act="fmode" data-k="search">Back to search</button></div>`;
}
export function quickBody() {
  return `<form data-form="quick" class="form two" data-keep novalidate><label class="full">Name (optional)<input name="name" maxlength="60" value="${esc(cut(F.q.trim(), 60))}" placeholder="e.g. Samosa"></label>
  <p class="note full" style="margin:-6px 0 0">Name a food to estimate its vitamins</p>
  ${field('kcal', 'Calories (kcal)', 'required')}${field('protein', 'Protein (g)')}${field('carbs', 'Carbs (g)')}${field('fat', 'Fat (g)')}
  <div class="full">${slotChips()}</div><button class="btn wide full">Add</button></form>
  <div class="row" style="justify-content:center"><button class="link" data-act="fmode" data-k="search">Back to search</button></div>`;
}
/** Chrome on Android and the app have a barcode reader of their own. Safari has none and gets ours (src/scan.ts). */
const builtIn = () => 'BarcodeDetector' in window;
/** Whether this browser runs code like our reader. An iPhone in Lockdown Mode does not. */
function runsOurs() {
  try {
    return !!new WebAssembly.Module(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])); // the smallest there is, empty
  } catch {
    return false;
  }
}
/** Whether the camera can read a barcode here. */
const canScan = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && (builtIn() || runsOurs());
/** What the way to a barcode is called: nothing says "Scan" where the number has to be typed. */
/** Brackets with the lines of a barcode between them: in the search box, and in the + menu. */
export const codeSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/></svg>';
/** The other ways to add a food, each with when it is the right one: "Food label" and "Scan barcode" both sound like a packet. */
const WAYS = [
  { act: 'data-act="fmode" data-k="custom"', name: 'Food label', when: 'Copy it from a packet' },
  { act: 'data-act="fmode" data-k="quick"', name: 'Calories only', when: 'If you know the number' },
  { act: 'data-act="recipe"', name: 'Home recipe', when: 'From its ingredients' },
];
export const barcodeWay = () => (canScan() ? 'Scan barcode' : 'Type barcode');
export function scanBody() {
  return `<div id="scanbox" role="status">${camHtml()}</div>
  <form data-form="barcode" data-keep class="row" style="align-items:flex-end;margin-top:8px" novalidate><label style="flex:1">${canScan() ? 'Barcode number' : 'Number under the barcode'}<input id="bcode" name="code" inputmode="numeric" pattern="[0-9 ]*" minlength="6" maxlength="20" required></label><button class="btn">Look up</button></form>
  <div id="fmsg" role="status">${msgHtml()}</div>
  <p class="note" style="margin-top:12px">Product data: Open Food Facts.</p>
  <div class="row" style="justify-content:center"><button class="link" data-act="fmode" data-k="custom">Food label</button><button class="link" data-act="fmode" data-k="search">Back to search</button></div>`;
}
/** Says which day the food is going to, whenever that is not today. */
const forDay = () => (F.date ? forDayLabel(F.date, today()) : '') || undefined;
/** The day the food goes to, under "Log dinner", and the way to another day or meal. */
const whenLine = () => `${esc(dayLabel(F.date, today()))}. <button class="link" data-act="fwhen" aria-expanded="${F.when}">Change day or meal</button>`;
partOf.food = () => F.mode;
sheetView('food', () => {
  const s = foodSheet();
  return { ...s, sub: s.sub ?? forDay() };
});
/** Where the numbers of a food come from, under its name. */
const SRC_LINE: Partial<Record<Food['src'], string>> = { u: 'Your own food', o: 'From its barcode' };
/** The line under a food's name: its brand, where its numbers come from and, when that is not today, the day it goes to. */
function foodLine(f: Food) {
  const meal = !!S.myFoods.find((m) => m.id === f.id)?.recipe;
  const parts = [f.brand ? esc(f.brand) : '', meal ? 'Your own meal' : (SRC_LINE[f.src] ?? SRC_LABEL[f.src]), esc(forDay() ?? '')].filter(Boolean);
  // One sentence: only its first word, and a name, has a capital.
  return dietMark(f) + parts.map((x, i) => (i && !/^(?:US|Indian)\b/.test(x) ? x[0].toLowerCase() + x.slice(1) : x)).join(', ');
}
export function foodSheet(): { title: string; body: string; sub?: string } {
  const where = SLOT_NAME[F.slot].toLowerCase();
  switch (F.mode) {
    case 'detail':
      return { title: esc(shownName(F.sel!)), sub: foodLine(F.sel!), body: detailBody() };
    case 'custom':
      return { title: 'Food label', body: customBody() };
    case 'quick':
      return { title: 'Calories only', body: quickBody() };
    case 'scan':
      return { title: canScan() ? 'Scan a barcode' : 'Type a barcode', body: scanBody() };
    default: {
      const tools = `<div class="ways" role="group" aria-label="Other ways to add">${WAYS.map((w) => `<button class="card way" ${w.act}><b>${w.name}</b><small>${w.when}</small></button>`).join('')}</div>`;
      // At large text the day and meal chips take several rows, so the other ways to add fold into one chip and the most
      // used foods start right under the search box.
      const more = isBigText() ? `<details class="tmore"><summary>More ways to add</summary>${tools}</details>` : tools;
      return {
        title: `Log ${where}`,
        sub: whenLine(),
        body: `${addedHtml()}${F.when ? `<div class="fwhen">${dayChips()}${slotChips()}</div>` : ''}${nightChip(F.date, 'fnight')}${aiOffered() ? `<div id="fai"${F.q.trim() ? ' hidden' : ''}>${aiFirst('logdescribe', 'logsnap')}</div>` : ''}<div class="fbox"><input id="fq" type="search" enterkeyhint="search" autocomplete="off" placeholder="${isBigText() ? 'Search foods' : 'Search 13,000+ foods'}" aria-label="Search foods" value="${esc(F.q)}"><button id="fscan" class="fscan" data-act="fmode" data-k="scan" aria-label="${barcodeWay()}"${F.q.trim() ? ' hidden' : ''}>${codeSvg}</button></div>
        <div id="fmore"${F.q.trim() ? ' hidden' : ''}>${more}</div><div id="fres">${resultsHtml()}</div>`,
      };
    }
  }
}

// ---------- live search and amount preview ----------
let qTimer: number | undefined;
if (typeof document !== 'undefined') {
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t?.name === 'fdate' && t.value) setDay(pickedDay(t.value, today()));
  });
  // The keyboard's Search key closes the keyboard, so the results are not left behind it.
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (closesKeyboardOn(e.key, t?.id, e.isComposing)) {
      e.preventDefault();
      t.blur();
    }
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'fq') {
      F.q = t.value;
      clearTimeout(qTimer);
      qTimer = window.setTimeout(() => {
        updateResults();
        if (F.q.trim()) boxToTop(t);
        else toTop();
      }, 120);
    } else if (t.id === 'fg' && F.sel) {
      // An emptied box means no amount: Add then asks for one, and never logs the amount that was there before.
      const g = (F.grams = typedGrams(t.value));
      if (g > 0) {
        const v = forGrams(F.sel, g);
        $('#fprev')!.innerHTML = foodTotal(v);
        $('#fmic')!.innerHTML = nutriKv(v);
        $('#fgoes')!.innerHTML = goesIn(F.sel, F.grams);
        $('#fpieces')!.innerHTML = piecesText(F.sel, g);
        document.querySelectorAll('[data-act=fpor]').forEach((c) => c.setAttribute('aria-pressed', String(Math.abs(+(c as HTMLElement).dataset.k! - g) < 0.01)));
      }
    }
  });
}

export function pick(f: Food) {
  disarm('fforget');
  F.sel = f;
  F.grams = lastGrams(S.used, f);
  setMode('detail');
}
/** The food on the amount screen, if any. */
export const selectedFood = () => F.sel;
/** Shows a food's amount screen in the food sheet, for logging it to the meal the sheet was opened for. It may be a new or changed recipe, which belongs in the lists. */
/** Opens a food to log, with `g` grams of it, or as much as was had last time. */
export function showFood(f: Food, g?: number) {
  disarm('fforget');
  quick.reset();
  F.sel = f;
  F.grams = g ?? lastGrams(S.used, f);
  F.mode = 'detail';
  F.msg = '';
  openSheet('food');
  toTop();
}
/** Logs one portion of a food that was just made to the meal the sheet is for, and closes the sheet. */
export function logServing(f: Food, said: string) {
  const { date, slot } = F;
  closeSheet();
  landOnDay();
  logged(date, () => logFood(date, slot, f, defaultGrams(f)), `${said} to ${where()}`, { undo: true });
  save();
  render(true);
}
/** Back to the food search, keeping the meal and date. */
export function backToSearch() {
  F.mode = 'search';
  openSheet('food');
  toTop();
  if (wantsSearchFocus('back', F.q)) focusSoon('#fq');
}

act({
  logdescribe: () => (aiReady() ? void openAi('describe', F.slot, F.date) : openPro({ slot: F.slot, date: F.date })),
  logsnap: () => (aiReady() ? void openAi('photo', F.slot, F.date) : openPro({ slot: F.slot, date: F.date })),
  fwhen() {
    F.when = !F.when;
    renderSheet();
    if (F.when) toTop();
  },
  fday(k) {
    haptic('tap');
    setDay(pickedDay(k, today()));
  },
  fsort(k) {
    sortBy = SORTS.find((o) => o.k === k)?.k ?? 'best';
    updateResults();
    $<HTMLElement>(`#fres [data-act="fsort"][data-k="${sortBy}"]`)?.focus({ preventScroll: true });
  },
  /** Opens the date picker where a tap on the field alone does not (desktop browsers). */
  fdateopen(_k, el) {
    try {
      (el as HTMLInputElement).showPicker?.();
    } catch {
      /* already open, or not allowed here: the field still works by itself */
    }
  },
  /** Every food of the person's own, under the first few. */
  fall() {
    allFoods = true;
    updateResults();
    document.querySelectorAll<HTMLElement>('#fres [data-act="fpick"]')[FEW]?.focus({ preventScroll: true });
  },
  /** Logs a favourite to the meal and the day of the sheet, which stays open. A second tap logs it once more. */
  favlog(k) {
    const f = S.favs?.find((x) => x.id === k),
      { date, slot } = F;
    if (!f) return;
    landOnDay();
    let ids: string[] = [];
    logged(date, () => void (ids = logFav(k, date, slot).map((e) => e.id)), `Added ${f.name} to ${where()}`, {
      undo: true,
      onUndo() {
        F.added = F.added.filter((id) => !ids.includes(id));
        if (--F.favs[k] <= 0) delete F.favs[k];
      },
    });
    F.added.push(...ids);
    F.favs[k] = (F.favs[k] ?? 0) + 1;
    save();
    render(true);
    renderSheet();
  },
  fnight() {
    haptic('tap');
    F.date = pickNight(F.date);
    renderSheet();
  },
  fslot(k) {
    F.slot = k as Slot;
    haptic('tap');
    quick.reset();
    // What is typed in Calories only is kept nowhere but in its boxes, so there too only the chips change.
    if (F.mode !== 'search' && F.mode !== 'quick') return renderSheet();
    if (F.mode === 'search' && !F.q.trim()) updateResults();
    document.querySelectorAll('[data-act=fslot]').forEach((c) => c.setAttribute('aria-pressed', String((c as HTMLElement).dataset.k === k)));
    const h = F.mode === 'search' && $('#sheet-t');
    if (h) h.textContent = `Log ${SLOT_NAME[F.slot].toLowerCase()}`;
  },
  fmode(k) {
    setMode(k as Mode);
    if (k !== 'search') return;
    if (F.q.trim()) boxToTop($('#fq')); // back to the results, where they were left
    focusSoon('#fq');
  },
  fpick(k) {
    const f = results[+k];
    if (f) pick(f);
  },
  fforget() {
    const f = F.sel;
    if (!f || !arm('fforget', drawSheet('food', '[data-act="fforget"]'))) return;
    forgetFood(f.id);
    quick.reset();
    save();
    toast(`Deleted ${f.name}. Meals you already logged keep it.`);
    setMode('search');
  },
  fstep(k) {
    if (!F.sel) return;
    // Re-worked from the amount now in the box, so a typed amount steps by its own size.
    const to = stepAmount(F.sel, F.grams, +k);
    if (to === F.grams) return; // one piece is the least
    F.grams = to;
    haptic('tap');
    renderSheet();
  },
  fpor(k) {
    F.grams = +k;
    haptic('tap');
    renderSheet();
  },
  fadd() {
    const wrong = gramsIssue(F.sel && F.grams);
    if (!F.sel || wrong) return refuse(wrong, '#fg');
    const { sel, grams, date, slot } = F;
    closeSheet();
    landOnDay();
    logged(date, () => logFood(date, slot, sel, grams), `Added to ${where()}`);
    save();
    render(true);
  },
  /** Adds the food and goes back to search with the sheet still open, for meals made of several foods. */
  faddmore() {
    const wrong = gramsIssue(F.sel && F.grams);
    if (!F.sel || wrong) return refuse(wrong, '#fg');
    const { sel, grams, date } = F;
    landOnDay();
    logged(date, () => addHere(sel, grams), `Added to ${where()}`);
    save();
    render(true);
    const typed = wantsSearchFocus('more', F.q);
    F.q = '';
    setMode('search');
    if (typed) focusSoon('#fq');
  },
  /** The + on a tile. A second tap at once is a finger that tapped twice: a tile has no row of words that says what was added. */
  ftadd(k, el, e) {
    const f = results[+k],
      now = performance.now();
    if (!f || (lastTile.id === f.id && now - lastTile.at < 500)) return;
    lastTile = { id: f.id, at: now };
    ACT.fquick(k, el, e);
  },
  /** The + on a search row: adds the usual portion without leaving the list. */
  fquick(k) {
    const f = results[+k];
    if (!f) return;
    const { date } = F;
    const g = lastGrams(S.used, f);
    const por = plusAmount(f); // before it is logged: what the row says
    landOnDay();
    logged(date, () => addHere(f, g), `Added ${por} to ${where()}`, {
      undo: true,
      onUndo: (ids) =>
        ids.forEach((id) => {
          const i = F.added.indexOf(id);
          if (i >= 0) F.added.splice(i, 1);
          unmark(id);
        }),
    });
    save();
    // The search and the place in the list stay, so a second tap is a second helping: with the box emptied and the sheet at its
    // top the X stood under the finger, and closed it (27 December 2026). The next search takes the place of this one.
    render(true);
    // The line that says what was added stands above the list and pushed it down: the row stays under the finger.
    const row = () => document.querySelector(`#fres .radd[data-f="${CSS.escape(String(f.id))}"]`),
      was = row()?.getBoundingClientRect().top;
    renderSheet();
    const is = row()?.getBoundingClientRect().top,
      b = $('.sheet-b');
    if (b && was != null && is != null) b.scrollTop += is - was;
    searched = !!F.q.trim();
    if (wantsSearchFocus('quick', Date.now() - leftBox < 1000 ? F.q : '')) setTimeout(() => ($('#fq')?.focus({ preventScroll: true }), markWords()), 60);
    flashLater(() => [row()?.closest('.rq,.ft1')]);
  },
  fundo() {
    const id = F.added.pop();
    if (!id) return;
    const k = F.markOf[id],
      was = F.wasUsed[id];
    if (was) S.used[k] = was;
    else if (k !== undefined) delete S.used[k];
    unmark(id);
    removeEntry(id);
    save();
    render(true);
    renderSheet();
    toast('Removed');
  },
  cbasis(k) {
    haptic('tap');
    document.querySelectorAll('[data-act=cbasis]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.k === k)));
    const w = $('#servwrap')!;
    w.hidden = k !== 'serv';
    // A hidden box takes no part: disabled, the browser does not check it and the form does not send it.
    const inp = w.querySelector('input')!;
    inp.required = k === 'serv';
    inp.disabled = k !== 'serv';
  },
});

forms({
  customfood(f) {
    const d = new FormData(f);
    const per100 = $('#servwrap')!.hidden;
    const serv = num(d.get('serv'));
    if (!per100 && !(serv && serv > 0)) return refuse('Enter the serving size in grams', '[name="serv"]');
    const mul = per100 ? 1 : 100 / serv!;
    const v: NVec = NKEYS.map((k) => {
      const x = num(d.get(k));
      return x == null ? null : sig(x * mul);
    });
    const name = String(d.get('name') || '').trim();
    const need = [!name && 'a name', v[0] == null && 'the calories', v[1] == null && 'the protein'].filter((x): x is string => !!x);
    if (need.length) return refuse(`Enter ${joinNames(need)}`);
    // Pure fat has 900 calories in 100 g, so more is a slip, or a pack in kilojoules.
    if (v[0]! > 950) return refuse('No food has that many calories for its weight. If the pack says kJ, divide by 4.2.', '[name="kcal"]');
    const wrong = macroIssue(v, 100);
    if (wrong) return refuse(wrong, '[name="fat"]');
    const food: Food = { id: 'u-' + uid(), name, src: 'u', v, portions: serv ? [['1 serving', serv]] : [] };
    S.myFoods.unshift(food);
    quick.reset();
    save();
    haptic('success');
    toast('Saved to your foods');
    pick(food);
  },
  quick(f) {
    const d = new FormData(f);
    const kcal = num(d.get('kcal')),
      [protein, carbs, fat] = ['protein', 'carbs', 'fat'].map((k) => num(d.get(k)) ?? 0),
      tooMany = kcalIssue(kcal),
      wrong = tooMany || macroIssue([kcal, protein, carbs, fat]);
    if (kcal == null || wrong) return refuse(wrong, tooMany ? '[name="kcal"]' : '[name="fat"]');
    const { date, slot } = F;
    closeSheet();
    landOnDay();
    const name = String(d.get('name') || '').trim();
    // With a name the database knows, vitamins and minerals are estimated from that food (src/estimate.ts).
    const like = name && dbReady() ? closestFood([name], null, S.myFoods, false) : null;
    logged(date, () => logQuick(date, slot, name, kcal, protein, carbs, fat, like), `Added to ${where()}`);
    save();
    render(true);
  },
  async barcode(f) {
    const code = String(new FormData(f).get('code') || '');
    if (code.replace(/\D/g, '').length < 6) return refuse('Type the number under the barcode');
    await findBarcode(code);
  },
});

// ---------- barcodes ----------
export const noProductText = (code: string) => `No product found for ${code}.`;
/** Which lookup, and which start of the camera, is the latest. The answer of an older one is dropped. */
let look = 0,
  cam = 0;
let looking = false;
const msgHtml = () => (F.msg ? `<p class="warn">${esc(F.msg)}</p>` : '');
/** Says something under the barcode box without drawing the screen again: the camera and the number typed stay. */
function say(msg: string) {
  F.msg = msg;
  const p = $('#fmsg');
  if (p) p.innerHTML = msgHtml();
}
/** The product is on file without its numbers: the label form, with the name filled in and the reason above it. */
function noNumbers(name: string) {
  F.q = name;
  setMode('custom');
  F.msg = `${name || 'This product'} is on file without its calories or protein. Copy them from the pack.`;
  renderSheet();
}
/** Looks a barcode up, the person's own foods first. Its answer counts only while they still wait for it on this screen. */
export async function findBarcode(code: string) {
  const clean = code.replace(/\D/g, ''),
    known = S.myFoods.find((x) => x.id === 'o-' + clean);
  if (known) return pick(known);
  const mine = ++look,
    waiting = () => mine === look && sheet === 'food' && F.mode === 'scan';
  looking = true;
  say('Looking up…');
  try {
    const food = await lookupBarcode(clean);
    if (!waiting()) return;
    if (!food) return say(noProductText(clean));
    if ('bare' in food) return noNumbers(food.bare);
    S.myFoods.unshift(food);
    quick.reset();
    save();
    pick(food);
  } catch {
    if (waiting()) say('Couldn’t reach Open Food Facts. Check your connection and try again.');
  } finally {
    if (mine === look) looking = false;
  }
}

// Camera scanning, with the browser's own barcode reader where it has one (Chrome on Android, the app's WebView). It
// starts when the scan screen opens or the app comes back to it, never because the screen is drawn.
type Read = (video: HTMLVideoElement) => Promise<string | undefined>;
/** Our own reader, for the other browsers. It is a part of its own, loaded when a scan begins. */
export const scanner = { from: () => import('../scan') };
const ours = async (): Promise<Read> => {
  const m = await scanner.from();
  await m.prepare();
  return m.read;
};
const itsOwn = async (): Promise<Read> => {
  // @ts-expect-error BarcodeDetector is not in the TS DOM lib yet
  const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  return async (video) => (await det.detect(video))[0]?.rawValue as string | undefined;
};
/**
 * The newest iPhones see nothing sharp closer than a hand's length, where a barcode is small in the picture. Twice as
 * large it fills it (Safari can zoom since iOS 17).
 */
function zoomIn(s: MediaStream) {
  const track = s.getVideoTracks()[0],
    most = (track?.getCapabilities?.() as { zoom?: { max?: number } } | undefined)?.zoom?.max ?? 1;
  if (most >= 2) track.applyConstraints({ advanced: [{ zoom: 2 } as MediaTrackConstraintSet] }).catch(() => {});
}
let stream: MediaStream | null = null;
let scanTimer: number | undefined;
/** Why the camera is off, or '' while it may run. */
let camOff = '';
const camHtml = () =>
  camOff ? `<p class="note">${camOff}</p>` : canScan() ? `<video id="scanv" class="scan" playsinline muted></video><p class="note" id="scansay">${builtIn() ? 'Point the camera at the barcode.' : 'Getting the scanner ready…'}</p>` : '';
/** Puts the reason the camera is off in its place. */
function noCamera(why: string) {
  stopScan();
  camOff = why;
  const now = $('#scanbox');
  if (now) now.innerHTML = camHtml();
}
/** How long a pack must be out of view before the same one is looked up again. */
const AWAY_MS = 2000;
async function startScan() {
  if (F.mode !== 'scan' || sheet !== 'food' || !canScan() || stream) return;
  const mine = ++cam,
    box = $('#scanbox');
  if (camOff && box) {
    camOff = '';
    box.innerHTML = camHtml();
  }
  const own = builtIn(),
    reader = (own ? itsOwn() : ours()).catch((e) => (noteFault('part', e), null)); // loads while the phone asks about the camera
  try {
    // Without a size an iPhone gives 640 by 480, too coarse for the bars from a hand's length away.
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', ...(own ? {} : { width: { ideal: 1920 }, height: { ideal: 1080 } }) } });
    const video = $<HTMLVideoElement>('#scanv');
    // The sheet was closed, or left for another screen, while the camera was starting.
    if (mine !== cam || !video) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    video.srcObject = s;
    if (!own) zoomIn(s);
    await video.play();
    const read = await reader;
    if (mine !== cam) return;
    if (!read) return noCamera('The scanner couldn’t be loaded. Check your connection, or type the number under the barcode instead.');
    const tip = $('#scansay');
    if (!own && tip) tip.textContent = 'Hold the barcode a hand’s length away.'; // one line at 320 px, or the box below moves
    let last = '',
      at = 0;
    const tick = async () => {
      try {
        const code = await read(video);
        if (mine !== cam) return;
        const now = performance.now();
        if (now - at > AWAY_MS) last = '';
        if (code && !looking && code !== last) {
          last = code;
          haptic('tap'); // through haptic(), so the haptics setting applies
          void findBarcode(code);
        }
        if (code && code === last) at = now;
      } catch {
        /* keep trying */
      }
      if (mine === cam) scanTimer = window.setTimeout(tick, 250);
    };
    void tick();
  } catch (e) {
    if (mine !== cam) return;
    noCamera(`${(e as Error)?.name === 'NotAllowedError' ? 'The camera is off for this app.' : 'The camera didn’t start.'} You can type the number under the barcode instead.`);
  }
}
function stopScan() {
  cam++;
  clearTimeout(scanTimer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
sheetClosers.push(stopScan);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => (document.hidden ? stopScan() : void startScan()));
