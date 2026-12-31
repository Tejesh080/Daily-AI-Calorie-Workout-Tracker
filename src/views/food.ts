import { isBigText, isTight } from '../textscale';
import { emptyState } from '../illustrations';
import { wantsSearchFocus } from '../searchfocus';
import { boxToTop } from '../keyboard';
import { estNote } from '../estimate';
import { aiReady, closestFood } from '../ai';
import { noteFault } from '../crash';
import { gulpAt } from '../effects';
import { everyday } from '../everyday';
import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, keepFocus, newDay, partOf, render, renderSheet, save, setCloseGuard, sheet, sheetClosers, sheetDay, sheetView, tab, toast } from '../app';
import { SRC_LABEL, entryName, defaultGrams, rowTag, stepAmount, amountShort, chipText, dbReady, foodsCame, forGrams, loadDB, lookupBarcode, portionCount, findFoods, sortFoods, SORTS, type Food, type SortKey } from '../foods';
import { severalOf } from '../portions';
import { joinNames, shortName, shownName } from '../names';
import { vegMark } from '../vegmark';
import { favList, favs } from '../favs';
import { forgetFood, lateNight, logFood, logQuick, night, pickNight, totals } from '../logic';
import { amountOn, keyOf, laidAs, lay, less, logAll, off, take, vecOf, type Laid } from '../thali';
import { lastGrams, frozenQuickList, slotCounts } from '../usage';
import { dayChoice, factLine, forDayLabel, gramsIssue, kcalIssue, macroFacts, pickedDay, typedGrams, whereLabel } from '../foodlog';
import { EDIT_DAYS_BACK } from '../entryedit';
import { META, NKEYS, dietOf, fmtAmount, macroIssue, microAmount, val, type NKey, type NVec } from '../nutrients';
import { SLOTS, SLOT_NAME, type Entry, type Fav, type Slot } from '../state';
import { $, addDays, calories, camSvg, cut, dayLabel, esc, fmt, grams, minusSvg, num, plusSvg, sig, today, uid, withUnits } from '../util';
import { haptic } from '../native';
import { logged, refuse } from '../feedback';
import { WORDS_ONLY, aiOffered, openAi, openPro } from './pro';
import { showDay, slotNow, viewDay } from './today';
import { faceImg, foodUrl, largeOf, lined, rowPic } from './dishpic';
import { extras } from './quick';
import { MOST_LAID, fullName, putHtml, syncPut, syncThali, syncTile, thaliHtml, tile, tileNames, type Thing } from './thali';
import { askHtml, askToClose, openAsking } from './unsaved';

type Mode = 'search' | 'detail' | 'custom' | 'quick' | 'scan';
const F = {
  /** The day is open to be changed. On any day but today it always is, so it is in sight where the food goes. */
  when: false,
  /** It was opened with the +, so water, steps, weight and a workout stand at its end. */
  plus: false,
  mode: 'search' as Mode,
  slot: 'b' as Slot,
  date: '',
  q: '',
  /** The words that were handed to the AI. They stay in the field, and are no search of the person's any more. */
  asked: '',
  /** What the amount screen shows: a food, or a favourite that lies on the thali. */
  sel: null as Food | null,
  fav: null as Extract<Laid, { fav: Fav }> | null,
  grams: 100,
  /** The food on the amount screen lies on the thali already: what is changed there counts at once. */
  on: false,
  msg: '',
  /** What was taken and is not in the log yet (src/thali.ts). */
  taken: [] as Laid[],
};
/** The foods of the rows on the screen, and everything that stands there as a tile. */
let results: Food[] = [],
  shown: Thing[] = [];
/** How the search results are ordered. Kept only while the sheet is open. */
let sortBy: SortKey = 'best';
/** The person's own foods in the order they had when the sheet opened, so tiles stay put while they are tapped. */
const quick = frozenQuickList();
let dbError = false;

/** Points the food sheet at a meal and a day, with nothing left over from the last time it was open. `keep`: what lies on the thali stays there. */
export function startLog(slot: Slot, date = today(), keep = false) {
  Object.assign(F, { when: false, plus: keep && F.plus, mode: 'search', slot, date, q: '', asked: '', sel: null, fav: null, on: false, msg: '', taken: keep ? F.taken : [] });
  sortBy = 'best';
  quick.reset();
  allFoods = searched = false;
  favOrder = null;
}
/** Opens the sheet as it stands. While something lies on the thali it asks before it closes: nothing of that is in the log yet. */
function show() {
  openAsking(
    'food',
    () => F.taken.length > 0,
    () => {
      F.taken = [];
      closeSheet();
    },
  );
}
const loadFoods = () =>
  dbReady() ||
  loadDB()
    .catch(() => (dbError = true))
    .then(() => F.mode === 'search' && updateResults());
