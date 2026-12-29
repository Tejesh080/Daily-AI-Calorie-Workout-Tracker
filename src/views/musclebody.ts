import { act, leavers } from '../app';
import { coach } from '../coach';
import type { Body } from '../body3d';
import { GROUPS, weekMuscleMoves, weekMuscleSets, type Group } from '../muscles';
import { haptic } from '../native';
import { reduced } from '../motion';
import { esc, today } from '../util';
import { sessions } from '../logic';

// "Muscles this week" on Train: one body to turn with a finger, the trained muscles lit, each with its name and its sets. A tap on a muscle goes
// close and says which exercises worked it. The body itself is src/body3d.ts; here is what stands around it. Everything the picture shows is in
// the words as well, so a phone that cannot draw it, large text and a screen reader get the same.

/** On which side of the body a name stands, how far down (in % of the picture), and the point of the body its line leads to. */
const PLACE: Record<Group, { side: 'f' | 'b'; at: 'l' | 'r'; y: number; p: readonly [number, number, number] }> = {
  Shoulders: { side: 'f', at: 'l', y: 13, p: [-2.45, -0.3, 13.7] },
  Biceps: { side: 'f', at: 'l', y: 33, p: [-2.5, -0.5, 11.9] },
  Thighs: { side: 'f', at: 'l', y: 66, p: [-1.5, -0.9, 6.9] },
  Chest: { side: 'f', at: 'r', y: 15, p: [1.15, -1.3, 13] },
  Core: { side: 'f', at: 'r', y: 35, p: [0.75, -1.2, 11] },
  Triceps: { side: 'b', at: 'l', y: 15, p: [2.55, 0.7, 12.3] },
  Hamstrings: { side: 'b', at: 'l', y: 66, p: [1.05, 0.9, 6.5] },
  Back: { side: 'b', at: 'r', y: 13, p: [-0.95, 1.3, 13] },
  Hips: { side: 'b', at: 'r', y: 62, p: [-1, 1.2, 8.3] },
  Calves: { side: 'b', at: 'r', y: 80, p: [-1.4, 0.9, 3.8] },
};
const setsText = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} set${n === 1 ? '' : 's'}`;
/** How brightly a muscle shines: a little more with each set, and brightest from ten on, a good amount. */
export const glow = (sets: number) => Math.min(1, sets / 10);

let near: Group | null = null;
const week = () => new Map(weekMuscleSets(sessions(), today()).map((x) => [x.m, x.sets]));

function words(sets: Map<Group, number>) {
  if (near) {
    const list = weekMuscleMoves(sessions(), today(), near),
      n = sets.get(near);
    return `<h3>${near}</h3><p class="mnn">${n ? `<b class="num">${setsText(n)}</b> this week` : 'No sets this week yet.'}</p>${list.length ? `<ul>${list.map((x) => `<li><span>${esc(x.n)}</span><span>${setsText(x.sets)}${x.half ? ', counts half' : ''}</span></li>`).join('')}</ul>` : ''}<button class="ghost wide" data-act="mwhole">Show the whole body</button>`;
  }
  const not = GROUPS.filter((g) => !sets.has(g));
  return `<p>${not.length ? `Not trained yet: <b>${not.join(', ')}</b>` : 'Every muscle has been trained this week.'}</p>`;
}

/** Working sets per muscle group this week, on a body. Nothing before the first finished workout of the week. */
export function muscleCard() {
  const sets = week();
  if (!sets.size) return '';
  const tag = (g: Group) => {
    const { side, at, y } = PLACE[g],
      n = sets.get(g);
    return `<button class="mtag ${side} ${at}${n ? ' on' : ''}" data-act="muscle" data-k="${g}" aria-pressed="${near === g}" style="top:${y}%"><b>${g}</b> <span>${n ? setsText(n) : 'Not yet'}</span></button>`;
  };
  return `<div class="card musc"><h2>Muscles this week</h2><div class="mstage${near ? ' near' : ''}"><div class="mview" aria-hidden="true"></div><svg class="mlines" aria-hidden="true">${GROUPS.map((g) => `<g class="${PLACE[g].side}${sets.has(g) ? ' on' : ''}"><path/><circle r="3"/></g>`).join('')}</svg><div class="mtags" role="group" aria-label="Muscles">${GROUPS.map(tag).join('')}</div></div><div class="seg mside" role="group" aria-label="Side of the body"><button data-act="mside" data-k="0" aria-pressed="true">Front</button><button data-act="mside" data-k="180" aria-pressed="false">Back</button></div><div class="mnow" aria-live="polite">${words(sets)}</div><p class="note">10 to 20 sets a week is a good amount, and a muscle is brightest from 10. A second muscle counts half.</p></div>`;
}

// ---------- the body in it ----------
type Kit = typeof import('../body3d');
let body: Body | null = null,
  kit: Kit | null = null,
  making = false,
  cannot = false,
  seen = false,
  shown = false,
  visit = 0,
  eyes: IntersectionObserver | null = null,
  sizes: ResizeObserver | null = null;
const q = <T extends Element>(s: string) => (typeof document === 'undefined' ? null : document.querySelector<T>(`#view .musc ${s}`));
const levels = () => ((sets) => GROUPS.map((g) => glow(sets.get(g) ?? 0)))(week());
const mod = (d: number) => ((d % 360) + 540) % 360 - 180; // prettier-ignore

