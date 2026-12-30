// A design prototype of Today and Micronutrients, on only with ?look=alive. No new colour and no new ground: every movement has a cause, and
// Micronutrients begins with what is still missing.
import './alive.css';
import { actionFor, sheet } from '../app';
import { SLOTS } from '../state';
import { MINERALS, VITAMINS } from '../views/micro';
import { viewDay } from '../views/today';
import { MS, OUT, all, dialsOf, fillUp, look, microsOf, moves, q, ringOf, spring, tick, type Change } from './kit';

// ---------- what stood where, before a tap changed it ----------
let rows = new Map<string, { top: number; el: HTMLElement; at: string }>(),
  tappedDay = false;
addEventListener(
  'click',
  (e) => {
    tappedDay = !!(e.target as Element).closest?.('.wk,.back');
    rows = new Map(
      all('.diary [data-act="entry"]').map((b) => {
        const el = b.closest<HTMLElement>('.swp') ?? b;
        return [b.dataset.k!, { top: el.getBoundingClientRect().top, el: el.cloneNode(true) as HTMLElement, at: el.closest<HTMLElement>('.dmeal')!.dataset.flip! }];
      }),
    );
  },
  true,
);

/** A food was deleted: its row folds away where it stood, and the message that can bring it back comes from there. */
function fold(gone: string[]) {
  for (const id of gone) {
    const was = rows.get(id),
      li = was && q(`.dmeal[data-flip="${was.at}"]`);
    if (!was || !li || !moves(li)) continue;
    // Where the card stands now, not where the app's own glide has it for the moment.
    const shift = new DOMMatrix(getComputedStyle(li).transform).m42;
    was.el.classList.add('pgone');
    was.el.style.top = `${was.top - li.getBoundingClientRect().top + shift}px`;
    li.append(was.el);
    const go = was.el.animate([{ transform: 'none', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0 }], { duration: 240, easing: OUT, fill: 'forwards' });
    go.onfinish = go.oncancel = () => was.el.remove();
    const note = q('#toastbox .toast');
    if (moves(note)) note.animate([{ transform: `translateY(${was.top - note.offsetTop}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: MS, easing: OUT });
  }
}
/** A target was reached: what counts it gives one beat, and its tick is drawn. */
function reached({ was, now }: Change) {
  if (!was) return;
  const beat = (el: Element | null, ticks: Element | null) => {
    if (moves(el)) el.animate([{ transform: 'none' }, { transform: 'scale(1.09)', offset: 0.4 }, { transform: 'none' }], { duration: 240, easing: spring('--gentle') });
    const p = ticks?.querySelector('path');
    if (!moves(p)) return;
    p.setAttribute('pathLength', '100');
    p.animate([{ strokeDasharray: '100 100', strokeDashoffset: 100 }, { strokeDasharray: '100 100', strokeDashoffset: 0 }], { duration: 240, easing: OUT });
  };
  const habit = (i: number) => q(`.hab:nth-child(${i})`);
  if (now.met.protein && !was.met.protein) beat(q('.nmac .dial'), q('.nmac .ptick'));
  if (now.met.water && !was.met.water) beat(q('.hob', habit(1)!), q('.stdone', habit(1)!));
  if (now.met.steps && !was.met.steps) beat(q('.hob', habit(2)!), q('.stdone', habit(2)!));
}
function onToday(c: Change) {
  // Opened: the ring, then protein, carbs and fat, each 75 ms after the one before, all there after 300.
  if (c.opened) [ringOf(), ...dialsOf()].forEach((x, i) => fillUp(x, i * 75));
  // Another day comes from the side its date lies on, as it does when the card is pulled. A pulled card has moved already.
  if (c.from) {
    const side = c.now.d > c.from ? 1 : -1;
    [tappedDay ? q('.hero[data-days]') : null, q('.diary'), q('.habits')].forEach((el, i) => moves(el) && el.animate([{ opacity: 0.45, transform: `translateX(${side * 44}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 20, easing: OUT, fill: 'backwards' }));
  }
  if (c.gone.length) fold(c.gone);
  if (c.was && c.now.water > c.was.water) {
    const tile = q('.hab.water');
    if (moves(tile)) {
      tile.insertAdjacentHTML('beforeend', '<span class="pwet" aria-hidden="true"><i></i></span>');
      const wet = tile.lastElementChild!,
        go = wet.firstElementChild!.animate([{ transform: 'scale(.12)', opacity: 0.5 }, { transform: 'none', opacity: 0 }], { duration: MS, easing: 'ease-out' });
      go.onfinish = go.oncancel = () => wet.remove();
    }
  }
  reached(c);
  tappedDay = false;
}

// ---------- the + becomes the sheet ----------
type Grow = { finished: Promise<void>; skipTransition(): void };
let growing: Grow | null = null;
/** While the picture grows the browser gives every touch to the page itself. A finger ends it, and its tap goes to what it is on. */
document.addEventListener('pointerdown', () => growing?.skipTransition(), true);
document.addEventListener(
  'click',
  (e) => {
    if (e.target === document.documentElement && e.isTrusted) document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-act]')?.click();
    const plus = (e.target as Element).closest?.<HTMLElement>('.tabs .add, .dmeal .radd'),
      by = plus?.closest<HTMLElement>('[data-act]'),
      go = by && actionFor(by.dataset.act),
      d = document as Document & { startViewTransition?: (f: () => void) => Grow };
    if (!plus || !go || sheet || !d.startViewTransition || !moves(plus)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const name = (el: HTMLElement | null, v: string) => el?.style.setProperty('view-transition-name', v);
    name(plus, 'pgrow');
    const t = (growing = d.startViewTransition(() => {
      name(plus, '');
      go(by.dataset.k ?? '', by, e);
      for (const s of ['.sheet-bg', '.sheet-p']) q(`#sheet ${s}`)?.style.setProperty('animation', 'none');
      name(q('#sheet .sheet-p'), 'pgrow');
    }));
    t.finished.catch(() => {}).then(() => {
      name(plus, '');
      name(q('#sheet .sheet-p'), '');
      growing = null;
    });
  },
  true,
);

// ---------- vitamins and minerals ----------
/** What was reached when the sheet was last seen, by day. */
const known = new Map<string, Set<string>>();
function onMicros(root: HTMLElement) {
  const body = q('.sheet-b', root)!,
    list = microsOf().filter((m) => m.kind === 'min' && [...VITAMINS, ...MINERALS].includes(m.key)),
    tiles = new Map(all('.mt', body).map((t) => [t.dataset.k!, t])),
    ok = [VITAMINS, MINERALS].flatMap((g) => g.map((k) => list.find((m) => m.key === k)!).filter((m) => m?.state === 'ok')),
    left = list.filter((m) => m.state !== 'ok').sort((a, b) => +(a.state === 'unk') - +(b.state === 'unk') || a.part - b.part),
    was = known.get(viewDay());
  known.set(viewDay(), new Set(ok.map((m) => m.key)));
  for (const x of all('.mts', body)) {
    x.previousElementSibling?.remove();
    x.remove();
  }
  const box = document.createElement('div');
  const chip = (m: (typeof ok)[number]) => `<span class="pchip" data-c="${m.key}">${q('b', tiles.get(m.key)!)!.innerHTML}${tick('ptk')}</span>`,
    chips = [VITAMINS, MINERALS].map((g) => ok.filter((m) => g.includes(m.key)).map(chip).join('')).filter(Boolean).join('<span class="pbrk"></span>');
  box.innerHTML = `${left.length ? `<div class="sec"><h3>Still to go</h3><small>${left.length} of ${list.length}</small></div><div class="pgo"></div>` : ''}${ok.length ? `<details class="card pdone"><summary><span>Reached, ${ok.length}</span><span class="pchips" aria-hidden="true">${chips}</span></summary><div class="pall"></div></details>` : ''}`;
  for (const m of left) {
    const t = tiles.get(m.key)!;
    if (m.state !== 'unk') t.insertAdjacentHTML('beforeend', `<i class="pbar" aria-hidden="true"><u style="width:${(m.part * 100).toFixed(1)}%"></u></i>`);
    q('.pgo', box)!.append(t);
  }
  ok.forEach((m) => q('.pall', box)!.append(tiles.get(m.key)!));
  q('.mnh', body)!.after(...box.childNodes);
  // Reached since the sheet was last open: the tile goes down to its place among the others, once the sheet is up.
  const news = was ? ok.filter((m) => !was.has(m.key)).slice(0, 3) : [];
  news.forEach((m, i) => {
    const chip = q(`[data-c="${m.key}"]`, body)!,
      first = q('.pgo', body) ?? q('.pdone', body)!;
    if (!moves(chip)) return;
    const t = tiles.get(m.key)!.cloneNode(true) as HTMLElement,
      o = body.getBoundingClientRect(),
      a = first.getBoundingClientRect(),
      b = chip.getBoundingClientRect(),
      w = (a.width - 8) / 2,
      x = a.left - o.left + (i % 2) * (w + 8),
      y = a.top - o.top + body.scrollTop;
    t.className = 'mt pfall';
    t.removeAttribute('data-act');
    Object.assign(t.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, transformOrigin: '0 0' });
    body.append(t);
    const go = t.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: `translate(${b.left - o.left - x}px,${b.top - o.top + body.scrollTop - y}px) scale(${b.width / w},${b.height / t.offsetHeight})`, opacity: 0 }], { duration: MS, delay: 240, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' });
    chip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 60, delay: 240 + MS - 60, fill: 'backwards' });
    go.onfinish = go.oncancel = () => t.remove();
  });
}

export const start = () =>
  look('alive', {
    today: onToday,
    micros: onMicros,
    // The row grows into its meal while the number and the ring move on: one beat, and nothing flies.
    food({ el, id, slot }) {
      el.remove();
      const b = q(`.diary [data-act="entry"][data-k="${CSS.escape(id)}"]`),
        row = b?.closest('.swp') ?? b;
      if (moves(row) && SLOTS.includes(slot)) row.animate([{ transform: 'scaleY(.2)', transformOrigin: '50% 0', opacity: 0 }, { transform: 'none', transformOrigin: '50% 0', opacity: 1 }], { duration: MS, easing: OUT });
    },
  });
