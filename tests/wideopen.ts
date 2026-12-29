import type { Session } from '../src/state';
import { planOf } from '../src/session';
import { toggleFold, vSession } from '../src/views/train';

/** A workout with every exercise that is still to come opened to its boxes, for the tests that read them all. */
export function wideOpen(s: Session): string {
  const todo = planOf(s).map(([k]) => k).filter((k) => !s.ex[k]?.every((x) => x.ok));
  todo.forEach((k) => toggleFold(s, k));
  const html = vSession(s);
  todo.forEach((k) => toggleFold(s, k));
  return html;
}
