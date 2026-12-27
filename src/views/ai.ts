import { keepPhoto } from '../photos';
import { S, act, closeSheet, drawSheet, forms, newDay, openSheet, partOf, render, renderSheet, save, sheet, sheetClosers, sheetDay, sheetView, toast } from '../app';
import { aura } from '../glass';
import { AiError, NO_ANSWER, aiRow, askAi, carryOver, countOf, fitSaid, kindRow, labelFor, labelToDataUrl, lastSaid, mealItem, photoToDataUrl, piecesSaid, portionSaid, setPieces, siteOf, rowFood, rowVec, setRowGrams, setRowValue, wakeAi, wantsLabel, webRow, type AiRow, type Found } from '../ai';
import { nameDish, titleFrom } from '../dish';
import { joinNames } from '../names';
import { dbReady, loadDB, stepAmount } from '../foods';
import { NIGHT_ENDS, dayKcal, dayLog, dayTotals, logFood, logTime, night, pickNight } from '../logic';
import { I, add, macroIssue, scale, val, zero, type NKey, type NVec, wholeKcal } from '../nutrients';
import { DISH_NAME, SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, addDays, clamp, esc, fmt, num, today, uid } from '../util';
import { logged, pill, refuse } from '../feedback';
import { MOST_GRAMS, factLine, forDayLabel, gramsIssue, kcalIssue, macroFacts, nutrientFacts, pickedDay, typedGrams, whereLabel } from '../foodlog';
import { SHORT_CODE, codeBox, setTester, testerOn } from '../tester';
import { haptic } from '../native';
import { flashLater, scrollBehavior } from '../motion';
import { TESTER_REFUSED, cleanCode, saysGrams, withoutLabelHint } from '../../supabase/functions/ai-food/sanitize';
import { barcodeWay, nightChip, openLog, openScan, searchFoods } from './food';
import { whenHtml } from './when';
import { afterOthers, clockOf, stampOf } from '../entryedit';

// AI food logging: describe a meal or snap a photo, check what the AI found, then save.

type Mode = 'describe' | 'photo' | 'thinking' | 'review' | 'error';
const A = {
  mode: 'describe' as Mode,
  from: 'describe' as 'describe' | 'photo',
  slot: 'l' as Slot,
  date: '',
  /** The clock time that was typed for it, or '' for now (or, on another day, the usual time of the meal). */
  time: '',
  /** What the AI named and gave no amount for. */
  lost: [] as string[],
  text: '',
  image: '',
  rows: [] as AiRow[],
  /** What the whole meal is called, from the AI or typed (`named`): the title its foods are logged under (src/dish.ts). */
  title: '',
  named: false,
  /** A photo is being opened, which takes a second or two on a cheap phone: Estimate waits for it. */
  opening: false,
  /** "Not right?" words for the next try, sent with the photo or description. */
  fix: '',
  /** The corrections the items on screen already have in them. They go along with the next one, or it would undo them. */
  fixes: [] as string[],
  /** Of several foods, the one that is open to be changed, or -1: one at a time. A food by itself is always open. */
  row: -1,
  /** How long each step took, in ms, shown to testers: the photo, the AI, and matching to our foods. */
  ms: { photo: 0, ai: 0, match: 0 },
  note: '',
  /** The AI logs left, and the day in India they are for. */
  left: undefined as number | undefined,
  leftOn: '',
  sample: false,
  msg: '',
  code: '' as AiError['code'] | '',
  /** The row whose label photo is being read, or -1. */
  reading: -1,
  /** The rows whose product is still being looked up online, and those that were not found. */
  web: new Set<number>(),
  missed: new Set<number>(),
};
let run = 0;
/** Whether what was started as `mine` still has its screen to go to: the sheet was not closed, or asked again. */
const here = (mine: number) => mine === run && sheet === 'ai';
newDay.push((was, left) => (A.date = sheetDay(A.date, was, left)));

const cam = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const EXAMPLES = ['2 rotis, dal tadka and cucumber raita', '3 idli with sambar and coconut chutney', '1 plate chicken biryani and a glass of chaas', 'Poha with peanuts and a cup of chai'];

export function openAi(from: 'describe' | 'photo', slot: Slot, date = today()) {
  Object.assign(A, { mode: from, from, slot, date, time: '', lost: [], text: '', image: '', opening: false, rows: [], title: '', named: false, fix: '', fixes: [], row: -1, note: '', msg: '', code: '', sample: false, reading: -1, web: new Set(), missed: new Set() });
  openSheet('ai');
  wakeAi();
  if (from === 'describe') setTimeout(() => $<HTMLTextAreaElement>('#ait')?.focus(), 120);
  if (!dbReady()) loadDB().catch(() => {});
}

const slotChips = () =>
  `<div class="chips wrapc" role="group" aria-label="Meal">${SLOTS.map((s) => `<button class="chip" data-act="aislot" data-k="${s}" aria-pressed="${s === A.slot}">${SLOT_NAME[s]}</button>`).join('')}</div>`;
/** "For yesterday" and the like when the meal is going to a day other than today, with what follows it. */
const withDay = (text: string) => {
  const day = A.date ? forDayLabel(A.date, today()) : '';
  return [day && esc(day), text].filter(Boolean).join('. ');
};
/** The date in India, where the server gives new AI logs at midnight. */
const indiaDay = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const setLeft = (n: number | undefined) => void (n != null && Object.assign(A, { left: n, leftOn: indiaDay() }));
/** The AI logs left today, only once few are left: a count of 27 is a meter, not news. */
const LOW_LEFT = 5;
const leftLine = () => withDay(A.left != null && A.leftOn === indiaDay() && A.left <= LOW_LEFT ? `${A.left} AI log${A.left === 1 ? '' : 's'} left today` : '') || undefined;

