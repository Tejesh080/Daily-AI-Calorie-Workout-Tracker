// The 3D man on the page of an exercise: his first pose is there at once as a picture, then he takes its place, does three reps and stops
// (owner, 28 December 2026: "build it with my 3D man"). He never moves in a list and never by himself again: "Show it again" does. A finger across
// him turns him, one down scrolls. A phone that is slow, saves data or wants less movement keeps the two pictures. What he does: src/moves/.
import { act, drawn, sheet, sheetClosers } from '../app';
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
  const img = `<img src="${esc(url)}" alt="" decoding="async">`,
    hold = factsOf(as).size === 'hold';
  return `<div class="manbox${hold ? ' hold' : ''}${canMove() ? '' : ' still'}" data-man="${as}"><div class="manpics" aria-hidden="true"><span class="mp">${img}<small>Start</small></span>${hold ? '' : `<span class="mp mb">${img}<small>End</small></span>`}</div><button class="ghost managain" data-act="managain" hidden>Show it again</button></div>`;
}

let man: Man | null = null,
  motions: Record<string, Motion> | null = null,
  stage: HTMLElement | null = null,
  shows = '',
  visit = 0,
  coming = false,
  raf = 0,
  t = 0, // where in his reps he is, ms
  last = 0,
  px = 1, // pixels of the picture for each px of the page
  seen: number[] = [],
  sizes: ResizeObserver | null = null,
  length = 0; // of one rep, ms

const again = (on: boolean) => {
  const b = stage?.querySelector<HTMLButtonElement>('.managain');
  if (b) b.hidden = !on;
};
function fit() {
  const w = stage?.clientWidth ?? 0;
  if (man && w) man.size(Math.round(w * px), Math.round(w * px));
}
const draw = () => man?.draw(length ? t % length : 0);
function halt() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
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
      fit();
    }
  }
  if (t >= length * REPS) return rest();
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
  const k = at.dataset.man ?? '';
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
      const [{ makeMan }, { MOTION }] = await Promise.all([import('../moves/man'), import('../moves/motions')]);
      if (mine !== visit) return false;
      const made = await makeMan(() => { man = null; giveUp(); }); // prettier-ignore
      if (mine !== visit) return made?.end(), false;
      if (!made) return giveUp(), false;
      [man, motions] = [made, MOTION];
    } catch {
      // No signal, and never loaded before: the pictures do, and the next page tries again.
      if (mine === visit) at.classList.add('still');
      return false;
    } finally {
      if (mine === visit) coming = false;
    }
  }
  const other = shows !== k;
  if (other) {
    length = man.show(motions![k], litOf(LIB[k].m));
    shows = k;
    px = Math.min(2.5, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    halt();
    t = 0;
  }
  at.querySelector('.managain')!.before(man.canvas); // under the button, or it can’t be tapped
  at.classList.add('on');
  turns(at);
  sizes?.disconnect();
  if (typeof ResizeObserver === 'function') {
    sizes = new ResizeObserver(() => (fit(), draw()));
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
  sizes?.disconnect();
  man?.end();
  man = stage = sizes = null;
  coming = false;
  shows = '';
}

/** A finger across him turns him, one down scrolls the page. */
function turns(at: HTMLElement) {
  if (at.dataset.held) return;
  at.dataset.held = '';
  let id = -1, from = 0, x = 0, on = false; // prettier-ignore
  at.addEventListener('pointerdown', (e) => {
    if (id < 0 && !e.button && !(e.target as HTMLElement).closest('button')) [id, from, x, on] = [e.pointerId, e.clientX, e.clientX, false];
  });
  at.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id || !man || (!on && Math.abs(e.clientX - from) < 7)) return;
    if (!on) at.setPointerCapture(id);
    else man.turn((e.clientX - x) * TURN);
    [on, x] = [true, e.clientX];
    if (!raf) draw();
  });
  for (const end of ['pointerup', 'pointercancel'] as const) at.addEventListener(end, (e) => void (e.pointerId === id && (id = -1)));
}

/** A picture that did not come (the website without a signal, a page never opened before): its stage goes, or the small one leaves its place empty. */
export function pictureGone(what: EventTarget | null) {
  const img = what as HTMLElement | null;
  if (img?.tagName !== 'IMG') return;
  img.closest('.manbox')?.classList.add('nopic');
  if (img.closest('.exthumb')) img.style.visibility = 'hidden';
}

act({ managain: () => play() });
// The sheet was drawn: he goes onto its stage, or away when it has none.
drawn.push(() => {
  const at = sheet === 'exercise' ? document.querySelector<HTMLElement>('.manbox') : null;
  if (at) void showMan(at);
  else if (man || stage) leaveMan();
});
sheetClosers.push(() => leaveMan());
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => void (document.hidden && raf && rest()));
  document.addEventListener('error', (e) => pictureGone(e.target), true); // it does not bubble
}
