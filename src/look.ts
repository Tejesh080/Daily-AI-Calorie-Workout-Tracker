// Two looks that never touch. The welcome and the opening keep the look of 31 December 2026: a painted room behind each question, in a typeface of
// their own. Every other screen has the look before it (owner, 2 January 2027: "the old version of this app looks much better", "only the welcome
// screen and onboarding page looks good"). Each has its whole stylesheet: src/styles.css, and src/welcome/look.css for the welcome. Only one of the
// two is ever switched on, so no rule of one can reach the other, whatever it is called.
import { drawn, dressing, partOf, tab } from './app';
import { ROOM_MS, reduced } from './motion';
import { barSigns } from './native';
import css from './welcome/look.css?inline';

/** The room of each step of the welcome (src/views/welcome.ts): the start page, eight questions and the target, the one light room. */
export const ROOMS = ['orange', 'sex', 'age', 'height', 'scale', 'goal', 'week', 'diet', 'train', 'target'] as const;
type Room = (typeof ROOMS)[number];
/** The colour along the upper edge of each, for the browser's own bar over the website. */
const TOP: Record<Room, string> = { orange: '#B23213', sex: '#5F2143', age: '#332C81', height: '#0D406F', scale: '#0B586E', goal: '#255D38', week: '#794D1E', diet: '#AD3213', train: '#923B5F', target: '#E1CDAC' };
const PICTURES = import.meta.glob<string>('./welcome/rooms/*.webp', { eager: true, query: '?url', import: 'default' });

let own: HTMLStyleElement | null = null;
let bar: HTMLMetaElement | null = null;
let now: Room | '' = '';
const signs = () => barSigns(!now ? '' : now === 'target' ? 'light' : 'dark');

/** Switches the stylesheets, in the same moment as the screen is drawn: nothing of it is seen. */
function wear(welcome: boolean) {
  if (welcome && !own) {
    own = document.createElement('style');
    own.textContent = css;
    document.head.append(own);
    // Android says a moment after the start how much room its bars take, by writing it on the root.
    if (typeof MutationObserver === 'function') new MutationObserver(() => now && signs()).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    for (const src of Object.values(PICTURES)) new Image().src = src; // 30 KB together, so that none is still on its way when it is wanted
  }
  for (const s of Array.from(document.styleSheets)) s.disabled = (s.ownerNode === own) !== welcome;
}
/** The boxes the pictures stand in: behind the page, and behind the header, which stays while the page scrolls under it. */
const boxes = () =>
  [document.body, document.querySelector<HTMLElement>('.top')!].map((at) => {
    const was = at.querySelector<HTMLElement>(':scope>.room');
    if (was) return was;
    const box = Object.assign(document.createElement('div'), { className: 'room' });
    box.setAttribute('aria-hidden', 'true');
    at.prepend(box);
    return box;
  });
/** Shows a room: the new one lies over the old, comes in, and the old one is taken away. Nothing waits for it. */
function toRoom(name: Room) {
  const first = !now;
  now = name;
  document.documentElement.dataset.room = name;
  for (const box of boxes()) {
    const next = document.createElement('i');
    next.dataset.room = name;
    // Somebody runs through the questions: no more than two old ones wait under the new.
    while (box.childElementCount > 2) box.firstElementChild!.remove();
    box.append(next);
    const done = () => {
      while (next.previousElementSibling) next.previousElementSibling.remove();
    };
    if (first || reduced() || typeof next.animate !== 'function') {
      done();
      continue;
    }
    next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ROOM_MS, easing: 'cubic-bezier(.4,0,.3,1)' }).onfinish = done;
    setTimeout(done, ROOM_MS + 80); // a tab in the background never tells
  }
  if (!bar) {
    // The first of its kind counts, so it stands before the two of the page, and goes when the welcome does.
    bar = Object.assign(document.createElement('meta'), { name: 'theme-color' });
    document.head.prepend(bar);
  }
  bar.content = TOP[name];
  signs();
}

/** Gives the screen that was just drawn its look. */
export function dress() {
  const room = tab === 'welcome' ? (ROOMS[+(partOf.welcome?.() ?? 0)] ?? ROOMS[0]) : '';
  if (room) document.querySelector<HTMLElement>('#sheet .sheet-p')?.setAttribute('data-room', 'quiet'); // what is about the app itself
  if (room === now) return;
  if (!room || !now) wear(!!room);
  if (room) return toRoom(room);
  now = '';
  delete document.documentElement.dataset.room;
  document.querySelectorAll('.room').forEach((x) => x.remove());
  bar?.remove();
  bar = null;
  signs();
}
// The steps of the welcome and the sheets over it are drawn without the screen.
if (typeof document !== 'undefined') {
  dressing.push(dress);
  drawn.unshift(dress);
}