function describeBody() {
  return `${slotChips()}
  <label class="sr" for="ait">What did you eat?</label>
  <textarea id="ait" class="aitext" maxlength="500" rows="4" placeholder="Type or say what you ate">${esc(A.text)}</textarea>
  <div class="chips aiex" role="group" aria-label="Examples">${EXAMPLES.map((e, i) => `<button class="chip" data-act="aiex" data-k="${i}">${esc(e)}</button>`).join('')}</div>
  <button class="btn wide aigo" data-act="aiask">Estimate calories</button>
  <p class="note ailblhint">Packaged food? <button class="link" data-act="aitophoto">Take a photo of the label</button> for the exact numbers.</p>
  <p class="note" style="margin-top:10px">Only your words go to the AI, never your name or weight.</p>`;
}

/**
 * A photo of the meal, from the camera or one already on the phone. They are two boxes because Android opens the camera
 * and nothing else for a box with `capture`.
 */
function photoBody() {
  const camera = '<input id="aif" type="file" accept="image/*" capture="environment" class="sr">',
    off = A.opening ? ' aria-disabled="true"' : '';
  const shot = A.opening
    ? `<div class="aishot" role="status">${pill('Opening your photo', 'sm')}</div>`
    : A.image
      ? `<div class="aishot has"><img src="${A.image}" alt="Your meal photo"><label class="ghost sm aire">Retake${camera}</label></div>`
      : `<label class="aishot"><span class="qi">${cam}</span><b>Take a photo</b><small>The whole plate from above, or the label on a pack</small>${camera}</label>`;
  return `${slotChips()}${shot}
  <div class="aipick"><label class="link"${off}>or choose ${A.image ? 'another' : 'one'} from your phone<input id="aifpick" type="file" accept="image/*" class="sr"${A.opening ? ' disabled' : ''}></label></div>
  <label style="margin-top:12px">Anything the photo can’t show? (optional)<input id="ait" maxlength="200" placeholder="e.g. cooked in ghee, chai with 2 sugars" value="${esc(A.text)}"></label>
  <button class="btn wide aigo" data-act="aiask" style="margin-top:12px">Estimate calories</button>
  <p class="note" style="margin-top:10px">Only the photo and your note are sent to the AI. You check everything before it’s saved. ${S.prefs.photos === false ? 'The photo is not kept.' : 'The photo is kept with the meal, on this phone only.'}</p>`;
}

function thinkingBody() {
  return `<div class="aithink" role="status" aria-live="polite">
  ${A.image ? `<div class="aithumb"><img src="${A.image}" alt=""><i></i></div>` : `<p class="aiquote">“${esc(A.fix.trim() || A.text)}”</p>`}
  ${pill('Reading your meal')}
  ${[72, 54, 64].map((w) => `<div class="skel"><i style="width:44px"></i><span><i style="width:${w}%"></i><i style="width:${w - 22}%"></i></span></div>`).join('')}</div>`;
}

const kept = () => A.rows.filter((r) => r.keep);
/** What a food will be saved with for its amount on screen: its own numbers, and estimates where it has none. */
const savedVec = (r: AiRow) => scale(rowFood(r, '').v, r.g / 100);
/** Everything in the items still kept, for the card at the top. What no food has a number for stays unknown. */
const totals = () => (kept().length ? kept().map((r) => wholeKcal(savedVec(r))).reduce(add) : zero());
/** What the meal is called when the AI gave it no name: from its foods. */
const madeTitle = () => titleFrom(kept().map((r) => ({ name: r.name.trim() || r.it.name, kcal: val(rowVec(r), 'kcal') })));

/**
 * The day once this meal is in, on the day it goes to: what was eaten before, how much of this meal still fits and how
 * much of it is over the target, as shares of a bar that ends at the target or, over it, at what was eaten. And what
 * that leaves.
 */
function dayAfter(kcal: number) {
  const d = A.date || today(),
    when = d === today() ? 'today' : 'that day',
    T = S.targets.kcal || 1,
    before = val(dayTotals(d), 'kcal'),
    left = T - dayKcal(d, kcal),
    all = left < 0 ? before + kcal : T,
    part = (cls: string, x: number) => (x / all >= 0.005 ? `<i class="${cls}" style="width:${((x / all) * 100).toFixed(1)}%"></i>` : ''),
    fits = clamp(all === T ? kcal : T - before, 0, kcal);
  return { over: left < 0, bar: part('b', before) + part('m', fits) + part('o', kcal - fits), text: left < 0 ? `Puts ${when} ${fmt(-left)} calories over target` : `Leaves ${fmt(left)} calories for ${when}` };
}
/** Whether the meal is one food: then its name, amount and every number stand open below its calories, as in Edit food. */
const single = () => A.rows.length === 1;

/**
 * The meal's total, like the total of a bill, on a plain card (the black calorie card is Today's alone; here it
 * was the heaviest block on a sheet that should read light): the calories, a bar of the day with this
 * meal in it (what was eaten before, then this meal) and what that leaves, then everything else a label has, in two
 * lines. The photo, when there is one, sits beside the number. One food has its numbers in the boxes right below.
 */
function sumHtml() {
  const t = totals(),
    n = kept().length,
    kcal = val(t, 'kcal'),
    more = factLine(nutrientFacts(t)),
    day = dayAfter(kcal);
  return `${single() ? '' : `<div class="akt"><h3>This meal</h3><small class="num">${n} food${n === 1 ? '' : 's'}</small></div>`}
  <div class="akmain"><p class="hnum num"><span class="big">${fmt(kcal)}</span><small> kcal</small></p>${A.image ? `<img class="akimg" src="${A.image}" alt="Your meal photo">` : ''}</div>
  <div class="akday" aria-hidden="true">${day.bar}</div>
  <small class="num akafter${day.over ? ' over' : ''}">${day.text}</small>
  ${single() ? '' : `<p class="akmacl num">${macrosHtml(t)}${more ? `<br>${more}` : ''}</p>`}`;
}

