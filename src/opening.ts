import { reduced } from './motion';

// The launch screen (31 December 2026). index.html draws the mark on the page's own ground before any code has run, in the place and the size
// Android's own launch screen has it, so one passes into the other. Once the first screen stands behind it, it goes: at once in the app of
// somebody who has one already, and on a new phone as the opening of the welcome (src/welcomefx.ts), which is played once.

/** The longest the opening of the welcome takes. The owner asked for it (30 December 2026: "make a banger app launching screen and onboarding page"). */
export const OPEN_MS = 2100;
/** How long the mark waits for the code of the opening. After that the welcome is simply there. */
const WAIT_MS = 900;
const LEAVE_MS = 220;

/** The code of the welcome that moves things. It comes with Motion (motion.dev), so only a new phone loads it. */
export const welcomeFx = () => import('./welcomefx');

/** Takes the launch screen away without a show. */
export function leave(el = document.getElementById('opening')) {
  if (!el) return;
  if (reduced() || typeof el.animate !== 'function') return el.remove();
  el.style.pointerEvents = 'none';
  const go = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_MS, easing: 'ease-out', fill: 'forwards' });
  go.onfinish = go.oncancel = () => el.remove();
  setTimeout(() => el.remove(), LEAVE_MS + 80); // a tab in the background never tells
}

/**
 * The first screen stands. `show`: it is the start page of a new phone, which opens with the barbell. `under`: Android's own launch screen
 * still lies over this one, so what is not shown can go at once, and there is one fade and not two.
 */
export async function opened(show: boolean, under = false, load = welcomeFx): Promise<void> {
  const el = document.getElementById('opening');
  if (!el) return;
  if (!show && under) return el.remove();
  if (!show || reduced() || document.visibilityState === 'hidden') return leave(el);
  let late = false;
  const fx = await Promise.race([load().catch(() => null), new Promise<null>((r) => setTimeout(() => ((late = true), r(null)), WAIT_MS))]);
  if (!fx || late) return leave(el);
  try {
    await fx.playOpening(el);
  } catch {
    leave(el); // whatever went wrong with the show, the welcome is behind it
  }
}
