import { amountShort, type Food } from '../foods';
import { layDown, gulpAt } from '../effects';
import { shortName, shownName } from '../names';
import { S, drawn } from '../app';
import type { Fav } from '../state';
import { amountOn, kcalOf, keyOf, numberOn, type Laid } from '../thali';
import { lastGrams } from '../usage';
import { calories, esc, fmt, minusSvg } from '../util';
import { BOWL, faceImg, largeOf } from './dishpic';
import { starSvg } from './swipe';

// The thali of the log sheet and the foods under it, as tiles (owner, 31 December 2026, on the look with both: "Yes this looks good"). A tap
// on a tile lays the food on the thali, one more tap is one piece more. Nothing is drawn again for that: the tile, the thali and the button are
// brought up to date where they stand, so the food can glide and the finger keeps its place.

const PICS: Record<string, string> = import.meta.glob('../objects/thali.webp', { eager: true, query: '?url', import: 'default' });
const bowl = `<img src="${BOWL}" alt="" draggable="false">`;

export type Thing = Food | Fav;
const own = (x: Thing) => ('es' in x ? undefined : S.myFoods.find((m) => m.id === x.id)?.recipe);
const face = (x: Thing, cls = '') => faceImg(x, cls, own(x));
export const fullName = (x: Thing) => ('es' in x ? x.name : shownName(x));

// ---------- a tile ----------
const bare = (n: string) => n.replace(/\s*\([^()]*\)/g, '').trim() || n;
/** A name with its first words only: "Curd", not "Curd (plain yogurt), whole milk". What a person named themselves, or named after its foods, keeps them all. */
const brief = (x: Thing) => (('es' in x ? x.es.length > 1 : x.src === 'u') ? bare : shortName)(fullName(x));
/** The names of tiles that stand together: the short ones, save where two would read the same. */
export function tileNames(xs: readonly Thing[]): string[] {
  const names = xs.map(brief),
    n = new Map<string, number>();
  for (const x of names) n.set(x.toLowerCase(), (n.get(x.toLowerCase()) ?? 0) + 1);
  return names.map((x, i) => (n.get(x.toLowerCase())! > 1 ? fullName(xs[i]) : x));
}
/** What one tap takes, in words: "1 chapati, 73 calories". */
function oneOf(x: Thing) {
  const l: Laid = 'es' in x ? { k: '', fav: x, n: 1 } : { k: '', f: x, g: lastGrams(S.used, x), one: lastGrams(S.used, x) };
  const much = 'es' in x ? (x.es.length > 1 ? `${x.es.length} foods` : '') : amountShort(x, lastGrams(S.used, x));
  return [much, calories(kcalOf([l]))].filter(Boolean).join(', ');
}
const tileLabel = (x: Thing, l?: Laid) => (l ? `${fullName(x)}, ${amountOn(l) || 'taken'}. Add one more` : `${fullName(x)}, ${oneOf(x)}. Add`);
const numberLabel = (x: Thing, l: Laid) => (l.fav ? `${numberOn(l)}: ${fullName(x)} is taken` : `${numberOn(l)}: change how much ${fullName(x)}`);

/** How many of it, large; an amount in grams is longer and smaller. */
const numberHtml = (l: Laid) => (/^\d+$/.test(numberOn(l)) ? numberOn(l) : `<small>${numberOn(l)}</small>`);

/** Too long for a tile in the size the others have: many letters, or one long word. */
const isLong = (name: string) => name.length > 16 || /\S{10}/.test(name);

export function tile(x: Thing, name: string, l: Laid | undefined, star = false): string {
  const k = esc(keyOf(x)),
    pic = face(x);
  return `<div class="fcell${l ? ' has' : ''}${pic ? '' : ' nopic'}" data-cell="${k}"><button class="fmain" data-act="ftake" data-k="${k}" data-f="${k}" aria-label="${esc(tileLabel(x, l))}">${pic ? `<span class="fface">${pic}</span>` : ''}<b${isLong(name) ? ' class="longn"' : ''}>${esc(name)}</b></button>${star ? `<i class="fstar" aria-hidden="true">${starSvg}</i>` : ''}<button class="fless" data-act="fless" data-k="${k}" aria-label="Less ${esc(fullName(x))}">${minusSvg}</button><button class="fnum num" data-act="famount" data-k="${k}"${l ? ` aria-label="${esc(numberLabel(x, l))}"` : ''}>${l ? numberHtml(l) : ''}</button></div>`;
}
/** Brings a tile up to date where it stands. */
export function syncTile(el: Element, x: Thing, l: Laid | undefined) {
  el.classList.toggle('has', !!l);
  el.querySelector('.fmain')?.setAttribute('aria-label', tileLabel(x, l));
  const n = el.querySelector('.fnum');
  if (!n || !l) return; // the number of a food that was put back fades out as it stood
  n.innerHTML = numberHtml(l);
  n.setAttribute('aria-label', numberLabel(x, l));
}