/** The day and the time the meal is logged at, as the boxes on the check screen say them. */
const dayOf = () => A.date || today();
const timeOf = () => A.time || clockOf(logTime(dayOf(), A.slot));
/** The main button: where the meal goes and how much it adds. */
const addHtml = () => `<span>Add to ${esc(whereLabel(A.slot, dayOf(), today()))}</span>${kept().length ? `<span class="num">${fmt(val(totals(), 'kcal'))}&nbsp;kcal</span>` : ''}`;

// The numbers a person can set for an item, as on a nutrition label.
const FIELDS: [NKey, string][] = [
  ['kcal', 'Calories'],
  ['protein', 'Protein (g)'],
  ['carbs', 'Carbs (g)'],
  ['fat', 'Fat (g)'],
  ['fibre', 'Fibre (g)'],
  ['sugar', 'Sugar (g)'],
  ['satfat', 'Saturated fat (g)'],
  ['sodium', 'Sodium (mg)'],
];
/** A number as it shows in a box: whole calories and milligrams, grams to one decimal, empty when unknown. */
const boxVal = (v: NVec, k: NKey) => {
  const x = v[I[k]];
  if (x == null) return '';
  return k === 'kcal' || k === 'sodium' ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
};
/** What an empty box says: the estimate the food will be saved with, or that there is none. */
const boxHint = (r: AiRow) => {
  const v = savedVec(r);
  return (k: NKey) => (v[I[k]] == null ? 'Not known' : `about ${boxVal(v, k)}`);
};
/** Whether the person said the grams themselves: "200 g tiramisu". Then the amount is no guess. */
const gramsSaid = (g: number) => saysGrams([A.text, ...A.fixes].join(' '), g);
/**
 * The line under a food's name: the AI's portion in words ("2 rotis") and the grams, "about" while they are still the
 * AI's guess, and a word in amber when the AI was not sure of the food at all. One number per food: the app has
 * already picked the database food or the AI's numbers (aiRow), so there is no source to choose. Exact numbers off a
 * label or a product's page do not make the amount exact: what was eaten can still be a guess. A food by itself says
 * this beside the word Amount, until the person sets the amount: then it is in the box, and there is nothing to add.
 */
const amountHtml = (r: AiRow) => {
  if (!r.keep) return 'Removed';
  const m = mealItem(r),
    asSaid = Math.round(r.g) === Math.round(m.grams),
    n = countOf(r.g, r.it.pieces),
    portion = n ? piecesSaid(n, r.it.pieces!) : asSaid ? portionSaid(m) : '',
    // Whole servings off a label weigh what the label says.
    about = (asSaid || n) && !(n && r.it.from === 'label') && m.confidence !== 'high' && !r.own && !gramsSaid(r.g) ? 'about ' : '',
    unsure = m.confidence === 'low' && r.it.from !== 'label' && r.it.from !== 'web' && !r.own ? '. <span class="akflag">Not sure this is right</span>' : '';
  // An exact amount stands in the box already.
  const grams = single() && !about ? '' : `${about}${fmt(Math.round(r.g * 10) / 10)}&nbsp;g`;
  return [esc(portion), grams].filter(Boolean).join(', ') + unsure;
};

/** Protein, carbs and fat, in one line. */
const macrosHtml = (v: NVec) => factLine(macroFacts(v));

const SAID_NAME = { kcal: 'calories', protein: 'protein', carbs: 'carbs', fat: 'fat' };
/**
 * Where a food's numbers come from, when there is something to say: exact, the person's own, still being looked up, or
 * only a guess because the product was not found. Nothing once the person has typed over an estimate.
 */
function sourceHtml(r: AiRow) {
  const i = A.rows.indexOf(r),
    said = r.it.said;
  if (A.web.has(i)) return 'Looking up its numbers online…';
  if (r.it.from === 'label') return 'From the pack’s label';
  // The product and the site are named so the person can judge them, and a link so they can look (it opens in the
  // browser, over the app).
  if (r.it.from === 'web') return `From ${esc(r.it.product || 'the product’s page')} on <a class="link" href="${esc(r.it.url ?? '')}" target="_blank" rel="noopener">${esc(siteOf(r.it.url))}</a>`;
  if (r.own) return '';
  if (said) return said.length === 4 ? 'With the numbers you gave' : `With the ${joinNames(said.map((k) => SAID_NAME[k]))} you gave, the rest is estimated`;
  return A.missed.has(i) ? 'Not found online, so these numbers are a guess' : '';
}

/** A pack of several: how many of them it was is one tap, because the AI cannot see it on a pack. */
function piecesHtml(r: AiRow, i: number) {
  const p = r.it.pieces;
  if (!p) return '';
  const n = countOf(r.g, p),
    // Up to six stand there one by one; of a larger pack the first five, and all of it.
    all = p.in <= 6 ? Array.from({ length: p.in }, (_, k) => k + 1) : [1, 2, 3, 4, 5, p.in];
  return `<small id="aip${i}">How many ${esc(piecesSaid(2, p).replace(/^2 (?:× )?/, ''))}? The pack has ${p.in}, ${r.it.from === 'label' ? '' : 'about '}${fmt(p.grams)}&nbsp;g each</small><div class="chips wrapc">${all.map((k) => `<button type="button" class="chip" data-act="aipiece" data-k="${i}|${k}" aria-pressed="${k === n}">${k === p.in ? `All ${k}` : k}</button>`).join('')}</div>`;
}

