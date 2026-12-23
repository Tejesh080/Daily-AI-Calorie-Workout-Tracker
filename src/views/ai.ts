import { S, act, closeSheet, drawSheet, forms, newDay, openSheet, render, renderSheet, save, sheet, sheetClosers, sheetDay, sheetView, toast } from '../app';
import { aura } from '../glass';
import { AiError, NO_ANSWER, aiRow, askAi, carryOver, fitSaid, labelFor, mealItem, photoToDataUrl, portionSaid, siteOf, rowFood, rowVec, setRowGrams, setRowValue, wakeAi, wantsLabel, webRow, type AiRow, type Found } from '../ai';
import { dbReady, loadDB, stepAmount } from '../foods';
import { dayKcal, dayTotals, logFood } from '../logic';
import { I, add, val, zero, type NKey, type NVec } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { $, clamp, esc, fmt, num, today, uid } from '../util';
import { logged, refuse } from '../feedback';
import { MOST_GRAMS, factLine, forDayLabel, gramsIssue, kcalIssue, macroFacts, typedGrams, whereLabel } from '../foodlog';
import { SHORT_CODE, codeBox, setTester, testerOn } from '../tester';
import { haptic } from '../native';
import { flashLater, scrollBehavior } from '../motion';
import { TESTER_REFUSED, cleanCode, withoutLabelHint } from '../../supabase/functions/ai-food/sanitize';
import { openLog } from './food';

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
  /** A photo is being opened, which takes a second or two on a cheap phone: Estimate waits for it. */
  opening: false,
  /** "Not right?" words for the next try, sent with the photo or description. */
  fix: '',
  /** The corrections the items on screen already have in them. They go along with the next one, or it would undo them. */
  fixes: [] as string[],
  /** Rows whose nutrient boxes are open. */
  open: new Set<number>(),
  /** The item open on the check screen, with its amount and the rest, or -1: one at a time. */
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
  /** The rows whose product is still being looked up online. */
  web: new Set<number>(),
};
let run = 0;
/** Whether what was started as `mine` still has its screen to go to: the sheet was not closed, or asked again. */
const here = (mine: number) => mine === run && sheet === 'ai';
newDay.push((was, left) => (A.date = sheetDay(A.date, was, left)));

const cam = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const EXAMPLES = ['2 rotis, dal tadka and cucumber raita', '3 idli with sambar and coconut chutney', '1 plate chicken biryani and a glass of chaas', 'Poha with peanuts and a cup of chai'];