foodsCame.push(() => F.mode === 'search' && updateResults());
export function openLog(slot: Slot, date = today(), o: { search?: boolean; plus?: boolean; keep?: boolean } = {}) {
  startLog(slot, date, o.keep);
  F.plus ||= !!o.plus;
  show();
  if (wantsSearchFocus(o.search ? 'search' : 'open')) focusSoon('#fq');
  void loadFoods();
}
/** Opens the log sheet with a search already made: what no dish of the app has may be among all foods, and what the AI could not finish. */
export function searchFoods(q: string, slot = slotNow(), date = today(), keep = false) {
  startLog(slot, date, keep);
  F.q = q;
  show();
  void loadFoods();
}
/** Opens the food sheet straight on the barcode scanner. */
export function openScan(slot: Slot, date = today(), keep = false) {
  openLog(slot, date, { keep });
  setMode('scan');
}
/** The day the open log sheet is for, or null when it is not open. */
export const logSheetDay = () => (sheet === 'food' ? F.date : null);
// What lies on the thali stays there while another sheet is open. Closing the log sheet by itself leaves nothing there.
sheetClosers.push((closed) => {
  if (closed === 'food') F.taken = [];
  // The AI's sheet, a recipe or water took the place of the log sheet for a moment: the thali is still as it was.
  else if (F.taken.length) setTimeout(() => !sheet && F.taken.length && backToSearch());
});
/** Whether the log sheet shows something being filled in: a form, the amount of a food or a search. */
const filling = () => F.mode !== 'search' || (!!F.q.trim() && F.q.trim() !== F.asked);
/**
 * Whether the log sheet is open on its thali, with food on it which no log holds yet. Another sheet may then open straight over it: closing it
 * would only ask "Leave without adding?", and the thali comes back when the other sheet closes. Not over something being filled in.
 */
export const thaliWaits = () => sheet === 'food' && F.taken.length > 0 && !filling();
/**
 * The meal the AI read from these words went into the log: they are used up, or one more tap would read and log it again. Anything else
 * that stands in the field stays. Gives back what puts them there again, for an Undo, unless something was typed since.
 */
