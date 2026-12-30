// A design prototype of Today and Micronutrients, on only with ?look=rang in the address (src/main.ts). "Rang" is Hindi for colour.
// Each of the four meals has one colour, and it means the same in three places: the glass its row stands on, the light behind the page,
// and the jars of the vitamins and minerals, which fill up in layers from the meals that gave them. Nothing here is saved or sent, and
// the screens themselves are the app's own: this adds to what they have drawn (`drawn` in src/app.ts).
import './rang.css';
import { drawn, S, sheet, tab } from '../app';
import { knownAmount } from '../foodlog';
import { peekDay, totals } from '../logic';
import { reduced } from '../motion';
import { val } from '../nutrients';
import { SLOTS, SLOT_NAME, type Slot } from '../state';
import { clamp, today } from '../util';
import type { MicroKey } from '../views/micro';
import { viewDay } from '../views/today';

/** The longest anything here moves, as everywhere in the app. */
const MS = 300;
const OUT = 'cubic-bezier(.23,1,.32,1)';
const q = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const all = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const moves = (el: Element | null): el is HTMLElement => !!el && typeof (el as HTMLElement).animate === 'function' && !reduced();

// ---------- the light behind the page ----------
/** The light of each meal, as red, green and blue: on the light page and on the dark one. */
const LIGHT: Record<Slot, [string, string]> = { b: ['255,214,102', '122,88,12'], l: ['255,164,178', '132,38,70'], s: ['140,204,255', '12,72,120'], d: ['190,164,255', '82,54,168'] };
/** Where it stands, in parts of the screen: the day goes from the top left to the bottom right. */
const PLACE: Record<Slot, [number, number]> = { b: [0.02, 0.36], l: [1, 0.44], s: [0, 0.86], d: [1, 0.98] };
/** The picture is this many points wide, whatever the screen: the phone makes it large, which is what blurs it. */
const WIDE = 56;

/** How strong each meal shines: 0 with nothing logged, 1 with two fifths of the day's calories. */
type Glow = Record<Slot, number>;
function glowOf(d: string): Glow {
  const es = peekDay(d)?.e ?? [],
    g = {} as Glow;
  for (const s of SLOTS) {
    const mine = es.filter((e) => e.slot === s);
    // A cup of black coffee was logged too.
    g[s] = mine.length ? clamp(val(totals(mine), 'kcal') / (S.targets.kcal * 0.4 || 1), 0.12, 1) : 0;
  }
  // A day that has only begun has the first light of the meal of this hour.
  if (d === today() && !es.length) g[q<HTMLElement>('.dmx .now')?.closest<HTMLElement>('.dmeal')?.dataset.flip as Slot] = 0.3;
  return g;
}
const dark = () => {
  const c = getComputedStyle(document.body).color.match(/\d+/g);
  return !!c && Number(c[0]) > 128;
};
function paint(c: HTMLCanvasElement, g: Partial<Glow>) {
  const h = Math.round(WIDE * clamp(innerHeight / innerWidth, 0.4, 2.6)),
    x = c.getContext('2d');
  c.width = WIDE;
  c.height = h;
  if (!x) return;
  const mode = +dark();
  for (const s of SLOTS) {
    const k = Math.sqrt(g[s] ?? 0);
    if (!k) continue;
    const [cx, cy, r] = [PLACE[s][0] * WIDE, PLACE[s][1] * h, h * (0.26 + 0.34 * k)],
      f = x.createRadialGradient(cx, cy, 0, cx, cy, r),
      a = (0.5 + 0.5 * k) * (mode ? 0.8 : 1);
    // The curve of a blur, not a straight line, or an edge shows where it ends.
    for (const [at, part] of [[0, 1], [0.2, 0.9], [0.4, 0.66], [0.6, 0.36], [0.8, 0.11], [1, 0]]) f.addColorStop(at, `rgba(${LIGHT[s][mode]},${(a * part).toFixed(3)})`);
    x.fillStyle = f;
    x.fillRect(0, 0, WIDE, h);
  }
  // No light behind the header: it comes up from the meals and is gone where the title stands.
  const top = x.createLinearGradient(0, 0, 0, h * 0.34);
  for (const [at, a] of [[0, 1], [0.25, 0.94], [0.5, 0.66], [0.75, 0.26], [1, 0]]) top.addColorStop(at, `rgba(0,0,0,${a})`);
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = top;
  x.fillRect(0, 0, WIDE, h);
}
let ground: HTMLCanvasElement | null = null,
  shown: { d: string; key: string; g: Glow } | null = null;
