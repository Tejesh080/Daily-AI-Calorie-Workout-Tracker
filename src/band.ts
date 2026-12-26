import { drawn } from './app';
import { clockOn } from './native';

// The block of colour behind the top of every tab (`.band` in src/styles.css). It is one element that stays in the page while
// the screens change: here it is told where the last thing that stands on it ends (`data-band`), and where the ring is
// that the red of a day over its target pours out of.

/** How far down the page an element ends, whatever is moving it at the moment. */
function endOf(el: HTMLElement): number {
  let y = el.offsetHeight;
  for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}
const DEEP = 3000; // the height of `.band i`
let on: HTMLElement | null = null;
let tab = '';
let live = false;
let ro: ResizeObserver | undefined;

/** The strip behind the phone's clock on the website is painted by the browser, in the colour named in the page's head. */
const plain = new Map<Element, string>();
function paintStrip(band: boolean) {
  const over = document.body.dataset.day === 'over' && tab === 'today',
    c = band ? getComputedStyle(document.querySelector(over ? '.band b' : '.band i')!).backgroundColor : '';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (!plain.has(m)) plain.set(m, m.getAttribute('content') ?? '');
    m.setAttribute('content', c || plain.get(m)!);
  });
}

export function fitBand() {
  const band = typeof window === 'undefined' ? null : document.querySelector<HTMLElement>('.band');
  if (!band?.style?.setProperty) return;
  // The steps of the welcome that are not shown have no place.
  const last = [...document.querySelectorAll<HTMLElement>('#view [data-band]')].filter((x) => x.offsetHeight).pop() ?? null,
    y = last ? endOf(last) : 0,
    same = tab === document.body.dataset.tab;
  tab = document.body.dataset.tab ?? '';
  for (const el of [document.body, document.documentElement])
    if (last && el) el.dataset.band = '';
    else delete el?.dataset.band;
  // On the same screen the red pours and drains; going to another one it is simply there or not.
  band.classList.toggle('stay', same);
  band.style.setProperty('--fh', `${y}px`);
  const ring = tab === 'today' ? document.querySelector('#view .hero .cring')?.getBoundingClientRect() : null;
  if (ring?.width) {
    const x = Math.round(ring.left + ring.width / 2),
      down = Math.round(ring.top + window.scrollY + ring.height / 2);
    band.style.setProperty('--cx', `${x}px`);
    band.style.setProperty('--cy', `${DEEP - y + down}px`);
    // As far as the corner that is furthest from it, and what shows above the page when it is pulled down.
    band.style.setProperty('--cr', `${Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(down, y - down))) + 60}px`);
  }
  clockOn(last ? getComputedStyle(document.body).getPropertyValue('--slab-ink') : '');
  paintStrip(!!last);
  // The first place is taken without a move.
  if (!live && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => band.classList.add('live'));
  live = true;
  if (last !== on && typeof ResizeObserver === 'function') {
    ro?.disconnect();
    on = last;
    if (last) (ro ??= new ResizeObserver(() => fitBand())).observe(last);
  }
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  drawn.push(fitBand);
  window.addEventListener('resize', fitBand);
}
