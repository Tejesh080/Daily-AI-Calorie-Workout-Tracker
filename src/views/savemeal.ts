import { S, closeSheet, forms, openSheet, save, sheetView, toast } from '../app';
import { entryName } from '../foods';
import { isMade, mealLines } from '../dish';
import { peekDay, totals } from '../logic';
import { val } from '../nutrients';
import { mealFromEntries } from '../recipe';
import { SLOT_NAME, type Slot } from '../state';
import { esc, fmt, grams, uid } from '../util';
import { haptic } from '../native';
import { refuse } from '../feedback';

// Save the foods logged in one meal as a single meal of your own, to log again in one tap.

let date = '';
let slot: Slot = 'l';
const entries = () => (peekDay(date)?.e ?? []).filter((e) => e.slot === slot);

export function openSaveMeal(d: string, s: Slot) {
  date = d;
  slot = s;
  openSheet('savemeal');
  setTimeout(() => document.querySelector<HTMLInputElement>('form[data-form=savemeal] input')?.focus(), 80);
}

sheetView('savemeal', () => {
  const es = entries(),
    t = totals(es);
  // A meal that has a name keeps it, when it is all there is.
  const [one, more] = mealLines(es),
    name = one?.dish && !more && !isMade(one.dish) ? one.dish.n : '';
  return {
    title: 'Save as meal',
    sub: 'Log it again in one tap',
    body: `<div class="card"><ul class="list">${es.map((e) => `<li class="row sb"><span>${esc(entryName(e))}${e.g ? `<br><small class="num">${grams(e.g)}</small>` : ''}</span><span class="num">${fmt(val(e.v, 'kcal'))} kcal</span></li>`).join('')}</ul></div>
    <p class="note num" style="margin:10px 0 0">${fmt(val(t, 'kcal'))} kcal, ${Math.round(val(t, 'protein'))} g protein in all</p>
    <form data-form="savemeal" class="form" style="margin-top:12px" novalidate><label class="full">Name this meal<input name="name" maxlength="60" required autocomplete="off" value="${esc(name)}" placeholder="e.g. Usual ${SLOT_NAME[slot].toLowerCase()}"></label><button class="btn wide full">Save meal</button></form>`,
  };
});

forms({
  savemeal(f) {
    const name = String(new FormData(f).get('name') || '');
    const meal = mealFromEntries('u-' + uid(), name, entries());
    if (!meal) return refuse('Give the meal a name');
    S.myFoods.unshift(meal);
    save();
    closeSheet();
    haptic('success');
    toast('Saved to your meals');
  },
});