/** A canvas for the light, `cls` in the stylesheet, right behind everything else. */
const canvas = (cls: string, g?: Partial<Glow>) => {
  const c = document.createElement('canvas');
  c.className = cls;
  c.setAttribute('aria-hidden', 'true');
  if (g) paint(c, g);
  return c;
};
/**
 * The light of the day on screen, painted once for each change and then left alone. A meal that was just logged swells from its own
 * corner as the food reaches the ring (land() in src/effects.ts). Another day fades over the one before.
 */
function light(force = false) {
  const d = viewDay(),
    g = glowOf(d),
    key = SLOTS.map((s) => g[s].toFixed(3)).join() + dark();
  if (!force && shown?.d === d && shown.key === key) return;
  const was = shown,
    old = ground,
    grew = was?.d === d && !force ? SLOTS.find((s) => g[s] > was.g[s]) : undefined;
  shown = { d, key, g };
  // Under an open sheet nobody would see it move.
  if (!old || force || sheet || !moves(old) || (was?.d === d && !grew)) {
    if (old) return paint(old, g);
    return document.body.prepend((ground = canvas('rground', g)));
  }
  const next = canvas('rground', grew ? { [grew]: g[grew] } : g),
    done = () => {
      if (!next.isConnected || !old.isConnected) return;
      if (grew) next.remove();
      else old.remove();
    };
  old.after(next);
  if (grew) next.style.transformOrigin = PLACE[grew].map((p) => `${p * 100}%`).join(' ');
  else {
    ground = next;
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MS, easing: 'ease-in', fill: 'forwards' });
  }
  const wait = document.body.classList.contains('late') ? MS : 0,
    go = next.animate([{ opacity: 0, transform: grew ? 'scale(.3)' : 'none' }, { opacity: 1, transform: 'none' }], { duration: MS, delay: wait, easing: OUT, fill: 'backwards' });
  go.onfinish = go.oncancel = () => {
    // Painted into the one picture: at rest there is never a second one over the page.
    if (grew && shown === mine) paint(old, g);
    done();
  };
  const mine = shown;
  setTimeout(done, wait + MS + 200); // a tab in the background never tells
}

// ---------- Today ----------
/** The meals that had food when they were last drawn, by day. */
let fed = '';
/** Where the pill of the chosen day stood. */
let pill = -1;
function onToday() {
  const d = viewDay(),
    es = peekDay(d)?.e ?? [],
    has = SLOTS.filter((s) => es.some((e) => e.slot === s)),
    had = fed.startsWith(d) ? fed : null;
  for (const li of all('.dmeal')) {
    const s = li.dataset.flip as Slot;
    if (!has.includes(s)) continue;
    li.classList.add('rfed');
    li.insertAdjacentHTML('afterbegin', '<i class="rtint" aria-hidden="true"></i>');
    // The first food of a meal: its glass takes the colour, from the picture on.
    const tint = li.firstElementChild;
    if (had && !sheet && !had.slice(d.length).includes(s) && moves(tint)) requestAnimationFrame(() => tint.animate([{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'none' }], { duration: MS, delay: document.body.classList.contains('late') ? MS : 0, easing: OUT, fill: 'backwards' }));
  }
  fed = d + has.join('');
  petals(d);
  // The pill of the chosen day slides from the day it was on.
  const on = q('.wk button.now');
  if (!on) return void (pill = -1);
  on.insertAdjacentHTML('afterbegin', '<i class="rpill" aria-hidden="true"></i>');
  const at = on.offsetLeft,
    from = pill < 0 ? 0 : pill - at;
  pill = at;
  const p = on.firstElementChild;
  if (!from || !moves(p)) return;
  p.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], { duration: 260, easing: OUT });
  // Its words and its ring stay dark until the pill is behind them, or they are white on white for a moment.
  for (const [e, k] of [[on, 'color'], [q('.r', on), 'color'], [q('.fg', on), 'stroke']] as const)
    e?.animate([{ [k]: 'var(--ink)' }, { [k]: 'var(--ink)', offset: 0.25 }, { [k]: 'var(--onink)', offset: 0.42 }, { [k]: 'var(--onink)' }], { duration: 260 });
}

