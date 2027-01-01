import { isBarbell, plates } from '../plates';
import { exOf } from '../session';
import { slideOn } from '../effects';

// The loaded end of a barbell (29 December 2026): the plates for this weight, in the colours plates have in a gym, the heaviest inside. The line of
// words beside it says the same ("Plates per side: 15 + 2.5"), so it is not read out. A weight that changes puts plates on or takes them off.

/** How high a plate stands, how thick it is, and its colour. As on a real one: 25 red, 20 blue, 15 yellow, 10 green, 5 white, the small ones steel. */
const LOOK: Record<string, [high: number, thick: number, c: string]> = {
  25: [100, 15, 'var(--eaten)'], 20: [100, 13, 'var(--fat)'], 15: [90, 12, 'var(--carb)'], 10: [76, 11, 'var(--pro)'], 5: [58, 8, '#EDEBE2'], 2.5: [46, 6, '#A3A6A9'], 1.25: [38, 5, '#7C7F83'],
}; // prettier-ignore
const plate = (kg: number) => `<i class="pl" style="height:${LOOK[kg][0]}%;width:${LOOK[kg][1]}px;--c:${LOOK[kg][2]}"></i>`;
/** The plates that go on one side for a weight, or null where no bar is drawn: another exercise, or less than the bar weighs. */
export const sideOfBar = (k: string, kg: number): number[] | null => (isBarbell(k, exOf(k).n) ? (plates(kg)?.side ?? null) : null);
const inside = (side: readonly number[]) => `<i class="bsh"></i><i class="bco"></i>${side.map(plate).join('')}<i class="bsl"></i>`;
export const barPic = (side: readonly number[] | null) => `<span class="barp" aria-hidden="true" data-side="${side ? side.join() : ''}"${side ? '' : ' hidden'}>${side ? inside(side) : ''}</span>`;

let wait: ReturnType<typeof setTimeout> | undefined;
/** Puts the plates of another weight on a bar that is on show. The ones that stay do not move; a new one slides on from the end. */
export function loadBar(el: HTMLElement | null, side: readonly number[] | null, at = 0) {
  if (!el) return;
  clearTimeout(wait);
  // A weight is typed figure by figure: the bar waits until it stands.
  if (at) return void (wait = setTimeout(() => el.isConnected && loadBar(el, side), at));
  const was = (el.dataset.side ?? '').split(',').filter(Boolean).map(Number),
    now = side ?? [];
  if (was.join() === now.join() && el.hidden === !side) return;
  let same = 0;
  while (same < now.length && now[same] === was[same]) same++;
  el.dataset.side = now.join();
  el.hidden = !side;
  el.innerHTML = side ? inside(side) : '';
  slideOn([...el.querySelectorAll('.pl')].slice(same));
}
