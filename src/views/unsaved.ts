import { act, closeSheet, drawFoot, openSheet, redrawing, renderSheet, setCloseGuard } from '../app';
import { $ } from '../util';

// "Leave without saving?": Edit food and Edit meal save nothing until their button is tapped, and what lies on the thali is in no log yet, so closing
// such a sheet asks first, whichever way it is closed (the X, the background, Escape, Android's back).

/** Whether something in the open sheet is not saved yet, and how to leave the sheet without it. */
let guard: { changed: () => boolean; leave: () => void } | null = null;
/** The question is on the screen. */
let asking = false;
/** Something else wants the sheet's place: it asks also where the X would close without a word. */
let wanted = false;
/** What had focus when it was asked, to go back to. */
let wasFocus = '';
/** The sheet is being drawn for the question itself. */
let drawing = false;

/** Draws the sheet with the question or without it. Its body stays the one that was there, so every box keeps what is typed in it. */
function redraw() {
  const body = $('#sheet .sheet-b'),
    at = body?.scrollTop ?? 0;
  drawing = true;
  renderSheet();
  drawing = false;
  const now = $('#sheet .sheet-b');
  if (!body || !now || now === body) return;
  now.replaceWith(body);
  body.scrollTop = at;
}

// The question is about what stood there when it was asked. Once the sheet shows anything else, or something was done in it, it
// is gone and the sheet's button is back (31 December 2026: it stood over an empty thali, and over food added with Enter). Every
// screen of a sheet is drawn by renderSheet(), and what changes where it stands begins with a tap, a letter or Enter.
redrawing.push(() => void (drawing || (asking = wanted = false)));
/** The taps that answer the question, or close the sheet, which answers it too. */
const ANSWERS = ['ekeep', 'ediscard', 'closesheet', 'sheetbg'];
function movedOn(e: Event) {
  const at = e.target as HTMLElement;
  if (!asking || !at.closest?.('#sheet')) return;
  const tapped = e.type === 'click' ? at.closest<HTMLElement>('[data-act]')?.dataset.act : '';
  if (e.type === 'click' && (!tapped || ANSWERS.includes(tapped))) return;
  // Enter as it is let go: with the button back while it goes down, the browser would press it.
  if (e.type === 'keyup' && !((e as KeyboardEvent).key === 'Enter' && /^(INPUT|SELECT)$/.test(at.tagName))) return;
  asking = wanted = false;
  drawFoot();
}
// Before the tap or the letter is handled, which may bring the sheet's button up to date.
if (typeof document !== 'undefined') for (const type of ['click', 'input', 'change', 'submit', 'keyup']) document.addEventListener(type, movedOn, true);

/** Opens a sheet that asks before it closes while `changed()` says that something in it is not saved. */
export function openAsking(k: string, changed: () => boolean, leave: () => void) {
  guard = { changed, leave };
  asking = wanted = false;
  openSheet(k);
  setCloseGuard(allowClose);
}

/** The question while it is asked, in place of a sheet's main button (the body is not drawn again for it): what is lost, and the two ways on. */
export const askHtml = (ask: string, why: string, keep: string, go: string) =>
  asking
    ? `<div class="card ediscard" role="group" aria-labelledby="edq"><b id="edq">${ask}</b><span class="note">${why}</span><div class="row"><button type="button" class="ghost" data-act="ekeep">${keep}</button><button type="button" class="ghost danger" data-act="ediscard">${go}</button></div></div>`
    : '';
/** The same for a food or a meal that was changed. */
export const unsavedHtml = (what: string) => askHtml('Leave without saving?', `Your changes to this ${what} aren’t saved yet.`, 'Keep editing', 'Leave');

/** The main button of such a sheet, at its foot, and the question in its place while it is asked. It belongs to the form with this id. */
export const saveFoot = (form: string, what: string) => `<div class="fput">${unsavedHtml(what) || `<button class="btn wide" form="${form}">Save changes</button>`}</div>`;

function allowClose(el: HTMLElement | null): boolean {
  if (!wanted && !guard?.changed()) return true;
  if (asking) keepEditing();
  else {
    wasFocus = el?.id ? `#${el.id}` : el?.dataset?.nk ? `[data-nk="${el.dataset.nk}"]` : el?.getAttribute?.('name') ? `[name="${el.getAttribute('name')}"]` : '';
    asking = true;
    redraw();
    const b = $('.sheet-b'),
      keep = $<HTMLElement>('[data-act="ekeep"]');
    if (b?.contains(keep)) b.scrollTop = 0; // at the foot of the sheet it is in sight wherever the page stands
    keep?.focus({ preventScroll: true });
  }
  return false;
}
export function askToClose() {
  wanted = true;
  closeSheet();
}
function keepEditing() {
  asking = wanted = false;
  redraw();
  const box = wasFocus ? $<HTMLElement>(wasFocus) : null;
  if (!box) return;
  box.dataset.back = ''; // the cursor comes back to a half-typed number: do not select it (main.ts)
  box.focus({ preventScroll: true });
  delete box.dataset.back;
}

act({
  ekeep: () => keepEditing(),
  ediscard() {
    const leave = guard?.leave;
    guard = null; // nothing left to ask about
    asking = wanted = false;
    leave?.();
  },
});
