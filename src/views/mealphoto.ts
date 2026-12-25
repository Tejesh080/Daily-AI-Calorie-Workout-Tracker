import { act, arm, closeSheet, disarm, drawSheet, isArmed, openSheet, render, save, setCloseGuard, sheet, sheetView, toast } from '../app';
import { byMeal, mealLines } from '../dish';
import { entryName } from '../foods';
import { factLine, macroFacts } from '../foodlog';
import { findEntry, peekDay, totals } from '../logic';
import { val } from '../nutrients';
import { deletePhoto, photoAt, photoOf, smallPhoto } from '../photos';
import { SLOT_NAME } from '../state';
import { $, clock12, dayWord, esc, fmt, today } from '../util';
import { openDish } from './dish';
import { openEntry } from './edit';

// The photo of a meal, opened large from its small one on Today and in the food log, with what the meal gave under it.

/** The food whose photo it is, the sheet to go back to, and the large photo once it is there. */
const P = { id: '', back: null as string | null, large: '' };

/** The meal the photo is of: the foods that were read together, or the one food. */
function shown() {
  const hit = findEntry(P.id),
    m = hit && byMeal(peekDay(hit.date)?.e ?? []).find((x) => x.slot === hit.e.slot),
    line = m && mealLines(m.es).find((l) => l.es.some((e) => e.id === P.id)),
    pic = line && photoOf(line.es);
  return pic ? { date: hit!.date, line, pic, name: line.dish?.n ?? entryName(line.es[0]) } : null;
}
function done() {
  setCloseGuard(null);
  if (P.back) openSheet(P.back, true);
  else closeSheet();
}

sheetView('mealphoto', () => {
  const m = shown();
  if (!m) return { title: 'Photo', body: '<p class="empty">This photo no longer exists.</p>' };
  const { es, dish } = m.line,
    v = totals(es);
  return {
    title: esc(m.name),
    sub: esc(`${SLOT_NAME[es[0].slot]}, ${dayWord(m.date, today())} at ${clock12(es[0].t)}`),
    body: `<img class="mpl" src="${esc(P.large || smallPhoto(m.pic) || '')}" alt="Photo of ${esc(m.name)}">
  <p class="hnum num mpk"><span class="big">${fmt(val(v, 'kcal'))}</span><small> kcal</small></p><p class="akmacl num">${factLine(macroFacts(v))}</p>
  <div class="row eacts"><button class="ghost" data-act="photoedit">Edit ${dish ? 'meal' : 'food'}</button></div>
  <div class="row del"><button class="ghost danger" data-act="photodel">${isArmed('photodel') ? 'Tap again to delete' : 'Delete photo'}</button></div>`,
  };
});

act({
  photo(k) {
    Object.assign(P, { id: k, back: sheet && sheet !== 'mealphoto' ? sheet : null, large: '' });
    disarm('photodel');
    openSheet('mealphoto');
    // Closed, however that is done, it leads back to the list it was opened from.
    if (P.back) setCloseGuard(() => (done(), false));
    const pic = shown()?.pic;
    // The small one stands in its place, at its size, until the large one is there.
    if (pic)
      void photoAt(pic, 'l').then((src) => {
        const img = $<HTMLImageElement>('.mpl');
        if (!src || sheet !== 'mealphoto' || P.id !== k) return;
        P.large = src;
        if (img) img.src = src;
      });
  },
  photoedit() {
    const m = shown();
    done();
    if (!m) return;
    if (m.line.dish) openDish(m.line.dish.id);
    else openEntry(m.line.es[0].id);
  },
  photodel() {
    const m = shown();
    if (!m || !arm('photodel', drawSheet('mealphoto', '[data-act="photodel"]'))) return;
    deletePhoto(m.pic);
    save();
    done();
    render(true);
    toast('Photo deleted');
  },
});
