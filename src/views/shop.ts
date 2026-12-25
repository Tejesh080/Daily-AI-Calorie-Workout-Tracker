import { emptyState } from '../illustrations';
import { S, act, forms, render, save, toast, view } from '../app';
import { addDays, backSvg, copyOf, currencySymbol, cut, daySpan, esc, hash, money, num, sum, tickSvg, today, uid, withUnits } from '../util';
import { storesFor, weeklyCost, type ShopItem } from '../data/shop';
import { KITCHEN_GROUPS, OWN_GROUP, keptLines, kitchenGroup, mergePlanItems, planLine, planShopItems, typedUnits } from '../data/groceries';
import { following, plannedDay } from '../mealplan';
import { dietOf } from '../nutrients';
import { haptic, shareText } from '../native';
import { flashLater, tw, twAttr } from '../motion';
import { refuse } from '../feedback';

let editing: string | null = null;

const aud = () => S.prefs.currency === 'AUD';
/** Weekly amounts in whole rupees (pro-rated costs would otherwise show paise); dollars keep cents. */
const wk = (n: number) => money(aud() ? n : Math.round(n));
/**
 * A price the person typed in (saving an item records the date, `checked`). The list never shows or adds up a price
 * the app guessed: there are no live prices, and a wrong price is worse than none (product plan, 21 December 2026).
 */
export const ownPrice = (i: ShopItem) => !!i.checked && weeklyCost(i) > 0;
/** The week's cost from the person's own prices only. */
const total = () => sum(S.shop.items.filter(ownPrice), weeklyCost);
/** The same in words, with how many prices it comes from: what 5 items cost is not what the week costs. */
const costWords = (priced: number) => `About ${wk(total())} a week from the ${priced === 1 ? 'price' : `${priced} prices`} you added`;
/** The seven days a list is for that was made on `day`: the same seven My plan shows on that day. */
const daysOf = (day: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(day, i));
/** What is planned for those days, as one short word: it changes with any dish. Taken from the dishes, not from the save. */
export const planDishes = (day: string) => hash(daysOf(day).flatMap((d) => plannedDay(d).map((x) => x?.name ?? '')).join('|'));
const anyPlanned = (day: string) => daysOf(day).some((d) => plannedDay(d).some(Boolean));
/** What a list made for the seven days from `day` is worked out from. */
const planFrom = (day: string): NonNullable<typeof S.shop.plan> => ({ week: day, diet: dietOf(S.profile ?? {}), kcal: S.targets.kcal, dishes: planDishes(day) });
/**
 * How the plan's lines stand to the meal plan: right, made for a plan that was changed since, for days that are over, or
 * from a version that did not note enough (`old`). Null when the list has none, and when no plan is followed: then
 * nothing is out of date.
 */
function planState(): 'now' | 'changed' | 'over' | 'old' | null {
  if (!following() || !S.shop.items.some(planLine)) return null;
  const p = S.shop.plan;
  if (!p?.dishes) return 'old';
  if (addDays(p.week, 6) < today()) return 'over';
  const n = planFrom(p.week);
  return p.diet !== n.diet || p.kcal !== n.kcal || p.dishes !== n.dishes ? 'changed' : 'now';
}
/** The days the list is for, in words. */
const listDays = () => daySpan(S.shop.plan!.week, addDays(S.shop.plan!.week, 6));

function editor(it: ShopItem) {
  const v = it;
  const mixed = it.pack == null;
  const cs = currencySymbol();
  const per = (it.unit || '').replace('/', '') || 'pack';
  return `<form class="edit" data-form="shopitem" data-k="${esc(v.id)}" novalidate>
  <label>Item<input name="name" required maxlength="60" value="${esc(v.name)}"></label>
  <input type="hidden" name="store" value="${esc(v.store)}">
  <label>Product or pack<input name="product" maxlength="80" value="${esc(v.product)}"></label>
  <label>Weekly amount<input name="qty" maxlength="40" value="${esc(v.qty)}" placeholder="e.g. 500 g"></label>
  ${
    mixed
      ? `<label>What you pay a week (${cs})<input name="weekly" type="number" inputmode="decimal" step="any" min="0" value="${ownPrice(v) ? (v.weekly ?? 0).toFixed(2) : ''}"></label>`
      : `<label>Price you pay (${cs} per ${esc(per)})<input name="pack" type="number" inputmode="decimal" step="any" min="0" value="${ownPrice(v) && v.pack ? v.pack : ''}" placeholder="e.g. ${per === 'kg' ? '450' : '60'}"></label>
  ${/* a plan line costs by its amount, as the plan has it or as typed */ planLine(v) ? `<input type="hidden" name="use" value="${v.use}">` : `<label>How many a week<input name="use" type="number" inputmode="decimal" step="any" min="0" value="${v.use}" required></label>`}`
  }
  <div class="row"><button class="btn">Save</button><button type="button" class="ghost" data-act="sedit" data-k="${esc(it.id)}">Cancel</button></div>
  <div class="row del"><button type="button" class="ghost danger" data-act="sdel" data-k="${esc(it.id)}">Remove from the list</button></div></form>`;
}