/** The products a name fits, "Numero Uno pizza" in its kinds: which one it was is one tap, and its numbers and pack follow. */
function kindsHtml(r: AiRow, i: number) {
  if (!r.it.kinds) return '';
  return `<div class="akwhich" role="group" aria-labelledby="aiw${i}"><small id="aiw${i}">Which one was it?</small><div class="chips wrapc">${r.it.kinds.map((k, j) => `<button type="button" class="chip" data-act="aikind" data-k="${i}|${j}" aria-pressed="${k.url === r.it.url}">${esc(k.kind || k.name || siteOf(k.url))}</button>`).join('')}</div></div>`;
}

/**
 * Whether to offer a photo of the label for a row: a packaged food the AI estimated or found online, where another size or
 * an old recipe can stand, or the only item when the AI's note points to the label.
 */
const showLabel = (r: AiRow) => r.keep && r.it.from !== 'label' && (wantsLabel(r.it) || r.it.from === 'web' || (single() && /\blabel\b/i.test(A.note)));

/** Take a photo of the label, or choose one, for one row. The label's numbers then replace the estimate. */
function labelHtml(r: AiRow, i: number) {
  if (!showLabel(r)) return '';
  if (A.reading === i) return `<div class="ailbl busy" role="status">${pill('Reading the label', 'sm')}</div>`;
  const off = A.reading >= 0 ? ' aria-disabled="true"' : '';
  return `<div class="ailbl"><label class="ghost"${off}>${cam}Photo of the label<input type="file" accept="image/*" capture="environment" class="sr" data-ailbl="${i}"${A.reading >= 0 ? ' disabled' : ''}></label><label class="link"${off}>or choose one<input type="file" accept="image/*" class="sr" data-ailbl="${i}"${A.reading >= 0 ? ' disabled' : ''}></label><small>For the exact numbers off the pack</small></div>`;
}

const chevSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** A name that may take more than one line, in a box that grows with it. */
const nameBox = (label: string, attrs: string, value: string) => `<label class="akname">${label}<textarea class="ainame" ${attrs} rows="1" autocomplete="off">${esc(value)}</textarea></label>`;

/** Everything that can be changed about one food, open at once, in the order of Edit food: its name, how much, and every number on a label. */
function boxesHtml(r: AiRow, i: number) {
  const v = rowVec(r),
    hint = boxHint(r),
    step = (act: string, label: string, sign: string) => `<button type="button" data-act="${act}" data-k="${i}" aria-label="${label}">${sign}</button>`,
    amount = `<div class="estep">${step('aiminus', 'Less', '−')}<input id="aig${i}" data-ai="g" data-i="${i}" type="text" inputmode="decimal" autocomplete="off" value="${Math.round(r.g * 10) / 10}">${step('aiplus', 'More', '+')}</div>`;
  return `${nameBox('Name', `data-ai="name" data-i="${i}" maxlength="80"`, r.name)}
  <div class="famt"><label for="aig${i}">Amount (g)</label>${single() ? `<small class="num" id="aic${i}">${amountHtml(r)}</small>` : ''}</div>
  ${single() ? amount : `<div class="akq">${amount}<button type="button" class="link akx" data-act="aidrop" data-k="${i}">Remove<span class="sr"> ${esc(r.name)}</span></button></div>`}
  ${r.it.pieces ? `<div class="akwhich akpcs" id="aiq${i}" role="group" aria-labelledby="aip${i}">${piecesHtml(r, i)}</div>` : ''}
  <h3 class="eh">Nutrition</h3>
  <p class="aksrc" id="ais${i}">${sourceHtml(r)}</p>
  ${kindsHtml(r, i)}
  <div class="evals">${FIELDS.map(([k, l]) => `<label>${l}<input data-ai="nk" data-i="${i}" data-nk="${k}" type="number" inputmode="decimal" step="any" min="0" value="${boxVal(v, k)}"${v[I[k]] == null ? ` placeholder="${hint(k)}"` : ''}></label>`).join('')}</div>
  <div class="akl" id="ail${i}">${labelHtml(r, i)}</div>`;
}

/**
 * One of several foods, as one line of the bill: its name, the amount, what it gives and its calories. Tapped, it opens
 * to the boxes of a food by itself. One is open at a time.
 */
function rowHtml(r: AiRow, i: number) {
  const v = rowVec(r),
    open = A.row === i,
    looking = r.keep && A.web.has(i) ? `. ${sourceHtml(r)}` : '';
  const head = `<button class="akhd" data-act="aiopen" data-k="${i}" aria-expanded="${open}"><span class="akn"><b id="akb${i}">${esc(r.name)}</b><small class="num" id="aic${i}">${amountHtml(r)}${looking}</small>${r.keep && !open ? `<small class="num akmeta" id="aim${i}">${macrosHtml(v)}</small>` : ''}</span><span class="akk num"><b id="aik${i}">${fmt(Math.round(val(v, 'kcal')))}</b><small>kcal</small><i class="akch">${chevSvg}</i></span></button>`;
  if (!open) return `<li class="akrow${r.keep ? '' : ' off'}" id="air${i}">${head}</li>`;
  if (!r.keep)
    return `<li class="akrow off open" id="air${i}">${head}<div class="akform akpanel"><button class="ghost" data-act="aidrop" data-k="${i}">Put back<span class="sr"> ${esc(r.name)}</span></button></div></li>`;
  return `<li class="akrow open" id="air${i}">${head}<div class="akform akpanel">${boxesHtml(r, i)}</div></li>`;
}

/** The foods of the meal: one stands open by itself, several are a list under the name of the whole. */
function foodsHtml() {
  if (single()) return `<div class="akform akone" id="air0">${boxesHtml(A.rows[0], 0)}</div>`;
  const name = kept().length > 1 ? nameBox('Name of the meal', `id="aititle" data-ai="title" maxlength="${DISH_NAME}" placeholder="${esc(madeTitle())}"`, A.title) : '';
  return `${name}<ul class="aklist" aria-label="Foods, tap one to change it">${A.rows.map(rowHtml).join('')}</ul>`;
}

