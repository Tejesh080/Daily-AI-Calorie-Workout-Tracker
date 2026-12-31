import { act, drawn } from '../app';
import { pushAside } from '../effects';
import { dishGrams, loggedDishes, type MenuDish } from '../menu';
import { pressIn, scrollBehavior } from '../motion';
import { SLOT_NAME, type Slot } from '../state';
import { $, calories, esc, fmt, tickSvg, today } from '../util';
import { faceOf } from './dishpic';
import { goSvg } from './menudish';

// The dishes of a meal to look through, one at a time and as large as the screen has room for (owner, 31 December 2026, on the look with it: "Yes this
// looks good"). A finger pushes one aside and the next one comes; the tiles under it are the same dishes, small, with glass on the one on show; and the
// one button adds that dish. Looking through them draws nothing again: the tiles and the button are brought up to date where they stand.

/** The dishes on show and the meal they are for, which of them is in the middle, and its name: it stays there when the others change. */
let dishes: readonly MenuDish[] = [],
  meal: Slot = 'd',
  at = 0,
  name = '';
/** Begins with the first dish again: another meal was chosen, or other dishes are to be had. */
export const resetStage = () => void ((at = 0), (name = ''));

const low = (s: Slot) => SLOT_NAME[s].toLowerCase();
/** The words under a dish: its name, what comes with it, and what it gives. How much of it stands there where that is not all of it. */
const words = (d: MenuDish) =>
  `<span class="xsay"><b>${esc(d.title)}</b>${d.rest ? `<small>${esc(d.rest)}</small>` : ''}<small class="num">${d.n ? `${fmt(dishGrams(d))}&nbsp;g, ` : ''}${calories(d.kcal, '&nbsp;')}, ${d.protein}&nbsp;g&nbsp;protein</small></span>`;
/** The picture on show and the two beside it are fetched at once: a row that is pushed shows its pictures too late otherwise. */
const slide = (d: MenuDish, i: number) =>
  `<button class="xdish${i === at ? ' on' : ''}" data-act="mdish" data-k="${esc(d.name)}" data-s="${meal}"${d.n ? ` data-n="${d.n}"` : ''}${i === at ? '' : ' aria-hidden="true" tabindex="-1"'}><span class="xpic">${Math.abs(i - at) > 1 ? faceOf(d, 'xbig') : faceOf(d, 'xbig').replace(' loading="lazy" decoding="async"', '')}</span>${words(d)}</button>`;
const tile = (d: MenuDish, i: number) => `<button type="button" data-act="exdish" data-k="${i}" aria-pressed="${i === at}" aria-label="${esc(d.name)}">${faceOf(d, 'xtile')}</button>`;
/** The one button: it adds the dish on show to the meal. Once it is there, it says so and opens the dish. */
function addHtml(d: MenuDish): string {
  const there = loggedDishes(today(), d.name).some((e) => e.slot === meal),
    what = ` data-k="${esc(d.name)}" data-s="${meal}"`;
  return there
    ? `<button class="ghost wide xdone" data-act="mdish"${what} aria-label="Added to ${low(meal)}: ${esc(d.name)}"><span>${tickSvg}Added to ${low(meal)}${goSvg}</span></button>`
    : `<button class="btn wide" data-act="dadd"${what}${d.n ? ` data-n="${d.n}"` : ''} aria-label="Add to ${low(meal)}: ${esc(d.name)}">Add to ${low(meal)}</button>`;
}

/** `label`: what the dishes are ("Dinners to look at"). `all`: the list the last tile opens, how many are in it, and what they are. */
export function stageHtml(list: readonly MenuDish[], slot: Slot, label: string, all: { k: string; n: number; of: string }): string {
  const same = list.findIndex((d) => d.name === name);
  dishes = list;
  meal = slot;
  at = same < 0 ? 0 : same;
  name = list[at].name;
  return `<section class="xlook"><h2 class="sr">${SLOT_NAME[slot]}</h2>
  <div class="xstage" role="group" aria-label="${label}">${list.map(slide).join('')}</div>
  <div class="xrail"><div class="xstrip"><div class="xpick" role="group" aria-label="Which dish">${list.map(tile).join('')}</div></div><button class="xall" data-act="dishes" data-k="${all.k}"><span>All ${fmt(all.n)}<span class="sr"> ${all.of}</span></span></button></div>
  <div id="xadd">${addHtml(list[at])}</div></section>`;
}

/** The tile of the dish on show is brought into sight. */
function follow(look: Element, smooth: boolean) {
  const strip = look.querySelector<HTMLElement>('.xstrip'),
    on = look.querySelectorAll<HTMLElement>('.xpick button')[at];
  if (!strip || !on) return;
  const left = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
  if (smooth && strip.scrollTo) strip.scrollTo({ left, behavior: scrollBehavior() });
  else strip.scrollLeft = left;
}
/** Another dish is on show. Only that one is found by a keyboard and a screen reader, as only that one is seen. `tapped`: by its tile, so the glass is on its way already (glideFrom() in src/motion.ts). */
function put(i: number, tapped: boolean) {
  const look = $('.xlook'),
    d = dishes[i];
  if (!look || !d || i === at) return;
  at = i;
  name = d.name;
  look.querySelectorAll<HTMLElement>('.xdish').forEach((el, n) => {
    el.classList.toggle('on', n === i);
    if (n === i) ['aria-hidden', 'tabindex'].forEach((x) => el.removeAttribute(x));
    else [['aria-hidden', 'true'], ['tabindex', '-1']].forEach(([x, v]) => el.setAttribute(x, v));
    if (Math.abs(n - i) < 2) el.querySelector('img')?.removeAttribute('loading');
  });
  const tiles = look.querySelectorAll<HTMLElement>('.xpick button');
  if (tapped) tiles.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
  else if (tiles[i]) pressIn(tiles[i]);
  follow(look, true);
  const foot = $('#xadd');
  if (foot) foot.innerHTML = addHtml(d);
}

// Drawn again, the row begins at its first dish: it is put back to the one that was on show.
drawn.push(() => {
  const look = $('.xlook'),
    stage = look?.querySelector<HTMLElement>('.xstage');
  if (!look || !stage) return;
  stage.scrollLeft = at * stage.clientWidth;
  follow(look, false);
});
if (typeof document !== 'undefined')
  // Scrolling is not passed on from the row to the page, so it is heard on its way down.
  document.addEventListener(
    'scroll',
    (e) => {
      const t = e.target as HTMLElement;
      if (t.classList?.contains('xstage') && t.clientWidth) put(Math.round(t.scrollLeft / t.clientWidth), false);
    },
    { capture: true, passive: true },
  );

act({
  /** A tile: its dish comes in from its own side, as if it lay next to the one on show, however many lie between. */
  exdish(k) {
    const stage = $('.xstage'),
      i = +k,
      was = at;
    if (!stage || i === was || !dishes[i]) return;
    const wide = stage.clientWidth,
      slides = stage.querySelectorAll('.xdish');
    put(i, true);
    stage.scrollLeft = i * wide;
    pushAside(slides[was], slides[i], (i - was) * wide, wide);
  },
});
