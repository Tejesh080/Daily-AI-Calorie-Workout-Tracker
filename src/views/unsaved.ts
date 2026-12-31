import { act, openSheet, renderSheet, setCloseGuard } from '../app';
import { $ } from '../util';

// "Leave without saving?": Edit food and Edit meal save nothing until their button is tapped, and what lies on the thali is in no log yet, so closing
// such a sheet asks first, whichever way it is closed (the X, the background, Escape, Android's back).

/** Whether something in the open sheet is not saved yet, and how to leave the sheet without it. */
let guard: { changed: () => boolean; leave: () => void } | null = null;
/** The question is on the screen. */
let asking = false;
/** What had focus when it was asked, to go back to. */
let wasFocus = '';

/** Opens a sheet that asks before it closes while `changed()` says that something in it is not saved. */
export function openAsking(k: string, changed: () => boolean, leave: () => void) {
  guard = { changed, leave };
  asking = false;
  openSheet(k);
  setCloseGuard(allowClose);
}

/** The question while it is asked, for the top of a sheet or in place of its main button: what is lost, and the two ways on. */
export const askHtml = (ask: string, why: string, keep: string, go: string) =>
  asking
    ? `<div class="card ediscard" role="group" aria-labelledby="edq"><b id="edq">${ask}</b><span class="note">${why}</span><div class="row"><button type="button" class="ghost" data-act="ekeep">${keep}</button><button type="button" class="ghost danger" data-act="ediscard">${go}</button></div></div>`
    : '';
/** The same for a food or a meal that was changed. */
export const unsavedHtml = (what: string) => askHtml('Leave without saving?', `Your changes to this ${what} aren’t saved yet.`, 'Keep editing', 'Leave');

/** The main button of such a sheet, at its foot, and the question in its place while it is asked. It belongs to the form with this id. */
export const saveFoot = (form: string, what: string) => `<div class="fput">${unsavedHtml(what) || `<button class="btn wide" form="${form}">Save changes</button>`}</div>`;

function allowClose(el: HTMLElement | null): boolean {
  if (!guard?.changed()) return true;
  if (asking) keepEditing();
  else {
    wasFocus = el?.id ? `#${el.id}` : el?.dataset?.nk ? `[data-nk="${el.dataset.nk}"]` : el?.getAttribute?.('name') ? `[name="${el.getAttribute('name')}"]` : '';
    asking = true;
    renderSheet();
    const b = $('.sheet-b'),
      keep = $<HTMLElement>('[data-act="ekeep"]');
    if (b?.contains(keep)) b.scrollTop = 0; // at the foot of the sheet it is in sight wherever the page stands
    keep?.focus({ preventScroll: true });
  }
  return false;
}
function keepEditing() {
  asking = false;
  renderSheet();
  if (wasFocus) $<HTMLElement>(wasFocus)?.focus({ preventScroll: true });
}

act({
  ekeep: () => keepEditing(),
  ediscard() {
    const leave = guard?.leave;
    guard = null; // nothing left to ask about
    asking = false;
    leave?.();
  },
});