/** The body was turned: the names of the side it shows come, their lines follow it, and Front or Back is the pressed one. */
function follow() {
  const st = q<HTMLElement>('.mstage');
  if (!st || !body) return;
  const yaw = mod(body.eye().yaw),
    side = near ? '' : Math.abs(yaw) < 40 ? 'f' : Math.abs(yaw) > 140 ? 'b' : '';
  if (st.dataset.side !== side) st.dataset.side = side;
  const back = Math.abs(yaw) > 90;
  document.querySelectorAll('#view .mside button').forEach((b, i) => {
    const on = String(!near && back === (i === 1));
    if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
  });
  if (!side) return;
  const tags = st.querySelectorAll<HTMLElement>('.mtag');
  st.querySelectorAll('.mlines g').forEach((g, i) => {
    const pl = PLACE[GROUPS[i]];
    if (pl.side !== side) return;
    // Her shoulders are narrower than his.
    const { x, y } = body!.spot(coach() === 'f' ? [pl.p[0] * 0.86, pl.p[1], pl.p[2]] : pl.p),
      t = tags[i],
      l = pl.at === 'l' ? t.offsetLeft + t.offsetWidth + 2 : t.offsetLeft - 2,
      m = t.offsetTop + t.offsetHeight / 2,
      bend = l + (pl.at === 'l' ? 1 : -1) * Math.min(14, Math.abs(x - l) / 2);
    g.firstElementChild!.setAttribute('d', `M${l.toFixed(1)} ${m.toFixed(1)}H${bend.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}`);
    g.lastElementChild!.setAttribute('cx', x.toFixed(1));
    g.lastElementChild!.setAttribute('cy', y.toFixed(1));
  });
}

/** Once for each time Train is opened, as the card comes into sight: the body turns to you and its muscles light up. */
function enter() {
  if (shown || !seen || !body || !kit) return;
  shown = true;
  body.light(levels(), 1100);
  if (near) look(near, 0);
  else body.go({ yaw: 0 }, 1300);
}

async function make() {
  if (body || making || cannot) return;
  making = true;
  const mine = visit;
  try {
    kit = await import('../body3d');
    const made = await kit.makeBody(follow, () => (body = null), coach());
    if (mine !== visit) return made?.end();
    body = made;
    cannot = !made;
    body?.go({ yaw: reduced() ? 0 : -130 }, 0);
  } catch {
    cannot = true; // no signal and never loaded before: the words do, and the next visit tries again
  } finally {
    making = false;
  }
  if (mine !== visit) return showBody();
  place();
}

/** Puts the body into the card as it was drawn last. */
function place() {
  const at = q<HTMLElement>('.mview');
  if (!at) return;
  at.parentElement!.classList.toggle('flat', cannot);
  if (!body) return;
  at.append(body.canvas);
  sizes?.disconnect();
  if (typeof ResizeObserver === 'function') {
    sizes = new ResizeObserver(() => body?.size());
    sizes.observe(at);
  }
  body.size();
  if (shown) body.light(levels(), 300);
  else enter();
  hold(at);
}