/** The product without the item's own name repeated in front of it ("Bananas, by the dozen" under "Bananas"). */
function productNote(it: ShopItem) {
  const p = it.product,
    n = it.name.toLowerCase();
  return p.toLowerCase().startsWith(n + ', ') ? p.slice(n.length + 2) : p;
}

function row(it: ShopItem) {
  const h = !!S.shop.have[it.id];
  const mine = ownPrice(it);
  // The amounts stand in one column, because they are what is looked for in a shop.
  return `<li class="si ${h ? 'have' : ''}" data-si="${esc(it.id)}"><button class="chk" data-act="have" data-k="${esc(it.id)}" aria-pressed="${h}" aria-label="Bought ${esc(it.name)}">${tickSvg}</button>
  <div class="st"><b>${esc(it.name)}</b>${it.product ? `<small>${esc(withUnits(productNote(it)))}</small>` : ''}</div>
  <button class="pr" data-act="sedit" data-k="${esc(it.id)}" aria-expanded="${editing === it.id}"><span class="sr">Change ${esc(it.name)}: </span>${it.qty ? `<b class="num">${esc(withUnits(it.qty))}</b><span class="sr">, </span>` : ''}${mine ? `<small class="num">${wk(weeklyCost(it))}</small>` : '<small class="ask">Add price</small>'}</button>
  ${editing === it.id ? editor(it) : ''}</li>`;
}

const DIET_WORD = { veg: 'veg', egg: 'veg and egg', nonveg: 'non-veg', jain: 'Jain' } as const;
function planCard() {
  if (!S.profile) return '';
  const st = planState();
  if (st === 'now') return ''; // the header says for which days, and a new one can be made from under the list
  if (st) {
    const same = st === 'changed';
    // Nothing is planned for those days any more: an update would only empty the list.
    if (!anyPlanned(same ? S.shop.plan!.week : today())) return '';
    return `<div class="card" style="margin-top:12px"><h2 class="ct">${same ? 'Your plan has changed since this list was made' : st === 'over' ? `This list was for ${listDays()}` : 'This list may be from an earlier week'}</h2>
  <p class="note">${same ? 'Updating it keeps your prices. What you need more of loses its tick.' : 'A new one clears the ticks and keeps your prices.'}</p>
  <button class="btn" data-act="splan"${same ? ' data-k="same"' : ''}>${same ? 'Update the list' : 'List the next 7 days'}</button></div>`;
  }
  // Lines from a plan that has ended, or things of their own: a list that is in use is left alone.
  if (!following()) return S.shop.items.length ? '' : `<div class="card">${emptyState('bag', 'Start a meal plan to list its groceries here, or add what you need below.', { label: 'See meal plans', act: 'openplan' })}</div>`;
  if (!anyPlanned(today())) return `<div class="card">${emptyState('bag', 'Nothing is planned for the next 7 days.', { label: 'Open my plan', act: 'openplan' })}</div>`;
  return `<div class="card">${emptyState('bag', `A week of groceries for your ${DIET_WORD[dietOf(S.profile)]} plan, in amounts you can buy.`, { label: 'Make my list', act: 'splan', main: true })}</div>`;
}

/** The list's lines in kitchen groups: each group with its lines, in the order of KITCHEN_GROUPS, the person's own last. */
function grouped(items: ShopItem[]): [string, ShopItem[]][] {
  return [...KITCHEN_GROUPS.map(([g]) => g), OWN_GROUP].map((g): [string, ShopItem[]] => [g, items.filter((i) => kitchenGroup(i.id) === g)]).filter(([, its]) => its.length);
}

/**
 * The list as plain text for sharing (WhatsApp and the like): what is still to buy, by kitchen group (everything when all
 * is bought). The cost is of the lines that are sent, and says so when some of them have no price.
 */