/** What the AI wants checked. Where the button for a photo of the label is on screen, its hint about that photo is not needed. */
function noteHtml() {
  const note = single() && labelHtml(A.rows[0], 0) ? withoutLabelHint(A.note) : A.note;
  return `<p class="note aknote" id="ainote"${note ? '' : ' hidden'}>${esc(note)}</p>`;
}

function reviewBody() {
  if (!A.rows.length)
    return `<p class="warn">${esc(A.note || 'Couldn’t find any food in that.')}</p>${fixHtml()}<div class="row" style="margin-top:12px">${A.lost.length ? `<button class="btn" data-act="aiscan">${barcodeWay()}</button>` : '<button class="btn" data-act="airestart">Try again</button>'}<button class="ghost" data-act="aisearch">Search instead</button></div>`;
  const ms = A.ms;
  const timing = testerOn() ? `<p class="note aitime num">Tester timing: photo ready in ${(ms.photo / 1000).toFixed(1)}&nbsp;s, AI answered in ${(ms.ai / 1000).toFixed(1)}&nbsp;s, matched in ${(ms.match / 1000).toFixed(1)}&nbsp;s</p>` : '';
  // The total first, where it goes, then the foods. Adding stays at the bottom of the sheet, in reach, while the list scrolls.
  return `<section class="card akbill" id="aisum" aria-label="This meal">${sumHtml()}</section>
  ${A.sample ? '<p class="warn">This is a sample. Nothing here came from a real AI.</p>' : ''}
  ${noteHtml()}
  ${foodsHtml()}
  ${fixHtml()}
  <div class="aklinks"><button class="link" data-act="aisearch">Search foods instead</button></div>${timing}
  <h3 class="eh">Meal</h3>
  <div class="akslot">${whenHtml('aislot', A.slot, dayOf(), timeOf())}${nightChip(dayOf(), 'ainight')}</div>
  <div class="akfoot"><button class="btn wide akadd" id="aiadd" data-act="aisave" ${kept().length ? '' : 'disabled'}>${addHtml()}</button></div>`;
}

/** "Not accurate?": words for the AI to try again with, using one more AI log. */
const sendSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
/** "Not right?": one field, like a message, with its send button inside it. A form, so the keyboard's send key presses the button. */
const fixHtml = () =>
  `<form class="akfix" novalidate><label for="aifix">${A.lost.length && !A.rows.length ? 'How much was it?' : 'Not right? Tell the AI what to change'}</label><div class="akask"><input id="aifix" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="${A.lost.length && !A.rows.length ? 'e.g. 160 g, or 1 small tub' : 'e.g. It was 2 rotis, not 3'}" value="${esc(A.fix)}"><button class="akgo" data-act="aiagain" aria-label="Ask again">${sendSvg}</button></div></form>`;

/** After typing: bring one item's numbers and the totals up to date without redrawing the box being typed in. */
function patch(i: number, skip?: Element | null) {
  const r = A.rows[i];
  if (!r) return;
  const v = rowVec(r);
  // Only what changed is drawn: leaving a box for the Add button drew the button again under the finger, and the tap was lost.
  const set = (id: string, html: string) => {
    const el = document.getElementById(id);
    if (el && el.innerHTML !== html) el.innerHTML = html;
  };
  set('aisum', sumHtml());
  set('aiadd', addHtml());
  set(`aic${i}`, amountHtml(r));
  set(`aik${i}`, fmt(Math.round(val(v, 'kcal'))));
  document.querySelectorAll<HTMLElement>(`#aiq${i} .chip`).forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.k?.split('|')[1]) === countOf(r.g, r.it.pieces))));
  const hint = boxHint(r);
  document.querySelectorAll<HTMLInputElement>(`#air${i} [data-ai]`).forEach((el) => {
    if (el.dataset.ai === 'nk') el.placeholder = v[I[el.dataset.nk as NKey]] == null ? hint(el.dataset.nk as NKey) : '';
    if (el === skip) return;
    if (el.dataset.ai === 'g') el.value = String(Math.round(r.g * 10) / 10);
    else if (el.dataset.ai === 'nk') el.value = boxVal(v, el.dataset.nk as NKey);
  });
}

/** The tester code typed on the error screen, so it is still in the box when it was wrong by one letter. */
let codeTyped = '';

function errorBody() {
  const offline = A.code === 'network';
  // The code this phone has is not the server's any more: sent once more it would be refused once more. While the
  // server has none, or one that is too short, no code typed here would help, and "Try again" is right.
  if (A.code === 'signin' && testerOn() && A.msg !== TESTER_REFUSED.none && A.msg !== TESTER_REFUSED.short)
    return `<form data-form="aicode" class="form aierr" novalidate><p class="warn full" role="alert">${esc(A.msg)}</p>${codeBox(codeTyped)}<div class="row full"><button class="btn">Use this code</button><button type="button" class="ghost" data-act="aisearch">Search instead</button></div></form>`;
  return `<div class="aierr"><p class="warn" role="alert">${esc(A.msg)}</p>
  <div class="row" style="margin-top:12px">${A.code === 'limit' || A.code === 'pro' || A.code === 'off' ? '' : '<button class="btn" data-act="aiask">Try again</button>'}<button class="ghost" data-act="aisearch">${offline ? 'Search foods' : 'Search instead'}</button></div></div>`;
}

/** Puts an answer on the check screen without asking the AI: for tests and the screenshot script. */
export function showReview(rows: AiRow[], o: { note?: string; left?: number; slot?: Slot; date?: string; image?: string; row?: number; title?: string; lost?: string[] } = {}) {
  Object.assign(A, { mode: 'review', from: o.image ? 'photo' : 'describe', rows, note: '', left: undefined, leftOn: indiaDay(), title: '', named: false, fix: '', fixes: [], image: '', row: rows.length === 1 ? 0 : -1, sample: false, date: today(), time: '', lost: [], slot: 'l', web: new Set(), missed: new Set(), ...o });
}

