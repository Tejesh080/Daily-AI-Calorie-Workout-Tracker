import { act, openSheet, renderSheet, setCloseGuard } from '../app';
import { $ } from '../util';

// "Leave without saving?": Edit food and Edit meal save nothing until their button is tapped, so closing one with changes
// in it asks first, whichever way it is closed (the X, the background, Escape, Android's back).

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

/** The question, for the top of the sheet while it is asked. `what` was changed: "food" or "meal". */
export const unsavedHtml = (what: string) =>
  asking
    ? `<div class="card ediscard" role="group" aria-labelledby="edq"><b id="edq">Leave without saving?</b><span class="note">Your changes to this ${what} aren’t saved yet.</span><div class="row"><button type="button" class="ghost" data-act="ekeep">Keep editing</button><button type="button" class="ghost danger" data-act="ediscard">Leave</button></div></div>`
    : '';

function allowClose(el: HTMLElement | null): boolean {
  if (!guard?.changed()) return true;
  if (asking) keepEditing();
  else {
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

act({
  ekeep: () => keepEditing(),
  ediscard() {
    const leave = guard?.leave;
    guard = null; // nothing left to ask about
    leave?.();
  },
});