export function shopText() {
  const items = S.shop.items,
    left = items.filter((i) => !S.shop.have[i.id]),
    lines = left.length ? left : items,
    priced = lines.filter(ownPrice);
  const out = ['Groceries'];
  for (const [g, its] of grouped(lines)) out.push('', g, ...its.map((i) => `- ${[i.name, i.qty].filter(Boolean).join(', ')}`));
  if (priced.length) out.push('', `About ${wk(sum(priced, weeklyCost))} ${priced.length === lines.length ? 'in total' : `for the ${priced.length === 1 ? 'item' : `${priced.length} items`} with a price`}`);
  return out.join('\n');
}

export function vShop() {
  const items = S.shop.items,
    haveN = items.filter((i) => S.shop.have[i.id]).length;
  const groups = grouped(items)
    .map(([g, its]) => `<div class="card store"><h2>${esc(g)}</h2><ul class="sil">${its.map(row).join('')}</ul></div>`)
    .join('');
  // How far through the list, and money only from the prices the person added (none guessed).
  const priced = items.filter(ownPrice).length;
  const summary = items.length
    ? `<div class="card sprog">
  <div class="sp1"><b class="num">${haveN}</b><span>of ${items.length} bought</span></div>
  <div class="prog" role="progressbar" aria-label="Items bought" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${haveN}"><i ${twAttr('shopbag')} style="${tw('shopbag', 'width', ((haveN / items.length) * 100).toFixed(1) + '%', '0%')}"></i></div>
  <small>${priced ? `${costWords(priced)}.` : 'Tap Add price on an item to see what your week costs.'}</small></div>`
    : '';
  return `<section class="wrap">${summary}
  ${planCard()}
  ${groups}
  <form class="wform shopq" data-form="shopquick" style="margin-top:14px" novalidate><label class="sr" for="shopq">Add an item</label><input id="shopq" name="name" maxlength="60" placeholder="Add an item" autocomplete="off" enterkeyhint="done"><button class="btn">Add</button></form>
  <div class="row" style="margin-top:10px">${items.length ? '<button class="ghost" data-act="sshare">Send list</button>' : ''}${haveN ? '<button class="ghost" data-act="sclear">Untick all</button>' : ''}${planState() === 'now' ? '<button class="ghost" data-act="splan">List the next 7 days</button>' : ''}${!S.mealplan && items.some(planLine) ? '<button class="ghost" data-act="splanoff">Remove the plan’s items</button>' : ''}</div></section>`;
}
/** The shopping list in one line for its card on Meals: the week's cost and how much is bought. */
export function shopLine(): string {
  const items = S.shop.items,
    haveN = items.filter((i) => S.shop.have[i.id]).length;
  if (!items.length) return following() ? 'Make a list from your meal plan' : 'Nothing on the list yet';
  const st = planState();
  if (st === 'over') return 'Time for a new list';
  if (st === 'old') return 'May be from an earlier week';
  const bought = haveN === items.length ? 'All bought' : `${haveN} of ${items.length} bought`,
    priced = items.filter(ownPrice).length;
  if (!priced) return bought;
  return `${priced === items.length ? `About ${wk(total())} a week` : costWords(priced)}, ${bought.replace('All', 'all')}`;
}
/** The line under the title: for which days the list is. */
export function shopSub(): string {
  const st = planState();
  if (st === 'now' || st === 'changed') return `For ${listDays()}`;
  return following() ? 'From your meal plan' : S.shop.items.some(planLine) ? 'From a meal plan' : 'Your own list';
}
// The shopping list belongs to Meals: its header leads back there.
view('shop', vShop, undefined, () => ({ sub: shopSub(), title: 'Groceries', extra: `<a class="pill glass back" href="#meals">${backSvg}<span class="sr">Back to </span>Meals</a>` }));

/** Undo for a one-tap change to the list: puts the list back as it was before it, ticks and all. */
function shopUndo(what: string) {
  const was = copyOf(S.shop);
  return {
    what,
    undo() {
      S.shop = was;
      haptic('tap');
      save();
      render(true);
    },
  };
}