// ---------- vitamins and minerals ----------
type Shares = [Slot, number][];
/** Which meals a nutrient came from, in the order of the day, each with its part of the whole. */
function sharesOf(d: string, key: MicroKey): Shares {
  const es = peekDay(d)?.e ?? [],
    by = SLOTS.map((s): [Slot, number] => [s, es.reduce((a, e) => a + (e.slot === s ? (knownAmount(e.v, key) ?? 0) : 0), 0)]),
    sum = by.reduce((a, [, x]) => a + x, 0);
  return sum > 0 ? by.map(([s, x]): [Slot, number] => [s, x / sum]).filter(([, x]) => x > 0.03) : [];
}
const most = (sh: Shares) => sh.reduce<[Slot, number] | null>((a, x) => (a && a[1] >= x[1] ? a : x), null)?.[0];
/** The bar of one nutrient in layers: each meal as long as what it gave, with a soft edge where two meet. */
function layers(sh: Shares) {
  const whole = sh.reduce((a, [, x]) => a + x, 0) || 1;
  let at = 0;
  const stops = sh.map(([s, x], i) => {
    const w = (x / whole) * 100,
      soft = (n: number) => Math.min(9, n / 2),
      a = i ? at + soft(w) : 0,
      b = i < sh.length - 1 ? at + w - soft(w) : 100;
    at += w;
    return `var(--p-${s}) ${a.toFixed(1)}%,var(--p-${s}) ${b.toFixed(1)}%`;
  });
  return `linear-gradient(90deg,${stops.join()})`;
}
/** The petals of the dial, large and small: each in the colour of the meal that gave the most. */
function petals(d: string, root: ParentNode = document) {
  for (const p of all<SVGPathElement>('.mdial .v', root)) {
    const s = most(sharesOf(d, (p.dataset.tw ?? '').replace(/^\w+-/, '') as MicroKey));
    if (s) p.style.stroke = `var(--p-${s})`;
  }
}
/** How full each jar was when it was last seen: it goes on from there. */
const level = new Map<string, number>();
let seen: IntersectionObserver | null = null;
/** A jar that has come into sight fills up to where the day is, those of a row one just after the other. */
function fill(jar: HTMLElement) {
  const now = Number(jar.dataset.p),
    k = jar.dataset.j!,
    was = level.get(k) ?? 0;
  level.set(k, now);
  jar.style.visibility = '';
  if (was >= now || !moves(jar)) return;
  const by = (100 * (now - was)) / now,
    flat = !!jar.closest('.named'),
    col = [...jar.closest('.mts')!.children].indexOf(jar.parentElement!) % 4;
  jar.animate([{ transform: flat ? `translateX(${-by}%)` : `translateY(${by}%)` }, { transform: 'none' }], { duration: MS - 60, delay: col * 20, easing: OUT, fill: 'backwards' });
}
function onMicros(root: HTMLElement) {
  const d = viewDay(),
    p = q('.sheet-p', root)!;
  root.classList.add('rsheet');
  // The sheet stands on the same light, painted already: no blur of the page behind it is worked out while it slides.
  if (ground) {
    const c = canvas('rground2');
    c.width = ground.width;
    c.height = ground.height;
    c.getContext('2d')?.drawImage(ground, 0, 0);
    p.prepend(c);
  }
  petals(d, root);
  seen?.disconnect();
  seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (seen!.unobserve(e.target), fill(q('.rjar', e.target)!)))) : null;
  const from = new Set<Slot>();
  for (const t of all('.mt', root)) {
    const key = t.dataset.k as MicroKey,
      sh = sharesOf(d, key),
      full = /scale[XY]\(([\d.]+)/.exec(q('i', t)?.getAttribute('style') ?? ''),
      part = target(t, full ? Number(full[1]) : 0),
      flat = !!t.closest('.named'),
      top = most(sh);
    if (!top || !part) continue;
    from.add(top);
    const k = d + key,
      size = `${flat ? 'width' : 'height'}:${(part * 100).toFixed(1)}%`,
      still = (level.get(k) ?? 0) >= part;
    t.insertAdjacentHTML('afterbegin', `<i class="rjar" data-j="${k}" data-p="${part}" style="${size};--j:var(--j-${top});${still || !seen || reduced() ? '' : 'visibility:hidden'}" aria-hidden="true"></i>`);
    t.insertAdjacentHTML('beforeend', `<span class="sr">, most of it from ${SLOT_NAME[top].toLowerCase()}</span>`);
    if (!still && seen && !reduced()) seen.observe(t);
    else level.set(k, part);
  }
  if (from.size)
    q('.mnh', root)?.insertAdjacentHTML('beforeend', `<p class="rkey rfrom">${SLOTS.filter((s) => from.has(s)).map((s) => `<span><i style="--c:var(--p-${s})"></i><span>${SLOT_NAME[s]}</span></span>`).join('')}</p>`);
}
/** How full a tile is: settle() moves the app's own filling only after this ran, so a reached one is told by its class. */
const target = (t: HTMLElement, drawnAt: number) => (t.classList.contains('ok') ? 1 : /\d+%/.test(q('small', t)?.textContent ?? '') ? parseInt(q('small', t)!.textContent!, 10) / 100 : drawnAt);

