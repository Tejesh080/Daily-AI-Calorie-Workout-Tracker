// The first second of a cold start: liquid metal covers the screen while the app is read from the phone, and runs off downwards from the first screen
// (Molten Sun, 31 December 2026; the owner on the prototype with it: "Yes this looks good"). It is the only place with liquid metal, and it makes
// nobody wait: it goes as soon as there is a screen under it, a tap takes it away at once, and from the moment it runs taps reach what lies below.
// It never comes back while the app is open, nor with less motion, on the way back from Google, or when its picture is late.
import { sheet, tab } from './app';
import { OPEN_MS, reduced } from './motion';
import { isNative } from './native';
import metal from './objects/metal.webp?url';

/** Where the edge of the metal lies in its picture, from the top, and how much of it has to be out of sight for the screen to be covered. */
const LIP = 0.16;
/** It is seen for this long at least, or it would only flicker; and no longer than this without a screen to show. */
const SEEN_MS = 260, MOST_MS = 2500; // prettier-ignore
const KEY = 'opened';

let box: HTMLElement | null = null;
/** When the metal was on the screen for the first time. 0 while its picture is on the way. */
let since = 0;
/** When it began to run off. */
let runs = 0;
let waiting: (() => void)[] = [];

/** Runs `f` when the first screen can be seen: at once, or as soon as the metal is off it. */
export const opened = (f: () => void) => void (box ? waiting.push(f) : f());

/** What waited for the first screen begins. */
function tell() {
  const all = waiting;
  waiting = [];
  all.forEach((f) => f());
}
function end() {
  box?.remove();
  box = null;
  document.body.classList.remove('opening', 'named');
  removeEventListener('pointerdown', tapped, true);
  tell();
}

/**
 * A tap takes the metal away. One that landed on it is for the metal alone: the browser hands the click of a finger to whatever is there once
 * the metal is gone, so that the + was pressed, or a page opened, that nobody saw. That click goes nowhere.
 */
function tapped(e?: Event) {
  const onIt = !!(e?.target as Element | null | undefined)?.closest?.('#open');
  end();
  if (!onIt) return;
  const eat = (c: Event) => {
    c.stopPropagation();
    c.preventDefault();
    done();
  };
  // A finger that stayed or slid away made no click: the next touch is a new one.
  const done = () => {
    removeEventListener('click', eat, true);
    removeEventListener('pointerdown', done, true);
  };
  addEventListener('click', eat, true);
  addEventListener('pointerdown', done, true);
}

/** One picture of the metal: it hangs in slices that sway against each other, so it looks liquid, and `y` is how far it has run. */
function draw(c: CanvasRenderingContext2D, pic: HTMLImageElement, y: number, t: number) {
  const { width: w, height: h } = c.canvas,
    k = Math.max((w + 28) / pic.naturalWidth, h / (pic.naturalHeight * (1 - LIP) * 0.97)),
    high = pic.naturalHeight * k,
    top = Math.round(-LIP * high + y), // whole points: a slice that ends between two of them leaves a line
    slice = 6;
  c.clearRect(0, 0, w, h);
  for (let at = Math.max(0, Math.floor(-top / slice)) * slice; at < high && top + at < h; at += slice) {
    const sway = 9 * Math.sin(at * 0.011 + t * 2.1) + 4 * Math.sin(at * 0.027 - t * 1.6);
    c.drawImage(pic, 0, at / k, pic.naturalWidth, slice / k, (w - pic.naturalWidth * k) / 2 + sway, top + at, pic.naturalWidth * k, slice);
  }
}

/** The name in large words, for somebody who is here for the first time. They glide into the corner, where the name of the app stands. */
function words() {
  const title = document.getElementById('ttitle'),
    text = title?.firstChild;
  if (!box || !title || !text) return null;
  const names = title.textContent!.split(' '),
    p = document.createElement('p');
  p.innerHTML = names.map((n) => `<b>${n}</b>`).join('');
  box.prepend(p);
  document.body.classList.add('opening');
  return () => {
    document.body.classList.add('named');
    tell();
    let at = 0;
    const go = [...p.children].map((el, i) => {
      const r = document.createRange();
      r.setStart(text, at);
      r.setEnd(text, (at += names[i].length));
      at++;
      const to = r.getBoundingClientRect(),
        from = el.getBoundingClientRect(),
        k = to.width / from.width;
      return el.animate([{ transform: 'none' }, { transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${k})` }], { duration: 420, easing: 'cubic-bezier(.3,.9,.25,1)', fill: 'forwards' });
    });
    go[go.length - 1].onfinish = end;
    setTimeout(end, 520); // a tab in the background never tells
  };
}

/** There is a screen under the metal now: it runs off. */
export function uncover() {
  if (!box || runs) return;
  if (!since || sheet || document.hidden) return end();
  // On Android the start picture of the system lies over it until now.
  const wait = isNative() ? SEEN_MS : Math.max(0, since + SEEN_MS - performance.now());
  runs = performance.now() + wait;
  const then = tab === 'welcome' && document.querySelector('form[data-form=welcome][data-step="0"]') ? words() : null;
  setTimeout(() => box?.classList.add('runs'), wait);
  setTimeout(() => box && (then ? then() : end()), wait + OPEN_MS);
}

function begin() {
  if (typeof document === 'undefined' || typeof sessionStorage === 'undefined' || typeof requestAnimationFrame !== 'function') return;
  try {
    if (sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
  } catch {
    return;
  }
  if (reduced() || document.hidden || /[?&#](code|error|access_token|id_token)=/.test(location.href)) return;
  const pic = new Image(),
    canvas = document.createElement('canvas'),
    c = canvas.getContext('2d');
  if (!c) return;
  box = document.createElement('div');
  box.id = 'open';
  box.setAttribute('aria-hidden', 'true');
  box.append(canvas);
  pic.onload = () => {
    if (!box) return;
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    document.body.append(box);
    since = performance.now();
    const frame = (now: number) => {
      if (!box) return;
      const p = runs ? Math.min(1, Math.max(0, (now - runs) / OPEN_MS)) : 0;
      draw(c, pic, p * p * (3 - 2 * p) * canvas.height * 1.12, now / 1000);
      if (p < 1) requestAnimationFrame(frame);
      else canvas.remove();
    };
    frame(since);
  };
  pic.onerror = end;
  pic.src = metal;
  addEventListener('pointerdown', tapped, true);
  setTimeout(uncover, MOST_MS);
}
begin();
