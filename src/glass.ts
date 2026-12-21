// Liquid glass that needs code: the lens on the floating glass and the glow round the screen while the AI reads.

type Nav = { userAgent: string; deviceMemory?: number };

/**
 * Whether the floating glass may bend what is behind it at its edges (the SVG filter #lg in index.html, used from
 * backdrop-filter). Only Chromium draws an SVG filter there, and the Android app runs on it; Safari and Firefox would
 * drop the blur along with it, so they keep the plain blur. So do phones with 2 GB of memory or less, and anyone who
 * asked for Reduce transparency.
 */
export function canRefract(nav: Nav = navigator, mq: (q: string) => { matches: boolean } = matchMedia.bind(window), supports: (p: string, v: string) => boolean = (p, v) => CSS.supports(p, v)): boolean {
  if (!/Chrome\/\d+/.test(nav.userAgent) || /\bCriOS\//.test(nav.userAgent)) return false;
  if ((nav.deviceMemory ?? 4) <= 2) return false;
  if (mq('(prefers-reduced-transparency: reduce)').matches) return false;
  return supports('backdrop-filter', 'url(#lg)');
}

/** Turns the lens on for this phone, before the first screen draws. */
export function setGlass() {
  if (typeof document === 'undefined') return;
  try {
    document.documentElement.classList.toggle('refract', canRefract());
  } catch {
    // an old WebView without CSS.supports or matchMedia keeps the plain blur
  }
}

/** The glow round the screen's edges and the pill in the sheet, while the AI reads a meal or a label. */
export function aura(on: boolean) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('thinking', on);
}
