// Two copies that were both changed since they were the same: two windows of the website (writeState() in src/state.ts and
// persist() in src/app.ts), or a record that two phones changed (mergeRecord() in src/sync/records.ts).

type Row = { id: unknown };
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A list of things with an id of their own: the foods of a day, recipes, the shopping list. */
const isRows = (x: unknown): x is Row[] => Array.isArray(x) && x.every((y) => isObj(y) && y.id != null);
const byId = (x: unknown) => new Map(isRows(x) ? x.map((y) => [y.id, y] as const) : []);
/** A list of names, each once: the foods left out of the dishes, the lifts shown under Strength, the days of the plan in order. */
const isNames = (x: unknown): x is string[] => Array.isArray(x) && x.every((y) => typeof y === 'string') && new Set(x).size === x.length;
/** Whether all three are one kind of list. One that a side emptied is taken out altogether there, so a missing one is an empty one. */
const lists = (is: (x: unknown) => boolean, was: unknown, mine: unknown, theirs: unknown) => [was, mine, theirs].every((x) => x === undefined || is(x)) && (mine !== undefined || theirs !== undefined);

/** A list by the day (body sizes, what was chosen for the plan). The last day taken out takes the list with it. */
const byDay = (x: unknown): x is Record<string, unknown> => isObj(x) && Object.keys(x).length > 0 && Object.keys(x).every((k) => /^\d{4}-\d\d-\d\d$/.test(k));

/**
 * `mine` and `theirs` were both `was` before. What only one of them changed, added or took out is as that one has it, down
 * to a single food or number; where both changed the same thing, mine stays.
 */
export function merge(was: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, was)) return theirs;
  if (same(theirs, was)) return mine;
  if (lists(isRows, was, mine, theirs)) {
    const [w, m, t] = [was, mine, theirs].map(byId);
    const all = [...new Set([...m.keys(), ...t.keys()])].map((id) => merge(w.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined);
    return all.length || (mine && theirs) ? all : undefined;
  }
  if (lists(isNames, was, mine, theirs)) {
    const [w, m, t] = [was, mine, theirs].map((x) => new Set(x as string[] | undefined));
    // One that only one of them has was added there, unless both had it before: then the other took it out.
    const all = [...new Set([...m, ...t])].filter((x) => (m.has(x) && t.has(x)) || !w.has(x));
    return all.length || (mine && theirs) ? all : undefined;
  }
  // One window took out the only day there was while the other added one: the list is empty here, not gone, or the new day went with it.
  if (byDay(was) && (mine === undefined || theirs === undefined)) {
    const both = merge(was, mine ?? {}, theirs ?? {});
    return isObj(both) && Object.keys(both).length ? both : undefined;
  }
  if (!isObj(mine) || !isObj(theirs)) return mine;
  const w = isObj(was) ? was : {},
    out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (k === '__proto__') continue; // no name of ours: only a damaged backup has it, and it would change every look-up
    const v = merge(w[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * What both sides of a change began from, after a push whose answer never came: `was`, which the account had, with every
 * part of `sent` that `theirs` now shows, because only that is sure to have arrived.
 */
export function arrived(was: unknown, sent: unknown, theirs: unknown): unknown {
  if (same(theirs, sent)) return sent;
  if (lists(isRows, was, sent, theirs)) {
    const [w, s, t] = [was, sent, theirs].map(byId);
    return [...new Set([...w.keys(), ...s.keys()])].map((id) => arrived(w.get(id), s.get(id), t.get(id))).filter((x) => x !== undefined);
  }
  if (lists(isNames, was, sent, theirs)) {
    const [w, s, t] = [was, sent, theirs].map((x) => new Set(x as string[] | undefined));
    return [...new Set([...w, ...s])].filter((x) => (t.has(x) === s.has(x) ? s.has(x) : w.has(x)));
  }
  if (!isObj(sent) || !isObj(theirs)) return was;
  const w = isObj(was) ? was : {},
    out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(w), ...Object.keys(sent)])) {
    if (k === '__proto__') continue;
    const v = arrived(w[k], sent[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
