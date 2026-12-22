// Android's text size setting (and Chrome's text scaling) enlarges every font but not the boxes around them: px and
// even em lengths stay put. The app reads how much text has grown and puts it in the --ts CSS variable, so the few
// fixed-size pieces (the protein ring) can grow with it and the hero number can stay its normal size.

/** The body is styled at this size; anything larger means the phone scaled text up. */
const BODY_PX = 15;

/** How much the phone scaled text, from the body's computed font size: 1 to 2, rounded to hundredths. */
export function textScaleFrom(bodyFontPx: number): number {
  if (!Number.isFinite(bodyFontPx) || bodyFontPx <= 0) return 1;
  const s = Math.round((bodyFontPx / BODY_PX) * 100) / 100;
  return Math.min(2, Math.max(1, s));
}

/** From this text scale up, the root gets the bigtext class: a fixed bar (the rest timer) gives its label a row of its own. */
export const BIG_TEXT = 1.3;

/** From here up (Android 14's 180% and 200%) it gets the hugetext class too: numbers go under a name, not beside it. */
export const HUGE_TEXT = 1.7;

/** The root has the bigtext class: Android's text size is at BIG_TEXT or more. */
export const isBigText = () => typeof document !== 'undefined' && !!document.documentElement?.classList?.contains('bigtext');

/** Measures the text scale and stores it in --ts on the root element. Cheap enough to call on every resume. */
export function applyTextScale() {
  if (typeof document === 'undefined' || !document.body) return;
  const s = textScaleFrom(parseFloat(getComputedStyle(document.body).fontSize));
  document.documentElement.style.setProperty('--ts', String(s));
  document.documentElement.classList.toggle('bigtext', s >= BIG_TEXT);
  document.documentElement.classList.toggle('hugetext', s >= HUGE_TEXT);
}
