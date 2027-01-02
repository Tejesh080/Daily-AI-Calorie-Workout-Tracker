// The 3D man on the page of an exercise: his first pose is there at once as a picture, then he takes its place, does three reps and stops
// (owner, 28 December 2026: "build it with my 3D man"). He never moves in a list and never by himself again: "Show it again" does. A finger across
// him turns him, one down scrolls; the glass on the picture, a tap on him, or two fingers bring him closer. A phone that is slow, saves data or wants less movement keeps the two pictures. What he does: src/moves/.
import { act, drawn, sheet, sheetClosers } from '../app';
import { coach } from '../coach';
import { LIB } from '../data/workouts';
import { factsOf } from '../data/moves';
import { showsAs } from '../illustrations';
import { reduced } from '../motion';
import { litOf } from '../moves/lit';
import type { Man } from '../moves/man';
import type { Motion } from '../moves/play';
import { pairOf } from '../moves/pics';
import { esc } from '../util';

export const REPS = 3;
/** Longer than this for one picture (ms, on average) and he gets fewer pixels; still so with half of them, and the pictures come back. */
const SLOW = 26;
/** Frames looked at before each judgement; the first ones, in which he is made ready, do not count. */
const LOOK = 15;
/** So long for one picture (ms) and the page hangs with him: judged after half a second, or he would hold it up for 20 s. */
const HANGS = 80;
/** So long, and fewer pixels would not save him either. */
const HOPELESS = 160;
/** The fewest pixels he is drawn with for each px of the page. */
const FEWEST = 0.75;

/** What the last pictures (ms each) say about this phone: null, nothing yet; the pixels he goes on with; 0, back to the two pictures. */
export function pace(seen: readonly number[], px: number): number | null {
  // All but the first ones and the longest: one hiccup says nothing.
  const sum = (from: number) => {
      const most = seen.slice(from).sort((a, b) => a - b).slice(0, -1), // prettier-ignore
        all = most.reduce((a, b) => a + b, 0);
      return { all, each: all / (most.length || 1) };
    },
    soon = sum(1);
  if (soon.all > 500 && soon.each > HANGS) return px <= FEWEST || soon.each > HOPELESS ? 0 : FEWEST;
  if (seen.length < LOOK) return null;
  if (sum(5).each <= SLOW) return px;
  return px <= FEWEST ? 0 : Math.max(FEWEST, px * 0.66);
}
/** Degrees for each px of a finger, as in Muscles this week. */
const TURN = 0.62;
/** So many times as large with the button: “a little bit” (owner, 29 December 2026). Two fingers go on to CLOSEST in src/moves/man.ts. */
export const CLOSER = 1.7;
/** For so long he comes closer (ms). */
const NEARING = 240;
/** A finger that is up again sooner than this (ms), and did not turn him, was a tap. */
const TAP = 400;
/** So much at the right of a low stage is under its two round buttons (px). */
const BUTTONS = 60;
/** What eases out: quick at first, then slower. */
const ease = (u: number) => 1 - (1 - u) ** 3;
const GLASS = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 20 20M8 10.5h5"/><path class="up" d="M10.5 8v5"/></svg>'; // prettier-ignore
/** “Show it again” where there is no room for the words: on the low stage in a workout. */
const AGAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 4.2v4.2h4.2"/></svg>';

/** This phone could not draw him, or was too slow for it: not tried again until the app is opened again. */
let cannot = false;
const canMove = () => {
  const n = (typeof navigator === 'undefined' ? {} : navigator) as { connection?: { saveData?: boolean }; deviceMemory?: number };
  return !cannot && !reduced() && !n.connection?.saveData && !((n.deviceMemory ?? 8) <= 2);
};

/** The stage of an exercise: its two poses, of which only the first shows until it is clear that he can't move. '' when nothing is near it. */
export function manStage(k: string, name: string): string {
  const as = showsAs(k, name),
    url = pairOf(as);
  if (!url) return '';
  // The <i> is a square, as high as the stage and no wider than its place: one half of the picture fills it.
  const img = `<i><img src="${esc(url)}" alt="" decoding="async"></i>`,
    hold = factsOf(as).size === 'hold';
  return `<div class="manbox${hold ? ' hold' : ''}${canMove() ? '' : ' still'}" data-man="${as}"><div class="manpics" aria-hidden="true"><span class="mp">${img}<small>Start</small></span>${hold ? '' : `<span class="mp mb">${img}<small>End</small></span>`}</div><button class="ghost manzoom" data-act="manzoom" aria-label="Zoom in">${GLASS}</button><button class="ghost managain" data-act="managain" hidden>${AGAIN}<span>Show it again</span></button></div>`;
}

