// What the design prototypes share (src/proto/<name>.ts, on with ?look=<name>): when Today or the Micronutrients sheet has been drawn, what
// changed on the day since, and a few movements. A look adds to what the app has drawn (`drawn` in src/app.ts) and never draws a screen itself.
// Nothing here is saved or sent.
import { S, drawn, sheet, tab } from '../app';
import { dayEst, dayGaps, dayTotals, peekDay } from '../logic';
import { reduced } from '../motion';
import { val } from '../nutrients';
import type { Slot } from '../state';
import { stepGoal, stepsDone } from '../steps';
import { microList } from '../views/micro';
import { viewDay } from '../views/today';
import { waterDone, waterGoal, waterOf } from '../water';

/** The longest anything moves, as everywhere in the app. */
export const MS = 300;
export const OUT = 'cubic-bezier(.23,1,.32,1)';
export const q = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
export const all = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
export const moves = <T extends Element>(el: T | null | undefined): el is T => !!el && typeof el.animate === 'function' && !reduced();
/** A layer goes, and is taken off the page once nobody can see it. */
export function fadeOut(el: Element, from = 1) {
  const go = moves(el) ? el.animate([{ opacity: from }, { opacity: 0 }], { duration: MS, easing: 'linear', fill: 'forwards' }) : null;
  if (go) go.onfinish = go.oncancel = () => el.remove();
  else (el as Element).remove();
}
/** One of the app's own springs, for Element.animate(): a browser that cannot read linear() has the plain curve in the token already. */
export const spring = (name: '--bouncy' | '--snappy' | '--gentle') => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || OUT;
export const tick = (cls: string) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="100" d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
export const microsOf = (d = viewDay()) => microList(dayTotals(d), dayGaps(d), dayEst(d));

/** A day as it stood when it was last drawn. */
export interface Seen {
  d: string;
  foods: Map<string, Slot>;
  water: number;
  /** What has reached its target. */
  met: { protein: boolean; water: boolean; steps: boolean };
}
export interface Change {
  /** Today came on the screen: the app was opened, or another tab was on show. */
  opened: boolean;
  /** The day that was on show, when it is another one now. */
  from: string | null;
  was: Seen | null;
  now: Seen;
  added: string[];
  gone: string[];
}
function seen(): Seen {
  const d = viewDay(),
    L = peekDay(d),
    water = waterOf(L),
    T = S.targets.protein;
  return { d, foods: new Map((L?.e ?? []).map((e) => [e.id, e.slot])), water, met: { protein: T > 0 && Math.round(val(dayTotals(d), 'protein')) >= T, water: waterDone(water, waterGoal(S.prefs)), steps: stepsDone(L, stepGoal(S.prefs)) } };
}

export interface Flight {
  /** The picture the app sends to the ring, where it starts: it is the look's now. */
  el: HTMLElement;
  slot: Slot;
  id: string;
  /** The meal the food was logged to, in sight. */
  card: HTMLElement;
}
interface Parts {
  today?(c: Change): void;
  micros?(root: HTMLElement): void;
  /** A food was logged and its meal is in sight. Without this the app's own flight to the ring stays. */
  food?(f: Flight): void;
}
/** Puts a look on. Called once, before the first screen is drawn. */
export function look(name: string, { today, micros, food }: Parts) {
  document.documentElement.classList.add(`look-${name}`);
  let was: Seen | null = null,
    tabWas = '',
    last: { id: string; slot: Slot } | null = null;
  drawn.push(() => {
    const view = q('#view > section'),
      box = q('#sheet')!,
      top = box.firstElementChild as HTMLElement | null;
    if (tab === 'today' && view && !view.dataset.look) {
      view.dataset.look = name;
      const now = seen(),
        old = was?.d === now.d ? was : null,
        added = old ? [...now.foods.keys()].filter((id) => !old.foods.has(id)) : [];
      if (added.length) last = { id: added[0], slot: now.foods.get(added[0])! };
      today?.({ opened: tabWas !== 'today', from: was && !old ? was.d : null, was: old, now, added, gone: old ? [...old.foods.keys()].filter((id) => !now.foods.has(id)) : [] });
      was = now;
    }
    tabWas = tab;
    if (sheet === 'nutrition' && top && !top.dataset.look && q('.mnh', box)) {
      top.dataset.look = name;
      micros?.(box);
    }
  });
  if (!food) return;
  // land() in src/effects.ts puts the picture on the page and sends it to the ring. The look takes it from there.
  new MutationObserver((ms) => {
    const el = ms.flatMap((m) => [...m.addedNodes]).find((n): n is HTMLElement => n instanceof HTMLElement && n.classList.contains('fxfood')),
      f = last;
    if (!el || !f || tab !== 'today' || sheet) return;
    last = null;
    const card = q(`.dmeal[data-flip="${f.slot}"]`);
    if (!card || !inSight(q('.mface,.mmk', card))) return;
    for (const a of el.getAnimations?.() ?? []) {
      a.onfinish = a.oncancel = null;
      a.cancel();
    }
    document.body.classList.remove('late'); // the ring and the number no longer wait for it
    food({ el, ...f, card });
  }).observe(document.body, { childList: true });
}
/** Between the header and the tab bar. */
export function inSight(el: Element | null) {
  const r = el?.getBoundingClientRect();
  return !!r && r.width > 0 && r.top > (q('.top')?.getBoundingClientRect().bottom ?? 0) - 12 && r.bottom < (q('.tabs')?.getBoundingClientRect().top ?? innerHeight) + 24;
}
/** The logged food goes from the + of the tab bar to the picture of its meal. */
export function flyToMeal({ el, card }: Flight) {
  const plus = q('.tabs .add')?.getBoundingClientRect(),
    to = q('.mface,.mmk', card)!,
    end = to.getBoundingClientRect();
  if (!plus || !moves(el)) return el.remove();
  const size = end.width,
    mid = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2],
    [ax, ay] = mid(plus),
    [bx, by] = mid(end);
  Object.assign(el.style, { left: `${bx - size / 2}px`, top: `${by - size / 2}px`, width: `${size}px`, height: `${size}px`, borderRadius: getComputedStyle(to).borderRadius });
  const a = el.animate([{ transform: `translate(${ax - bx}px,${ay - by}px) scale(.3)`, opacity: 0.4 }, { transform: `translate(${(ax - bx) * 0.5 - 14}px,${(ay - by) * 0.42 - 26}px) scale(.8)`, opacity: 1, offset: 0.45 }, { transform: 'none', opacity: 1 }], { duration: MS, easing: 'cubic-bezier(.3,.1,.3,1)' });
  a.onfinish = a.oncancel = () => el.remove();
}
/** A ring or a dial fills from empty to where it stands. Where it stands may still be on its way (settle()): the browser follows it. */
export function fillUp(els: Iterable<SVGElement>, delay = 0, ms = MS - delay) {
  for (const el of els) {
    if (!moves(el)) continue;
    try {
      el.animate([{ strokeDashoffset: el.closest('.cring') ? '289.03' : '100', offset: 0 }], { duration: ms, delay, easing: OUT, fill: 'backwards' });
    } catch {
      // before Chrome 84 an animation needs its last picture too: there it fills as the app does
    }
  }
}
export const ringOf = () => all<SVGElement>('.hero .cring .e, .hero .cring .o');
export const dialsOf = () => all('.nmac .mc').map((m) => all<SVGElement>('.lq', m));
