// The room a screen stands in: a painted wall or a table with the sun on it, another one for each part of the app. The pictures
// are made by scripts/rooms.mjs, and the colours that go with each stand in src/rooms.css. A room keeps still and never answers a
// finger (owner, 31 December 2026: a background that did was "too distracting"). When another screen, meal or part is
// chosen, the light turns from one room into the next, once, and nothing waits for it.
import { S, drawn, partOf, roomOf, tab } from './app';
import { ROOM_MS, reduced } from './motion';

export const ROOMS = ['morning', 'day', 'evening', 'night', 'breakfast', 'lunch', 'snack', 'dinner', 'food', 'train', 'gym', 'rest', 'done', 'weight', 'plate', 'strength', 'scale', 'quiet', 'orange', 'sex', 'age', 'height', 'goal', 'week', 'diet', 'target'] as const;
export type Room = (typeof ROOMS)[number];

/** The light Today stands in, by the hour of the phone's clock (13.5 is half past one). */
export const byHour = (h: number): Room => (h < 5 || h >= 19.5 ? 'night' : h < 11 ? 'morning' : h < 16.5 ? 'day' : 'evening');
const hour = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

// ---------- which room ----------
// Meals, its lists, an opened dish and how someone eats stand in the room of their meal (MEAL_ROOM in src/views/menudish.ts).
/** One for each step of the welcome (src/views/welcome.ts): the start page, eight questions and the target, the one light room. */
const ASKING: Room[] = ['orange', 'sex', 'age', 'height', 'scale', 'goal', 'week', 'diet', 'train', 'target'];
const screens: Record<string, () => Room> = {
  today: () => byHour(hour()),
  train: () => (({ workout: 'gym', rest: 'rest' }) as Record<string, Room>)[partOf.train?.() ?? ''] ?? 'train',
  progress: () => (({ over: 'rest', body: 'weight', food: 'plate', activity: 'strength' }) as Record<string, Room>)[partOf.progress?.() ?? ''] ?? 'rest',
  settings: () => 'quiet',
  welcome: () => ASKING[+(partOf.welcome?.() ?? 0)] ?? 'orange',
};
/** Everything about food is green, the body is teal, training is plum, and what is about the app itself is quiet. */
const sheets: Partial<Record<Room, string[]>> = {
  food: ['food', 'ai', 'pro', 'edit', 'dish', 'mealmove', 'mealphoto', 'nutrient', 'nutrition', 'recipe', 'foodlog'],
  scale: ['water', 'steps', 'weight', 'tape'],
  train: ['exercise', 'activity', 'done', 'exchange', 'pexchange', 'plans', 'prog', 'sess', 'daydone', 'kind', 'make', 'workout', 'liftpick', 'pastw'],
  quiet: ['importunit', 'reports', 'restore', 'signin', 'signout', 'whose', 'home'],
};
Object.assign(roomOf, screens);
for (const [room, names] of Object.entries(sheets)) for (const n of names) roomOf[n] = () => room;

// ---------- the change ----------
let now = '';
/**
 * Shows a room: the new one lies over the old, comes in, and the old one is taken away. The colours of glass, plates and the
 * bar go with it at once (`[data-room]` in src/rooms.css and src/styles.css).
 */
export function toRoom(name: string) {
  if (name === now || !(ROOMS as readonly string[]).includes(name)) return;
  const first = !now;
  now = name;
  const root = document.documentElement;
  root.dataset.room = name;
  document.querySelectorAll<HTMLElement>('.room').forEach((box) => {
    const next = document.createElement('i');
    next.dataset.room = name;
    // Somebody runs through the tabs: no more than two old ones wait under the new.
    while (box.childElementCount > 2) box.firstElementChild!.remove();
    box.append(next);
    const done = () => {
      while (next.previousElementSibling) next.previousElementSibling.remove();
    };
    if (first || reduced() || typeof next.animate !== 'function') return done();
    next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ROOM_MS, easing: 'cubic-bezier(.4,0,.3,1)' }).onfinish = done;
    setTimeout(done, ROOM_MS + 80); // a tab in the background never tells
  });
  // The browser's own bar over the website takes the colour of the wall under it.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--top').trim());
}
drawn.push(() => S && toRoom(roomOf[tab]?.() ?? 'quiet'));

/** All of them are fetched in a quiet moment, 80 KB together, so that none is still on its way when it is wanted. */
const PICTURES = import.meta.glob<string>('./rooms/*.webp', { eager: true, query: '?url', import: 'default' });
if (typeof window !== 'undefined') {
  const fetchAll = () => Object.values(PICTURES).forEach((src) => (new Image().src = src));
  const idle = (window as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback;
  window.addEventListener('load', () => (idle ? idle(fetchAll) : setTimeout(fetchAll, 1500)), { once: true });
}
