import { estNote } from '../estimate';
import { S, act, arm, closeSheet, disarm, drawSheet, forms, isArmed, openSheet, render, renderSheet, save, setCloseGuard, sheet, sheetView, toast } from '../app';
import { EDIT_DAYS_BACK, againFrom, applyDraft, draftChanged, draftOf, scaleDraft, snapshotDraft, setDate, setGrams, setItem, setSlot, setValue, type Draft } from '../entryedit';
import { chipLabel, getFood, stepAmount } from '../foods';
import { findEntry, removeEntry } from '../logic';
import { factLine, gramsIssue, kcalIssue, macroFacts, movedLabel, typedGrams } from '../foodlog';
import { I, META, val, type NKey } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { PLAN_FOODS } from '../data/plan';
import { $, addDays, dayWord, esc, fmt, grams, num, timeLabel, today, withUnits } from '../util';
import { haptic } from '../native';
import { refuse } from '../feedback';

// The sheet for changing a food after it was logged: its name, how much, what was in a plan meal,
// calories and macros, which meal, and the day and time. Nothing is saved until "Save changes".

let D: Draft | null = null;
/** The Time box was typed in, so changing the meal keeps that time. */
let timeTouched = false;
/** The Amount box was emptied: there is no amount to save until one is typed or a button sets it. */
let noAmount = false;
/** The sheet this one was opened from (the food log), to go back to when done. */
let back: string | null = null;
/** The draft as it was when the sheet opened, to tell whether anything changed. */
let start: Draft | null = null;
/** The "Discard changes?" panel is showing. */
let asking = false;
/** What had focus when the panel opened, to go back to. */
let wasFocus = '';

/** Asked when the sheet is about to close: with changes, shows the question instead of closing. */
function allowClose(): boolean {
  // A food that is gone (an Undo, or sync) leaves nothing to ask about, and the question's buttons are not drawn.
  if (!D || !start || !findEntry(D.id) || !draftChanged(start, D)) return true;
  if (asking) keepEditing();
  else {
    const el = document.activeElement as HTMLElement | null;
    wasFocus = el?.id ? `#${el.id}` : el?.dataset?.nk ? `[data-nk="${el.dataset.nk}"]` : el?.getAttribute?.('name') ? `[name="${el.getAttribute('name')}"]` : '';
    asking = true;
    renderSheet();
    const b = $('.sheet-b');
    if (b) b.scrollTop = 0;
    $<HTMLElement>('[data-act="ekeep"]')?.focus({ preventScroll: true });
  }
  return false;
}
function keepEditing() {
  asking = false;
  renderSheet();
  if (wasFocus) $<HTMLElement>(wasFocus)?.focus({ preventScroll: true });
}
function leave() {
  start = null; // nothing left to ask about
  done();
}

