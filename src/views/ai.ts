import { S, act, closeSheet, drawSheet, forms, newDay, openSheet, render, renderSheet, save, sheet, sheetClosers, sheetDay, sheetView, toast } from '../app';
import { AiError, LABEL_KEYS, NO_ANSWER, aiRow, askAi, carryOver, fitSaid, kindRow, labelFor, mealItem, photoToDataUrl, portionSaid, siteOf, rowFood, rowPer100, rowVec, setRowGrams, setRowValue, wakeAi, wantsLabel, webRow, worthSaying, type AiRow, type Found } from '../ai';
import { nameDish, titleFrom } from '../dish';
import { joinNames } from '../names';
import { dbReady, loadDB, stepAmount } from '../foods';
import { dayKcal, dayTotals, logFood } from '../logic';
import { I, add, macroIssue, scale, val, zero, type NKey, type NVec } from '../nutrients';
import { DISH_NAME, SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, esc, fmt, num, today, uid } from '../util';
import { logged, refuse } from '../feedback';
import { MOST_GRAMS, forDayLabel, gramsIssue, kcalIssue, macroFacts, nutrientFacts, typedGrams, whereLabel, type Fact } from '../foodlog';
import { SHORT_CODE, codeBox, setTester, testerOn } from '../tester';
import { haptic } from '../native';
import { flashLater, forget, keepAt, settle } from '../motion';
import { rim } from '../rim';
import { TESTER_REFUSED, cleanCode, saysGrams, withoutLabelHint } from '../../supabase/functions/ai-food/sanitize';
import { openLog, toTop } from './food';
import { fitNum, growBox, numBox } from './numbox';
import { level, marks, pourHtml, pourTop, slosh, standsAt } from './pour';

// AI food logging: describe a meal or snap a photo, check what the AI found, then save.