// ---------- the thali ----------
/** More than these are not drawn: they are counted in the button, and stand among the foods under it. */
export const MOST_LAID = 9;
/** How large each of so many foods is, against the width of the thali. */
const SIZE = [0, 0.52, 0.44, 0.41, 0.37, 0.34, 0.32, 0.3, 0.29, 0.28];
/** The width of a food as it is drawn, before it is made smaller: the largest of them, so that none is drawn larger than its picture. */
const DRAWN = SIZE[1];
/** Where each of `n` foods lies, from the middle, and its size, all as parts of the thali's width: one in the middle, two side by side, more in a ring. */
export function spots(n: number): { x: number; y: number; s: number }[] {
  const s = SIZE[Math.min(n, SIZE.length - 1)];
  if (n < 2) return n ? [{ x: 0, y: 0, s }] : [];
  if (n === 2) return [-1, 1].map((d) => ({ x: d * 0.17, y: 0, s }));
  const ring = n > 6 ? n - 1 : n,
    [rx, ry] = n < 5 ? [0.215, 0.125] : [0.262, 0.16];
  return Array.from({ length: n }, (_, i) => {
    if (i >= ring) return { x: 0, y: 0, s };
    const a = (i / ring - 0.25) * 2 * Math.PI;
    return { x: Math.cos(a) * rx, y: Math.sin(a) * ry, s };
  });
}
const lie = ({ x, y, s }: { x: number; y: number; s: number }) => `transform:translate(${((x / DRAWN) * 100).toFixed(1)}%,${((y / DRAWN) * 100).toFixed(1)}%) scale(${(s / DRAWN).toFixed(3)});z-index:${Math.round(y * 100) + 50}`;
const thing = (l: Laid): Thing => l.fav ?? l.f;
const said = (l: Laid) => [fullName(thing(l)), amountOn(l)].filter(Boolean).join(', ');
const laid = (l: Laid, at: { x: number; y: number; s: number }, act = 'famount') =>
  act
    ? `<button class="laid" data-act="${act}" data-k="${esc(l.k)}" aria-label="${esc(said(l))}" style="${lie(at)}">${face(thing(l)) || bowl}</button>`
    : `<span class="laid" style="${lie(at)}">${face(thing(l)) || bowl}</span>`;

/** The thali with what lies on it, each food a button that does `act`. With '' for that it is only to look at. */
export function thaliHtml(on: readonly Laid[], act = 'famount', label = act && 'On your thali'): string {
  const show = on.slice(-MOST_LAID),
    at = spots(show.length);
  return `<div class="thali" id="fthali" ${label ? `role="group" aria-label="${label}"` : 'aria-hidden="true"'}><div class="thw"><img class="thp" src="${PICS['../objects/thali.webp']}" width="900" height="646" alt="" draggable="false">${show.map((l, i) => laid(l, at[i], act)).join('')}</div></div>`;
}
/** The thali as `on` says: what was taken off fades, the others make room, and a new food comes over from `from`, the picture it was tapped on. */
export function syncThali(on: readonly Laid[], fresh = '', from?: DOMRect) {
  const box = document.querySelector<HTMLElement>('#fthali .thw');
  if (!box) return;
  const show = on.slice(-MOST_LAID),
    at = spots(show.length),
    lying = new Map([...box.querySelectorAll<HTMLElement>('.laid:not(.off)')].map((el) => [el.dataset.k!, el]));
  for (const [k, el] of lying) {
    if (show.some((l) => l.k === k)) continue;
    el.classList.add('off');
    el.inert = true;
    el.style.transform += ' scale(.7)';
    setTimeout(() => el.remove(), 220);
  }
  show.forEach((l, i) => {
    const was = lying.get(l.k);
    if (was) {
      was.style.cssText = lie(at[i]);
      was.setAttribute('aria-label', said(l));
      if (l.k === fresh) gulpAt(was.firstElementChild);
      return;
    }
    box.insertAdjacentHTML('beforeend', laid(l, at[i]));
    const el = box.lastElementChild as HTMLElement;
    if (l.k === fresh) layDown(el, from);
  });
  sharp();
}
const loaded = new Set<string>();
/** A food on the thali is larger than in a row: where there is a picture of it in full size, that one takes the small one's place as soon as it is there. */
function sharp() {
  document.querySelectorAll<HTMLImageElement>('#fthali .laid img:not([data-pic])').forEach((img) => {
    const small = img.getAttribute('src') ?? '',
      big = largeOf(small);
    if (!big || big === small || typeof Image === 'undefined') return;
    if (loaded.has(big)) return void (img.src = big);
    const load = new Image();
    load.onload = () => {
      loaded.add(big);
      if (img.isConnected) img.src = big;
    };
    load.src = big;
  });
}
drawn.push(sharp);

// ---------- the button ----------
const addWords = (on: readonly Laid[], to: string) => {
  const n = kcalOf(on);
  return n ? `<span>Add <span class="num">${fmt(n)}</span> calorie${n === 1 ? '' : 's'}${to && `<small>${to}</small>`}</span>` : `<span>Add${to && `<small>${to}</small>`}</span>`;
};
/** The button that puts all of it into the log. It comes with the first food. `to`: the day and the meal, when it is not today. */
export const putHtml = (on: readonly Laid[], to = '') => `<div class="fput${on.length ? '' : ' none'}" id="fput"><button class="btn wide" data-act="fput">${addWords(on, to)}</button></div>`;
export function syncPut(on: readonly Laid[], to = '') {
  const box = document.querySelector('#fput');
  if (!box) return;
  box.classList.toggle('none', !on.length);
  const b = box.querySelector('.btn');
  if (b && on.length) b.innerHTML = addWords(on, to); // what it said fades out with it
}