export function useUpWords(): () => void {
  const words = F.asked;
  if (!words || F.q.trim() !== words) return () => {};
  F.q = F.asked = '';
  return () => void (F.q || (F.q = F.asked = words));
}
/** Closes the open sheet for something else that wants its place. What is being filled in here asks first, also with an empty thali. */
export function giveWay() {
  if (sheet === 'food' && filling()) askToClose();
  else closeSheet();
}
const focusSoon = (sel: string) => setTimeout(() => $<HTMLInputElement>(sel)?.focus(), 60);
/** A food of this search was taken with its +: what is typed next is another search, so the words of this one are marked and go with the first letter. */
let searched = false;
const markWords = () => searched && document.activeElement?.id === 'fq' && $<HTMLInputElement>('#fq')?.select?.();
if (typeof document !== 'undefined') {
  const inBox = (e: Event) => (e.target as Element)?.id === 'fq';
  document.addEventListener('click', (e) => {
    // A moment later: a tap on words that are marked puts the cursor between them once it is over.
    if (inBox(e)) setTimeout(() => (markWords(), (searched = false)));
  });
  document.addEventListener('input', (e) => void (inBox(e) && (searched = false)));
  // A tap on + or − while the search is being typed leaves the cursor in it. It went with every tap, and the keyboard went down and up again.
  document.addEventListener('mousedown', (e) => document.activeElement?.id === 'fq' && (e.target as Element).closest?.('[data-act="ftake"],[data-act="fless"]') && e.preventDefault());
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
/** The days, once somebody asked for another one, and always when the food goes to another day than today. */
const daysShown = () => F.when || !!(F.date && F.date !== today() && F.date !== night.day);
const dayPart = () => (daysShown() ? dayChips() : '') + nightChip(F.date, 'fnight');
function setDay(d: string | null) {
  if (!d) return refuse('Pick a day in the last year, up to today');
  if (d === F.date) return;
  F.date = d;
  F.when = true; // back on today, the days stay where they were tapped
  renderSheet();
}
/** The meal and day the food is going to, for the message after logging. */
const where = () => whereLabel(F.slot, F.date, today());
/** The same under the calories on the button, where it is another day than today. */
const forWhere = () => (F.date === today() ? '' : `to ${where()}`);
/** After logging to a day Today is not showing, show that day, so the food just added is in view. */
export function landOnDay(d = F.date) {
  if (tab === 'today' && viewDay() !== d) showDay(d);
}

/** After midnight: the way to count what is eaten now to the evening before. */
export function nightChip(date: string, act: string) {
  const y = addDays(today(), -1),
    on = date === y && night.day === y;
  if (!lateNight() || (date !== today() && !on)) return '';
  return `<div class="chips wrapc nightc"><button type="button" class="chip" data-act="${act}" aria-pressed="${on}">${on ? 'Counted as yesterday' : 'Count it as yesterday'}</button></div>`;
}

/** The four meals. In the header of the log sheet they are its title. */
export const mealTabs = (act: string, slot: Slot, cls = '') =>
  `<div class="seg fmeals${cls}" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" data-act="${act}" data-k="${s}" aria-pressed="${s === slot}">${SLOT_NAME[s]}</button>`).join('')}</div>`;
const slotTabs = (cls = '') => mealTabs('fslot', F.slot, cls);

/** Puts everything on the thali into the log, closes the sheet and says so. */
function putAll() {
  const { taken, date, slot } = F;
  F.taken = [];
  closeSheet();
  landOnDay();
  logged(date, () => void logAll(taken, date, slot), `Added to ${where()}`, { undo: true });
  save();
  render(true);
}
/** After something was logged by itself: the sheet closes, or shows the thali again while food lies on it. */
function done() {
  if (F.taken.length) {
    F.q = '';
    setMode('search');
  } else {
    setCloseGuard(null); // it is in the log now: nothing is left to ask about
    closeSheet();
  }
}

/** What the foods under the thali held when they were last worked out. A screen reader, or a tap, may still be on a row or tile that was drawn before. */
const onPage = new Map<string, Thing>();
/** The food or favourite a button names. */
const thingOf = (k: string): Thing | undefined => {
  const l = F.taken.find((x) => x.k === k);
  return l ? (l.fav ?? l.f) : ([...results, ...shown].find((x) => keyOf(x) === k) ?? onPage.get(k));
};
const recipeOf = (f: Food) => S.myFoods.find((m) => m.id === f.id)?.recipe;

/** A food as a row, in a search and at large text, written as on Today: its name opens the amount, + and − take it as a tile does. */
function row(x: Thing): string {
  const k = esc(keyOf(x)),
    l = laidAs(F.taken, x),
    name = esc(fullName(x)),
    fav = 'es' in x ? x : null,
    f = fav ? null : (x as Food),
    v = l ? vecOf(l) : fav ? totals(fav.es as Entry[]) : forGrams(f!, lastGrams(S.used, f!)),
    n = l?.fav ? l.n : 1,
    much = fav ? [n > 1 ? `${n} times` : '', fav.es.length > 1 ? `${fav.es.length}&nbsp;foods` : ''] : [l ? esc(withUnits(amountOn(l))) : esc(withUnits(amountShort(f!, lastGrams(S.used, f!))))],
    // What the list is sorted by stands in every row of it.
    by = sortBy === 'protein' ? `${sig(val(v, 'protein'))}&nbsp;g protein` : sortBy === 'fibre' ? `${sig(val(v, 'fibre'))}&nbsp;g fibre` : '',
    facts = [...much, calories(val(v, 'kcal'), '&nbsp;'), f && F.q.trim() ? by : ''].filter(Boolean).map((t) => `<span><span class="sr">, </span>${t}</span>`);
  // Found by its id: a food on the thali may be a copy of the one in the list, as a recent food is.
  const open = fav ? `data-act="ftake" data-k="${k}"` : `data-act="fpick" data-k="${results.findIndex((r) => r.id === f!.id)}"`;
  return `<div class="rq${l ? ' has' : ''}" data-cell="${k}">${rowPic(fav ? undefined : foodUrl(f!, recipeOf(f!)))}<button class="ri" ${open}><b>${f ? dietMark(f) : ''}${name}${f?.brand ? ` <small>${esc(f.brand)}</small>` : ''}${f ? rowTag(f) : ''}</b><small class="num dots">${facts.join('')}</small></button>${l ? `<button class="stp" data-act="fless" data-k="${k}" aria-label="Less ${name}">${minusSvg}</button>` : ''}<button class="stp" data-act="ftake" data-k="${k}" data-f="${k}" aria-label="${l ? `${name}, ${esc(amountOn(l)) || 'taken'}. Add one more` : `Add ${fav ? '' : `${much[0]} of `}${name}`}">${plusSvg}</button></div>`;
}
/** Brings everything that shows this food up to date where it stands: its tile or row, the thali and the button. */
function sync(x: Thing, from?: DOMRect) {
  const k = keyOf(x);
  document.querySelectorAll(`#fres [data-cell="${CSS.escape(k)}"]`).forEach((el) => {
    if (el.classList.contains('fcell')) syncTile(el, x, laidAs(F.taken, x));
    else keepFocus(() => (el.outerHTML = row(x)));
  });
  syncThali(F.taken, from ? k : '', from);
  syncPut(F.taken, forWhere());
  // What the thali does not draw (past nine, or large text) and has no tile or row either is listed under the foods: they are drawn again.
  if (!F.q.trim() && (isBigText() ? F.taken : F.taken.slice(0, -MOST_LAID)).some((l) => !shown.some((s) => keyOf(s) === l.k))) keepFocus(updateResults);
  // The thali was scrolled away, or is not drawn at large text: the button says that something came to it.
  const plate = $('#fthali .thp')?.getBoundingClientRect(),
    b = $('.sheet-b')?.getBoundingClientRect();
  if (from && (!plate?.height || !b || plate.bottom < b.top + 40)) gulpAt($('#fput .btn'));
}

/** Keeps the keyboard's Search key from leaving results hidden behind the keyboard: it closes the keyboard instead.
 * An Enter that only confirms a word being composed (some Indian language keyboards) leaves it open. */
export const closesKeyboardOn = (key: string, id: string, composing = false) => !composing && key === 'Enter' && ['fq', 'rq', 'exq'].includes(id);