/** The AI sheet as it stands: what to describe or snap, the wait, the check screen or what went wrong. */
export function aiSheet() {
  aura(A.mode === 'thinking' || A.reading >= 0);
  const sub = leftLine();
  switch (A.mode) {
    case 'photo':
      return { title: 'Log from a photo', sub, body: photoBody() };
    case 'thinking':
      return { title: A.from === 'photo' ? 'Log from a photo' : 'Describe your meal', sub, body: thinkingBody() };
    case 'review':
      return { title: 'Check your meal', sub, body: reviewBody() };
    case 'error':
      return { title: 'That didn’t work', sub, body: errorBody() };
    default:
      return { title: 'Describe your meal', sub, body: describeBody() };
  }
}
partOf.ai = () => A.mode;
sheetView('ai', aiSheet);

/**
 * Draws parts of this sheet again while it is open, and leaves the rest as it is. A box being typed in stays the same
 * box, with its cursor and what is in it, even when its item is drawn again around it.
 */
function redraw(parts: string) {
  const at = document.activeElement as HTMLInputElement | null,
    box = at?.dataset?.ai ? at : null,
    typed = box?.value;
  drawSheet('ai', parts)();
  if (!box || box.isConnected) return;
  const { ai, i, nk } = box.dataset;
  const twin = document.querySelector(`#sheet [data-ai="${ai}"][data-i="${i}"]${nk ? `[data-nk="${nk}"]` : ''}`);
  if (!twin) return;
  twin.replaceWith(box);
  box.value = typed!;
  box.dataset.back = ''; // the cursor comes back to a half-typed number: do not select it (main.ts)
  box.focus({ preventScroll: true });
  delete box.dataset.back;
}

/** Opens the photo of a meal. The one before it goes at once, so it cannot be the one that is sent. */
async function openPhoto(file: Blob) {
  const mine = run,
    before = A.image,
    t0 = performance.now();
  Object.assign(A, { image: '', opening: true });
  wakeAi();
  redraw('.aishot,.aipick,.aigo');
  const image = await photoToDataUrl(file).catch(() => '');
  if (!here(mine)) return;
  Object.assign(A, { image: image || before, opening: false });
  A.ms.photo = performance.now() - t0;
  redraw('.aishot,.aipick,.aigo');
  if (image) haptic('tap');
  else refuse('Couldn’t open that photo. Try another one.');
}

/** Reads a photo of one row's label and puts the label's numbers in place of the estimate. */
async function readLabel(i: number, file: Blob) {
  const r = A.rows[i];
  if (!r || A.reading >= 0) return;
  const mine = run;
  A.reading = i;
  haptic('tap');
  redraw('.ailbl');
  const image = await labelToDataUrl(file).catch(() => '');
  if (!here(mine)) return;
  const out = image ? await labelFor(r, image, S.myFoods, () => A.rows[i], (x) => gramsSaid(x.g)) : 'Couldn’t open that photo. Try another one.';
  if (typeof out !== 'string') setLeft(out.left);
  if (!here(mine)) return;
  A.reading = -1;
  if (typeof out === 'string') {
    redraw('.ailbl');
    return refuse(out);
  }
  A.rows[i] = out.row;
  A.note = withoutLabelHint(A.note);
  // The numbers are shown, unless the person has moved on to another item meanwhile.
  if (A.row < 0 && out.row.keep) A.row = i;
  redraw(`#aisum,#ainote,#air${i},.akrow:not(#air${i}) .ailbl,#aiadd`);
  if (!out.row.keep) return;
  haptic('success');
  toast('Numbers from the label');
}

/** Puts the numbers of a page found online in place of an estimate, while the meal is being checked. */
function pageFound(x: Parameters<Found>[0]) {
  if (!x) {
    const left = [...A.web];
    A.missed = new Set(left);
    A.web.clear();
    return left.length ? redraw(left.map((i) => `#aic${i},#ais${i}`).join()) : undefined;
  }
  const { i, item } = x,
    r = A.rows[i],
    row = r && webRow(r, item, S.myFoods);
  A.web.delete(i);
  if (!row) return redraw(`#aic${i},#ais${i}`);
  A.rows[i] = row;
  if (!A.rows.some((y) => wantsLabel(y.it))) A.note = withoutLabelHint(A.note);
  redraw(`#aisum,#ainote,#air${i},#aiadd`);
  if (!row.keep) return;
  flashLater(() => [document.getElementById(`air${i}`)]);
  toast(`Found ${item.product || row.name} on ${siteOf(item.url)}`);
}