export function openEntry(id: string) {
  const hit = findEntry(id);
  D = hit ? draftOf(hit.date, hit.e) : null;
  disarm('edel');
  timeTouched = noAmount = asking = false;
  start = D && snapshotDraft(D);
  back = sheet && sheet !== 'edit' ? sheet : null;
  openSheet('edit');
  setCloseGuard(allowClose);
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
const FRACTIONS: [number, string][] = [
  [0.5, '× ½'],
  [0.75, '× ¾'],
  [1.5, '× 1½'],
  [2, '× 2'],
];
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
  return `<small>${esc(when)}</small><p class="hnum num"><span class="big">${noAmount ? '–' : fmt(val(d.v, 'kcal'))}</span><small> kcal</small></p>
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

/** What + and − change a plan meal's item by: one piece, or 10 g. */
const itemStep = (id: number | string) => PLAN_FOODS[String(id)].u?.[0] ?? 10;

function amountHtml(d: Draft, fid: number | string | null) {
  const fractions = `<div class="chips amt" role="group" aria-label="Change the amount">${FRACTIONS.map(([f, l]) => `<button type="button" class="chip" data-act="escale" data-k="${f}">${l}</button>`).join('')}</div>`;
  if (d.items) {
    const rows = d.items
      .map(([id, g], i) => {
        const f = PLAN_FOODS[String(id)];
        const step = itemStep(id);
        const count = f.u ? Math.max(1, Math.round(g / f.u[0])) : 0;
        const name = f.l[0].toUpperCase() + f.l.slice(1);
        const amount = f.u ? `<b>${count} ${count === 1 ? f.u[1] : f.u[2]}</b><small>${fmt(g)} g</small>` : `<b>${fmt(g)} g</b>`;
        const kcal = ((f.v[0] ?? 0) * g) / 100,
          protein = ((f.v[1] ?? 0) * g) / 100;
        return `<li class="airow"><div class="aih"><span><b>${esc(name)}</b></span>${
          d.items!.length > 1 ? `<button type="button" class="x sm" data-act="eirm" data-k="${i}" data-f="${esc(String(id))}" aria-label="Remove ${esc(f.l)}">${xSvg}</button>` : ''
        }</div>
        <div class="aiq"><div class="stepper" role="group" aria-label="Amount of ${esc(f.l)}"><button type="button" data-act="eistep" data-k="${i}|-1" aria-label="Less" ${g - step <= 0 ? 'disabled' : ''}>−</button><span class="num">${amount}</span><button type="button" data-act="eistep" data-k="${i}|1" aria-label="More">+</button></div>
        <span class="num aik"><b>${fmt(kcal)}</b><small>kcal, ${Math.round(protein)}&nbsp;g protein</small></span></div></li>`;
      })
      .join('');
    return `<h3 class="eh">What was in it</h3><ul class="ailist">${rows}</ul><p class="note" style="margin:0 0 4px">Whole meal</p>${fractions}`;
  }
  if (d.g) {
    const por = portionsOf(fid);
    const chips = por.length
      ? `<div class="chips wrapc" role="group" aria-label="Portions">${por.map(([l, g]) => `<button type="button" class="chip" data-act="epor" data-k="${g}" aria-pressed="${Math.abs((d.g ?? 0) - g) < 0.05}">${esc(withUnits(chipLabel(l, g)))} <small>${grams(g)}</small></button>`).join('')}</div>`
      : '';
    return `<label class="eamt" for="eg">Amount (g)</label>
    <div class="estep"><button type="button" data-act="estep" data-k="-1" aria-label="Less">−</button><input id="eg" type="number" inputmode="decimal" min="1" step="any" value="${noAmount ? '' : d.g}"><button type="button" data-act="estep" data-k="1" aria-label="More">+</button></div>
    ${chips}${fractions}`;
  }
  return `<p class="note" style="margin:12px 0 4px">Logged without a weight${d.serv !== 1 ? `, and now counted ${d.serv} times` : ''}. Choose how much of it you had, or type the numbers.</p>${fractions}`;
}

function body() {
  const d = D;
  const hit = d && findEntry(d.id);
  if (!d || !hit) return '<p class="empty">This food no longer exists.</p>';
  const t = today();
  const ask = asking
    ? `<div class="card ediscard" role="group" aria-labelledby="edq"><b id="edq">Leave without saving?</b><span class="note">Your changes to this food aren’t saved yet.</span><div class="row"><button type="button" class="ghost" data-act="ekeep">Keep editing</button><button type="button" class="ghost danger" data-act="ediscard">Leave</button></div></div>`
    : '';
  return `${ask}<form data-form="esave" class="ef" novalidate>
  <div class="card aitot" id="esum">${sumHtml(d)}</div>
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
      if (g) setGrams(D, g);
      refresh();
      if (g)
        document.querySelectorAll('[data-act=epor]').forEach((c) => c.setAttribute('aria-pressed', String(Math.abs(+(c as HTMLElement).dataset.k! - g) < 0.05)));
    } else if (t.dataset.nk) {
      // An emptied box is a number that is not known; the calories have to be there to save.
      setValue(D, t.dataset.nk as NKey, num(t.value));
      refresh(t);
    }
  };
  document.addEventListener('input', onInput);
  document.addEventListener('change', onInput);
}

/** What is wrong with the numbers on screen, or ''. A food that never had calories does not need them now. */
function issue(d: Draft): string {
  const kcal = d.v[I.kcal];
  return (d.g && !d.items && gramsIssue(noAmount ? null : d.g)) || (start?.v[I.kcal] != null || kcal != null ? kcalIssue(kcal) : '');
}

/** Runs a change on the draft, then redraws the sheet. An emptied amount stays empty unless the change is the amount. */
function change(fn: (d: Draft) => void, amount = true) {
  if (!D) return;
  if (amount) noAmount = false;
  fn(D);
  disarm('edel');
  haptic('tap');
  renderSheet();
}

act({
  ekeep: () => keepEditing(),
  ediscard: () => leave(),
  // The step is worked out from the amount at the tap: one typed in since the sheet was drawn has a step of its own.
  estep: (k) => change((d) => setGrams(d, stepAmount({ portions: [] }, d.g ?? 0, +k))),
  epor: (k) => change((d) => setGrams(d, +k)),
  escale: (k) => change((d) => scaleDraft(d, +k)),
  eistep(k) {
    const [i, way] = k.split('|').map(Number);
    change((d) => d.items?.[i] && setItem(d, i, d.items[i][1] + way * itemStep(d.items[i][0])));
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
  eagain() {
    const wrong = D && issue(D);
    if (wrong) return refuse(wrong);
    // What is on screen is logged, changes included; the food it came from stays as it was saved.
    const copy = D && againFrom(D, today());
    if (!copy) return;
    haptic('press');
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
    if (err) return refuse(err);
    haptic('success');
    save();
    const { date, slot, from } = D;
    done();
    toast(moved ? `Moved to ${movedLabel(slot, date, from, today())}` : 'Saved');
  },
});
