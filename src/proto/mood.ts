// A design prototype of Today and Micronutrients, on only with ?look=mood. The calorie card alone carries a blend of colours that says how the
// day goes: teal with plenty left, amber close to the target, coral over it. The page and every other card are quieter than today.
import './mood.css';
import { MS, OUT, all, look, moves, q, tick } from './kit';

type Mood = 'plenty' | 'near' | 'over';
/** Read from the card itself, so that the card of another day that is pulled in beside it has its own. */
function moodOf(card: HTMLElement): Mood {
  if (card.classList.contains('over')) return 'over';
  const n = (s: string) => Number((q(s, card)?.textContent ?? '').replace(/[^\d.]/g, '')) || 0,
    pct = q('.cring .c:not(.hwas) small', card)?.textContent === 'of target',
    part = pct ? n('.cring .c b') / 100 : n('.cring .c:not(.hwas) b') / (n('.hl>small') || 1);
  return part >= 0.85 ? 'near' : 'plenty';
}
const layer = (m: Mood) => `<i class="pmood ${m}" aria-hidden="true"></i>`;
/** A still grain, 64 points wide, 4% strong: the blend looks printed and never shows steps. */
function grain() {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }),
    x = c.getContext('2d');
  if (!x) return;
  const d = x.createImageData(64, 64);
  let seed = 7;
  for (let i = 0; i < d.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = seed & 256 ? 255 : 0;
    d.data[i + 3] = 10;
  }
  x.putImageData(d, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${c.toDataURL()})`);
}
let last: Mood | null = null;

export function start() {
  grain();
  // An extra that needs the owner's yes, because it takes 600 ms: ?look=mood&drift
  const drift = new URLSearchParams(location.search).has('drift');
  look('mood', {
    today({ opened }) {
      const card = q('.hero[data-days]');
      if (!card) return;
      const now = moodOf(card),
        was = last;
      last = now;
      card.insertAdjacentHTML('afterbegin', layer(now));
      const on = card.firstElementChild;
      if (!moves(on)) return;
      if (was && was !== now) {
        card.insertAdjacentHTML('afterbegin', layer(was));
        const old = card.firstElementChild!;
        const go = on.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS, easing: 'linear' });
        go.onfinish = go.oncancel = () => old.remove();
      } else if (opened && drift) on.animate([{ transform: 'translate(-7%,5%) scale(1.25)' }, { transform: 'none' }], { duration: 2 * MS, easing: OUT });
    },
    micros: (root) => all('.mt.ok', root).forEach((t) => t.insertAdjacentHTML('beforeend', `<i class="pdot" aria-hidden="true">${tick('ptk')}</i>`)),
  });
  // The card of the day before or after, pulled in beside this one, is not told by a drawing.
  new MutationObserver((ms) => {
    for (const n of ms.flatMap((m) => [...m.addedNodes])) if (n instanceof HTMLElement && n.classList.contains('nextday') && !q('.pmood', n)) n.insertAdjacentHTML('afterbegin', layer(moodOf(n)));
  }).observe(q('#view')!, { childList: true, subtree: true });
}
