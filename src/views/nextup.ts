// The workout that comes next in the plan, the first thing on Train (Molten Sun, 31 December 2026, after the prototype the owner said yes to: “Yes this
// looks good”): its name, the coach on the wall at one of its exercises, all of them as rows with the weight of last time, and Start. A tap on a row lays
// the glass on it and shows the coach at that one. Nothing opens by it and nothing starts: what is in the workout is seen before it begins.
import { act, drawn } from '../app';
import { exCount, exOf } from '../session';
import { showsAs } from '../illustrations';
import { minutesOf, type Workout } from '../kinds';
import { lastSets } from '../logic';
import { flash } from '../motion';
import { pairOf, tells } from '../moves/pics';
import { haptic } from '../native';
import type { Prescription } from '../data/workouts';
import { $, esc } from '../util';
import { goSvg } from './exlist';
import { setsReps } from './train';

/** The exercise that was chosen, and of which workout. Kept in memory only. */
const V = { w: '', k: '' };
const nb = (s: string) => s.replace(/ /g, '\u00a0');

/** The coach at an exercise: of its two poses the one that says more, with the shadow on the wall. An exercise of their own shows the coach standing. */
function figure(k: string) {
  const as = showsAs(k, exOf(k).n) || 'stand';
  return `<img class="tnp${tells(as) ? ' b' : ''}" src="${esc(pairOf(as))}" alt="" decoding="async">`;
}
/** The weight of last time, on the right of a row. Without one there is nothing to say. */
function lastKg(k: string) {
  const kg = Math.max(0, ...(lastSets(k) ?? []).map((x) => +x.kg || 0));
  return kg ? `<span class="tnkg num">${kg}&nbsp;kg</span>` : '';
}
const row = (x: Prescription, on: boolean) =>
  `<button data-act="tnex" data-k="${esc(x[0])}" aria-pressed="${on}"><span><b>${esc(exOf(x[0]).n)}</b><small class="num">${setsReps(x[1], x[2])}</small></span>${lastKg(x[0])}</button>`;

/** The next workout of the plan. One without exercises asks for some. */
export function nextUp(w: Workout): string {
  const id = esc(w.id),
    name = esc(w.n);
  if (!w.x.length) return `<div class="card hero nextup"><h2>Next: ${name}</h2><p class="note">No exercises yet</p><button class="btn wide" data-act="progedit" data-k="${id}">Add exercises</button></div>`;
  const k = V.w === w.id && w.x.some((x) => x[0] === V.k) ? V.k : w.x[0][0];
  return `<div class="tnext"><button class="tnh" data-act="wkopen" data-k="${id}"><span><b>${name}</b><small class="num">${exCount(w.x.length)}, ${nb(`about ${minutesOf(w)} min`)}</small></span>${goSvg}</button>
  <div class="tnman" aria-hidden="true">${figure(k)}</div>
  <div class="tnl" role="group" aria-label="Exercises of ${name}" data-w="${id}">${w.x.map((x) => row(x, x[0] === k)).join('')}</div>
  <div class="tngo"><button class="btn wide" data-act="wkstart" data-k="${id}">Start workout<span class="sr">: ${name}</span></button></div><i class="tnend" aria-hidden="true"></i></div>`;
}

act({
  tnex(k, el) {
    const list = el?.closest<HTMLElement>('.tnl'),
      man = $('#view .tnman');
    if (!list || !man || (V.k === k && el?.getAttribute('aria-pressed') === 'true')) return;
    Object.assign(V, { w: list.dataset.w ?? '', k });
    haptic('tap');
    list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
    man.innerHTML = figure(k);
    flash(man.firstElementChild);
  },
});

// While the list is longer than the screen, Start stands over it, and the rows fade away under it. At its own place at the end it needs no ground.
let seen: IntersectionObserver | null = null;
drawn.push(() => {
  seen?.disconnect();
  const end = $('#view .tnend'),
    go = $('#view .tngo');
  if (!end || !go || typeof IntersectionObserver !== 'function') return;
  seen = new IntersectionObserver(([e]) => go.classList.toggle('over', !e.isIntersecting && e.boundingClientRect.top > 0));
  seen.observe(end);
});