/** After Train was drawn. */
export function showBody() {
  eyes?.disconnect();
  eyes = null;
  const at = q<HTMLElement>('.mview');
  if (!at) return leaveBody();
  if (body || cannot) place();
  if (shown || cannot) return;
  if (typeof IntersectionObserver !== 'function') return void ((seen = true), make());
  // Fetched a screen before it is needed, and moved once half of it can be seen.
  eyes = new IntersectionObserver((l) => {
    for (const e of l) {
      if (e.isIntersecting) void make();
      if (e.intersectionRatio < 0.45) continue;
      seen = true;
      enter();
      eyes?.disconnect();
    }
  }, { rootMargin: '0px', threshold: [0, 0.45] }); // prettier-ignore
  eyes.observe(at);
}
/** Another screen: nothing of it stays, not in the memory of the graphics either. */
export function leaveBody() {
  visit++;
  eyes?.disconnect();
  sizes?.disconnect();
  body?.end();
  body = eyes = sizes = near = null;
  seen = shown = cannot = false;
}
leavers.push((left) => void (left === 'train' && leaveBody()));

// ---------- turning it, going close ----------
const MS = 700;
function look(g: Group | null, ms = MS) {
  if (!body || !kit) return;
  body.choose(g ? GROUPS.indexOf(g) : -1);
  body.go(g ? kit.CLOSE[GROUPS.indexOf(g)] : { ...kit.WHOLE, yaw: Math.abs(mod(body.eye().yaw)) > 90 ? 180 : 0 }, ms);
}
function choose(g: Group | null) {
  const was = near;
  near = g;
  const st = q('.mstage'),
    now = q<HTMLElement>('.mnow');
  if (!st || !now) return;
  st.classList.toggle('near', !!g);
  st.querySelectorAll<HTMLElement>('.mtag').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.k === g)));
  now.innerHTML = words(week());
  look(g);
  follow();
  // The button that was pressed is gone from the picture: the next one to press is where the keyboard goes on.
  (g ? now.querySelector('button') : st.querySelector<HTMLElement>(`[data-k="${was}"]`))?.focus({ preventScroll: true });
}
act({
  muscle: (k) => choose(k === near ? null : (k as Group)),
  mwhole: () => choose(null),
  mside: (k) => {
    if (near) choose(null);
    body?.go({ yaw: +k }, MS);
  },
});

/** A finger across the body turns it, one down it scrolls the page, and a tap goes to the muscle under it. */
function hold(at: HTMLElement) {
  if (at.dataset.held) return;
  at.dataset.held = '';
  let id = -1, x = 0, y = 0, last = 0, t = 0, v = 0, turns = false; // prettier-ignore
  at.addEventListener('pointerdown', (e) => {
    if (id >= 0 || e.button) return;
    [id, x, y, last, t, v, turns] = [e.pointerId, e.clientX, e.clientY, e.clientX, e.timeStamp, 0, false];
  });
  at.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    if (!turns && Math.abs(e.clientX - x) < 7) return;
    if (!turns) {
      turns = true;
      last = e.clientX;
      at.setPointerCapture(id);
    }
    const d = e.clientX - last,
      ms = Math.max(1, e.timeStamp - t);
    v = 0.6 * v + 0.4 * (d / ms);
    [last, t] = [e.clientX, e.timeStamp];
    shown = true;
    body?.turn(d * TURN);
  });
  const up = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = -1;
    if (turns && e.type === 'pointerup' && e.timeStamp - t < 80 && !reduced()) body?.turn(Math.max(-240, Math.min(240, v * TURN * 260)), 800);
    if (turns || e.type !== 'pointerup' || Math.abs(e.clientY - y) > 9 || !body) return;
    const r = at.getBoundingClientRect(),
      i = body.at(e.clientX - r.left, e.clientY - r.top);
    if (i < 0 && !near) return;
    haptic('tap');
    choose(i < 0 || GROUPS[i] === near ? null : GROUPS[i]);
  };
  at.addEventListener('pointerup', up);
  at.addEventListener('pointercancel', up);
}
/** Degrees for each px of a finger: across the whole picture is a little more than half a turn. */
const TURN = 0.62;
