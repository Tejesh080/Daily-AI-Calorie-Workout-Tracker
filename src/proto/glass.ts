// A design prototype of Today and Micronutrients, on only with ?look=glass. Frosted cards over a soft blur of the pictures of the day's own
// food: with nothing logged the page is as it always was, and it takes on colour as the day fills up.
import './glass.css';
import { drawn } from '../app';
import { clamp } from '../util';
import { MS, OUT, all, fadeOut, flyToMeal, look, microsOf, moves, q, tick } from './kit';

/** The picture is this many points wide, whatever the screen: the phone makes it large. About 20 kB of memory. */
const WIDE = 48;
let ground: HTMLCanvasElement | null = null,
  key = '';

const sheetOf = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const isDark = () => getComputedStyle(document.documentElement).getPropertyValue('--pdark').trim() === '1';
/**
 * The pictures side by side, blurred by making them tiny and large again, and with their colours a little stronger. Worked out once.
 * Text stands on it, so a white plate is taken down on the dark page and a dark curry is lifted on the light one, the whole picture alike.
 */
function mosaic(pics: HTMLImageElement[]) {
  const h = Math.round(WIDE * clamp(innerHeight / innerWidth, 0.5, 2.6)),
    c = sheetOf(WIDE, h),
    x = c.getContext('2d');
  if (!x) return c;
  const n = pics.length,
    cols = n > 3 ? 2 : 1,
    rows = Math.ceil(n / cols);
  pics.forEach((p, i) => {
    const w = WIDE / cols,
      t = h / rows,
      s = Math.max(w / p.naturalWidth, t / p.naturalHeight),
      [sw, sh] = [w / s, t / s];
    x.drawImage(p, (p.naturalWidth - sw) / 2, (p.naturalHeight - sh) / 2, sw, sh, (i % cols) * w, Math.floor(i / cols) * t, w, t);
  });
  let small = c;
  for (const k of [0.5, 0.25, 0.125, 0.25, 0.5]) {
    const next = sheetOf(Math.round(WIDE * k), Math.round(h * k)),
      y = next.getContext('2d')!;
    y.imageSmoothingQuality = 'high';
    y.drawImage(small, 0, 0, next.width, next.height);
    small = next;
  }
  x.imageSmoothingQuality = 'high';
  x.drawImage(small, 0, 0, WIDE, h);
  const d = x.getImageData(0, 0, WIDE, h),
    p = d.data;
  const light = (i: number) => 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2],
    dark = isDark();
  let edge = dark ? 0 : 255;
  for (let i = 0; i < p.length; i += 4) edge = dark ? Math.max(edge, light(i)) : Math.min(edge, light(i));
  const k = Math.min(1, dark ? 140 / edge : 125 / (255 - edge)),
    base = dark ? 0 : 255 * (1 - k);
  for (let i = 0; i < p.length; i += 4) {
    const g = light(i);
    for (let j = 0; j < 3; j++) p[i + j] = base + k * (g + (p[i + j] - g) * 1.7);
  }
  x.putImageData(d, 0, 0);
  return c;
}
/** Drawn again only when the pictures of the day are others than before. The new one comes over the old one. */
async function backdrop() {
  const srcs = all<HTMLImageElement>('.diary .mface').map((i) => i.currentSrc || i.src),
    k = srcs.length ? `${isDark()} ${srcs.join()}` : '';
  if (k === key) return;
  key = k;
  const pics = await Promise.all(srcs.map((s) => new Promise<HTMLImageElement | null>((ok) => Object.assign(new Image(), { onload: (e: Event) => ok(e.target as HTMLImageElement), onerror: () => ok(null), src: s }))));
  if (k !== key) return;
  const old = ground,
    some = pics.filter((p): p is HTMLImageElement => !!p?.naturalWidth);
  ground = some.length ? mosaic(some) : null;
  if (ground) {
    ground.className = 'pfood';
    ground.setAttribute('aria-hidden', 'true');
    if (old) old.after(ground);
    else document.body.prepend(ground);
    if (moves(ground)) ground.animate([{ opacity: 0, offset: 0 }, { opacity: 0.35 }], { duration: MS, easing: 'linear' });
  }
  if (old) fadeOut(old, 0.35);
}

/** The sheet of the nutrients and the page of one of them lie on the same picture, instead of the live blur a sheet has today. */
function pane() {
  const top = q('#sheet')!.firstElementChild,
    p = top?.firstElementChild;
  if (!ground || !p || top.classList.contains('psheet') || !q('.mnh,.mno', p)) return;
  top.classList.add('psheet');
  const c = sheetOf(ground.width, ground.height);
  c.className = 'pfood2';
  c.setAttribute('aria-hidden', 'true');
  c.getContext('2d')?.drawImage(ground, 0, 0);
  p.prepend(c);
}

export function start() {
  drawn.push(pane);
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => void backdrop());
  look('glass', {
    today: () => void backdrop(),
    micros(root) {
      const list = microsOf();
      for (const t of all('.mt', root)) {
        const m = list.find((x) => x.key === t.dataset.k);
        if (!m || m.state === 'unk') continue;
        t.insertAdjacentHTML('afterbegin', `<i class="pjar" style="height:${Math.min(100, m.part * 100).toFixed(1)}%" aria-hidden="true"></i>`);
        if (m.state === 'ok') t.insertAdjacentHTML('beforeend', tick('ptk'));
        const jar = q('.pjar', t);
        if (moves(jar)) jar.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: MS, easing: OUT });
      }
    },
    food: flyToMeal,
  });
}