/** The page of one nutrient: its bar in the same layers, and each food with the colour of its meal. */
function onNutrient(root: HTMLElement) {
  const d = viewDay(),
    es = peekDay(d)?.e ?? [],
    key = (q('.mno .track i', root)?.dataset.tw ?? '').replace(/^mo-/, '') as MicroKey,
    bar = q('.mno .track i', root);
  root.classList.add('rsheet');
  if (bar && q('.mno:not(.lim):not(.past)', root)) bar.style.background = `var(--gloss),${layers(sharesOf(d, key))}`;
  for (const b of all('.nsr [data-act="entry"]', root)) {
    const s = es.find((e) => e.id === b.dataset.k)?.slot,
      u = q('u', b);
    if (s && u) u.style.background = `var(--l-${s})`;
  }
}

// ---------- a light under the finger ----------
/** What was touched lights up where the finger is, and goes dark by itself. It takes no tap and holds none up. */
function touch(e: PointerEvent) {
  const on = (e.target as Element).closest?.<HTMLElement>('.dmeal,.habits,.hero,.mt,.ml');
  if (!e.isPrimary || !on || !moves(on)) return;
  const r = on.getBoundingClientRect(),
    i = document.createElement('i');
  i.className = 'rlit';
  i.style.left = `${e.clientX - r.left}px`;
  i.style.top = `${e.clientY - r.top}px`;
  on.append(i);
  const go = i.animate([{ opacity: 0, transform: 'scale(.35)' }, { opacity: 1, transform: 'scale(.8)', offset: 0.35 }, { opacity: 0, transform: 'none' }], { duration: MS, easing: 'ease-out' });
  go.onfinish = go.oncancel = () => i.remove();
}

/** Puts the look on. Called once, before the first screen is drawn. */
export function start() {
  document.documentElement.classList.add('look-rang');
  drawn.push(() => {
    const box = q('#sheet')!;
    if (tab === 'today') {
      if (!q('.rtint,.rpill')) onToday();
      // One frame later the class that says that food is on its way is there.
      requestAnimationFrame(() => tab === 'today' && light());
    } else pill = -1;
    const open = sheet && box.firstElementChild && !q('.rjar,.rfrom', box);
    if (!sheet || !q('.mnh,.mno', box)) box.classList.remove('rsheet');
    else if (open && q('.mnh', box)) onMicros(box);
    else if (open && q('.mno', box)) onNutrient(box);
  });
  document.addEventListener('pointerdown', touch, { passive: true });
  // Turned on its side, or dark now: painted again, at once.
  addEventListener('resize', () => ground && light(true));
  new MutationObserver(() => ground && light(true)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => ground && light(true));
}