export const loadingNote = (failed: boolean) => (failed ? 'The food list didn’t load. Check your connection. Foods you saved still work.' : 'Loading foods…');
/** What was typed, short enough for a button: it ends after a whole word, and “…” says that there was more. */
const inShort = (q: string) => (q.length > 30 ? `${cut(q, 30).replace(/\s+\S*$/, '')}…` : q);
export const noMatchHtml = (q: string, ready: boolean) =>
  `${ready ? emptyState('search', 'No match. Try fewer words.') : '<p class="empty"></p>'}<div class="chips wrapc nomatch" role="group" aria-label="Add it yourself"><button class="ghost" data-act="fmode" data-k="quick">Add “${esc(inShort(q))}”, calories only</button><button class="ghost" data-act="fmode" data-k="custom">Add “${esc(inShort(q))}” from a food label</button></div>`;

// ---------- the foods to take ----------
/** Nine tiles: three rows of three, which a phone shows with the thali over them. The favourites take six of them at most. */
const TILES = 9,
  FAVS = 6;
let allFoods = false;
/** The favourites in the order they had when the sheet opened, so tiles stay put. */
let favOrder: string[] | null = null;
/**
 * What stands there before anything is typed: the favourites, then the person's own foods, those they have at this meal first. What is
 * free after that is filled with everyday foods, so nobody starts at an empty page. `more`: there are more of their own.
 */
function shelf(): { all: Thing[]; stars: number; more: boolean } {
  const kept = favList();
  favOrder ??= kept.map((f) => f.id);
  const at = (id: string) => (favOrder!.includes(id) ? favOrder!.indexOf(id) : -1),
    stars = kept.sort((a, b) => at(a.id) - at(b.id)).slice(0, allFoods ? undefined : FAVS),
    q = quick.get(S.recent, S.myFoods, S.used, slotCounts(S.days, F.slot, F.date)),
    // A food that is a favourite stands above, not here once more.
    above = new Set(favs().filter((f) => f.es.length === 1).map((f) => String(f.es[0].fid))),
    mine = [...q.most, ...q.meals, ...q.rest].filter((f) => !above.has(String(f.id))),
    own: Thing[] = [...stars, ...mine],
    more = !allFoods && (favs().length > stars.length || own.length > TILES);
  if (more || allFoods) return { all: allFoods ? own : own.slice(0, TILES - 1), stars: stars.length, more };
  const there = new Set(own.map((x) => shortName(fullName(x)).toLowerCase())),
    rest = everyday(F.slot, dietOf(S.profile ?? {}), S.prefs.out).filter((f) => !above.has(String(f.id)) && !there.has(shortName(shownName(f)).toLowerCase()));
  return { all: [...own, ...rest].slice(0, TILES), stars: stars.length, more };
}
function shelfHtml(): string {
  const { all: own, stars, more } = shelf();
  // A food that was found by search has no place among them. With large text there is no thali, and past nine it is not drawn there
  // either: then it is listed too, or it would be logged without ever being on the screen.
  const unseen = isBigText() || F.taken.length > MOST_LAID ? F.taken.filter((l) => !own.some((x) => keyOf(x) === l.k)).map((l) => l.fav ?? l.f) : [];
  // At large text the foods are long rows, so what was taken stands first; tiles keep their places, and it follows them.
  const all: Thing[] = isBigText() ? [...unseen, ...own] : [...own, ...unseen];
  shown = all;
  all.forEach((x) => onPage.set(keyOf(x), x));
  results = all.filter((x): x is Food => !('es' in x));
  const note = !dbReady() && dbError ? `<p class="note">${loadingNote(true)}</p>` : '';
  if (isBigText()) {
    const rows = all.map(row).join('');
    return `${note}${rows ? `<div class="res${lined(rows, all.length)}">${rows}</div>` : ''}${more ? '<button class="ghost wide" data-act="fall">Show more</button>' : ''}`;
  }
  const names = tileNames(all),
    // Until the food database is read, empty plates keep the room of the foods that are on their way.
    wait = !dbReady() && !dbError ? '<div class="fcell" aria-hidden="true"></div>'.repeat(Math.max(0, TILES - all.length)) : '';
  return `${note}<div class="fgrid">${all.map((x, i) => tile(x, names[i], laidAs(F.taken, x), i < stars)).join('')}${more ? '<div class="fcell nopic"><button class="fmain" data-act="fall"><b>More</b><span class="sr"> of your foods</span></button></div>' : ''}${wait}</div>`;
}
/** The typed words, to be read by the AI. First under the field, wherever AI logging is on or an account can turn it on. What is sent stands under it until the AI has read a meal. */
const askLine = () =>
  aiOffered() && F.q.trim().length > 2
    ? `<button class="faskb" data-act="fask"><span><b>Estimate with AI</b><small>“${esc(F.q.trim())}”</small></span><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i></button>${S.recent.some((f) => String(f.id).startsWith('ai-')) ? '' : `<p class="note faskn">${WORDS_ONLY}</p>`}`
    : '';
