import type { State } from './state';

// The website had another address until 26 December 2026. The old one still opens the same app: apps installed before play
// their videos through it, and a browser keeps what is logged apart for each address. Whoever has nothing there goes on to
// the new address at once; whoever has a log there is told how to bring it along (movedCard() in src/views/moved.ts).
const OLD_HOST = 'cut-to-90.vercel.app';
export const NEW_ADDRESS = 'https://calsandreps.vercel.app/';

export const atOldAddress = () => typeof location !== 'undefined' && location.hostname === OLD_HOST;

/** Nothing is kept here that would be left behind. */
const empty = (s: State) => !s.profile && ![s.days, s.weights, s.tape, s.lifts, s.myFoods, s.favs].some((x) => x && Object.keys(x).length);

/** Goes on to the same place at the new address, unless something would be left behind. */
export function goesOn(s: State): boolean {
  if (!atOldAddress() || !empty(s)) return false;
  location.replace(NEW_ADDRESS + location.search + location.hash);
  return true;
}