async function ask() {
  const text = A.text.trim();
  if (A.from === 'describe' && text.length < 3) return refuse('Describe what you ate first', '#ait');
  if (A.from === 'photo' && !A.image) return refuse(A.opening ? 'Your photo is still opening' : 'Take a photo first, or choose one from your phone');
  const mine = ++run,
    was = A.rows,
    fix = A.fix,
    // What the person says is wrong goes with the photo or description, after what they said before.
    fixes = [...A.fixes, fix].filter((x) => x.trim());
  Object.assign(A, { reading: -1, web: new Set(), missed: new Set(), mode: 'thinking' }); // what was still coming for the last answer no longer matters
  haptic('tap');
  renderSheet();
  /** A correction that came to nothing: the meal stays as it was checked, and the words can be changed. */
  const stay = (why: string) => {
    A.mode = 'review';
    renderSheet();
    refuse(why);
  };
  // A page can be found before the meal is on the screen, while the food database is still being read.
  let shown!: () => void;
  const onScreen = new Promise<void>((r) => (shown = r));
  const found: Found = (x) => void onScreen.then(() => here(mine) && pageFound(x));
  try {
    const t0 = performance.now(),
      said = fitSaid(text, ...fixes);
    const last = fix.trim() && lastSaid(was);
    const r = await askAi({ text: said, ...(A.from === 'photo' && { image: A.image }), ...(last && { last }) }, found);
    const t1 = performance.now();
    setLeft(r.left); // counted even when the sheet was closed meanwhile
    if (here(mine) && !dbReady()) await loadDB().catch(() => {});
    if (!here(mine)) return;
    if (!r.items.length && was.length) return stay('The AI found no food in that, so your meal is as it was.');
    A.rows = carryOver(
      r.items.map((it) => aiRow(it, S.myFoods)),
      was,
      fix,
    );
    A.ms.ai = t1 - t0;
    A.ms.match = performance.now() - t1;
    // A food by itself has no "Put back": taken off a larger meal before, it is all that is left of it now.
    if (single()) A.rows[0].keep = true;
    codeTyped = '';
    // A name typed by hand is the meal's, whatever the AI calls it now.
    if (!A.named || !A.title.trim()) Object.assign(A, { title: r.title ?? '', named: false });
    Object.assign(A, { note: r.note, lost: r.lost ?? [], sample: !!r.sample, mode: 'review', fix: '', fixes, row: single() ? 0 : -1, web: new Set(r.web) });
    shown();
    haptic('success');
  } catch (e) {
    if (!here(mine)) return;
    const err = e instanceof AiError ? e : new AiError('server', NO_ANSWER);
    if (err.code === 'limit') setLeft(0);
    if (was.length) return stay(err.message);
    Object.assign(A, { mode: 'error', msg: err.message, code: err.code });
    haptic('warning');
  }
  renderSheet();
}

/** The id a row's food is saved under: the same as last time for a food of that name, so ten breakfasts are one recent food. */
function foodId(r: AiRow) {
  const key = (x: string) => x.trim().replace(/\s+/g, ' ').toLowerCase(),
    old = S.recent.find((f) => String(f.id).startsWith('ai-') && key(f.name) === key(r.name || r.it.name));
  return String(old?.id ?? `ai-${uid()}`);
}

forms({
  /** A new tester code, typed where the old one was refused: the meal goes on with it. */
  async aicode(f) {
    codeTyped = String(new FormData(f).get('code') || '');
    const code = cleanCode(codeTyped);
    if (code.length < 12) return refuse(SHORT_CODE);
    await setTester(code);
    if (sheet === 'ai' && A.mode === 'error') void ask();
  },
});

