import { drawn } from '../app';
import { noteError } from '../crash';
import { menuDish, type MenuDish } from '../menu';
import { esc } from '../util';

// The picture of a dish on its plate. The drawings (src/dishart.ts) are the largest part of Meals and the first screen does
// not need them, so they come in idle time after the start (src/main.ts), or when Meals is opened before that. A screen is
// drawn with empty plates (.xp in the stylesheet), which costs nothing, and the food is put on them right after: what can
// be seen before the browser shows the page, the rest while the phone has nothing else to do.

type Art = typeof import('../dishart');
let art: Art | null = null;
let asked: Promise<void> | null = null;
/** Fetches the drawings, once. Without a connection, on the website before it is kept offline, the next call tries again. */
export const loadPictures = (): Promise<void> =>
  (asked ??= import('../dishart').then(
    (m) => void (art = m),
    () => void (asked = null),
  ));

/** The place of a dish's picture, or of an empty plate. For the eye only: the name beside it says what it is. */
export const plateOf = (d: Pick<MenuDish, 'name'> | null, cls = '') => `<span class="xp${cls && ` ${cls}`}" data-pic="${d ? esc(d.name) : ''}" aria-hidden="true"></span>`;
/** The place of one food's picture, for the list of what goes into a dish. */
export const foodOf = (d: MenuDish, i: number) => `<span class="xf" data-pic="${esc(d.name)}" data-food="${i}" aria-hidden="true"></span>`;

/** Drawn once for as long as the dish has the same amounts: a new target or another way of eating makes new dishes. */
const done = new WeakMap<MenuDish, Record<string, string>>();
function picture(a: Art, d: MenuDish, kind: string): string {
  const had = done.get(d) ?? {};
  done.set(d, had);
  if (had[kind]) return had[kind];
  const [id, g] = d.meal.items[+kind] ?? [];
  return (had[kind] = kind === 'big' ? a.dishArt(d) : kind === 'small' ? a.dishArt(d, true) : a.foodArt(id, g, kind === '0' ? d.name : ''));
}
function fill(el: HTMLElement) {
  const { pic, food } = el.dataset,
    d = pic ? menuDish(pic) : undefined;
  el.removeAttribute('data-pic');
  if (!art) return;
  try {
    el.innerHTML = d ? picture(art, d, food ?? (el.classList.contains('xpr') ? 'small' : 'big')) : food == null ? art.emptyPlate() : '';
  } catch (e) {
    // A picture that cannot be drawn is an empty plate, without a word, never a screen that cannot be shown.
    noteError(e);
  }
  el.classList.add('drawn');
}

let waiting: HTMLElement[] = [];
let busy = false;
/** The plates that cannot be seen yet, a few at a time, so that no tap and no scroll has to wait for them. */
function rest() {
  busy = !!waiting.length;
  if (!busy) return;
  const step = (left: () => number) => {
    // At least one each time: a phone that is never idle for long would show empty plates for good.
    do {
      const el = waiting.shift();
      if (el?.isConnected) fill(el);
    } while (waiting.length && left() > 4);
    rest();
  };
  if (window.requestIdleCallback) window.requestIdleCallback((t) => step(() => t.timeRemaining()));
  else {
    // Safari has none: 8 ms of work, then a pause.
    setTimeout(() => {
      const end = performance.now() + 12;
      step(() => end - performance.now());
    }, 30);
  }
}
/** Puts the food on every empty plate of the page. */
export function fillPlates() {
  const all = [...document.querySelectorAll<HTMLElement>('[data-pic]')];
  if (!all.length) return;
  if (!art) {
    void loadPictures().then(() => art && fillPlates());
    return;
  }
  // A sheet that is opening is still on its way up: what counts is where its plates stand in it.
  const p = document.querySelector('.sheet-p')?.getBoundingClientRect();
  const seen = (el: HTMLElement) => {
    const b = el.getBoundingClientRect(),
      top = p && el.closest('.sheet-p') ? b.top - p.top : b.top;
    return top < innerHeight && top + b.height > 0 && b.left < innerWidth && b.right > 0;
  };
  // Measured first and filled after, so the page is laid out once and not once for each plate.
  const now = new Set(all.filter(seen));
  waiting = all.filter((el) => !now.has(el));
  now.forEach(fill);
  if (!busy) rest();
}
drawn.push(fillPlates);