export function openAi(from: 'describe' | 'photo', slot: Slot, date = today()) {
  Object.assign(A, { mode: from, from, slot, date, text: '', image: '', opening: false, rows: [], fix: '', fixes: [], open: new Set(), row: -1, note: '', msg: '', code: '', sample: false, reading: -1, web: new Set() });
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
  <textarea id="ait" class="aitext" maxlength="500" rows="4" placeholder="What did you eat?">${esc(A.text)}</textarea>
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
  <p class="note" style="margin-top:10px">Only the photo and your note are sent to the AI. You check everything before it’s saved.</p>`;
}

/** What the AI is doing, in a pill of dark glass with the data colours flowing through it (styles.css). */
const pill = (words: string, size = '') => {
  const at = words.lastIndexOf(' ') + 1;
  return `<p class="tpill${size ? ' ' + size : ''}"><span>${words.slice(0, at)}<span class="tdots">${words.slice(at)}<i aria-hidden="true"></i><i aria-hidden="true"></i><i aria-hidden="true"></i></span></span></p>`;
};

function thinkingBody() {
  return `<div class="aithink" role="status" aria-live="polite">
  ${A.image ? `<div class="aithumb"><img src="${A.image}" alt=""><i></i></div>` : `<p class="aiquote">“${esc(A.fix.trim() || A.text)}”</p>`}
  ${pill('Reading your meal')}
  ${[72, 54, 64].map((w) => `<div class="skel"><i style="width:44px"></i><span><i style="width:${w}%"></i><i style="width:${w - 22}%"></i></span></div>`).join('')}</div>`;
}

/** Everything in the items still kept, for the card at the top. */
const totals = () => A.rows.filter((r) => r.keep).reduce((sum, r) => add(sum, rowVec(r)), zero());

/**
 * The day once this meal is in, on the day it goes to: what was eaten before and this meal as shares of the target,
 * and what that leaves.
 */
function dayAfter(kcal: number) {
  const d = A.date || today(),
    when = d === today() ? 'today' : 'that day',
    T = S.targets.kcal || 1,
    before = val(dayTotals(d), 'kcal'),
    left = T - dayKcal(d, kcal),
    b = clamp(before / T, 0, 1),
    m = clamp((before + kcal) / T, 0, 1) - b;
  return { over: left < 0, b: b * 100, m: m * 100, text: left < 0 ? `Puts ${when} ${fmt(-left)} calories over target` : `Leaves ${fmt(left)} calories for ${when}` };
}
/**
 * The meal's total, like the total of a bill, on a plain card (the black calorie card is Today's alone; here it
 * was the heaviest block on a sheet that should read light): the calories, a bar of the day with this
 * meal in it (what was eaten before, then this meal) and what that leaves, then protein, carbs and fat in one line.
 * The photo, when there is one, sits beside the number.
 */
function sumHtml() {
  const t = totals(),
    kept = A.rows.filter((r) => r.keep).length,
    kcal = val(t, 'kcal'),
    day = dayAfter(kcal);
  return `<div class="akt"><h3>This meal</h3><small class="num">${kept} food${kept === 1 ? '' : 's'}</small></div>
  <div class="akmain"><p class="hnum num"><span class="big">${fmt(kcal)}</span><small> kcal</small></p>${A.image ? `<img class="akimg" src="${A.image}" alt="Your meal photo">` : ''}</div>
  <div class="akday${day.over ? ' over' : ''}" aria-hidden="true">${day.b >= 0.5 ? `<i class="b" style="width:${day.b.toFixed(1)}%"></i>` : ''}<i class="m" style="width:${day.m.toFixed(1)}%"></i></div>
  <small class="num akafter${day.over ? ' over' : ''}">${day.text}</small>
  <p class="akmacl num">${macrosHtml(t)}</p>`;
}

/** The main button: where the meal goes and how much it adds. */
const addHtml = () => {
  const kept = A.rows.some((r) => r.keep);
  return `<span>Add to ${SLOT_NAME[A.slot].toLowerCase()}</span>${kept ? `<span class="num">${fmt(val(totals(), 'kcal'))}&nbsp;kcal</span>` : ''}`;
};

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
  const v = rowFood(r, '').v.map((x) => (x == null ? null : (x * r.g) / 100)) as NVec;
  return (k: NKey) => (v[I[k]] == null ? 'Not known' : `about ${boxVal(v, k)}`);
};
/** Whether the person said the grams themselves: "200 g tiramisu". Then the amount is no guess. */
const gramsSaid = (g: number) => new RegExp(`(^|[^\\d.,])${String(Math.round(g * 10) / 10).replace('.', '\\.')}\\s*(g|gm|gms|gr|grams?)\\b`, 'i').test([A.text, ...A.fixes].join(' '));
/**
 * The line under an item's name: the AI's portion in words ("2 rotis") and the grams, "about" while they are still the
 * AI's guess, and a word in amber when the AI was not sure of the food at all. One number per item: the app has
 * already picked the database food or the AI's numbers (aiRow), so there is no source to choose. Exact numbers off a
 * label or a product's page do not make the amount exact: what was eaten can still be a guess.
 */
const amountHtml = (r: AiRow) => {
  if (!r.keep) return 'Removed';
  const m = mealItem(r),
    asSaid = Math.round(r.g) === Math.round(m.grams),
    portion = asSaid ? portionSaid(m) : '',
    about = asSaid && m.confidence !== 'high' && !r.own && !gramsSaid(r.g) ? 'about ' : '',
    unsure = m.confidence === 'low' && r.it.from !== 'label' && r.it.from !== 'web' && !r.own ? '. <span class="akflag">Not sure this is right</span>' : '',
    web = A.web.has(A.rows.indexOf(r)) ? '. Looking up its numbers online…' : '';
  return `${portion ? `${esc(portion)}, ` : ''}${about}${fmt(Math.round(r.g * 10) / 10)}&nbsp;g${unsure}${web}`;
};

/** Protein, carbs and fat, in one line. Fibre, sugar and the rest are under "Change name or numbers". */
const macrosHtml = (v: NVec) => factLine(macroFacts(v));

/** Said only when the numbers are exact: read off the pack, or found on the product's own page. */
function exactHtml(r: AiRow) {
  if (r.it.from === 'label') return 'From the pack’s label';
  // The site is named so the person can judge it, and a link so they can look (it opens in the browser, over the app).
  if (r.it.from === 'web') return `From the product’s page on <a class="link" href="${esc(r.it.url ?? '')}" target="_blank" rel="noopener">${esc(siteOf(r.it.url))}</a>`;
  return '';
}

/**
 * Whether to offer a photo of the label for a row: a packaged food the AI estimated, or the only item when the
 * AI's note points to the label.
 */
const showLabel = (r: AiRow) => r.keep && r.it.from !== 'label' && r.it.from !== 'web' && (wantsLabel(r.it) || (A.rows.length === 1 && /\blabel\b/i.test(A.note)));

/** Take a photo of the label, or choose one, for one row. The label's numbers then replace the estimate. */
function labelHtml(r: AiRow, i: number) {
  if (!showLabel(r)) return '';
  if (A.reading === i) return `<div class="ailbl busy" role="status">${pill('Reading the label', 'sm')}</div>`;
  const off = A.reading >= 0 ? ' aria-disabled="true"' : '';
  return `<div class="ailbl"><label class="ghost"${off}>${cam}Photo of the label<input type="file" accept="image/*" capture="environment" class="sr" data-ailbl="${i}"${A.reading >= 0 ? ' disabled' : ''}></label><label class="link"${off}>or choose one<input type="file" accept="image/*" class="sr" data-ailbl="${i}"${A.reading >= 0 ? ' disabled' : ''}></label><small>For the exact numbers off the pack</small></div>`;
}


const chevSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/**
 * One item as one line of the bill: its name, the amount and its calories. Tapped, it opens what can be changed: the
 * name, the amount, where the numbers come from and every number, or taking it off the bill. One is open at a time.
 */
function rowHtml(r: AiRow, i: number) {
  const v = rowVec(r),
    hint = boxHint(r),
    open = A.row === i,
    on = r.keep ? '' : ' disabled';
  const head = `<button class="akhd" data-act="aiopen" data-k="${i}" aria-expanded="${open}"><span class="akn"><b id="akb${i}">${esc(r.name)}</b><small class="num" id="aic${i}">${amountHtml(r)}</small></span><span class="akk num"><b id="aik${i}">${fmt(Math.round(val(v, 'kcal')))}</b><small>kcal</small><i class="akch">${chevSvg}</i></span></button>`;
  if (!open) return `<li class="akrow${r.keep ? '' : ' off'}" id="air${i}">${head}</li>`;
  if (!r.keep)
    return `<li class="akrow off open" id="air${i}">${head}<div class="akpanel"><button class="ghost" data-act="aidrop" data-k="${i}">Put back<span class="sr"> ${esc(r.name)}</span></button></div></li>`;
  return `<li class="akrow open" id="air${i}">${head}
  <div class="akpanel">
  <div class="akq"><div class="estep"><button data-act="aiminus" data-k="${i}" aria-label="Less"${on}>−</button><span class="akg"><input data-ai="g" data-i="${i}" type="text" inputmode="decimal" autocomplete="off" value="${Math.round(r.g * 10) / 10}" aria-label="Grams of ${esc(r.name)}"${on}></span><button data-act="aiplus" data-k="${i}" aria-label="More"${on}>+</button></div>
  <button class="link akx" data-act="aidrop" data-k="${i}">Remove<span class="sr"> ${esc(r.name)}</span></button></div>
  <p class="akmeta num" id="aim${i}">${macrosHtml(v)}</p>
  ${exactHtml(r) ? `<p class="aksrc">${exactHtml(r)}</p>` : ''}
  ${labelHtml(r, i)}
  <details class="emore aimore akmore" data-i="${i}"${A.open.has(i) ? ' open' : ''}><summary>Change name or numbers</summary>
  <label class="akname">Name<textarea class="ainame" data-ai="name" data-i="${i}" rows="1" maxlength="80" autocomplete="off">${esc(r.name)}</textarea></label>
  <div class="evals">${FIELDS.map(([k, l]) => `<label>${l}<input data-ai="nk" data-i="${i}" data-nk="${k}" type="number" inputmode="decimal" step="any" min="0" value="${boxVal(v, k)}"${v[I[k]] == null ? ` placeholder="${hint(k)}"` : ''}${on}></label>`).join('')}</div></details></div></li>`;
}

function reviewBody() {
  const kept = A.rows.filter((r) => r.keep).length;
  if (!A.rows.length)
    return `<p class="warn">${esc(A.note || 'Couldn’t find any food in that.')}</p>${fixHtml()}<div class="row" style="margin-top:12px"><button class="btn" data-act="airestart">Try again</button><button class="ghost" data-act="aisearch">Search instead</button></div>`;
  const ms = A.ms;
  const timing = testerOn() ? `<p class="note aitime num">Tester timing: photo ready in ${(ms.photo / 1000).toFixed(1)}&nbsp;s, AI answered in ${(ms.ai / 1000).toFixed(1)}&nbsp;s, matched in ${(ms.match / 1000).toFixed(1)}&nbsp;s</p>` : '';
  // The total first, where it goes, then the items. Adding stays at the bottom of the sheet, in reach, while the list scrolls.
  return `<section class="card akbill" id="aisum" aria-label="This meal">${sumHtml()}</section>
  ${A.sample ? '<p class="warn">This is a sample. Nothing here came from a real AI.</p>' : ''}
  <p class="note aknote" id="ainote"${A.note ? '' : ' hidden'}>${esc(A.note)}</p>
  <ul class="aklist" aria-label="Foods, tap one to change it">${A.rows.map(rowHtml).join('')}</ul>
  ${fixHtml()}
  <div class="aklinks"><button class="link" data-act="aisearch">Search foods instead</button></div>${timing}
  <div class="akslot">${slotChips()}</div>
  <div class="akfoot"><button class="btn wide akadd" id="aiadd" data-act="aisave" ${kept ? '' : 'disabled'}>${addHtml()}</button></div>`;
}

/** "Not accurate?": words for the AI to try again with, using one more AI log. */
const sendSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
/** "Not right?": one field, like a message, with its send button inside it. A form, so the keyboard's send key presses the button. */
const fixHtml = () =>
  `<form class="akfix"><label for="aifix">Not right? Tell the AI what to change</label><div class="akask"><input id="aifix" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="e.g. It was 2 rotis, not 3" value="${esc(A.fix)}"><button class="akgo" data-act="aiagain" aria-label="Ask again">${sendSvg}</button></div></form>`;

/** After typing: bring one item's numbers and the totals up to date without redrawing the box being typed in. */
function patch(i: number, skip?: Element | null) {
  const r = A.rows[i];
  if (!r) return;
  const v = rowVec(r);
  const set = (id: string, html: string) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  set('aisum', sumHtml());
  set('aiadd', addHtml());
  set(`aic${i}`, amountHtml(r));
  set(`aim${i}`, macrosHtml(v));
  set(`aik${i}`, fmt(Math.round(val(v, 'kcal'))));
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
    return `<form data-form="aicode" class="form aierr"><p class="warn full" role="alert">${esc(A.msg)}</p>${codeBox(codeTyped)}<div class="row full"><button class="btn">Use this code</button><button type="button" class="ghost" data-act="aisearch">Search instead</button></div></form>`;
  return `<div class="aierr"><p class="warn" role="alert">${esc(A.msg)}</p>
  <div class="row" style="margin-top:12px">${A.code === 'limit' || A.code === 'pro' || A.code === 'off' ? '' : '<button class="btn" data-act="aiask">Try again</button>'}<button class="ghost" data-act="aisearch">${offline ? 'Search foods' : 'Search instead'}</button></div></div>`;
}

/** Puts an answer on the check screen without asking the AI: for tests and the screenshot script. */
export function showReview(rows: AiRow[], o: { note?: string; left?: number; slot?: Slot; date?: string; image?: string; row?: number } = {}) {
  Object.assign(A, { mode: 'review', from: o.image ? 'photo' : 'describe', rows, note: '', left: undefined, leftOn: indiaDay(), fix: '', fixes: [], image: '', open: new Set(), row: rows.length === 1 ? 0 : -1, sample: false, date: today(), slot: 'l', web: new Set(), ...o });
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
  const image = await photoToDataUrl(file).catch(() => '');
  if (!here(mine)) return;
  const out = image ? await labelFor(r, image, S.myFoods) : 'Couldn’t open that photo. Try another one.';
  if (typeof out !== 'string') setLeft(out.left);
  if (!here(mine)) return;
  A.reading = -1;
  if (typeof out === 'string') {
    redraw('.ailbl');
    return refuse(out);
  }
  A.rows[i] = out.row;
  A.note = withoutLabelHint(A.note);
  A.open.add(i);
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
    const left = [...A.web].map((i) => `#aic${i}`);
    A.web.clear();
    return left.length ? redraw(left.join()) : undefined;
  }
  const { i, item } = x,
    r = A.rows[i],
    row = r && webRow(r, item, S.myFoods);
  A.web.delete(i);
  if (!row) return redraw(`#aic${i}`);
  A.rows[i] = row;
  if (!A.rows.some((y) => wantsLabel(y.it))) A.note = withoutLabelHint(A.note);
  redraw(`#aisum,#ainote,#air${i},#aiadd`);
  if (!row.keep) return;
  flashLater(() => [document.getElementById(`air${i}`)]);
  toast(`Found ${row.name} on ${siteOf(item.url)}`);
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
  Object.assign(A, { reading: -1, web: new Set(), mode: 'thinking' }); // what was still coming for the last answer no longer matters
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
    const r = await askAi(A.from === 'photo' ? { text: said, image: A.image } : { text: said }, found);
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
    codeTyped = '';
    Object.assign(A, { note: r.note, sample: !!r.sample, mode: 'review', fix: '', fixes, open: new Set(), row: r.items.length === 1 ? 0 : -1, web: new Set(r.web) });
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
    A.text = EXAMPLES[+k];
    const t = $<HTMLTextAreaElement>('#ait');
    if (t) t.value = A.text;
    haptic('tap');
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
    Object.assign(A, { mode: A.from, rows: [], fix: '', fixes: [], note: '', msg: '', code: '' });
    renderSheet();
  },
  aisearch() {
    run++;
    aura(false);
    openLog(A.slot, A.date || today());
  },
  aisave() {
    const keep = A.rows.filter((r) => r.keep);
    if (!keep.length) return;
    // A slip of the finger in a box: the item opens on its numbers instead of being saved with them.
    const bad = keep.find((r) => kcalIssue(val(rowVec(r), 'kcal')));
    if (bad) {
      A.row = A.rows.indexOf(bad);
      A.open.add(A.row);
      renderSheet();
      return refuse(kcalIssue(val(rowVec(bad), 'kcal')));
    }
    const d = A.date || today(),
      slot = A.slot,
      was = { ...A };
    logged(
      d,
      () => {
        // Each item is logged with the numbers on screen, under the name on screen.
        for (const r of keep) logFood(d, slot, rowFood(r, foodId(r)), r.g, r.name);
      },
      `Added ${keep.length} food${keep.length === 1 ? '' : 's'} to ${whereLabel(slot, d, today())}`,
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
    Object.assign(A, { rows: [], text: '', image: '' }); // added: nothing to bring back when the sheet closes
    closeSheet();
    render(true);
  },
});