let man: Man | null = null,
  motions: Record<string, Motion> | null = null,
  stage: HTMLElement | null = null,
  shows = '',
  visit = 0,
  coming = false,
  raf = 0,
  nearing = 0, // the same for coming closer
  closer = false, // near him, or on the way there
  grown = 1, // how much of a wide stage he has: he begins as large as the still picture that stood there
  t = 0, // where in his reps he is, ms
  last = 0,
  px = 1, // pixels of the picture for each px of the page
  seen: number[] = [],
  aside = false, // a rest runs, and he has half of the stage
  sizes: ResizeObserver | null = null,
  length = 0; // of all his reps, ms

const again = (on: boolean) => {
  const b = stage?.querySelector<HTMLButtonElement>('.managain');
  if (b) b.hidden = !on;
};
function fit() {
  const [w, h] = [stage?.clientWidth ?? 0, stage?.clientHeight ?? 0];
  if (man && w && h) man.size(Math.round(w * px), Math.round(h * px), w > h && !resting() ? Math.round(BUTTONS * px) : 0);
}
const resting = () => !!stage?.closest('.rests');
/** A rest began or is over: he walks to the half of the stage beside its clock, or back to the middle. Looked at once the page is drawn, or he would
    walk again with every answer. */
function walk() {
  if (!man || resting() === aside) return;
  aside = !aside;
  // On his way aside the whole of his place moves, or its edge would cut him.
  const [who, from]: [HTMLElement | null, number] = aside ? [stage, -58] : [man.canvas, 27];
  if (!reduced()) who?.animate?.([{ transform: `translateX(${from}%)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.23,1,.32,1)' });
}
/** Puts him to so much of the stage. */
const grow = (u: number) => man?.spread(ease((grown = u)));
// A stage with no height is not seen (a short phone leaves him out, styles.css): nothing is drawn for it, or a slow phone hangs on unseen frames.
const draw = () => stage?.clientHeight !== 0 && man?.draw(t);
function halt() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}
/** No nearer, and no further. */
function stay() {
  if (nearing) cancelAnimationFrame(nearing);
  nearing = 0;
}
/** What the glass does next. */
function glass(on = (man?.near() ?? 1) > 1) {
  const b = stage?.querySelector('.manzoom');
  closer = on;
  stage?.classList.toggle('near', on); // close up he fades out towards the edges
  b?.classList.toggle('out', on);
  b?.setAttribute('aria-label', on ? 'Zoom out' : 'Zoom in');
}
/** Closer to the part of him that works, or back to all of him. While he moves he is drawn anyway. */
function zoom() {
  if (!man) return;
  stay();
  const from = man.near(),
    to = closer ? 1 : CLOSER;
  glass(!closer);
  let began = 0;
  const come = (now: number) => {
    if (!man) return;
    began ||= now;
    const u = Math.min(1, (now - began) / NEARING);
    man.close(u < 1 ? from + (to - from) * ease(u) : to);
    if (!raf) draw();
    nearing = u < 1 ? requestAnimationFrame(come) : 0;
  };
  nearing = requestAnimationFrame(come);
}
/** He stands still in his first pose, with the button to see it again. */
function rest() {
  halt();
  t = 0;
  draw();
  again(true);
}
/** Back to the pictures, for this phone. */
function giveUp() {
  cannot = true;
  const at = stage;
  leaveMan();
  at?.classList.remove('on');
  at?.classList.add('still');
}
function step(now: number) {
  raf = 0;
  if (!man) return;
  const ms = last ? now - last : 0;
  last = now;
  // A moment the phone was busy with something else is not jumped over.
  t += Math.min(ms, 100);
  if (ms) seen.push(ms);
  const next = pace(seen, px);
  if (next === 0) return giveUp();
  if (next !== null) {
    seen = [];
    if (next !== px) {
      px = next;
      man.shadow(false); // one pass less for a phone that only just keeps up
      fit();
    }
  }
  if (t >= length) return rest();
  if (grown < 1) grow(Math.min(1, t / NEARING));
  draw();
  raf = requestAnimationFrame(step);
}
function play() {
  if (!man) return;
  halt();
  [t, last, seen] = [0, 0, []];
  again(false);
  raf = requestAnimationFrame(step);
}

/** Puts him on the stage and lets him do his reps. False: the pictures stay. */
export async function showMan(at: HTMLElement): Promise<boolean> {
  const k = at.dataset?.man ?? '';
  if (!canMove() || !LIB[k]) {
    leaveMan();
    at.classList.add('still');
    return false;
  }
  // Already here, or on his way: drawing the rest of the page again changes nothing for him.
  if (stage === at && (coming || man?.canvas.isConnected)) return true;
  const mine = ++visit;
  stage = at;
  if (!man) {
    coming = true;
    try {
      const [{ makeMan }, kit] = await Promise.all([import('../moves/man'), import('../moves/motions')]);
      if (mine !== visit) return false;
      kit.become(coach() === 'f');
      const made = await makeMan(() => { man = null; giveUp(); }); // prettier-ignore
      if (mine !== visit) return made?.end(), false;
      if (!made) return giveUp(), false;
      [man, motions] = [made, kit.MOTION];
    } catch {
      // No signal, and never loaded before: the pictures do, and the next page tries again.
      if (mine === visit) at.classList.add('still');
      return false;
    } finally {
      if (mine === visit) coming = false;
    }
  }
  const other = shows !== k;
  man.studio(!at.closest('.setw')); // in a workout he stands on the page
  if (other) {
    length = man.show(motions![k], litOf(LIB[k].m), REPS);
    shows = k;
    stay();
    grow(0);
    px = Math.min(2.5, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    man.shadow(true);
    halt();
    t = 0;
  }
  at.querySelector('.manzoom')!.before(man.canvas); // under both buttons, or they can’t be tapped
  at.classList.add('on');
  glass();
  turns(at);
  sizes?.disconnect();
  if (typeof ResizeObserver === 'function') {
    sizes = new ResizeObserver(() => (fit(), draw(), walk()));
    sizes.observe(at);
  }
  fit();
  draw();
  if (other) play();
  else again(!raf);
  return true;
}

/** Stops him and gives the graphics memory back. */
export function leaveMan() {
  visit++;
  halt();
  stay();
  sizes?.disconnect();
  man?.end();
  man = stage = sizes = null;
  coming = aside = false;
  shows = '';
}

/** A finger across him turns him, one down scrolls the page. Two bring him closer, and what is between them stays between them. */
function turns(at: HTMLElement) {
  if (at.dataset.held) return;
  at.dataset.held = '';
  let id = -1, from = 0, x = 0, on = false, since = 0; // prettier-ignore
  at.addEventListener('pointerdown', (e) => {
    if (id < 0 && !e.button && !(e.target as HTMLElement).closest('button')) [id, from, x, on, since] = [e.pointerId, e.clientX, e.clientX, false, e.timeStamp];
  });
  at.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || !man || (!on && Math.abs(e.clientX - from) < 7)) return;
    if (!on) at.setPointerCapture(id);
    else man.turn((e.clientX - x) * TURN);
    [on, x] = [true, e.clientX];
    if (!raf) draw();
  });
  for (const end of ['pointerup', 'pointercancel'] as const)
    at.addEventListener(end, (e) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (e.type === 'pointerup' && !on && e.timeStamp - since < TAP) zoom();
    });
  let was: [number, number, number] | null = null; // how far apart the two are, and their middle, in the picture
  const two = (e: TouchEvent): [number, number, number] | null => {
    if (e.targetTouches.length !== 2 || !man || !at.classList.contains('on')) return null;
    const [a, b] = [e.targetTouches[0], e.targetTouches[1]],
      box = at.getBoundingClientRect();
    return [Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, ((a.clientX + b.clientX - 2 * box.left) / box.width) - 1, 1 - (a.clientY + b.clientY - 2 * box.top) / box.height]; // prettier-ignore
  };
  // Not passive, and kept from the page only with two fingers: one still scrolls it.
  at.addEventListener('touchstart', (e) => {
    if (!(was = two(e))) return;
    e.preventDefault();
    stay();
    id = -1; // the first of them does not turn him any more
  }, { passive: false }); // prettier-ignore
  at.addEventListener('touchmove', (e) => {
    const now = was && two(e);
    if (!now || !was || !man) return;
    e.preventDefault();
    man.close((man.near() * now[0]) / was[0], [was[1], was[2]], [now[1] - was[1], now[2] - was[2]]);
    was = now;
    if (!raf) draw();
  }, { passive: false }); // prettier-ignore
  for (const end of ['touchend', 'touchcancel'] as const)
    at.addEventListener(end, () => {
      if (!was) return;
      was = null;
      if (man && man.near() < 1.05) man.close(1);
      if (!raf) draw();
      glass();
    });
}

/**
 * A picture that did not come (the website without a signal, a page never opened before). The stage of an exercise goes; any other leaves its place
 * empty, in that place's own colour, in place of the browser's mark for a missing picture. One with words of its own (a photo) shows those. What is
 * drawn again tries again.
 */
export function pictureGone(what: EventTarget | null) {
  const img = what as HTMLImageElement | null;
  if (img?.tagName !== 'IMG') return;
  const stage = img.closest('.manbox');
  if (stage) stage.classList.add('nopic');
  else if (img.alt === '') img.style.visibility = 'hidden';
}

act({ managain: () => play(), manzoom: () => zoom() });
// The sheet was drawn: he goes onto its stage, or away when it has none.
drawn.push(() => {
  // On the page of an exercise, and in a workout on the card of the one to do now.
  const at = document.querySelector<HTMLElement>(sheet ? (sheet === 'exercise' ? '#sheet .manbox' : '#none') : '#view .exstage .manbox,#view .sstage .manbox');
  if (at) void showMan(at);
  else if (man || stage) leaveMan();
});
sheetClosers.push(() => {
  leaveMan();
  const at = document.querySelector<HTMLElement>('#view .exstage .manbox,#view .sstage .manbox');
  if (at) void showMan(at);
});
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => void (document.hidden && raf && rest()));
  document.addEventListener('error', (e) => pictureGone(e.target), true); // it does not bubble
}
