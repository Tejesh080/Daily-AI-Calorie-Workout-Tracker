// The workout that comes next in the plan, the first thing on Train: its coloured card with Start, and under it all its exercises with the weight of last
// time, so what is in it is seen before it begins (owner, 31 December 2026; in the old look since 2 January 2027). A tap on an exercise shows the coach
// doing it on the card, in place of the cover, and a second tap brings the cover back. Nothing opens by it and nothing starts.
import { act } from '../app';
import type { Prescription } from '../data/workouts';
import { exThumb, showsAs } from '../illustrations';
import { coverUrl, minutesOf, type Workout } from '../kinds';
import { lastSets } from '../logic';
import { flash } from '../motion';
import { pairOf, tells } from '../moves/pics';
import { haptic } from '../native';
import { exCount, exOf } from '../session';
import { $, esc } from '../util';
import { setsReps } from './train';

/** The exercise that was tapped, and of which workout. Kept in memory only. */
const V = { w: '', k: '' };

/** The coach at an exercise: of its two poses the one that says more. An exercise of their own shows the coach standing. */
function figure(k: string) {
  const as = showsAs(k, exOf(k).n) || 'bwsquat';
  return `<img class="tnp${tells(as) ? ' b' : ''}" src="${esc(pairOf(as))}" alt="" decoding="async">`;
}
/** The weight of last time, on the right of a row. Without one there is nothing to say. */
function lastKg(k: string) {
  const kg = Math.max(0, ...(lastSets(k) ?? []).map((x) => +x.kg || 0));
  return kg ? `<span class="tnkg num"><span class="sr">Last time </span>${kg}&nbsp;kg</span>` : '';
}
const row = ([k, n, range]: Prescription, on: boolean) =>
  `<button data-act="tnex" data-k="${esc(k)}" aria-pressed="${on}">${exThumb(k, exOf(k).n)}<span class="tnx"><b>${esc(exOf(k).n)}</b><small class="num">${setsReps(n, range, true)}</small></span>${lastKg(k)}</button>`;

/** The next workout of the plan. One without exercises asks for some. */
export function nextUp(w: Workout): string {
  const id = esc(w.id),
    name = esc(w.n);
  if (!w.x.length) return `<div class="card hero nextup"><h2>Next: ${name}</h2><p class="note">No exercises yet</p><button class="btn wide" data-act="progedit" data-k="${id}">Add exercises</button></div>`;
  const on = V.w === w.id && w.x.some((x) => x[0] === V.k) ? V.k : '';
  return `<div class="wc whero${on ? ' man' : ''}" style="--g:var(--g-${w.kind})"><img class="tncov" src="${esc(coverUrl(`w-${w.pic}`))}" alt="" decoding="async"><span class="tnman" aria-hidden="true">${on ? figure(on) : ''}</span><button class="wtap" data-act="wkopen" data-k="${id}"><small>Next in your plan</small><b>${name}</b><span class="num">${exCount(w.x.length)}, about&nbsp;${minutesOf(w)}&nbsp;min</span></button><button class="btn wgo" data-act="wkstart" data-k="${id}">Start<span class="sr"> ${name}</span></button></div>
  <div class="card tnl" role="group" aria-label="Exercises of ${name}" data-w="${id}">${w.x.map((x) => row(x, x[0] === on)).join('')}</div>`;
}

act({
  tnex(k, el) {
    const list = el?.closest<HTMLElement>('.tnl'),
      hero = $('#view .whero'),
      man = hero?.querySelector('.tnman');
    if (!list || !hero || !man) return;
    const on = el!.getAttribute('aria-pressed') !== 'true';
    Object.assign(V, { w: list.dataset.w ?? '', k: on ? k : '' });
    haptic('tap');
    list.querySelectorAll<HTMLElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(on && b.dataset.k === k)));
    if (on) man.innerHTML = figure(k);
    hero.classList.toggle('man', on);
    if (on) flash(man.firstElementChild);
  },
});
