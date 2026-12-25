import type * as Progress from '../src/views/progress';

/** All four parts of Progress as one text, for the tests that look at everything on it. The part on show stays. */
export function progressAll(p: typeof Progress): string {
  const was = p.partOnShow();
  const html = (['over', 'body', 'food', 'activity'] as const).map((x) => (p.showPart(x), p.vProgress())).join('');
  p.showPart(was);
  return html;
}
