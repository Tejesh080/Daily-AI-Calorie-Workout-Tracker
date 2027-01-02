// Liquid glass that needs code: the lens on the floating glass, the drop over the chosen tab, and the glow round the
// screen while the AI reads.

type Nav = { userAgent: string; deviceMemory?: number; userAgentData?: { brands?: { brand: string }[] } };

/**
 * Whether the floating glass may bend what is behind it at its edges (an SVG filter in backdrop-filter, built by
 * lensUp()). Only Chromium draws an SVG filter there, and the Android app runs on it; Safari and Firefox would drop
 * the blur along with it, and @supports says yes in them all, so the engine is read from the brands, or the user
 * agent where there are none. Phones with 2 GB of memory or less keep the plain blur, and so does anyone who asked
 * for Reduce transparency.
 */
export function canRefract(nav: Nav = navigator, mq: (q: string) => { matches: boolean } = matchMedia.bind(window), supports: (p: string, v: string) => boolean = (p, v) => CSS.supports(p, v)): boolean {
  const brands = nav.userAgentData?.brands;
  const chromium = brands?.length ? brands.some((b) => b.brand === 'Chromium') : /Chrome\/\d+/.test(nav.userAgent) && !/\bCriOS\//.test(nav.userAgent);
  if (!chromium) return false;
  if ((nav.deviceMemory ?? 4) <= 2) return false;
  if (mq('(prefers-reduced-transparency: reduce)').matches) return false;
  // Chrome 104 and 124 say yes to the filter and draw the lens askew, as a blue line across the tab bar. It was seen right only in
  // newer ones, and corner-shape (Chrome 139) is what tells them apart here.
  return supports('backdrop-filter', 'url(#a)') && supports('corner-shape', 'round');
}

/** A faint split of colours at the rim, as thick glass shows: three passes of the lens, so only on phones with room. */
export const canDisperse = (nav: Nav = navigator) => (nav.deviceMemory ?? 4) >= 6;

/** Turns the lens on for this phone, before the first screen draws. */
export function setGlass() {
  if (typeof document === 'undefined') return;
  try {
    const on = canRefract();
    document.documentElement.classList.toggle('refract', on);
    if (on) addEventListener('resize', () => (clearTimeout(resizing), (resizing = setTimeout(lensUp, 150))));
  } catch {
    // an old WebView without CSS.supports or matchMedia keeps the plain blur
  }
}
let resizing: ReturnType<typeof setTimeout> | undefined;

// ---------- the lens ----------

/**
 * The lens of a w × h rounded rectangle, as RGBA for an feDisplacementMap: red moves what is behind sideways and
 * green up and down, 128 is still. Flat in the middle; in a band of `bezel` px along the rim it pulls what is
 * further in out to the edge, harder the nearer the rim, along the rim's own direction, so round ends bend round
 * their curve the way the edge of a drop of water does.
 */
export function lensData(w: number, h: number, radius: number, bezel: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const band = Math.max(1, Math.min(bezel, w / 2, h / 2));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // where this point is against the straight part of the edge, from the middle
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      const corner = qx > 0 && qy > 0;
      const out2 = corner ? Math.hypot(qx, qy) : 0;
      // how far in from the rim
      const depth = corner ? r - out2 : r - Math.max(qx, qy);
      let dx = 0;
      let dy = 0;
      if (depth >= 0 && depth < band) {
        const nx = corner ? (qx / out2) * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
        const ny = corner ? (qy / out2) * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
        const t = 1 - depth / band; // 0 where the band starts, 1 at the rim
        const pull = t * t * (0.4 + 0.6 * t); // eases in, steepest at the rim
        dx = -nx * pull;
        dy = -ny * pull;
      }
      const i = (y * w + x) * 4;
      out[i] = Math.round(128 + dx * 127);
      out[i + 1] = Math.round(128 + dy * 127);
      out[i + 2] = 128;
      out[i + 3] = 255;
    }
  }
  return out;
}

/** How hard a piece of glass of this height bends, and over how wide a rim: a bar more than a small pill. */
export const lensFor = (h: number) => ({ bezel: Math.round(Math.min(24, h * 0.4)), scale: Math.round(Math.min(100, h * 1.5)) });

/** The SVG filter that bends what is behind a w × h piece of glass with the lens map `map` (a data URL). */
export function lensFilter(id: string, w: number, h: number, map: string, scale: number, spread = 0): string {
  const img = `<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>`;
  const shift = (s: number, res: string) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
  const body = spread
    ? // each colour bent a little more or less than the next, then laid back together
      `${shift(scale + spread, 'dr')}<feColorMatrix in="dr" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>` +
      `${shift(scale, 'dg')}<feColorMatrix in="dg" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>` +
      `${shift(scale - spread, 'db')}<feColorMatrix in="db" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>` +
      `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`
    : shift(scale, 'd');
  return `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">${img}${body}</filter>`;
}

const lenses = new Map<string, string>();
/** The lens map as an image, drawn once for each size. */
function lensMap(w: number, h: number, r: number, bezel: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(w, h);
  img.data.set(lensData(w, h, r, bezel));
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

/** What floats and bends: the tab bar, the settings button and the pills in the header. */
const LENSED = '.tabs, .gear, .top .glass';

/**
 * Gives every piece of floating glass a lens of its own size (--lens, read by backdrop-filter in styles.css). Run
 * after each screen draws and when the window changes size; a size seen before reuses its filter.
 */
export function lensUp() {
  if (typeof document === 'undefined' || !document.documentElement?.classList?.contains('refract')) return;
  const defs = document.getElementById('lenses');
  if (!defs) return;
  if (lenses.size > 24) {
    lenses.clear();
    defs.innerHTML = '';
  }
  const spread = canDisperse() ? 3 : 0;
  document.querySelectorAll<HTMLElement>(LENSED).forEach((el) => {
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w < 8 || h < 8) return;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    const key = `${w}x${h}r${Math.round(r)}`;
    let id = lenses.get(key);
    if (!id) {
      const { bezel, scale } = lensFor(h);
      const map = lensMap(w, h, r, bezel);
      if (!map) return;
      id = `lens${lenses.size + 1}`;
      defs.insertAdjacentHTML('beforeend', lensFilter(id, w, h, map, scale, spread));
      lenses.set(key, id);
    }
    const v = `url(#${id})`;
    if (el.style.getPropertyValue('--lens') !== v) el.style.setProperty('--lens', v);
  });
}

// ---------- the drop over the chosen tab ----------

/** How much the drop stretches on its way to another tab, by how far it goes (in halves of the bar). */
export const dropStretch = (halves: number) => 1 + Math.min(0.34, 0.24 * Math.abs(halves));

/** The drop springs over to the chosen tab and stretches as it goes, like a drop of water pulled along. */
export function dropMove(tabs: HTMLElement, halves: number) {
  const ind = tabs.querySelector<HTMLElement>('.ind');
  if (!ind || !halves) return;
  ind.style.setProperty('--sx', dropStretch(halves).toFixed(2));
  ind.classList.remove('go');
  void ind.offsetWidth; // play again, even if it is still playing
  ind.classList.add('go');
  ind.addEventListener('animationend', () => ind.classList.remove('go'), { once: true });
}

// ---------- while the AI reads ----------

/** The glow round the screen's edges and the pill in the sheet, while the AI reads a meal or a label. */
export function aura(on: boolean) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('thinking', on);
}
