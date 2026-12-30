// A design prototype of Today and Micronutrients, on only with ?look=daylight. The page has a quiet sky that goes by the clock, the cards
// have depth, and a nutrient that is reached says so with a dot instead of a tile full of lime.
import './daylight.css';
import { today } from '../util';
import { viewDay } from '../views/today';
import { MS, OUT, all, dialsOf, fadeOut, fillUp, flyToMeal, look, microsOf, moves, q, ringOf, tick } from './kit';

/** The sky of a day: today goes by the hour, and a day that is over has its night. */
function skyOf(d: string) {
  const h = new Date().getHours();
  return d !== today() || h < 5 || h >= 21 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'noon' : 'evening';
}
let sky: HTMLElement | null = null;
/** Set when the screen opens or the day on it changes, and then it stands still. */
function setSky(kind: string) {
  if (sky?.classList.contains(kind)) return;
  const old = sky;
  sky = document.createElement('i');
  sky.className = `psky ${kind}`;
  sky.setAttribute('aria-hidden', 'true');
  if (old) old.after(sky);
  else document.body.prepend(sky);
  document.documentElement.dataset.sky = kind;
  if (!old) return;
  if (moves(sky)) sky.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MS, easing: 'linear' });
  fadeOut(old);
}

export const start = () =>
  look('daylight', {
    today({ opened, from }) {
      if (opened || from) setSky(skyOf(viewDay()));
      // The ring and the three dials in one beat.
      if (opened) [ringOf(), ...dialsOf()].forEach((x) => fillUp(x));
    },
    micros(root) {
      const list = microsOf();
      for (const t of all('.mt', root)) {
        const m = list.find((x) => x.key === t.dataset.k);
        if (!m || m.state === 'unk') continue;
        if (m.state === 'ok') t.insertAdjacentHTML('beforeend', `<i class="pdot" aria-hidden="true">${tick('ptk')}</i>`);
        t.insertAdjacentHTML('beforeend', `<i class="pline" style="width:${Math.min(100, m.part * 100).toFixed(1)}%" aria-hidden="true"></i>`);
        const line = q('.pline', t);
        if (moves(line)) line.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: MS, easing: OUT });
      }
    },
    food: flyToMeal,
  });
