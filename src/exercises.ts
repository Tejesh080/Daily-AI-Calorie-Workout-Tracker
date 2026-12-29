// Which exercise a name means, for a name typed by the person and for one from another app's export. The names are in src/data/names.ts.
import { commonExercise, knownExercise, plain } from './data/names';
import { sessions } from './logic';
import { customKey } from './session';

export { ALIAS, knownExercise } from './data/names';

/** A common exercise under the one name it has here, so that "Skull crushers" and "skullcrusher" are one history, or the name as it was typed. */
const ownKey = (name: string): string | null => customKey(commonExercise(name)?.n ?? name);

/** This app's key for an exercise name from another app: a known exercise, or one of the person's own. */
export const exerciseKey = (name: string): string | null => knownExercise(name) ?? ownKey(name);

/**
 * The exercise meant by a typed name: a known one, so it comes with its how-to and its history, or the person's own.
 * One of their own that is already in their workouts under that name stays theirs, so its history goes on, also when the
 * app has learned the exercise since then.
 */
export function typedExercise(name: string): string | null {
  const own = customKey(name);
  if (!own) return null;
  const had = new Set(sessions().flatMap((s) => Object.keys(s.ex).filter((k) => k.startsWith('u:'))));
  if (had.has(own)) return own;
  return [...had].find((k) => plain(k.slice(2)) === plain(name)) ?? knownExercise(name) ?? ownKey(name);
}
