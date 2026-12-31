// The glass on the tab that is open. How glass looks stands in src/styles.css (--gl, --gl-sh); how it glides from one choice
// to the next, in slidePill() of src/motion.ts.

/** How much the glass stretches on its way to another tab, by how far it goes (in halves of the bar). */
export const dropStretch = (halves: number) => 1 + Math.min(0.34, 0.24 * Math.abs(halves));

/** The glass springs over to the chosen tab and stretches as it goes, like a drop of water pulled along. */
export function dropMove(tabs: HTMLElement, halves: number) {
  const ind = tabs.querySelector<HTMLElement>('.ind');
  if (!ind || !halves) return;
  ind.style.setProperty('--sx', dropStretch(halves).toFixed(2));
  ind.classList.remove('go');
  void ind.offsetWidth; // play again, even if it is still playing
  ind.classList.add('go');
  ind.addEventListener('animationend', () => ind.classList.remove('go'), { once: true });
}
