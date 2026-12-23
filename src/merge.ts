// Two windows of the website that were both changed since they last read the data. The first to save writes what it has;
// the second finds that (writeState() in src/state.ts), and puts its own changes into it (persist() in src/app.ts).

type Row = { id: unknown };
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A list of things with an id of their own: the foods of a day, recipes, the shopping list. */
const isRows = (x: unknown): x is Row[] => Array.isArray(x) && x.every((y) => isObj(y) && y.id != null);
const byId = (x: unknown) => new Map(isRows(x) ? x.map((y) => [y.id, y] as const) : []);

/**
 * `mine` and `theirs` were both `was` before. What only one of them changed, added or took out is as that one has it, down
 * to a single food or number; where both changed the same thing, mine stays.
 */
export function merge(was: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, was)) return theirs;
  if (same(theirs, was)) return mine;
  if (isRows(mine) && isRows(theirs)) {
    const [w, m, t] = [was, mine, theirs].map(byId);
    return [...new Set([...m.keys(), ...t.keys()])].map((id) => merge(w.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined);
  }
  if (!isObj(mine) || !isObj(theirs)) return mine;
  const w = isObj(was) ? was : {},
    out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = merge(w[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
