import { estNote } from '../estimate';
import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, openSheet, render, renderSheet, save, setCloseGuard, sheet, sheetView, toast } from '../app';
import { EDIT_DAYS_BACK, againFrom, applyDraft, draftChanged, draftOf, snapshotDraft, setDate, setGrams, setItem, setSlot, setTotal, setValue, type Draft } from '../entryedit';
import { chipText, entryName, getFood, stepAmount } from '../foods';
import { findEntry, removeEntry } from '../logic';
import { factLine, gramsIssue, kcalIssue, macroFacts, movedLabel, typedGrams } from '../foodlog';
import { I, META, macroIssue, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { PLAN_FOODS, wholePieces } from '../data/plan';
import { $, addDays, dayWord, esc, fmt, grams, num, timeLabel, today } from '../util';
import { haptic } from '../native';
import { refuse } from '../feedback';
import { photoAt, smallPhoto } from '../photos';
import { lineUrl, withPic } from './dishpic';
import { favButton, favTap } from './swipe';
import { openAsking, unsavedHtml } from './unsaved';

// The sheet for changing a food after it was logged: its name, how much, what was in a plan meal,
// calories and macros, which meal, and the day and time. Nothing is saved until "Save changes".

let D: Draft | null = null;
/** The Time box was typed in, so changing the meal keeps that time. */
let timeTouched = false;
/** The Amount box was emptied: there is no amount to save until one is typed or a button sets it. */
let noAmount = false;
/** The food of a dish whose box was emptied, and the foods as they were before an amount for all of them was begun. */
let noItem = -1;
let before: Draft['items'];
/** Calories, protein, carbs or fat were typed, so they are checked. A food that came with odd numbers can still be moved. */
let typedMain = false;
/** The sheet this one was opened from (the food log), to go back to when done. */
let back: string | null = null;
/** The person's own photo of this food, once the phone has read it. */
let photo = '';
/** The draft as it was when the sheet opened, to tell whether anything changed. */
let start: Draft | null = null;

/** Whether there is anything to ask about. A food that is gone (an Undo, or sync) leaves nothing, and the question is not drawn. */
const changed = () => !!D && !!start && !!findEntry(D.id) && draftChanged(start, D);

export function openEntry(id: string) {
  const hit = findEntry(id);
  D = hit ? draftOf(hit.date, hit.e) : null;
  photo = '';
  // Their own photo, unless it shows a whole meal and this is only one food of it.
  const pic = hit?.e.dish ? '' : hit?.e.pic;
  if (pic) {
    photo = smallPhoto(pic) ?? '';
    void photoAt(pic, 'l').then((src) => {
      if (!src || D?.id !== id) return;
      photo = src;
      const img = $<HTMLImageElement>('.ef .ftp');
      if (img) img.src = src;
      else if (sheet === 'edit') renderSheet();
    });
  }
  disarm('edel');
  timeTouched = noAmount = typedMain = false;
  noItem = -1;
  before = undefined;
  start = D && snapshotDraft(D);
  back = sheet && sheet !== 'edit' ? sheet : null;
  openAsking('edit', changed, done);
}
/** Leaves the edit sheet after a change: back to the food log if it came from there, otherwise closed. */
function done() {
  setCloseGuard(null);
  if (back) openSheet(back, true);
  else closeSheet();
  render(true);
}

const MAIN: NKey[] = ['kcal', 'protein', 'carbs', 'fat'];
const MORE: NKey[] = ['fibre', 'sugar', 'satfat', 'sodium'];
const xSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/** A stored value as it should sit in a number box: whole calories and milligrams, one decimal for grams. */
function shown(d: Draft, k: NKey): string {
  const x = d.v[I[k]];
  if (x == null) return '';
  return k === 'kcal' || META[k].unit === 'mg' ? String(Math.round(x)) : String(Math.round(x * 10) / 10);
}

function sumHtml(d: Draft) {
  const when = d.date ? `${SLOT_NAME[d.slot]}, ${dayWord(d.date, today())}` : SLOT_NAME[d.slot];
  // With the amount box empty there is no amount yet, so there are no numbers either.
  const hit = findEntry(d.id);
  return `${hit ? favButton([hit.e], 'efav', !!(photo || lineUrl(hit.e))) : ''}<small>${esc(when)}</small><p class="hnum num"><span class="big">${noAmount ? '–' : fmt(val(d.v, 'kcal'))}</span><small> kcal</small></p>
  <p class="akmacl num">${noAmount ? 'Type the amount to see what is in it' : factLine(macroFacts(d.v))}</p>`;
}

function field(d: Draft, k: NKey) {
  const unit = META[k].unit;
  const label = k === 'kcal' ? 'Calories' : `${META[k].label} (${unit})`;
  return `<label>${label}<input data-nk="${k}" type="number" inputmode="decimal" step="any" min="0" value="${shown(d, k)}" ${d.v[I[k]] == null ? 'placeholder="No data"' : ''}></label>`;
}

/** Portions of the food this entry came from, when the app still knows it (recent foods, your foods, the database). */
function portionsOf(fid: number | string | null) {
  if (fid == null) return [];
  const f = S.recent.find((x) => x.id === fid) ?? S.myFoods.find((x) => x.id === fid) ?? getFood(fid);
  return f?.portions ?? [];
}

/** What + and − make of a dish's food: the next whole piece ("2 rotis"), or 10 g more or less. Nothing below that: the box takes any number. */
const nextItem = (id: number | string, g: number, way: number) => {
  const u = PLAN_FOODS[String(id)].u?.[0];
  return u ? (way > 0 ? Math.floor(g / u + 0.05) + 1 : Math.ceil(g / u - 0.05) - 1) * u : g + way * 10;
};
/** How many whole ones a food of a dish is, in words: "2 rotis"; '' for what is not counted, and for a part of one. */
const piecesOf = (id: number | string, g: number) => {
  const u = PLAN_FOODS[String(id)].u,
    n = wholePieces(id, g);
  return u && n ? `${n} ${n === 1 ? u[1] : u[2]}` : '';
};
/** What a food of a dish gives, beside its amount. */
const itemGives = (id: number | string, g: number) => {
  const { v } = PLAN_FOODS[String(id)];
  return `<b>${fmt(((v[0] ?? 0) * g) / 100)}</b><small>kcal, ${Math.round(((v[1] ?? 0) * g) / 100)}&nbsp;g protein</small>`;
};
const stepper = (act: string, box: string, k = '', what = '', least = false) =>
  `<div class="estep"><button type="button" data-act="${act}" data-k="${k}-1" aria-label="Less${what}"${least ? ' disabled' : ''}>−</button>${box}<button type="button" data-act="${act}" data-k="${k}1" aria-label="More${what}">+</button></div>`;

function amountHtml(d: Draft, fid: number | string | null) {
  if (d.items) {
    const rows = d.items
      .map(([id, g], i) => {
        const f = PLAN_FOODS[String(id)],
          name = f.l[0].toUpperCase() + f.l.slice(1);
        return `<li class="airow"><div class="aih"><span><b>${esc(name)}</b><small class="num" data-ep="${i}">${esc(piecesOf(id, g))}</small></span>${
          d.items!.length > 1 ? `<button type="button" class="x sm" data-act="eirm" data-k="${i}" data-f="${esc(String(id))}" aria-label="Remove ${esc(f.l)}">${xSvg}</button>` : ''
        }</div>
        <div class="aiq">${stepper('eistep', `<input data-ei="${i}" type="number" inputmode="decimal" min="1" step="any" aria-label="${esc(name)} in grams" value="${noItem === i ? '' : g}">`, `${i}|`, `: ${esc(f.l)}`, nextItem(id, g, -1) <= 0)}
        <span class="num aik" data-eg="${i}">${itemGives(id, g)}</span></div></li>`;
      })
      .join('');
    return `<h3 class="eh">What was in it, in grams</h3><ul class="ailist">${rows}</ul>
    <label class="eamt" for="eg">All of it (g)</label>${stepper('estep', `<input id="eg" type="number" inputmode="decimal" min="1" step="any" value="${noAmount ? '' : d.g}">`)}`;
  }
  if (d.g) {
    const por = portionsOf(fid);
    const chips = por.length
      ? `<div class="chips wrapc" role="group" aria-label="Portions">${por.map(([l, g]) => `<button type="button" class="chip" data-act="epor" data-k="${g}" aria-pressed="${Math.abs((d.g ?? 0) - g) < 0.05}">${chipText(l, g)}</button>`).join('')}</div>`
      : '';
    return `<label class="eamt" for="eg">Amount (g)</label>
    ${stepper('estep', `<input id="eg" type="number" inputmode="decimal" min="1" step="any" value="${noAmount ? '' : d.g}">`)}
    ${chips}`;
  }
  return '<p class="note" style="margin:12px 0 4px">Logged without a weight. If you had more or less, type the numbers.</p>';
}

function body() {
  const d = D;
  const hit = d && findEntry(d.id);
  if (!d || !hit) return '<p class="empty">This food no longer exists.</p>';
  const t = today();
  return `${unsavedHtml('food')}<form data-form="esave" class="ef" novalidate>
  ${withPic(`<div class="card aitot" id="esum">${sumHtml(d)}</div>`, photo || lineUrl(hit.e))}
  <label>Name<input name="name" maxlength="80" autocomplete="off" value="${esc(d.name)}"></label>
  ${amountHtml(d, hit.e.fid)}
  <h3 class="eh">Nutrition</h3>
  <div class="evals">${MAIN.map((k) => field(d, k)).join('')}</div>
  <details class="emore"><summary>More nutrients</summary><div class="evals">${MORE.map((k) => field(d, k)).join('')}</div></details>
  ${d.items ? '<p class="note" style="margin-top:6px">These update when you change a food above.</p>' : ''}
  ${d.est ? `<p class="note" style="margin-top:6px">${esc(estNote(d.est))}</p>` : ''}
  <h3 class="eh">Meal</h3>
  <div class="chips wrapc" role="group" aria-label="Meal">${SLOTS.map((s) => `<button type="button" class="chip" data-act="emeal" data-k="${s}" aria-pressed="${s === d.slot}">${SLOT_NAME[s]}</button>`).join('')}</div>
  <div class="ewhen"><label>Date<input name="date" type="date" value="${d.date}" min="${addDays(t, -EDIT_DAYS_BACK)}" max="${t}" required></label><label>Time<input name="time" type="time" value="${d.time}" required></label></div>
  <div class="esave"><button class="btn wide">Save changes</button></div>
  <div class="row eacts"><button type="button" class="ghost" data-act="eagain">Log again today</button><button type="button" class="ghost danger" data-act="edel">${isArmed('edel') ? 'Tap again to delete' : 'Delete'}</button></div>
  </form>`;
}

sheetView('edit', () => ({ title: 'Edit food', sub: D ? esc(timeLabel(D.time)) : undefined, body: body() }));

/** The time under the sheet's title. */
function showTime() {
  const sub = $('.sheet-h p');
  if (sub && D) sub.textContent = timeLabel(D.time);
}

/** After typing: bring the other boxes and the summary up to date without redrawing the box being typed in. */
function refresh(skip?: Element | null) {
  if (!D) return;
  const d = D;
  const sum = $('#esum');
  if (sum) sum.innerHTML = sumHtml(d);
  d.items?.forEach(([id, g], i) => {
    const box = $<HTMLInputElement>(`.ef [data-ei="${i}"]`),
      n = $(`.ef [data-ep="${i}"]`),
      v = $(`.ef [data-eg="${i}"]`);
    if (box && box !== skip) box.value = String(g);
    if (n) n.textContent = noItem === i ? '' : piecesOf(id, g);
    if (v) v.innerHTML = itemGives(id, g);
  });
  const all = $<HTMLInputElement>('.ef #eg');
  if (d.items && all && all !== skip) all.value = String(d.g);
  document.querySelectorAll<HTMLInputElement>('.ef [data-nk]').forEach((el) => {
    if (el !== skip) el.value = shown(d, el.dataset.nk as NKey);
  });
}

if (typeof document !== 'undefined') {
  const onInput = (e: Event) => {
    const t = e.target as HTMLInputElement;
    if (!D || !t.closest?.('.ef')) return;
    if (t.name === 'name') D.name = t.value;
    else if (t.name === 'date') {
      // A food put in another meal takes that meal's time on the new day, unless a time was typed in.
      setDate(D, t.value, timeTouched);
      const box = $<HTMLInputElement>('.ef input[name=time]');
      if (box && box.value !== D.time) box.value = D.time;
      showTime();
      refresh();
    } else if (t.name === 'time') {
      D.time = t.value;
      timeTouched = true;
      showTime();
    } else if (t.id === 'eg') {
      const g = typedGrams(t.value);
      noAmount = !g;
      if (D.items) {
        // A food that falls under a gram on the way ("2" of "250") comes back with the next figure: the list is drawn again then.
        const had = D.items.length;
        before ??= D.items.map(([id, x]) => [id, x]);
        if (g) setTotal(D, g, before);
        noItem = -1;
        if (D.items.length !== had) {
          const list = $('.ef .ailist'),
            made = document.createElement('div');
          made.innerHTML = amountHtml(D, null);
          list?.replaceWith(made.querySelector('.ailist')!);
        }
      } else if (g) setGrams(D, g);
      refresh(t);
      if (g)
        document.querySelectorAll('[data-act=epor]').forEach((c) => c.setAttribute('aria-pressed', String(Math.abs(+(c as HTMLElement).dataset.k! - g) < 0.05)));
    } else if (t.dataset.ei) {
      const i = +t.dataset.ei,
        g = typedGrams(t.value);
      noItem = g ? -1 : i;
      before = undefined;
      if (g) {
        setItem(D, i, g);
        noAmount = false;
      }
      refresh(t);
    } else if (t.dataset.nk) {
      // An emptied box is a number that is not known; the calories have to be there to save.
      setValue(D, t.dataset.nk as NKey, num(t.value));
      typedMain ||= MAIN.includes(t.dataset.nk as NKey);
      refresh(t);
    }
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);
}

/** What is wrong with the numbers on screen, or ''. A food that never had calories does not need them now. */
function issue(d: Draft): string {
  const kcal = d.v[I.kcal];
  const item = d.items ? (noItem >= 0 ? gramsIssue(null) : d.items.map((x) => gramsIssue(x[1])).find(Boolean)) : '';
  return item || (d.g && gramsIssue(noAmount ? null : d.g)) || (start?.v[I.kcal] != null || kcal != null ? kcalIssue(kcal) : '') || (typedMain ? macroIssue(d.v, d.g) : '');
}

/** The box a reason is about: the amount, the calories, or the last of protein, carbs and fat. */
const spotOf = (why: string) => (!D ? undefined : D.items && why === gramsIssue(noItem >= 0 ? null : Math.max(...D.items.map((x) => x[1]))) ? `.ef [data-ei="${noItem >= 0 ? noItem : D.items.findIndex((x) => gramsIssue(x[1]))}"]` : why === gramsIssue(noAmount ? null : D.g) ? '#eg' : why === kcalIssue(D.v[I.kcal]) ? '.ef [data-nk="kcal"]' : why === macroIssue(D.v, D.g) ? '.ef [data-nk="fat"]' : '.ef [name="time"]');

/** Runs a change on the draft, then redraws the sheet. An emptied amount stays empty unless the change is the amount. */
function change(fn: (d: Draft) => void, amount = true) {
  if (!D) return;
  if (amount) {
    noAmount = false;
    noItem = -1;
    before = undefined;
  }
  fn(D);
  disarm('edel');
  haptic('tap');
  renderSheet();
}

act({
  // The step is worked out from the amount at the tap: one typed in since the sheet was drawn has a step of its own.
  estep: (k) => change((d) => setGrams(d, stepAmount({ portions: [] }, d.g ?? 0, +k))),
  epor: (k) => change((d) => setGrams(d, +k)),
  eistep(k) {
    const [i, way] = k.split('|').map(Number);
    change((d) => {
      const it = d.items?.[i],
        g = it ? nextItem(it[0], it[1], way) : 0;
      if (g > 0) setItem(d, i, g);
    });
  },
  eirm: (k) => change((d) => setItem(d, +k, 0)),
  emeal: (k) => change((d) => setSlot(d, k as Slot, timeTouched), false),
  edel() {
    if (!D || !arm('edel', drawSheet('edit', '[data-act="edel"]'))) return;
    removeEntry(D.id);
    save();
    done();
    toast('Deleted');
  },
  efav() {
    const hit = D && findEntry(D.id);
    if (changed()) return refuse('Save your changes first');
    if (hit) favTap([hit.e], entryName(hit.e));
  },
  eagain() {
    const wrong = D && issue(D);
    if (wrong) return refuse(wrong, spotOf(wrong));
    // What is on screen is logged, changes included; the food it came from stays as it was saved.
    const copy = D && againFrom(D, today());
    if (!copy) return;
    haptic('success');
    save();
    done();
    toast(copy.g ? `Logged again today, ${grams(copy.g)}` : 'Logged again today');
  },
});

forms({
  esave() {
    if (!D) return closeSheet();
    const moved = D.date !== D.from || D.slot !== findEntry(D.id)?.e.slot;
    const err = issue(D) || applyDraft(D, today());
    if (err) return refuse(err, spotOf(err));
    haptic('success');
    save();
    const { date, slot, from } = D;
    done();
    toast(moved ? `Moved to ${movedLabel(slot, date, from, today())}` : 'Saved');
  },
});