type Mode = 'describe' | 'photo' | 'thinking' | 'review' | 'error';
const A = {
  mode: 'describe' as Mode,
  from: 'describe' as 'describe' | 'photo',
  slot: 'l' as Slot,
  date: '',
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
const EXAMPLE = '2 rotis, dal tadka and cucumber raita';

export function openAi(from: 'describe' | 'photo', slot: Slot, date = today()) {
  Object.assign(A, { mode: from, from, slot, date, text: '', image: '', opening: false, rows: [], title: '', named: false, fix: '', fixes: [], row: -1, note: '', msg: '', code: '', sample: false, reading: -1, web: new Set(), missed: new Set() });
  forget('pour', 'aik', 'ail');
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
  return `<div class="aibox"><textarea id="ait" class="aitext" maxlength="500" rows="4" aria-label="What did you eat?" placeholder="e.g. ${EXAMPLE}">${esc(A.text)}</textarea><button class="ghost aicam" data-act="aitophoto">${cam}Photo or label</button></div>
  <button class="btn wide aigo" data-act="aiask">Estimate calories</button>
  <p class="note aipriv">Only your words go to the AI, never your name or weight.</p>`;
}

/**
 * A photo of the meal, from the camera or one already on the phone. They are two boxes because Android opens the camera
 * and nothing else for a box with `capture`.
 */
function photoBody() {
  const camera = '<input id="aif" type="file" accept="image/*" capture="environment" class="sr">',
    off = A.opening ? ' aria-disabled="true"' : '';
  const shot = A.opening
    ? `<div class="aishot" role="status">${pill('Opening your photo')}</div>`
    : A.image
      ? `<div class="aishot has"><img src="${A.image}" alt="Your meal photo"><label class="ghost sm aire">Retake${camera}</label></div>`
      : `<label class="aishot"><span class="qi">${cam}</span><b>Take a photo</b><small>The whole plate from above, or the label on a pack</small>${camera}</label>`;
  return `${shot}
  <div class="aipick"><label class="link"${off}>or choose ${A.image ? 'another' : 'one'} from your phone<input id="aifpick" type="file" accept="image/*" class="sr"${A.opening ? ' disabled' : ''}></label></div>
  <input id="ait" maxlength="200" aria-label="Anything the photo can’t show?" placeholder="Add a note, e.g. cooked in ghee" value="${esc(A.text)}">
  <button class="btn wide aigo" data-act="aiask">Estimate calories</button>
  <p class="note aipriv">Only the photo and your note go to the AI.</p>`;
}

/** Words for something that takes a moment, with three dots that move after the last of them. */
const dots = (words: string) => {
  const at = words.lastIndexOf(' ') + 1;
  return `${words.slice(0, at)}<span class="tdots">${words.slice(at)}<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></span>`;
};
/** The same in a small dark pill, where a photo is being opened or a label read. */
const pill = (words: string) => `<p class="tpill"><span>${dots(words)}</span></p>`;

/** After this long the words change once, so a slow answer does not look like a frozen screen. */
export const SLOW_MS = 8000;
/** What the screen says meanwhile: what is being read, later that it still is. The app knows no more than that, so it claims no steps. */
export const waitWords = (from: 'describe' | 'photo', slow: boolean) => (slow ? 'Still reading' : from === 'photo' ? 'Reading your photo' : 'Reading your meal');

/** The day the meal goes to: what was eaten on it before, its target, and what to call it. */
function day() {
  const d = A.date || today();
  return { d, before: val(dayTotals(d), 'kcal'), target: S.targets.kcal || 1, when: d === today() ? 'today' : 'that day' };
}

/** While the AI reads: what was said stands where the meal's name will, and the glass as the day did before the meal. */
const waitHead = () => {
  const said = (A.fix.trim() || A.text).trim();
  return said ? `<p class="akhead said">${esc(said)}</p>` : undefined;
};
function thinkingBody() {
  const { before, target } = day(),
    row = (a: number, b: number) => `<li><span><i style="width:${a}%"></i><i style="width:${b}%"></i></span><i></i></li>`;
  return `${pourHtml({ eaten: before, target, image: A.image, label: 'Your meal', wait: true, top: `<p class="pwait" id="aiwait" role="status" aria-live="polite">${dots(waitWords(A.from, false))}</p>` })}
  <ul class="aklist skel" aria-hidden="true">${row(58, 34)}${row(74, 20)}${row(40, 26)}</ul>`;
}

const kept = () => A.rows.filter((r) => r.keep);
/** What a food will be saved with for its amount on screen: its own numbers, and estimates where it has none. */
const savedVec = (r: AiRow) => {
  const own = rowPer100(r);
  // Estimates are for what is missing: with every number of a label there, nothing has to be looked up to show them.
  return scale(LABEL_KEYS.every((k) => own[I[k]] != null) ? own : rowFood(r, '').v, r.g / 100);
};
/** Everything in the items still kept, for the card at the top. What no food has a number for stays unknown. */
const totals = () => (kept().length ? kept().map(savedVec).reduce(add) : zero());
/** What the meal is called when the AI gave it no name: from its foods. */
const madeTitle = () => titleFrom(kept().map((r) => ({ name: r.name.trim() || r.it.name, kcal: val(rowVec(r), 'kcal') })));

/** Whether the meal is one food: then its amount and every number stand open under its calories. */
const single = () => A.rows.length === 1;

/** What stands in the glass, and how high it is, once this meal is in the day. */
function sum() {
  const { d, before, target, when } = day(),
    kcal = val(totals(), 'kcal');
  return { before, target, eaten: before + kcal, top: pourTop(kcal, target - dayKcal(d, kcal), when) };
}
function sumHtml() {
  const s = sum();
  return pourHtml({ eaten: s.eaten, target: s.target, from: s.before, image: A.image, label: 'This meal', top: s.top });
}

/** The numbers of the whole meal, where it is several foods: protein, carbs and fat large, in their colours, the rest of a label small. */
function nutHtml() {
  const t = totals(),
    cell = ([n, word]: Fact, c = '') => `<span${c ? ` style="--c:var(--${c})"` : ''}><em>${word[0].toUpperCase()}${word.slice(1)}</em><b>${n.split(' ')[0]}<small>&nbsp;${n.split(' ')[1]}</small></b></span>`,
    less = nutrientFacts(t).map((f) => cell(f)).join('');
  return `<div class="card aknut" id="ainut"><div class="ak3">${macroFacts(t).map((f, i) => cell(f, ['pro', 'carb', 'fat'][i])).join('')}</div>${less ? `<div class="ak4">${less}</div>` : ''}</div>`;
}

/** The main button: where the meal goes. */
const addHtml = () => `Add to ${SLOT_NAME[A.slot].toLowerCase()}`;

// The numbers a person can set for an item, as on a nutrition label: its name, its unit behind the number, and the colour
// of the four that have one. Milligrams stand in the label: beside "1800" there is no room for them.
const FIELDS: [NKey, string, string, string?][] = [
  ['kcal', 'Calories', '', 'eaten'],
  ['protein', 'Protein', 'g', 'pro'],
  ['carbs', 'Carbs', 'g', 'carb'],
  ['fat', 'Fat', 'g', 'fat'],
  ['fibre', 'Fibre', 'g'],
  ['sugar', 'Sugar', 'g'],
  ['satfat', 'Saturated fat', 'g'],
  ['sodium', 'Sodium (mg)', ''],
];
/** A number as it shows in a box: whole calories and milligrams, grams to one decimal, empty when unknown. */
const boxVal = (v: NVec, k: NKey) => {
  const x = v[I[k]];
  if (x == null) return '';
  return k === 'kcal' || k === 'sodium' ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
};
/** What an empty box shows: the estimate the food will be saved with, in grey, or a dash for a number nobody knows. */
const boxHint = (r: AiRow) => {
  const v = savedVec(r);
  return (k: NKey) => boxVal(v, k) || '–';
};
/** Whether the person said the grams themselves: "200 g tiramisu". Then the amount is no guess. */
const gramsSaid = (g: number) => saysGrams([A.text, ...A.fixes].join(' '), g);
/**
 * How much of a food the AI saw: its portion in words ("2 rotis") and the grams, "about" while they are still the AI's
 * guess, and a word in amber when the AI was not sure of the food at all. One number per food: the app has already picked
 * the database food or the AI's numbers (aiRow), so there is no source to choose. A food by itself says it beside "How
 * much" without the grams, which stand in the box right under it.
 */
const amountHtml = (r: AiRow) => {
  if (!r.keep) return 'Removed';
  const m = mealItem(r),
    asSaid = Math.round(r.g) === Math.round(m.grams),
    portion = asSaid ? portionSaid(m) : '',
    about = asSaid && m.confidence !== 'high' && !r.own && !gramsSaid(r.g) ? 'about ' : '',
    unsure = m.confidence === 'low' && r.it.from !== 'label' && r.it.from !== 'web' && !r.own ? '<span class="akflag">Not sure this is right</span>' : '',
    line = [esc(portion), single() ? '' : `${about}${fmt(Math.round(r.g * 10) / 10)}&nbsp;g`].filter(Boolean).join(', ');
  return [line, unsure].filter(Boolean).join('. ');
};

const SAID_NAME = { kcal: 'calories', protein: 'protein', carbs: 'carbs', fat: 'fat' };
/**
 * Where a food's numbers come from, when there is something to say: exact, the person's own, still being looked up, or
 * only a guess because the product was not found. Nothing once the person has typed over an estimate.
 */
function sourceHtml(r: AiRow) {
  const i = A.rows.indexOf(r),
    said = r.it.said;
  if (A.web.has(i)) return 'Looking it up online…';
  if (r.it.from === 'label') return 'From the pack’s label';
  // The product and the site are named so the person can judge them, and a link so they can look (it opens in the
  // browser, over the app).
  if (r.it.from === 'web') return `From ${esc(r.it.product || 'the product’s page')} on <a class="link" href="${esc(r.it.url ?? '')}" target="_blank" rel="noopener">${esc(siteOf(r.it.url))}</a>`;
  if (r.own) return '';
  if (said) return said.length === 4 ? 'With the numbers you gave' : `With the ${joinNames(said.map((k) => SAID_NAME[k]))} you gave, the rest is estimated`;
  return A.missed.has(i) ? 'A guess, not found online' : '';
}

/** The products a name fits, "Numero Uno pizza" in its kinds: which one it was is one tap, and its numbers and pack follow. */
function kindsHtml(r: AiRow, i: number) {
  if (!r.it.kinds) return '';
  return `<div class="akwhich" role="group" aria-labelledby="aiw${i}"><div class="famt"><h3 id="aiw${i}">Which one was it?</h3></div><div class="chips wrapc">${r.it.kinds.map((k, j) => `<button type="button" class="chip" data-act="aikind" data-k="${i}|${j}" aria-pressed="${k.url === r.it.url}">${esc(k.kind || k.name || siteOf(k.url))}</button>`).join('')}</div></div>`;
}

/**
 * Whether to offer a photo of the label for a row: a packaged food the AI estimated, or the only item when the
 * AI's note points to the label.
 */
const showLabel = (r: AiRow) => r.keep && r.it.from !== 'label' && r.it.from !== 'web' && (wantsLabel(r.it) || (single() && /\blabel\b/i.test(A.note)));

const gallery = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="3"/><path d="m5 16 4.5-4.5 4 4 2.5-2.5 3.5 3.5"/><circle cx="15" cy="9.5" r="1.2"/></svg>';
/** Take a photo of the label, or choose one, for one row. The label's numbers then replace the estimate. */
function labelHtml(r: AiRow, i: number) {
  if (!showLabel(r)) return '';
  if (A.reading === i) return `<div class="ailbl" role="status">${pill('Reading the label')}</div>`;
  const off = A.reading >= 0,
    box = (extra: string) => `<input type="file" accept="image/*"${extra} class="sr" data-ailbl="${i}"${off ? ' disabled' : ''}>`,
    dis = off ? ' aria-disabled="true"' : '';
  return `<div class="ailbl"><label class="ghost"${dis}>${cam}Photo of the label${box(' capture="environment"')}</label><label class="ghost ailpick"${dis}>${gallery}<span class="sr">Choose a photo of the label</span>${box('')}</label></div>`;
}

const chevSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

const penSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 19.5h4L19 9a2.1 2.1 0 0 0-3-3L5.5 16.5zM14 8l3 3"/></svg>';
/**
 * The title of the check screen: the name of the meal, or of its one food, in a box that looks like a title until it is
 * tapped. Of a meal whose other foods were taken off, the name of the one that is left.
 */
function reviewHead(): string | undefined {
  if (!A.rows.length) return undefined;
  const box = (label: string, attrs: string, value: string, hint: string) => `<label class="akhead"><span class="sr">${label}</span>${growBox(attrs, esc(value), esc(hint))}${penSvg}</label>`;
  if (single()) return box('Name', 'data-ai="name" data-i="0" maxlength="80"', A.rows[0].name, A.rows[0].it.name);
  const keep = kept();
  if (keep.length < 2) return `<p class="akhead one">${esc(keep[0]?.name.trim() || keep[0]?.it.name || 'Nothing left to add')}</p>`;
  return box('Name of the meal', `id="aititle" data-ai="title" maxlength="${DISH_NAME}"`, A.title.trim() || madeTitle(), madeTitle());
}

/**
 * Everything that can be changed about one food, open at once: how much, then every number on a label. In a list its name is
 * there too. Which product it was is asked first, because the answer brings an amount and numbers of its own.
 */
function boxesHtml(r: AiRow, i: number) {
  const v = rowVec(r),
    hint = boxHint(r),
    step = (act: string, label: string, sign: string) => `<button type="button" data-act="${act}" data-k="${i}" aria-label="${label}">${sign}</button>`;
  return `${single() ? '' : `<label class="akname"><em>Name</em>${growBox(`data-ai="name" data-i="${i}" maxlength="80"`, esc(r.name), esc(r.it.name))}</label>`}
  ${kindsHtml(r, i)}
  <div class="famt"><label for="aig${i}">How much</label>${single() ? `<small id="aic${i}">${amountHtml(r)}</small>` : `<button type="button" class="link akx" data-act="aidrop" data-k="${i}">Remove<span class="sr"> ${esc(r.name)}</span></button>`}</div>
  <div class="estep">${step('aiminus', 'Less', '−')}<label class="estv">${numBox(`id="aig${i}" data-ai="g" data-i="${i}"`, String(Math.round(r.g * 10) / 10), 'g')}</label>${step('aiplus', 'More', '+')}</div>
  <div class="famt"><h3>Nutrition</h3><p class="aksrc" id="ais${i}">${sourceHtml(r)}</p></div>
  <div class="evals">${FIELDS.map(([k, l, unit, c]) => `<label${c ? ` style="--c:var(--${c})"` : ''}><em>${l}</em>${numBox(`data-ai="nk" data-i="${i}" data-nk="${k}"`, boxVal(v, k), unit, hint(k))}</label>`).join('')}</div>
  <div class="akl" id="ail${i}">${labelHtml(r, i)}</div>`;
}

/** One of several foods, as one line: its name, how much, and its calories. Tapped, it opens to be changed. One is open at a time. */
function rowHtml(r: AiRow, i: number) {
  const open = A.row === i,
    looking = r.keep && A.web.has(i) ? `. ${sourceHtml(r)}` : '';
  const head = `<button class="akhd" data-act="aiopen" data-k="${i}" aria-expanded="${open}"><span class="akn"><b id="akb${i}">${esc(r.name)}</b><small id="aic${i}">${amountHtml(r)}${looking}</small></span><span class="akk"><b id="aik${i}">${fmt(Math.round(val(rowVec(r), 'kcal')))}</b><span class="sr"> calories</span><i class="akch">${chevSvg}</i></span></button>`;
  if (!open) return `<li class="akrow${r.keep ? '' : ' off'}" id="air${i}">${head}</li>`;
  if (!r.keep)
    return `<li class="akrow off open" id="air${i}">${head}<div class="akform akpanel"><button class="ghost" data-act="aidrop" data-k="${i}">Put back<span class="sr"> ${esc(r.name)}</span></button></div></li>`;
  return `<li class="akrow open" id="air${i}">${head}<div class="akform akpanel">${boxesHtml(r, i)}</div></li>`;
}

/** The foods of the meal: one stands open by itself, several are a list under the numbers of the whole. */
const foodsHtml = () =>
  single() ? `<div class="akform akone" id="air0">${boxesHtml(A.rows[0], 0)}</div>` : `${nutHtml()}<ul class="aklist" aria-label="Foods, tap one to change it">${A.rows.map(rowHtml).join('')}</ul>`;

/** What of the AI's note has to be known. The hint to photograph the label is not needed where the button for it is on screen. */
function noteHtml() {
  const said = worthSaying(A.note),
    note = single() && labelHtml(A.rows[0], 0) ? withoutLabelHint(said) : said;
  return `<p class="note aknote" id="ainote"${note ? '' : ' hidden'}>${esc(note)}</p>`;
}

function reviewBody() {
  if (!A.rows.length)
    return `<p class="warn">${esc(A.note || 'Couldn’t find any food in that.')}</p>${fixHtml()}<div class="row" style="margin-top:12px"><button class="btn" data-act="airestart">Try again</button><button class="ghost" data-act="aisearch">Search instead</button></div>`;
  // The total first, then the foods. Adding stays at the bottom of the sheet, in reach, while the list scrolls.
  return `${sumHtml()}
  ${A.sample ? '<p class="warn">This is a sample. Nothing here came from a real AI.</p>' : ''}
  ${noteHtml()}
  ${foodsHtml()}
  ${fixHtml()}
  <div class="akslot">${slotChips()}</div>
  <div class="akfoot"><button class="btn wide akadd" id="aiadd" data-act="aisave"${kept().length ? '' : ' disabled'}>${addHtml()}</button></div>`;
}

/** "Not accurate?": words for the AI to try again with, using one more AI log. */
const sendSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
/** "Not right?": one field, like a message, with its send button inside it. A form, so the keyboard's send key presses the button. */
const fixHtml = () =>
  `<form class="akfix" novalidate><label class="sr" for="aifix">Not right? Tell the AI what to change</label><div class="akask"><input id="aifix" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="Not right? Tell the AI" value="${esc(A.fix)}"><button class="akgo" data-act="aiagain" aria-label="Ask again">${sendSvg}</button></div></form>`;

/** Brings the glass and the numbers of the whole up to date without drawing them anew: the liquid rises or falls from where it is. */
function pourAgain() {
  const el = document.getElementById('aisum'),
    s = sum();
  if (!el) return;
  const lv = el.querySelector<HTMLElement>('.plv'),
    now = marks(s.eaten, s.target);
  for (const c of ['over', 'high']) el.classList.toggle(c, now.includes(c));
  const to = standsAt(level(s.eaten, s.target));
  if (lv && lv.style.transform !== to) {
    keepAt('pour', to);
    lv.style.transform = to;
    slosh();
  }
  const top = document.getElementById('aitop');
  if (top) top.innerHTML = s.top;
  const nut = document.getElementById('ainut');
  if (nut) nut.outerHTML = nutHtml();
  settle(el);
}

/** After typing: bring one item's numbers and the totals up to date without redrawing the box being typed in. */
function patch(i: number, skip?: Element | null) {
  const r = A.rows[i];
  if (!r) return;
  const v = rowVec(r);
  const set = (id: string, html: string) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  pourAgain();
  syncHead(); // a name made of its foods begins with the biggest, which may be another one now
  set(`aic${i}`, amountHtml(r));
  set(`aik${i}`, fmt(Math.round(val(v, 'kcal'))));
  const hint = boxHint(r);
  document.querySelectorAll<HTMLInputElement>(`#air${i} [data-ai]`).forEach((el) => {
    if (el.dataset.ai === 'nk') el.placeholder = hint(el.dataset.nk as NKey);
    if (el === skip || el.dataset.ai === 'name') return;
    el.value = el.dataset.ai === 'g' ? String(Math.round(r.g * 10) / 10) : boxVal(v, el.dataset.nk as NKey);
    fitNum(el);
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

/**
 * A box that was left with an amount or calories nobody can take. The number before it is put back at once, and Add, tapped
 * by the same touch, must not log that one as if it had been typed. It holds until the next touch.
 */
let slip: { i: number; kcal: boolean; typed: string; says: string } | null = null;

/** Puts an answer on the check screen without asking the AI: for tests and the screenshot script. */
export function showReview(rows: AiRow[], o: { note?: string; left?: number; slot?: Slot; date?: string; image?: string; row?: number; title?: string } = {}) {
  slip = null;
  Object.assign(A, { mode: 'review', from: o.image ? 'photo' : 'describe', rows, note: '', left: undefined, leftOn: indiaDay(), title: '', named: false, fix: '', fixes: [], image: '', row: rows.length === 1 ? 0 : -1, sample: false, date: today(), slot: 'l', web: new Set(), missed: new Set(), ...o });
}

const WORDS_TITLE = 'What did you eat?',
  PHOTO_TITLE = 'Photo of your meal';
/** The AI sheet as it stands: what to describe or snap, the wait, the check screen or what went wrong. */
export function aiSheet() {
  const sub = leftLine();
  switch (A.mode) {
    case 'photo':
      return { title: PHOTO_TITLE, sub, body: photoBody() };
    case 'thinking':
      return { title: A.from === 'photo' ? PHOTO_TITLE : WORDS_TITLE, sub, head: waitHead(), body: thinkingBody() };
    case 'review':
      return { title: 'Check your meal', sub, head: reviewHead(), body: reviewBody() };
    case 'error':
      return { title: 'That didn’t work', sub, body: errorBody() };
    default:
      return { title: WORDS_TITLE, sub, body: describeBody() };
  }
}
sheetView('ai', aiSheet);

/** What shows the whole meal: the glass, and the numbers of all its foods under it. They change together. */
const WHOLE = '#aisum,#ainut';
/**
 * Draws parts of this sheet again while it is open, and leaves the rest as it is. A box being typed in stays the same
 * box, with its cursor and what is in it, even when its item is drawn again around it.
 */
function redraw(parts: string) {
  const at = document.activeElement as HTMLInputElement | null,
    box = at?.dataset?.ai ? at : null,
    typed = box?.value;
  drawSheet('ai', parts)();
  settle();
  syncHead();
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

/**
 * The title is no part of what is drawn again: once a label or a page gave a food another name, it says that one, the one
 * the meal is logged under. A box that was emptied to type a new name is left alone.
 */
function syncHead() {
  const box = document.querySelector<HTMLTextAreaElement>('#sheet .akhead textarea');
  if (!box || (box === document.activeElement && !box.value.trim()) || !A.rows.length) return;
  const name = single() ? A.rows[0].name || A.rows[0].it.name : A.title.trim() || madeTitle();
  if (box.value === name) return;
  box.value = name;
  box.closest<HTMLElement>('.grow')!.dataset.v = name;
}

/** Opens the photo of a meal. The one before it goes at once, so it cannot be the one that is sent. */
async function openPhoto(file: Blob) {
  const mine = run,
    before = A.image;
  Object.assign(A, { image: '', opening: true });
  wakeAi();
  redraw('.aishot,.aipick,.aigo');
  const image = await photoToDataUrl(file).catch(() => '');
  if (!here(mine)) return;
  Object.assign(A, { image: image || before, opening: false });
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
  const image = await photoToDataUrl(file).catch(() => '');
  if (!here(mine)) return;
  const out = image ? await labelFor(r, image, S.myFoods, () => A.rows[i]) : 'Couldn’t open that photo. Try another one.';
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
  redraw(`${WHOLE},#ainote,#air${i},.akrow:not(#air${i}) .ailbl,#aiadd`);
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
  redraw(`${WHOLE},#ainote,#air${i},#aiadd`);
  if (!row.keep) return;
  flashLater(() => [document.getElementById(`air${i}`)]);
  toast(`Found ${item.product || row.name} on ${siteOf(item.url)}`);
}

async function ask() {
  const text = A.text.trim();
  if (A.from === 'describe' && text.length < 3) return refuse('Describe what you ate first');
  if (A.from === 'photo' && !A.image) return refuse(A.opening ? 'Your photo is still opening' : 'Take a photo first, or choose one from your phone');
  const mine = ++run,
    was = A.rows,
    fix = A.fix,
    // What the person says is wrong goes with the photo or description, after what they said before.
    fixes = [...A.fixes, fix].filter((x) => x.trim());
  Object.assign(A, { reading: -1, web: new Set(), missed: new Set(), mode: 'thinking' }); // what was still coming for the last answer no longer matters
  haptic('tap');
  renderSheet();
  rim(true);
  toTop(); // what it is doing stands at the top, and so does what it found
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
  const slow = setTimeout(() => {
    const el = here(mine) && A.mode === 'thinking' ? document.getElementById('aiwait') : null;
    if (el) el.innerHTML = dots(waitWords(A.from, true));
  }, SLOW_MS);
  try {
    const said = fitSaid(text, ...fixes);
    const r = await askAi(A.from === 'photo' ? { text: said, image: A.image } : { text: said }, found);
    setLeft(r.left); // counted even when the sheet was closed meanwhile
    if (here(mine) && !dbReady()) await loadDB().catch(() => {});
    if (!here(mine)) return;
    if (!r.items.length && was.length) return stay('The AI found no food in that, so your meal is as it was.');
    slip = null;
    A.rows = carryOver(
      r.items.map((it) => aiRow(it, S.myFoods)),
      was,
      fix,
    );
    // A food by itself has no "Put back": taken off a larger meal before, it is all that is left of it now.
    if (single()) A.rows[0].keep = true;
    codeTyped = '';
    // A name typed by hand is the meal's, whatever the AI calls it now.
    if (!A.named || !A.title.trim()) Object.assign(A, { title: r.title ?? '', named: false });
    Object.assign(A, { note: r.note, sample: !!r.sample, mode: 'review', fix: '', fixes, row: single() ? 0 : -1, web: new Set(r.web) });
    shown();
    haptic('success');
  } catch (e) {
    if (!here(mine)) return;
    const err = e instanceof AiError ? e : new AiError('server', NO_ANSWER);
    if (err.code === 'limit') setLeft(0);
    if (was.length) return stay(err.message);
    Object.assign(A, { mode: 'error', msg: err.message, code: err.code });
    haptic('warning');
  } finally {
    clearTimeout(slow);
    if (mine === run) rim(false);
  }
  renderSheet();
  toTop();
  slosh();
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
  aikind(k) {
    const [i, j] = k.split('|').map(Number),
      row = A.rows[i] && kindRow(A.rows[i], j, S.myFoods);
    if (!row) return;
    A.rows[i] = row;
    haptic('tap');
    redraw(`${WHOLE},#air${i},#aiadd`);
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
      $<HTMLInputElement>('#aifix')?.focus();
      return refuse('Say what’s wrong first, like the real amount or the food’s name');
    }
    void ask();
  },
  airestart() {
    Object.assign(A, { mode: A.from, rows: [], title: '', named: false, fix: '', fixes: [], note: '', msg: '', code: '' });
    renderSheet();
  },
  aisearch() {
    run++;
    openLog(A.slot, A.date || today());
  },
  aisave() {
    const keep = kept();
    if (!keep.length) return;
    if (slip) {
      // The tap that left a box with nothing usable in it: what was typed comes back to be mended, and nothing is added.
      const { i, kcal, typed, says } = slip,
        box = kcal ? document.querySelector<HTMLInputElement>(`#air${i} [data-nk="kcal"]`) : $<HTMLInputElement>(`#aig${i}`);
      slip = null;
      if (box) {
        box.value = typed;
        fitNum(box);
        box.focus();
      }
      return refuse(says);
    }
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
        if (title) nameDish(es, title);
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
      if (t.dataset.ai === 'title') return void Object.assign(A, { title: t.value, named: true });
      if (!r) return;
      if (t.dataset.ai === 'name') {
        r.name = t.value;
        const b = document.getElementById(`akb${i}`);
        if (b) b.textContent = r.name;
        if (!single()) syncHead();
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
    // An emptied name goes back to the one it had: a title is never blank.
    if (/^(name|title)$/.test(t.dataset?.ai ?? '') && !t.value.trim()) {
      if (t.dataset.ai === 'title') Object.assign(A, { title: '', named: false });
      setTimeout(syncHead); // once the focus has left it
    }
    if (t.dataset?.ai !== 'g' && t.dataset?.ai !== 'nk') return;
    const kcal = t.dataset.nk === 'kcal',
      g = t.dataset.ai === 'g' ? typedGrams(t.value) : 0,
      n = num(t.value),
      says = t.dataset.ai === 'g' ? gramsIssue(g || null) : kcal && (n == null || n < 0) ? kcalIssue(null) : '';
    slip = says ? { i: Number(t.dataset.i), kcal, typed: t.value, says } : null;
    if (g > MOST_GRAMS) refuse(says);
    patch(Number(t.dataset.i));
  });
  // The next tap finds the number that counts back in its box, for everyone to see.
  document.addEventListener('pointerdown', () => void (slip = null), true);
  document.addEventListener('focusin', (e) => {
    if ((e.target as Element).id === 'aifix') wakeAi();
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement,
      file = t.files?.[0];
    if (!file) return;
    if (t.dataset?.ailbl != null) void readLabel(Number(t.dataset.ailbl), file);
    else if (t.id === 'aif' || t.id === 'aifpick') void openPhoto(file);
  });
  sheetClosers.push(() => {
    run++;
    rim(false);
  });
  // Closed by accident, a meal is one tap from coming back: reading it took a while, and one of today's AI logs.
  sheetClosers.push((closed) => {
    if (closed !== 'ai') return;
    Object.assign(A, { reading: -1, opening: false, web: new Set(), mode: A.rows.length ? 'review' : A.from });
    if (A.rows.length ? A.rows.some((r) => r.keep) : A.text.trim() || A.image) offerAgain();
  });
}