function resultsHtml() {
  if (!F.q.trim()) return shelfHtml();
  results = shown = sortFoods(findFoods(F.q, S.myFoods, S.recent.map((r) => r.id), 40, S.used), sortBy);
  const note = !dbReady() ? `<p class="note">${loadingNote(dbError)}</p>` : '';
  if (!results.length) return `${askLine()}${note}${noMatchHtml(F.q, dbReady())}`;
  const sort = `<div class="chips wrapc fsort" role="group" aria-label="Sort">${SORTS.map((o) => `<button class="chip" data-act="fsort" data-k="${o.k}" aria-pressed="${o.k === sortBy}">${o.label.replace(' ', ' <br>')}</button>`).join('')}</div>${sortBy === 'best' ? '' : '<p class="note" style="margin:6px 0 0">Sorted per 100 g</p>'}`;
  const rows = results.map(row).join('');
  return `${askLine()}${note}${sort}<div class="res${lined(rows, results.length)}">${rows}</div>`;
}
/** Sets the search words and redraws the results. */
export function setQuery(q: string) {
  F.q = q;
  updateResults();
}
function updateResults() {
  const el = $('#fres');
  if (el) el.innerHTML = resultsHtml();
  // While something is typed the foods found have the page: the thali and the other ways to add step aside, and where nothing is found, two
  // of them are offered again. The clear button of the field stands where the barcode did.
  for (const x of [$('#fabove'), $('#fmore'), $('#fscan')]) if (x) x.hidden = !!F.q.trim();
}

const KEY_MICROS: (NKey | 'omega3')[] = ['fibre', 'sugar', 'satfat', 'sodium', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'vitC', 'vitD', 'vitA', 'vitB12', 'folate', 'omega3'];
/** What an amount of food comes to: the calories large, then the rest in one line of words. */
export const foodTotal = (v: NVec, over = '') =>
  `${over ? `<small>${over}</small>` : ''}<p class="hnum num"><span class="big">${fmt(val(v, 'kcal'))}</span><small> kcal</small></p><p class="akmacl num">${factLine(macroFacts(v))}</p>`;
/** The food, large, with what its amount comes to beside it. Without a picture the numbers stand by themselves. */
const heroOf = (x: Thing, v: NVec) => {
  const pic = faceImg(x, 'fhp', 'es' in x ? undefined : recipeOf(x)).replace(/ src="([^"]*)"/, (_, url: string) => ` src="${esc(largeOf(url.replace(/&amp;/g, '&')))}"`);
  return `<div class="fhero">${pic}<div id="fprev">${foodTotal(v)}</div></div>`;
};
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

const extraNotes = (f: Food) => `${f.src === 'r' ? '<p class="note">Estimate for a typical home recipe.</p>' : ''}
  ${f.src === 'o' ? '<p class="note">From Open Food Facts, added by users. Check it against the pack.</p>' : ''}
  ${f.src === 'n' ? '<p class="note">Measured, from the official Indian food tables. What was not measured is left blank.</p>' : ''}
  ${f.est ? `<p class="note">${esc(estNote(f.est))}</p>` : ''}
  ${f.x?.length ? `<p class="note">Some ingredients have no data for ${f.x.map((k) => META[k].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())).join(', ')}, so there may be more than shown.</p>` : ''}
  ${f.src === 'i' ? '<p class="note">Estimate for a standard recipe (Indian Nutrient Databank). Your oil and ghee may differ. No vitamin B12 data.</p>' : ''}`;
