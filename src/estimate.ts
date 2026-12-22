import { NKEYS, val, type NKey, type NVec } from './nutrients';
import { plainName } from './names';
import { cut } from './util';

// A food from a nutrition label, a meal the AI estimated or a quick add carries only energy and a few macros.
// The vitamins and minerals it lacks are filled from the closest food in the database (measured values),
// scaled by energy, and marked as estimated so every screen can say "about". Numbers that were given are never
// changed, and energy, protein, carbs and fat are never estimated.

/** Which nutrients of a food or logged entry are estimates, and the database food they were taken from. */
export interface Est {
  from: string;
  k: NKey[];
}

const GIVEN_ONLY = new Set<NKey>(['kcal', 'protein', 'carbs', 'fat']);

/**
 * `v` with each missing nutrient taken from `like`, scaled by energy (half the calories, half the iron), and
 * which ones were filled. `v` and `like.v` can be for any amounts: the energy ratio puts them on the same footing.
 */
export function fillFrom(v: NVec, like: { id?: number | string; name: string; v: NVec } | null | undefined): { v: NVec; est?: Est } {
  const kcal = val(v, 'kcal'),
    lk = like ? val(like.v, 'kcal') : 0;
  if (!like || !(kcal > 0) || !(lk > 0)) return { v };
  const f = kcal / lk,
    out = [...v],
    k: NKey[] = [];
  NKEYS.forEach((key, i) => {
    if (GIVEN_ONLY.has(key) || out[i] != null || like.v[i] == null) return;
    out[i] = like.v[i]! * f;
    k.push(key);
  });
  return k.length ? { v: out, est: { from: plainName(like.name, like.id), k } } : { v };
}

/** The nutrients estimated in any of these foods or entries (only where they have a number). */
export function estimatedIn(items: readonly { v: NVec; est?: Est }[]): Set<NKey> {
  const out = new Set<NKey>();
  for (const it of items) for (const k of it.est?.k ?? []) if (it.v[NKEYS.indexOf(k)] != null) out.add(k);
  return out;
}

/** The estimate marks of several foods put together (a saved meal, a recipe), or undefined when none has any. */
export function mergeEst(items: readonly { est?: Est }[]): Est | undefined {
  const marked = items.filter((i) => i.est?.k.length);
  if (!marked.length) return undefined;
  const k = NKEYS.filter((key) => marked.some((i) => i.est!.k.includes(key)));
  const names = [...new Set(marked.map((i) => i.est!.from))];
  return { from: names.length === 1 ? names[0] : 'similar foods', k };
}

/** An estimate mark from a save or a sync record made safe, or undefined when it cannot be read. */
export function cleanEst(x: unknown): Est | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const r = x as Partial<Est>;
  const k = Array.isArray(r.k) ? (NKEYS.filter((key) => (r.k as unknown[]).includes(key)) as NKey[]) : [];
  return typeof r.from === 'string' && k.length ? { from: cut(r.from, 80), k } : undefined;
}

/** The note on a food with estimates, naming the database food. An older save holds the name as the US data has it. */
export const estNote = (e: Est) => `Missing vitamins and minerals are estimated from ${plainName(e.from, 0)}.`;