act({
  /** Makes the list for the seven days from today, or updates it for the days it is for (`same`). */
  splan(k) {
    const had = S.shop.items.some(planLine),
      msg = had ? 'Updated from your meal plan' : 'Built from your meal plan',
      back = shopUndo(msg);
    const { items, kept = [], plan } = S.shop,
      now = planFrom(k === 'same' && plan ? plan.week : today());
    if (!anyPlanned(now.week)) return;
    // Typical prices, not checked by the user, so no date.
    const fresh = planShopItems(daysOf(now.week).map((d) => plannedDay(d).flatMap((x) => (x ? [x.meal] : []))), '', now.diet);
    S.shop.items = mergePlanItems(items, fresh, kept);
    S.shop.kept = keptLines(items, fresh, kept);
    if (!S.shop.kept.length) delete S.shop.kept;
    S.shop.plan = now;
    // A tick says that this much was bought for these days: it goes with the days, with the line, and when more is needed.
    const before = new Map(items.map((i) => [i.id, i.use]));
    const on = new Set(S.shop.items.filter((i) => !planLine(i) || (plan?.week === now.week && i.use <= (before.get(i.id) ?? 0))).map((i) => i.id));
    for (const k of Object.keys(S.shop.have)) if (!on.has(k)) delete S.shop.have[k];
    haptic('tap');
    save();
    render(true);
    toast(had ? msg : `Added ${fresh.length} items from your meal plan`, back);
  },
  /** Takes the lines of a plan that has ended off the list. Prices the person typed are kept for the next plan. */
  splanoff() {
    const msg = 'Removed the plan’s items',
      back = shopUndo(msg);
    const { items, kept = [] } = S.shop;
    S.shop.kept = keptLines(items, [], kept);
    if (!S.shop.kept.length) delete S.shop.kept;
    S.shop.items = items.filter((i) => !planLine(i));
    for (const i of items) if (planLine(i)) delete S.shop.have[i.id];
    delete S.shop.plan;
    haptic('tap');
    save();
    render(true);
    toast(msg, back);
  },
  have(k) {
    if (S.shop.have[k]) delete S.shop.have[k];
    else S.shop.have[k] = 1;
    haptic('tap');
    save();
    render(true);
  },
  sedit(k) {
    editing = editing === k ? null : k;
    render(true);
  },
  sdel(k) {
    const back = shopUndo('Removed from the list');
    S.shop.items = S.shop.items.filter((i) => i.id !== k);
    delete S.shop.have[k];
    editing = null;
    haptic('tap');
    save();
    render(true);
    toast('Removed from the list', back);
  },
  sshare: sendList,
  sclear() {
    const back = shopUndo('All unticked');
    S.shop.have = {};
    haptic('tap');
    save();
    render(true);
    toast('All unticked', back);
  },
});

/** Sends the list through the share sheet or the clipboard, and says so when it could not. */
export async function sendList(): Promise<void> {
  const r = await shareText('Groceries', shopText());
  if (r === 'copied') toast('List copied');
  else if (r === 'failed') refuse('Couldn’t copy the list');
}

/** Puts a bare item (name only, no price) on the list in the first store. False when the name is blank. */
export function quickAdd(raw: string) {
  const name = cut(raw.trim(), 60);
  if (!name) return false;
  const id = 'i-' + uid();
  S.shop.items.push({ id, name, store: storesFor(S.prefs.currency)[0], product: '', qty: '', pack: 0, use: 1 });
  haptic('tap');
  save();
  render(true);
  flashLater(() => [document.querySelector(`[data-si="${CSS.escape(id)}"]`)]);
  setTimeout(() => document.getElementById('shopq')?.focus(), 60);
  return true;
}

forms({
  shopquick(f) {
    if (!quickAdd(String(new FormData(f).get('name') || ''))) refuse('Type an item to add');
  },
  shopitem(f) {
    const d = new FormData(f);
    const id = f.dataset.k || 'i-' + uid();
    const old = S.shop.items.find((i) => i.id === id);
    const name = String(d.get('name') || '').trim();
    if (!name) return refuse('Name the item');
    const it: ShopItem = {
      id,
      name,
      store: String(d.get('store') || 'Other'),
      product: String(d.get('product') || '').trim(),
      qty: String(d.get('qty') || '').trim(),
      pack: old && old.pack == null ? null : num(d.get('pack')) ?? 0,
      use: old && old.pack == null ? 1 : typedUnits(id, String(d.get('qty') || '')) ?? num(d.get('use')) ?? 1,
      unit: old?.unit,
      checked: today(),
    };
    if (it.pack == null) it.weekly = num(d.get('weekly')) ?? 0;
    if (old) Object.assign(old, it);
    else S.shop.items.push(it);
    editing = null;
    save();
    render(true);
    haptic('success');
    toast('Saved');
  },
});
