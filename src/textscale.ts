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

/**
 * From here up the root gets the tight class: the rest bar gives its label a row of its own, or it hides what comes next. A
 * wide screen has room for it beside the clock whatever the text size, so this one also goes down with the width.
 */
const TIGHT = 1.1;

/** From this text scale up, the root gets the bigtext class: rows of chips and numbers get a layout for large text. */
export const BIG_TEXT = 1.3;

/** From here up (Android 14's 180% and 200%) it gets the hugetext class too: numbers go under a name, not beside it. */
export const HUGE_TEXT = 1.65;

/** The width most phones in India have. On a narrower page the same text is tighter, so it counts as larger (crowding()). */
const USUAL_W = 360;

/**
 * How large text feels for the room there is: the text scale, times how much narrower than usual the page is. Android's
 * display size setting makes a phone 320 px wide, and 1.5 times text there is as tight as 1.7 on 360 px.
 */
export const crowding = (scale: number, width: number) => scale * Math.max(1, USUAL_W / width);

/** The root has the bigtext class: Android's text size is at BIG_TEXT or more. */
export const isBigText = () => typeof document !== 'undefined' && !!document.documentElement?.classList?.contains('bigtext');

/** Measures the text scale and stores it in --ts on the root element. Cheap enough to call on every resume and resize. */
export function applyTextScale() {
  if (typeof document === 'undefined' || !document.body) return;
  const s = textScaleFrom(parseFloat(getComputedStyle(document.body).fontSize));
  document.documentElement.style.setProperty('--ts', String(s));
  const w = typeof innerWidth === 'number' && innerWidth > 0 ? innerWidth : USUAL_W,
    on = document.documentElement.classList,
    c = crowding(s, w);
  on.toggle('tight', (s * USUAL_W) / w >= TIGHT);
  on.toggle('bigtext', c >= BIG_TEXT);
  on.toggle('hugetext', c >= HUGE_TEXT);
}