if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'ait') A.text = t.value;
    else if (t.id === 'aifix') A.fix = t.value;
    else if (t.dataset?.ai) {
      const i = Number(t.dataset.i),
        r = A.rows[i];
      if (!r) return;
      if (t.dataset.ai === 'name') {
        // A name is one line: a new line from the keyboard's Enter key is taken out.
        if (t.value.includes('\n')) t.value = t.value.replace(/\n+/g, ' ');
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
  // The nutrient boxes stay open or closed when the screen is drawn again.
  document.addEventListener(
    'toggle',
    (e) => {
      const d = e.target as HTMLDetailsElement;
      if (!d.classList?.contains('aimore')) return;
      const i = Number(d.dataset.i);
      if (d.open) A.open.add(i);
      else A.open.delete(i);
    },
    true,
  );
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement,
      file = t.files?.[0];
    if (!file) return;
    if (t.dataset?.ailbl != null) void readLabel(Number(t.dataset.ailbl), file);
    else if (t.id === 'aif' || t.id === 'aifpick') void openPhoto(file);
  });
  sheetClosers.push(() => {
    run++;
    aura(false); // a closed sheet is not reading anything any more
  });
  // Closed by accident, a meal is one tap from coming back: reading it took a while, and one of today's AI logs.
  sheetClosers.push((closed) => {
    if (closed !== 'ai') return;
    Object.assign(A, { reading: -1, opening: false, web: new Set(), mode: A.rows.length ? 'review' : A.from });
    if (A.rows.length ? A.rows.some((r) => r.keep) : A.text.trim() || A.image) toast('Your meal was not added', { undo: () => openSheet('ai'), button: 'Open again' });
  });
}
