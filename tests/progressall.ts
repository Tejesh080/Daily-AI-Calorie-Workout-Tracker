import type * as Progress from '../src/views/progress';
import { trainProgress } from '../src/views/trainprogress';

/**
 * All four parts of Progress and the progress part of Train as one text, for the tests that look at everything there is about
 * how it goes. The part on show stays.
 */
export function progressAll(p: typeof Progress): string {
  const was = p.partOnShow();
  const html = (['over', 'body', 'food', 'activity'] as const).map((x) => (p.showPart(x), p.vProgress())).join('') + trainProgress();
  p.showPart(was);
  return html;
}