function detailBody() {
  const f = F.sel!;
  // A recipe or saved meal is counted in servings, so it has no "100 g" chip.
  const recipe = !!recipeOf(f);
  const chips = [...(recipe ? [] : [['100 g', 100] as [string, number]]), ...f.portions.filter(([l]) => recipe || l !== '100 g')]
    .map(([l, g]) => `<button class="chip" data-act="fpor" data-k="${g}" aria-pressed="${Math.abs(F.grams - g) < 0.01}">${chipText(l, g)}</button>`)
    .join('');
  return `${heroOf(f, forGrams(f, F.grams))}
  <div class="famt"><label for="fg">Amount (g)</label><small id="fpieces" class="num" aria-live="polite">${piecesText(f, F.grams)}</small></div>
  <div class="estep"><button type="button" data-act="fstep" data-k="-1" aria-label="Less"${stepAmount(f, F.grams, -1) === F.grams ? ' aria-disabled="true"' : ''}>${minusSvg}</button><input id="fg" type="number" inputmode="decimal" min="1" step="any" value="${Math.round(F.grams * 10) / 10}"><button type="button" data-act="fstep" data-k="1" aria-label="More">${plusSvg}</button></div>
  <div class="chips wrapc" role="group" style="margin-top:10px" aria-label="Portions">${chips}</div>
  ${F.on ? '<button class="ghost wide" data-act="foff" style="margin-top:14px">Remove</button>' : `${slotTabs(' in')}<button class="ghost wide" data-act="faddmore" style="margin-top:10px">Add and pick another</button>`}
  ${recipe ? '<div class="row" style="justify-content:center;margin-top:4px"><button class="link" data-act="redit">Edit recipe</button></div>' : ''}
  <div id="fgoes">${goesIn(f, F.grams)}</div>
  <h3 class="eh">Micronutrients</h3><div id="fmic">${nutriKv(forGrams(f, F.grams))}</div>
  ${extraNotes(f)}
  ${S.myFoods.some((m) => m.id === f.id) ? `<div class="row del"><button class="ghost danger" data-act="fforget">${isArmed('fforget') ? 'Tap again to delete' : `Delete from your ${recipe ? 'meals' : 'foods'}`}</button></div>` : ''}`;
}
/** A favourite on the thali: how many times it is had, and what is in it. */
function favBody() {
  const l = F.fav!,
    { es } = l.fav;
  return `${heroOf(l.fav, vecOf(l))}
  <div class="estep"><button type="button" data-act="fstep" data-k="-1" aria-label="Less"${l.n < 2 ? ' aria-disabled="true"' : ''}>${minusSvg}</button><output class="num">${l.n}</output><button type="button" data-act="fstep" data-k="1" aria-label="More">${plusSvg}</button></div>
  <button class="ghost wide" data-act="foff" style="margin-top:14px">Remove</button>
  ${es.length > 1 ? `<h3 class="eh">What goes in</h3><ul class="goes">${es.map((e) => `<li><span>${esc(entryName(e as Entry))}</span><span class="num">${e.g ? grams(e.g * l.n) : ''}</span></li>`).join('')}</ul>` : ''}
  <h3 class="eh">Micronutrients</h3><div id="fmic">${nutriKv(vecOf(l))}</div>`;
}
/** The main button of the amount screen: into the log with everything that lies on the thali, or back to it. */
function detailFoot() {
  const n = F.taken.length;
  return `<div class="fput">${F.on ? '<button class="btn wide" data-act="fdone">Done</button>' : `<button class="btn wide" data-act="fadd">Add ${n ? `${n + 1} foods ` : ''}to ${where()}</button>`}</div>`;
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
  <button class="btn wide full">Save food</button></form>`;
}
export function quickBody() {
  return `<form data-form="quick" class="form two" data-keep novalidate><label class="full">Name (optional)<input name="name" maxlength="60" value="${esc(cut(F.q.trim(), 60))}" placeholder="e.g. Samosa"></label>
  <p class="note full" style="margin:-6px 0 0">Name a food to estimate its vitamins</p>
  ${field('kcal', 'Calories (kcal)', 'required')}${field('protein', 'Protein (g)')}${field('carbs', 'Carbs (g)')}${field('fat', 'Fat (g)')}
  <div class="full">${slotTabs(' in')}</div><button class="btn wide full">Add</button></form>`;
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
export const barcodeWay = () => (canScan() ? 'Scan barcode' : 'Type barcode');
/** Brackets with the lines of a barcode between them: in the field. */
export const codeSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><path d="M8 9v6M11 9v6M14 9v6M17 9v6"/></svg>';
/** The other ways to add a food, each by its name, in the same three columns as the foods over them. */
const ways = () =>
  [
    ['data-act="fmode" data-k="scan"', barcodeWay()],
    ['data-act="fmode" data-k="custom"', 'Food label'],
    ['data-act="fmode" data-k="quick"', 'Calories only'],
    ['data-act="recipe"', 'Home recipe'],
    ['data-act="foodlog"', 'Your food log'],
    [`data-act="fwhen" aria-expanded="${daysShown()}"`, 'Another day'],
  ]
    .map(([a, name]) => `<button class="fway" ${a}>${name}</button>`)
    .join('');
export function scanBody() {
  return `<div id="scanbox" role="status">${camHtml()}</div>
  <form data-form="barcode" data-keep class="row" style="align-items:flex-end;margin-top:8px" novalidate><label style="flex:1">${canScan() ? 'Barcode number' : 'Number under the barcode'}<input id="bcode" name="code" inputmode="numeric" pattern="[0-9 ]*" minlength="6" maxlength="20" required></label><button class="btn">Look up</button></form>
  <div id="fmsg" role="status">${msgHtml()}</div>
  <p class="note" style="margin-top:12px">Product data: Open Food Facts.</p>
  <div class="row" style="justify-content:center"><button class="link" data-act="fmode" data-k="custom">Food label</button></div>`;
}
/** Says which day the food is going to, whenever that is not today. */
const forDay = () => (F.date ? forDayLabel(F.date, today()) : '') || undefined;
partOf.food = () => F.mode;
/** Where the numbers of a food come from, under its name. */
const SRC_LINE: Partial<Record<Food['src'], string>> = { u: 'Your own food', o: 'From its barcode' };
/** The line under a food's name: its brand, where its numbers come from and, when that is not today, the day it goes to. */
function foodLine(f: Food) {
  const parts = [f.brand ? esc(f.brand) : '', recipeOf(f) ? 'Your own meal' : (SRC_LINE[f.src] ?? SRC_LABEL[f.src]), esc(forDay() ?? '')].filter(Boolean);
  // One sentence: only its first word, and a name, has a capital.
  return dietMark(f) + parts.map((x, i) => (i && !/^(?:US|Indian)\b/.test(x) ? x[0].toLowerCase() + x.slice(1) : x)).join(', ');
}
/**
 * One field for both ways to say what was eaten: the foods with these words come up under it, and the AI reads all of it. On a phone too narrow
 * for the longer example, or at large text, it says less.
 */
function fieldHtml() {
  const ai = aiOffered(),
    small = isBigText() || (typeof innerWidth === 'number' && innerWidth < 380),
    hint = !ai ? (small ? 'Search foods' : 'Search 13,000+ foods') : small ? '2 roti and dal' : '2 roti, dal and a chai';
  return `<div class="fsay"><div class="ffield"><label for="fq">What did you eat?</label><input id="fq" type="search" enterkeyhint="search" autocomplete="off" maxlength="500" placeholder="${hint}" value="${esc(F.q)}"><button id="fscan" data-act="fmode" data-k="scan" aria-label="${barcodeWay()}"${F.q.trim() ? ' hidden' : ''}>${codeSvg}</button></div>${ai ? `<button class="fsnap" data-act="logsnap">${camSvg}<b>Photo</b><span class="sr"> of your meal</span></button>` : ''}</div>`;
}
/** The question before the sheet closes with food on the thali. It stands where the main button was. */
const leaving = () => {
  const ask = askHtml('Leave without adding?', `What is on ${F.taken.length ? 'your thali' : 'this screen'} isn’t in your log yet.`, 'Keep adding', 'Leave');
  return ask && `<div class="fput">${ask}</div>`;
};
export function foodSheet(): ReturnType<Parameters<typeof sheetView>[1]> {
  const back = { act: 'fback', to: 'your foods' },
    asks = leaving();
  switch (F.mode) {
    case 'detail':
      return F.fav
        ? { page: true, back, title: esc(F.fav.fav.name), sub: 'One of your favourites', body: favBody(), foot: asks || detailFoot() }
        : { page: true, back, title: esc(shownName(F.sel!)), sub: foodLine(F.sel!), body: detailBody(), foot: asks || detailFoot() };
    case 'custom':
      return { page: true, back, title: 'Food label', sub: forDay(), body: customBody(), foot: asks };
    case 'quick':
      return { page: true, back, title: 'Calories only', sub: forDay(), body: quickBody(), foot: asks };
    case 'scan':
      return { page: true, back, title: canScan() ? 'Scan a barcode' : 'Type a barcode', sub: forDay(), body: scanBody(), foot: asks };
    default: {
      const title = `Log ${SLOT_NAME[F.slot].toLowerCase()}`,
        big = isBigText(),
        // Where the four meals do not fit beside the X, or need two rows, the header has its words and they stand on top of the page.
        below = big || isTight();
      return {
        page: true,
        title,
        head: below ? undefined : slotTabs(),
        body: `<div id="fabove"${F.q.trim() ? ' hidden' : ''}>${below ? slotTabs(' in') : ''}${dayPart()}${big ? '' : thaliHtml(F.taken)}</div>${fieldHtml()}<div id="fres">${resultsHtml()}</div><div id="fmore"${F.q.trim() ? ' hidden' : ''}><div class="fways" role="group" aria-label="Other ways to add food">${ways()}</div>${F.plus ? extras() : ''}</div>`,
        foot: asks || putHtml(F.taken, forWhere()),
      };
    }
  }
}
sheetView('food', foodSheet);

// ---------- live search and amount preview ----------
let qTimer: number | undefined;
/** The amount on the screen is another one: everything that says it follows, and the thali when the food lies on it. */
function amountIs(g: number) {
  const f = F.sel!,
    v = forGrams(f, g);
  $('#fprev')!.innerHTML = foodTotal(v);
  $('#fmic')!.innerHTML = nutriKv(v);
  $('#fgoes')!.innerHTML = goesIn(f, g);
  $('#fpieces')!.innerHTML = piecesText(f, g);
  document.querySelectorAll('[data-act=fpor]').forEach((c) => c.setAttribute('aria-pressed', String(Math.abs(+(c as HTMLElement).dataset.k! - g) < 0.01)));
  if (F.on && !gramsIssue(g)) lay(F.taken, f, g);
}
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
        if (F.q.trim()) boxToTop(t.closest('.fsay') ?? t);
        else toTop();
      }, 120);
    } else if (t.id === 'fg' && F.sel) {
      // An emptied box means no amount: Add then asks for one, and never logs the amount that was there before.
      F.grams = typedGrams(t.value);
      if (F.grams > 0) amountIs(F.grams);
    }
  });
}

/** Opens the amount of a food. One that lies on the thali has the amount it lies there with. */
export function pick(f: Food) {
  amountOf(f);
  setMode('detail');
}
function amountOf(f: Food, g?: number) {
  disarm('fforget');
  const l = laidAs(F.taken, f);
  if (l?.f) l.f = f; // the food on the screen is what goes into the log: its recipe may have been changed since it was taken
  Object.assign(F, { sel: f, fav: null, on: !!l, grams: g ?? (l?.f ? l.g : lastGrams(S.used, f)) });
}
/** The food on the amount screen, if any. */
export const selectedFood = () => F.sel;
/**
 * Opens a food to log to the meal the sheet was opened for, with `g` grams of it, or as much as was had last time. It may be a new or changed recipe,
 * which belongs in the lists.
 */
export function showFood(f: Food, g?: number) {
  quick.reset();
  amountOf(f, g);
  F.mode = 'detail';
  F.msg = '';
  show();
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
/** Back to the food search, keeping the meal, the date and what lies on the thali. */
export function backToSearch() {
  F.mode = 'search';
  show();
  toTop();
  if (wantsSearchFocus('back', F.q)) focusSoon('#fq');
}

const askAiFor = (from: 'describe' | 'photo', text = '') => (aiReady() ? void openAi(from, F.slot, F.date, text) : openPro({ slot: F.slot, date: F.date, text }));
act({
  /** The typed words go to the AI. */
  fask: () => askAiFor('describe', (F.asked = F.q.trim())),
  logsnap: () => askAiFor('photo'),
  fwhen() {
    F.when = !F.when;
    renderSheet();
    if (daysShown()) toTop(); // on another day they stand on top whichever way the switch is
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
  /** Every favourite and every food of the person's own, where nine stood. */
  fall() {
    const had = shown.length;
    allFoods = true;
    updateResults();
    document.querySelectorAll<HTMLElement>('#fres [data-cell] [data-act="ftake"]:first-of-type')[had]?.focus({ preventScroll: true });
  },
  /** A food or a favourite is taken: it goes onto the thali, and one more tap is one piece more. */
  ftake(k, el) {
    const x = thingOf(k);
    if (!x) return;
    const pic = el.closest?.('[data-cell]')?.querySelector('img') ?? el;
    take(F.taken, x, 'es' in x ? 0 : lastGrams(S.used, x));
    haptic('tap');
    sync(x, pic.getBoundingClientRect?.());
    searched = !!F.q.trim();
    markWords();
  },
  fless(k) {
    const x = thingOf(k);
    if (!x) return;
    less(F.taken, k);
    haptic('tap');
    sync(x);
    const at = document.activeElement;
    if (!at || at === document.body) $<HTMLElement>(`#fres [data-act="ftake"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  },
  /** How much of it: from its number, or from the food on the thali. */
  famount(k) {
    const l = F.taken.find((x) => x.k === k);
    if (!l) return;
    if (l.f) return pick(l.f);
    Object.assign(F, { sel: null, fav: l, on: true });
    setMode('detail');
  },
  fput: () => putAll(),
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
    syncPut(F.taken, forWhere()); // on another day than today the button names the meal
    const h = F.mode === 'search' && $('#sheet-t');
    if (h) h.textContent = `Log ${SLOT_NAME[F.slot].toLowerCase()}`;
  },
  fmode(k) {
    setMode(k as Mode);
  },
  /** One step back, to the foods: with the arrow, and with Android's back. */
  fback: () => toFoods(),
  fdone() {
    const wrong = F.sel && gramsIssue(F.grams);
    if (wrong) return refuse(wrong, '#fg');
    toFoods();
  },
  foff() {
    const k = F.sel ? keyOf(F.sel) : (F.fav?.k ?? '');
    off(F.taken, k);
    haptic('tap');
    toFoods();
  },
  fpick(k, el) {
    // By the row itself first: the foot of the sheet can be drawn again with the rows left as they stand, and then their places are not those of `results`.
    const key = el?.closest?.<HTMLElement>('[data-cell]')?.dataset.cell,
      x = key ? thingOf(key) : undefined,
      f = x && !('es' in x) ? x : results[+k];
    if (f) pick(f);
  },
  fforget() {
    const f = F.sel;
    if (!f || !arm('fforget', drawSheet('food', '[data-act="fforget"]'))) return;
    forgetFood(f.id);
    off(F.taken, keyOf(f));
    quick.reset();
    save();
    toast(`Deleted ${f.name}. Meals you already logged keep it.`);
    setMode('search');
  },
  fstep(k) {
    if (F.fav) F.fav.n = Math.max(1, F.fav.n + +k);
    else if (F.sel) {
      // Re-worked from the amount now in the box, so a typed amount steps by its own size.
      const to = stepAmount(F.sel, F.grams, +k);
      if (to === F.grams) return; // one piece is the least
      setAmount(to);
    } else return;
    haptic('tap');
    renderSheet();
  },
  fpor(k) {
    setAmount(+k);
    haptic('tap');
    renderSheet();
  },
  fadd() {
    const wrong = gramsIssue(F.sel && F.grams);
    if (!F.sel || wrong) return refuse(wrong, '#fg');
    lay(F.taken, F.sel, F.grams);
    putAll();
  },
  /** Lays the food on the thali and goes back to the search, for meals made of several foods. */
  faddmore() {
    const wrong = gramsIssue(F.sel && F.grams);
    if (!F.sel || wrong) return refuse(wrong, '#fg');
    const x = F.sel,
      from = $('.fhp')?.getBoundingClientRect();
    haptic('tap');
    const typed = wantsSearchFocus('more', F.q);
    F.q = '';
    setMode('search');
    lay(F.taken, x, F.grams);
    sync(x, from);
    if (typed) focusSoon('#fq');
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
function toFoods() {
  setMode('search');
  if (F.q.trim()) boxToTop($('.fsay')); // back to the results, where they were left
}
/** Another amount of the food on the screen. It counts at once where the food lies on the thali. */
function setAmount(g: number) {
  F.grams = g;
  if (F.on && F.sel) lay(F.taken, F.sel, g);
}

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
    done();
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
