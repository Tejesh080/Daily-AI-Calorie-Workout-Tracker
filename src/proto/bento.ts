// A design prototype of Today and Micronutrients, on only with ?look=bento. Today is a grid of tiles that feel like soft keys, on a ground with a
// fine grid of dots, and the twenty nutrients are a table of rings that fits one screen.
import './bento.css';
import { settle, tw, twAttr } from '../motion';
import { listNames } from '../names';
import { fmtAmount } from '../nutrients';
import { VITAMINS, type Micro } from '../views/micro';
import { OUT, all, look, microsOf, moves, q, tick } from './kit';

/** Where each meal and the water, steps and weight stood on the page, for the glide to where they stand now. */
let tops = new Map<string, number>();
const flips = () => all('#view [data-flip]');
/** The app worked its glide out before the tiles were apart. This is the same one with the right places. */
function glide(same: boolean) {
  const was = tops;
  tops = new Map(flips().map((el) => [el.dataset.flip!, el.offsetTop]));
  for (const el of flips()) {
    for (const a of el.getAnimations?.() ?? []) a.cancel();
    const by = (was.get(el.dataset.flip!) ?? el.offsetTop) - el.offsetTop;
    if (same && by && Math.abs(by) < innerHeight && moves(el)) el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 300, easing: OUT });
  }
}
function onToday(first: boolean, same: boolean) {
  const hero = q('.hero[data-days]')!,
    mac = q('.nmac', hero),
    foot = q('.nfoot', hero);
  if (mac) {
    const says = q('.sr:last-child', mac)!.outerHTML,
      grid = document.createElement('div');
    grid.className = 'nmac bmac';
    for (const m of all('.mc', mac)) {
      grid.insertAdjacentHTML('beforeend', '<button class="bkey" data-act="nutri" data-k="m"></button>');
      grid.lastElementChild!.append(m);
      grid.lastElementChild!.insertAdjacentHTML('beforeend', says);
    }
    mac.remove();
    hero.after(grid);
  }
  if (foot) {
    foot.classList.add('bkey');
    (q('.bmac') ?? hero).after(foot);
  }
  glide(same);
  if (!first) return;
  const html = document.documentElement;
  html.classList.add('bstill');
  setTimeout(() => html.classList.remove('bstill'), 200);
}

/** The edge of a key, from the middle of its top once round. */
const RIM = 'M30 1H46A13 13 0 0 1 59 14V46A13 13 0 0 1 46 59H14A13 13 0 0 1 1 46V14A13 13 0 0 1 14 1Z';
function onMicros(root: HTMLElement) {
  const body = q('.sheet-b', root)!,
    list = microsOf(),
    one = (m: Micro, sign: string) => {
      const id = `br-${m.key}`,
        known = m.state !== 'unk',
        ok = m.state === 'ok',
        pct = Math.floor(Math.min(1, m.part) * 100 + 1e-9);
      return `<button class="bring${ok ? ' ok' : known ? '' : ' unk'}" data-act="nutr" data-k="${m.key}"><svg class="brim" viewBox="0 0 60 60" aria-hidden="true"><path d="${RIM}"/>${known && pct ? `<path class="bv" pathLength="100" d="${RIM}" ${twAttr(id)} style="${tw(id, 'stroke-dashoffset', String(100 - (ok ? 100 : pct)), '100')}"/>` : ''}</svg><b aria-hidden="true">${sign}</b><span class="sr">${m.name}, ${known ? `${fmtAmount(m.x, m.unit)}&nbsp;${m.unit}, ` : ''}</span>${ok ? `<span class="sr">Reached</span>${tick('ptk')}` : `<small class="num">${known ? (pct || !m.x ? `${pct}%` : '<span class="sr">Under </span><span aria-hidden="true">&lt;</span>1%') : '<span aria-hidden="true">?</span><span class="sr">Not known</span>'}</small>`}</button>`;
    };
  for (const group of all('.mts', body)) {
    const rings = all('.mt', group).map((t) => one(list.find((m) => m.key === t.dataset.k)!, q('b', t)!.innerHTML));
    group.outerHTML = `<div class="btab">${rings.join('')}</div>`;
  }
  // The amounts are on the page of each nutrient. The three furthest from their targets are said here.
  const least = list
    .filter((m) => m.kind === 'min' && m.state !== 'ok' && m.state !== 'unk')
    .sort((a, b) => a.part - b.part)
    .slice(0, 3)
    .map((m) => `${VITAMINS.includes(m.key) && m.key !== 'omega3' ? m.name.charAt(0).toLowerCase() + m.name.slice(1) : m.name.toLowerCase()} ${fmtAmount(m.x, m.unit)} of&nbsp;${fmtAmount(m.target, m.unit)}&nbsp;${m.unit}`);
  if (least.length) all('.btab', body).pop()!.insertAdjacentHTML('afterend', `<p class="note bleast">Least so far: ${listNames(least)}.</p>`);
  settle(root);
}

let first = true;
export const start = () =>
  look('bento', {
    today({ was }) {
      onToday(first, !!was);
      first = false;
    },
    micros: onMicros,
  });
