import { emptyState } from '../illustrations';
import { S, act, arm, drawTab, forms, isArmed, render, save, toast, view } from '../app';
import { currencySymbol, esc, money, nice, num, sum, tickSvg, today, uid } from '../util';
import { PPD, SHOP_TEMPLATE, TRIM, storesFor, weeklyCost, type ShopItem } from '../data/shop';
import { mergePlanItems, planShopItems } from '../data/groceries';
import { planWeekFor, scaledPlanDay } from '../logic';
import { dietOf } from '../nutrients';
import { haptic, shareText } from '../native';
import { flashLater, tw, twAttr } from '../motion';
import { refuse } from '../feedback';

let editing: string | null = null;

const aud = () => S.prefs.currency === 'AUD';
/** Weekly amounts in whole rupees (pro-rated costs would otherwise show paise); dollars keep cents. */
const wk = (n: number) => money(aud() ? n : Math.round(n));
const total = () => sum(S.shop.items, weeklyCost) - (aud() && S.shop.trim ? sum(TRIM, (t) => t[1]) : 0);

function editor(it: ShopItem) {
  const STORES = storesFor(S.prefs.currency);
  const v = it;
  const mixed = it.pack == null;
  const cs = currencySymbol();
  return `<form class="edit" data-form="shopitem" data-k="${esc(v.id)}">
  <label>Item<input name="name" required maxlength="60" value="${esc(v.name)}"></label>
  <label>Store<select name="store">${STORES.map((s) => `<option ${s === v.store ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
  <label>Product or pack<input name="product" maxlength="80" value="${esc(v.product)}"></label>
  <label>Weekly amount<input name="qty" maxlength="40" value="${esc(v.qty)}" placeholder="e.g. 500 g"></label>
  ${mixed ? `<label>Weekly cost (${cs})<input name="weekly" type="number" inputmode="decimal" step="any" min="0" value="${(v.weekly ?? 0).toFixed(2)}"></label>` : `<label>Pack price (${cs})<input name="pack" type="number" inputmode="decimal" step="any" min="0" value="${(v.pack ?? 0).toFixed(2)}" required></label>
  <label>Packs per week<input name="use" type="number" inputmode="decimal" step="any" min="0" value="${v.use}" required></label>`}
  <div class="row" style="align-self:end"><button class="btn blue">Save</button><button type="button" class="ghost danger" data-act="sdel" data-k="${esc(it.id)}">Delete</button></div></form>`;
}

/** The product without the item's own name repeated in front of it ("Bananas, by the dozen" under "Bananas"). */
function productNote(it: ShopItem) {
  const p = it.product,
    n = it.name.toLowerCase();
  return p.toLowerCase().startsWith(n + ', ') ? p.slice(n.length + 2) : p;
}

function row(it: ShopItem) {
  const h = !!S.shop.have[it.id];
  const unpriced = weeklyCost(it) === 0;
  return `<div class="si ${h ? 'have' : ''}" data-si="${esc(it.id)}"><button class="chk" data-act="have" data-k="${esc(it.id)}" aria-pressed="${h}" aria-label="Got ${esc(it.name)}">${tickSvg}</button>
  <div class="st"><b>${esc(it.name)}</b><small>${[esc(it.qty), it.product ? esc(productNote(it)) : '', it.checked ? `priced ${nice(it.checked)}` : ''].filter(Boolean).join(' · ')}</small></div>
  <button class="pr" data-act="sedit" data-k="${esc(it.id)}" ><span class="sr">Edit ${esc(it.name)}, </span><b>${unpriced ? 'Add price' : wk(weeklyCost(it))}</b>${unpriced ? '' : `<small>${it.pack != null ? money(it.pack) + (it.unit || ' pack') : 'a week'}</small>`}</button>
  ${editing === it.id ? editor(it) : ''}</div>`;
}

const DIET_WORD = { veg: 'veg', egg: 'veg and egg', nonveg: 'non-veg', jain: 'Jain' } as const;
function planCard() {
  if (aud() || !S.profile) return '';
  const has = S.shop.items.some((i) => i.id.startsWith('plan-'));
  if (has)
    return `<div class="row sb" style="margin-top:12px"><small>Typical Nov 2026 prices. Tap a price to change it.</small><button class="ghost sm" data-act="splan">Update from plan</button></div>`;
  return `<div class="card" style="margin-top:12px"><h2 class="ct">Shopping list from your meal plan</h2>
  ${emptyState('bag', `A week of groceries for your ${DIET_WORD[dietOf(S.profile)]} plan, with typical prices you can change.`)}
  <button class="btn" data-act="splan">Build my list</button></div>`;
}

/** The list as plain text for sharing: what is still to buy under each store (everything when all is ticked). */
export function shopText() {
  const items = S.shop.items;
  const left = items.filter((i) => !S.shop.have[i.id]);
  const use = left.length ? left : items;
  const STORES = storesFor(S.prefs.currency);
  const stores = [...STORES, ...new Set(items.map((i) => i.store).filter((s) => !STORES.includes(s)))];
  const out = ['Shopping list'];
  for (const s of stores) {
    const its = use.filter((i) => i.store === s);
    if (!its.length) continue;
    out.push('', s, ...its.map((i) => `- ${[i.name, i.qty].filter(Boolean).join(', ')}`));
  }
  if (total() > 0) out.push('', `About ${wk(total())} a week`);
  return out.join('\n');
}

export function vShop() {
  const items = S.shop.items,
    haveN = items.filter((i) => S.shop.have[i.id]).length;
  const STORES = storesFor(S.prefs.currency);
  const stores = [...STORES, ...new Set(items.map((i) => i.store).filter((s) => !STORES.includes(s)))];
  const groups = stores
    .map((s) => {
      const its = items.filter((i) => i.store === s);
      if (!its.length) return '';
      return `<div class="store"><h2>${esc(s)}<small>${its.length} item${its.length > 1 ? 's' : ''}, ${wk(sum(its, weeklyCost))} a week</small></h2>${its.map(row).join('')}</div>`;
    })
    .join('');
  // With nothing on the list yet, a ₹0 total says nothing: lead with the plan card instead.
  const summary =
    items.length || aud()
      ? `<div class="card row sb" style="align-items:flex-end">
  <div style="flex:1;min-width:0"><small>Weekly food cost</small><div class="money">${wk(total())}</div>
  ${items.length ? `<div class="prog" role="progressbar" aria-label="Items bought" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${haveN}"><i ${twAttr('shopbag')} style="${tw('shopbag', 'width', ((haveN / items.length) * 100).toFixed(1) + '%', '0%')}"></i></div>` : ''}
  <small>${haveN === items.length && items.length ? 'Everything is bought.' : `${haveN} of ${items.length} bought.`}${aud() ? ` Template prices checked ${nice(S.shop.checked, true)}.` : ''}</small></div>
  ${aud() ? `<button class="switch" data-act="trim" aria-pressed="${S.shop.trim}"><i></i><span><b>Hardcore trim</b><br><small>Save ${money(sum(TRIM, (t) => t[1]))} a week</small></span></button>` : ''}</div>`
      : '';
  return `<section class="wrap">${summary}
  ${aud() && S.shop.trim ? `<div class="card" style="margin-top:14px"><h2 class="ct">Trim swaps</h2><ul class="list">${TRIM.map((t) => `<li><b>${t[0]}</b> (save ${money(t[1])})<br><small>${t[2]}</small></li>`).join('')}</ul></div>` : ''}
  ${planCard()}
  ${groups}
  <form class="wform shopq" data-form="shopquick" style="margin-top:14px"><label class="sr" for="shopq">Add an item</label><input id="shopq" name="name" maxlength="60" placeholder="Add an item" autocomplete="off" enterkeyhint="done"><button class="btn blue">Add</button></form>
  <div class="row" style="margin-top:10px">${items.length ? '<button class="ghost" data-act="sshare">Send list</button>' : ''}${haveN ? '<button class="ghost" data-act="sclear">Untick all</button>' : ''}${aud() ? `<button class="ghost" data-act="sreset">${isArmed('sreset') ? 'Tap again to reset' : 'Reset to starter list'}</button>` : ''}</div>
  ${aud() ? '<p class="note" style="margin-top:10px">The starter list is for Adelaide stores. Tap a price to change it.</p>' : ''}
  ${aud() ? `<div class="card" style="margin-top:16px"><h2 class="ct">Best protein per dollar</h2><div class="scroll"><table class="stack"><thead><tr><th>Protein source</th><th class="n">g per $1</th><th class="n">$ per 30 g</th><th class="n">% kcal protein</th><th>Why</th></tr></thead><tbody>
  ${PPD.map((r) => `<tr><td class="h"><b>${r[0]}</b></td><td class="n" data-l="g per $1">${r[1]}</td><td class="n" data-l="$ per 30 g">${r[2]}</td><td class="n" data-l="% kcal protein">${r[3]}</td><td data-l="Why">${r[4]}</td></tr>`).join('')}</tbody></table></div><p class="note">Based on the starter list prices in November 2026.</p></div>` : ''}</section>`;
}
/** The shopping list in one line for its card on Meals: the week's cost and how much is bought. */
export function shopLine(): string {
  const items = S.shop.items,
    haveN = items.filter((i) => S.shop.have[i.id]).length;
  if (!items.length) return 'Build it from your meal plan';
  return `${wk(total())} a week · ${haveN === items.length ? 'everything bought' : `${haveN} of ${items.length} bought`}`;
}
const backSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
// The shopping list belongs to Meals: its header leads back there.
view('shop', vShop, undefined, () => ({ sub: 'Weekly groceries', title: 'Shopping', extra: `<a class="pill glass back" href="#meals">${backSvg}Meals</a>` }));

/** Undo for a one-tap change to the list: puts the items and the ticks back as they were before it. */
function shopUndo(what: string) {
  const was = { items: structuredClone(S.shop.items), have: structuredClone(S.shop.have) };
  return {
    what,
    undo() {
      S.shop.items = was.items;
      S.shop.have = was.have;
      haptic('tap');
      save();
      render(true);
    },
  };
}

act({
  splan() {
    const had = S.shop.items.some((i) => i.id.startsWith('plan-'));
    // Typical prices, not checked by the user, so no date.
    // This calendar week's seven plan days, so the list changes as the plan moves through its four weeks.
    const first = planWeekFor(today()) * 7;
    const fresh = planShopItems([0, 1, 2, 3, 4, 5, 6].map((d) => scaledPlanDay(first + d)), '', dietOf(S.profile ?? {}));
    S.shop.items = mergePlanItems(S.shop.items, fresh);
    haptic('press');
    save();
    render(true);
    toast(had ? 'Updated from your meal plan' : `Added ${fresh.length} items from your meal plan`);
  },
  have(k) {
    if (S.shop.have[k]) delete S.shop.have[k];
    else S.shop.have[k] = 1;
    save();
    render(true);
  },
  sedit(k) {
    editing = editing === k ? null : k;
    render(true);
  },
  sdel(k) {
    const back = shopUndo('Item deleted');
    S.shop.items = S.shop.items.filter((i) => i.id !== k);
    delete S.shop.have[k];
    editing = null;
    save();
    render(true);
    toast('Item deleted', back);
  },
  trim() {
    S.shop.trim = !S.shop.trim;
    save();
    render(true);
  },
  sshare: sendList,
  sclear() {
    const back = shopUndo('All unticked');
    S.shop.have = {};
    save();
    render(true);
    toast('All unticked', back);
  },
  sreset() {
    if (!arm('sreset', drawTab('shop', '[data-act="sreset"]'))) return;
    S.shop.items = SHOP_TEMPLATE.map((i) => ({ ...i }));
    S.shop.have = {};
    save();
    render(true);
    toast('Starter list restored');
  },
});

/** Sends the list through the share sheet or the clipboard, and says so when it could not. */
export async function sendList(): Promise<void> {
  const r = await shareText('Shopping list', shopText());
  if (r === 'copied') toast('List copied');
  else if (r === 'failed') toast('Could not copy the list');
}

/** Puts a bare item (name only, no price) on the list in the first store. False when the name is blank. */
export function quickAdd(raw: string) {
  const name = raw.trim().slice(0, 60);
  if (!name) return false;
  const id = 'i-' + uid();
  S.shop.items.push({ id, name, store: storesFor(S.prefs.currency)[0], product: '', qty: '', pack: 0, use: 1 });
  editing = null;
  save();
  render(true);
  flashLater(() => [document.querySelector(`[data-si="${CSS.escape(id)}"]`)]);
  setTimeout(() => document.getElementById('shopq')?.focus(), 60);
  return true;
}

forms({
  shopquick(f) {
    quickAdd(String(new FormData(f).get('name') || ''));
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
      use: old && old.pack == null ? 1 : num(d.get('use')) ?? 1,
      unit: old?.unit,
      checked: today(),
    };
    if (it.pack == null) it.weekly = num(d.get('weekly')) ?? 0;
    if (old) Object.assign(old, it);
    else S.shop.items.push(it);
    editing = null;
    save();
    render(true);
    toast('Saved');
  },
});