act({
  aislot(k) {
    A.slot = k as Slot;
    haptic('tap');
    renderSheet();
  },
  aiex(k) {
    const was = A.text,
      put = (text: string) => {
        A.text = text;
        const t = $<HTMLTextAreaElement>('#ait');
        if (t) t.value = text;
      };
    put(EXAMPLES[+k]);
    haptic('tap');
    // An example tapped by accident must not cost a meal that was typed or said.
    if (was.trim() && !EXAMPLES.includes(was)) toast('The example replaced your words', { undo: () => put(was) });
  },
  aiask: () => void ask(),
  aitophoto() {
    // What was typed stays, as the note that goes with the photo.
    Object.assign(A, { mode: 'photo', from: 'photo', image: '', opening: false });
    haptic('tap');
    renderSheet();
  },
  aiminus(k) {
    const r = A.rows[+k];
    if (!r) return;
    setRowGrams(r, stepAmount({ portions: [] }, r.g, -1));
    haptic('tap');
    patch(+k);
  },
  aiplus(k) {
    const r = A.rows[+k];
    if (!r) return;
    setRowGrams(r, stepAmount({ portions: [] }, r.g, 1));
    haptic('tap');
    patch(+k);
  },
  aidrop(k) {
    const r = A.rows[+k];
    if (!r) return;
    r.keep = !r.keep;
    // Taken off, the item folds away; put back, it stays open to be checked.
    A.row = r.keep ? +k : -1;
    haptic('tap');
    renderSheet();
    document.querySelector<HTMLElement>(`[data-act="aiopen"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  },
  aipiece(k) {
    const [i, n] = k.split('|').map(Number),
      r = A.rows[i];
    if (!r) return;
    setPieces(r, n);
    haptic('tap');
    patch(i);
  },
  aikind(k) {
    const [i, j] = k.split('|').map(Number),
      row = A.rows[i] && kindRow(A.rows[i], j, S.myFoods);
    if (!row) return;
    A.rows[i] = row;
    haptic('tap');
    redraw(`#aisum,#air${i},#aiadd`);
    document.querySelector<HTMLElement>(`[data-act="aikind"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  },
  aiopen(k) {
    A.row = A.row === +k ? -1 : +k;
    renderSheet();
    // The row was drawn again: focus goes back to it, not to the top of the sheet.
    document.querySelector<HTMLElement>(`[data-act="aiopen"][data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  },
  aiagain() {
    if (!A.fix.trim()) {
      return refuse('Say what’s wrong first, like the real amount or the food’s name', '#aifix');
    }
    void ask();
  },
  airestart() {
    Object.assign(A, { mode: A.from, rows: [], title: '', named: false, fix: '', fixes: [], note: '', msg: '', code: '' });
    renderSheet();
  },
  /** The pack's barcode, for a product the AI saw without its amount. */
  aiscan() {
    run++;
    aura(false);
    openScan(A.slot, dayOf());
  },
  ainight() {
    Object.assign(A, { date: pickNight(dayOf()), time: '' });
    haptic('tap');
    renderSheet();
  },
  aisearch() {
    run++;
    aura(false);
    // What the AI could name but not finish is the search.
    if (A.lost.length && !A.rows.length) searchFoods(A.lost[0], A.slot, dayOf());
    else openLog(A.slot, dayOf());
  },
  aisave() {
    const keep = kept();
    if (!keep.length) return;
    // A slip of the finger in a box: the item opens on its numbers instead of being saved with them.
    const wrong = (r: AiRow) => kcalIssue(val(rowVec(r), 'kcal')) || (r.own ? macroIssue(rowVec(r), r.g) : '');
    const bad = keep.find(wrong);
    if (bad) {
      A.row = A.rows.indexOf(bad);
      renderSheet();
      return refuse(wrong(bad));
    }
    const d = A.date || today(),
      slot = A.slot,
      title = keep.length > 1 ? A.title.trim() || madeTitle() : '',
      was = { ...A };
    logged(
      d,
      () => {
        // Each food is logged with the numbers on screen, under the name on screen, and several as one meal with its name.
        const es = keep.map((r) => logFood(d, slot, rowFood(r, foodId(r)), r.g, r.name));
        // A time that was typed is the time it was eaten, after whatever was logged for that minute.
        if (A.time) {
          const late = d === night.day && +A.time.slice(0, 2) < NIGHT_ENDS,
            from = afterOthers(d, stampOf(late ? addDays(d, 1) : d, A.time), new Set(es.map((e) => e.id)));
          es.forEach((e, i) => (e.t = from + i));
          dayLog(d).e.sort((a, b) => a.t - b.t);
        }
        if (title) nameDish(es, title);
        if (A.from === 'photo' && A.image && S.prefs.photos !== false) keepPhoto(A.image, es);
      },
      `Added ${title || keep[0].name.trim() || keep[0].it.name} to ${whereLabel(slot, d, today())}`,
      {
        undo: true,
        // The meal is back on the check screen, as before Add: reading it took a while, and one of today's AI logs.
        onUndo() {
          if (sheet) return; // something else was opened meanwhile
          Object.assign(A, was, { left: A.left, leftOn: A.leftOn, reading: -1, opening: false, web: new Set() });
          openSheet('ai');
        },
      },
    );
    save();
    Object.assign(A, { rows: [], title: '', named: false, text: '', image: '' }); // added: nothing to bring back when the sheet closes
    closeSheet();
    render(true);
  },
});

/** The way back to a meal whose sheet was closed. Another sheet may be open by then: with something unsaved in it, it asks first and stays. */
function offerAgain() {
  const undo = () => {
    closeSheet();
    if (sheet) offerAgain();
    else openSheet('ai');
  };
  toast('Your meal was not added', { undo, button: 'Open again' });
}

if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'ait') A.text = t.value;
    else if (t.id === 'aifix') A.fix = t.value;
    else if (t.dataset?.ai) {
      const i = Number(t.dataset.i),
        r = A.rows[i];
      // A name is one line: a new line from the keyboard's Enter key is taken out.
      if (/^(name|title)$/.test(t.dataset.ai) && t.value.includes('\n')) t.value = t.value.replace(/\n+/g, ' ');
      if (t.dataset.ai === 'title') return void Object.assign(A, { title: t.value, named: true });
      if (!r) return;
      if (t.dataset.ai === 'name') {
        r.name = t.value;
        const b = document.getElementById(`akb${i}`);
        if (b) b.textContent = r.name;
      }
      else if (t.dataset.ai === 'g') {
        const g = typedGrams(t.value);
        if (g > 0) {
          setRowGrams(r, g);
          patch(i, t);
        }
      } else if (t.dataset.ai === 'nk') {
        const n = num(t.value);
        if (n != null && n >= 0) {
          setRowValue(r, t.dataset.nk as NKey, n);
          patch(i, t);
        }
      }
    }
  });
  // Leaving a box with nothing usable in it puts back the number that counts, and says why when it was too much.
  document.addEventListener('focusout', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.ai !== 'g' && t.dataset?.ai !== 'nk') return;
    const g = t.dataset.ai === 'g' ? typedGrams(t.value) : 0;
    if (g > MOST_GRAMS) refuse(gramsIssue(g));
    patch(Number(t.dataset.i));
  });
  // The examples stand in a row that goes off the side of the screen. The browser leaves one that shows a little where it is.
  document.addEventListener('focusin', (e) => {
    if ((e.target as Element).id === 'aifix') wakeAi();
    (e.target as Element).closest?.('.aiex .chip')?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: scrollBehavior() });
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement,
      file = t.files?.[0];
    if (!file) return;
    if (t.dataset?.ailbl != null) void readLabel(Number(t.dataset.ailbl), file);
    else if (t.id === 'aif' || t.id === 'aifpick') void openPhoto(file);
  });
  // While the camera is open, a product found online draws the check screen again. The photo then comes back to a button that
  // is no longer on the page, and nobody but the button itself hears of it.
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.ailbl == null || t.type !== 'file') return;
    t.addEventListener('change', () => void (!t.isConnected && t.files?.[0] && readLabel(Number(t.dataset.ailbl), t.files[0])), { once: true });
  });
  // The day and the time of the check screen. The time goes with the day until one is typed.
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (sheet !== 'ai' || !t.value) return;
    if (t.name === 'time') A.time = t.value;
    else if (t.name === 'date') {
      const d = pickedDay(t.value, today());
      if (!d) return refuse('Pick a day in the last year, up to today', '#sheet [name="date"]');
      A.date = d;
      renderSheet();
    }
  });
  sheetClosers.push(() => {
    run++;
    aura(false); // a closed sheet is not reading anything any more
  });
  // Closed by accident, a meal is one tap from coming back: reading it took a while, and one of today's AI logs.
  sheetClosers.push((closed) => {
    if (closed !== 'ai') return;
    Object.assign(A, { reading: -1, opening: false, web: new Set(), mode: A.rows.length ? 'review' : A.from });
    if (A.rows.length ? A.rows.some((r) => r.keep) : A.text.trim() || A.image) offerAgain();
  });
}
