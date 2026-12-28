import { fillFrom } from './estimate';
import { search, forGrams, type Food } from './foods';
import { I, NKEYS, val, type NKey, type NVec } from './nutrients';
import { severalOf } from './portions';
import { cut, printed, timedOut, timeLimit, asParts } from './util';
import { sanitizeWorkout, type Told } from '../supabase/functions/ai-food/workout';
import { MAX_GRAMS, MAX_IMAGE, MAX_LAST, MAX_TEXT, sanitizeReply, withPage, type AiItem, type AiReply, type Pieces } from '../supabase/functions/ai-food/sanitize';

// AI food logging, app side. The AI names the foods and portions. Numbers read off a nutrition label are used as
// read. For a plate it estimated, nutrients come from our own food database when a close match exists (so the
// vitamins come too), else from the AI. The person can switch between the two, type any amount and any number.

export type { AiItem } from '../supabase/functions/ai-food/sanitize';
export interface AiResult extends AiReply {
  /** What was told of a workout, when that was asked for (askWorkout()). */
  workout?: Told;
  left?: number; // AI logs left today
  sample?: boolean; // a built-in sample answer, not a real one
  web?: number[]; // the items still being looked up online
}
export class AiError extends Error {
  constructor(
    public code: 'signin' | 'pro' | 'limit' | 'off' | 'input' | 'provider' | 'network' | 'server',
    message: string,
  ) {
    super(message);
  }
}
/** Told of each item whose page was found online after the meal came, and with null once there is nothing more to come. */
export type Found = (x: { i: number; item: AiItem } | null) => void;
/** What goes to the AI. `label`: the photo is of a nutrition label, to be copied. `last`: its answer that the text corrects. */
export interface AiInput {
  /** The words are about a workout, not a meal. */
  workout?: true;
  text?: string;
  image?: string;
  label?: boolean;
  last?: string;
}
/** Sends a meal. With `found`, packaged foods are looked up online too, while the meal is already being checked. */
export type AiTransport = (input: AiInput, found?: Found) => Promise<AiResult>;

/**
 * The words sent with a meal: the description, then everything the person said was wrong, the newest last. What they
 * said is kept whole and the description shortened, so the server never refuses it as too long.
 */
export function fitSaid(text: string, ...fixes: string[]): string {
  const said = fixes.map((x) => x.trim().replace(/[\s.]+$/, '')).filter(Boolean),
    t = text.trim();
  while (said.length > 1 && said.join('. ').length > MAX_TEXT) said.shift();
  const f = cut(said.join('. '), MAX_TEXT);
  if (!f) return cut(t, MAX_TEXT);
  const room = MAX_TEXT - f.length - 2;
  return room > 0 && t ? `${cut(t, room).trim()}. ${f}` : f;
}

// ---------- availability ----------
/** Built with VITE_AI_DEMO=1 the Pro tiles open AI logging with sample answers, to try the screens before launch. */
export const AI_DEMO = (import.meta.env?.VITE_AI_DEMO as string | undefined) === '1';
let transport: AiTransport | null = AI_DEMO ? demoTransport : null;
/** Sign-in and Play Billing set this once they exist; until then AI logging stays off (or in demo mode). */
export const setAiTransport = (t: AiTransport | null, wakeUp: (() => unknown) | null = null) => {
  transport = t;
  waker = wakeUp;
  usedAt = 0;
};
let waker: (() => unknown) | null = null,
  usedAt = 0;
/** The server sleeps after about a minute without a request, and waking up takes it seconds. */
const AWAKE_MS = 45_000;
/** Wakes the server while the person is still typing or taking the photo. Costs nothing and counts for nothing. */
export function wakeAi() {
  if (!waker || Date.now() - usedAt < AWAKE_MS) return;
  usedAt = Date.now();
  waker();
}
/** Back to how the app was built: off, or sample answers in a demo build. */
export const resetAiTransport = () => setAiTransport(AI_DEMO ? demoTransport : null);
export const aiReady = () => transport !== null;
export async function askAi(input: AiInput, found?: Found): Promise<AiResult> {
  if (!transport) throw new AiError('off', 'AI logging is not on for this phone');
  usedAt = Date.now();
  return transport(input, found);
}

/** Asks what was done in a workout told in one's own words. `last` is what the check screen showed when they corrected it. */
export async function askWorkout(text: string, last = ''): Promise<Told & { left?: number }> {
  const r = await askAi({ text, workout: true, ...(last && { last }) });
  if (!r.workout) throw new AiError('provider', NO_WORKOUT);
  return { ...r.workout, left: r.left };
}
export const NO_WORKOUT = 'Couldn’t read that workout right now. Try again.';

/**
 * Reads an answer that comes in parts, "data: {...}" each: gives the first, the meal, as soon as it is there, and passes
 * the foods found online on as they come. One that breaks off half-way only ends the search: the estimates stay.
 */
async function inParts(res: Response, found: Found): Promise<unknown> {
  const reader = res.body!.getReader(),
    dec = new TextDecoder();
  let buf = '';
  const next = async (): Promise<unknown> => {
    for (;;) {
      const at = buf.indexOf('\n\n');
      if (at >= 0) {
        const part = buf.slice(0, at);
        buf = buf.slice(at + 2);
        return JSON.parse(part.replace(/^data: /, ''));
      }
      const { done, value } = await reader.read();
      if (done) return null;
      buf += dec.decode(value, { stream: true });
    }
  };
  const rest = async () => {
    for (let x; (x = (await next()) as { i?: unknown; item?: unknown } | null); ) {
      const item = sanitizeReply({ items: [x.item] })?.items[0];
      if (item?.from === 'web' && typeof x.i === 'number') found({ i: x.i, item });
    }
  };
  const meal = await next();
  void rest()
    .catch(() => {})
    .then(() => found(null));
  return meal;
}

/** When the answer says nothing a person could use: a platform's own error, or one nobody thought of. */
export const NO_ANSWER = 'The AI didn’t answer. Try again, or search instead.';
/** The reasons our own function gives, each with words meant for the person. */
const REASONS = ['signin', 'pro', 'limit', 'off', 'input', 'provider', 'server'] as const;

/** One request to the ai-food Edge Function with the given headers, turned into a result or a clear error. */
async function post(fnUrl: string, headers: Record<string, string>, input: AiInput, fetcher: typeof fetch, found?: Found): Promise<AiResult> {
  let res: Response;
  try {
    // Over the server's slowest answer (40 s for a meal, then 30 s for what it looks up), so a stalled connection ends.
    res = await fetcher(fnUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(found ? { ...input, web: true } : input), signal: timeLimit(70_000) });
  } catch (e) {
    if (timedOut(e)) throw new AiError('provider', 'The AI took too long to answer. Try again, or search instead.');
    throw new AiError('network', 'You’re offline. Search works without a connection.');
  }
  const parts = found && res.ok && res.headers.get('Content-Type')?.startsWith('text/event-stream');
  const body = (await (parts ? inParts(res, found) : res.json()).catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    // Anything else comes from the hosting platform ("Function failed due to not having enough compute resources"),
    // in words for developers.
    const why = REASONS.find((r) => r === body?.error),
      // "server" is a fault of our own, and its words say nothing a person could use.
      said = why && why !== 'server' && typeof body!.message === 'string' ? printed(body!.message) : '';
    throw new AiError(why ?? 'server', said || NO_ANSWER);
  }
  if (input.workout) {
    // A server that does not know workouts yet reads one as a meal: that is no answer.
    const told = sanitizeWorkout(body);
    if (!told) throw new AiError('provider', NO_WORKOUT);
    return { items: [], note: '', workout: { ...told, note: printed(told.note) }, left: typeof body?.left === 'number' ? body.left : undefined };
  }
  const clean = sanitizeReply(body);
  if (!clean) throw new AiError('provider', 'Couldn’t read that meal right now. Try again, or search instead.');
  return { ...clean, title: printed(clean.title ?? ''), note: printed(clean.note), left: typeof body?.left === 'number' ? body.left : undefined, ...(parts && Array.isArray(body?.web) ? { web: body.web as number[] } : {}) };
}

/** Talks to the ai-food Edge Function. `token` gives the signed-in user's access token. */
export function httpTransport(fnUrl: string, token: () => Promise<string | null>, fetcher: typeof fetch = fetch): AiTransport {
  return async (input, found) => {
    const t = await token();
    if (!t) throw new AiError('signin', 'Sign in to use AI logging');
    return post(fnUrl, { Authorization: `Bearer ${t}` }, input, fetcher, found);
  };
}

/**
 * Talks to the ai-food Edge Function as a tester, before sign-in exists: the project's public key gets the
 * request through the gateway and the tester code, checked on the server, stands in for a signed-in Pro user.
 */
export function testerTransport(fnUrl: string, anonKey: string, code: string, fetcher: typeof fetch = fetch): AiTransport {
  return (input, found) => post(fnUrl, { Authorization: `Bearer ${anonKey}`, apikey: anonKey, 'x-tester-code': code }, input, fetcher, found);
}

// ---------- matching to our database ----------
const per100 = (it: AiItem) => (it.kcal / it.grams) * 100;

const STOP = new Set(['with', 'and', 'the', 'of', 'in', 'a', 'at', 'for', 'my', 'plain', 'home', 'style', 'fresh', 'homemade']);
/** Words that say how a dish is made rather than what it is; tried last. */
const GENERIC = new Set(['masala', 'curry', 'sabzi', 'sabji', 'subzi', 'fry', 'gravy', 'rice', 'roti', 'dal', 'tadka', 'butter', 'sauce', 'bowl', 'salad', 'mix', 'special', 'dry']);
/** Whether `k` calories per 100 g are near enough to `want`. Water or a diet cola has none, so only a food with next to none will do. */
const within = (k: number, want: number, lo: number, hi: number) => (want > 0 ? k > 0 && k / want >= lo && k / want <= hi : k <= 5);
/**
 * Whether a matched database food is close enough to what the AI saw to use its numbers without asking: calories
 * per 100 g within about 15% either way, and protein not far off. A looser match is still offered, one tap away,
 * but the AI's numbers come first: a creamy chicken pasta at 156 kcal per 100 g once became a USDA chicken stew
 * at 108, logging a 649 kcal pack as 448, and a skinless grilled chicken breast (248 kcal for 150 g) became one
 * with the skin eaten (309), a quarter more, found by the AI test set.
 */
function close(f: Food, it: AiItem): boolean {
  if (!(it.grams > 0) || !within(val(f.v, 'kcal'), per100(it), 0.87, 1.15)) return false;
  const p = (it.protein / it.grams) * 100;
  return Math.abs(val(f.v, 'protein') - p) <= Math.max(3, p * 0.5);
}

/** Whether a food of the person's own can stand for a food that was read or typed: not a dish kept from Explore, whose name lists several. */
const single = (f: Food) => !f.recipe?.dish;

/**
 * The database food for an AI item. First the whole query (and the item's name): the best-ranked hit whose
 * energy density is believable next to the AI's estimate, so "dal" never becomes dry lentils at 350 kcal per
 * 100 g. If the whole query finds nothing, each word on its own, keeping the hit closest to the estimate
 * within a tighter range, telling words before generic ones (so "paneer butter masala" finds a paneer curry, not
 * plain paneer). Null when none fits.
 */
export function matchFood(it: AiItem, own: Food[] = []): Food | null {
  const extra = own.filter(single);
  const want = per100(it);
  const kcal = (f: Food) => val(f.v, 'kcal');
  for (const q of [it.search, it.name.toLowerCase()]) {
    if (!q) continue;
    const hit = search(q, extra, [], 8)
      .slice(0, 6)
      .find((f) => within(kcal(f), want, 0.6, 1.7));
    if (hit) return hit;
  }
  const words = [...new Set(it.search.split(/\s+/).filter((w) => w.length >= 3 && !STOP.has(w)))];
  if (words.length < 2) return null;
  // The telling word comes first: "jeera" in "jeera rice", "paneer" in "paneer butter masala".
  const ordered = [...words.filter((w) => !GENERIC.has(w)), ...words.filter((w) => GENERIC.has(w))];
  for (const w of ordered) {
    const hits = search(w, extra, [], 8);
    let best: Food | null = null,
      bestGap = Infinity;
    for (const f of hits.slice(0, 6)) {
      if (!within(kcal(f), want, 0.7, 1.4)) continue;
      // Closest energy density wins, with a head start for foods that carry the word in their name.
      const gap = (want > 0 ? Math.abs(Math.log(kcal(f) / want)) : 0) + (f.name.toLowerCase().includes(w) ? 0 : 0.25);
      if (gap < bestGap) [best, bestGap] = [f, gap];
    }
    if (best) return best;
  }
  return null;
}

/**
 * The closest database food to borrow vitamins and minerals from (src/estimate.ts). The name matters more than
 * energy here, because borrowed values are scaled by energy: first the whole query, then shorter runs of its words
 * ("butter chicken" for "butter chicken rice bowl"), telling single words last. With `kcal100`, a food wildly
 * denser or lighter (beyond three times either way) is passed over. `words` false skips single words of a longer
 * name, for a quick add, where nothing checks the energy ("Lunch at office" must not become luncheon meat). A food
 * of the person's own from a label, with hardly any vitamins to lend, is passed over. Null when nothing fits.
 */
export function closestFood(queries: string[], kcal100: number | null = null, own: Food[] = [], words = true): Food | null {
  const extra = own.filter(single);
  const ok = (f: Food) => {
    const k = val(f.v, 'kcal');
    return k > 0 && lends(f, extra) && (kcal100 == null || !(kcal100 > 0) || (k / kcal100 >= 1 / 3 && k / kcal100 <= 3));
  };
  const first = (q: string) => search(q, extra, [], 6).find(ok) ?? null;
  for (const q of queries) {
    const w = (q || '').toLowerCase().split(/\s+/).filter((x) => x && !STOP.has(x));
    if (!w.length) continue;
    for (let n = w.length; n >= Math.min(2, w.length); n--)
      for (let i = 0; i + n <= w.length; i++) {
        const hit = first(w.slice(i, i + n).join(' '));
        if (hit) return hit;
      }
  }
  if (!words) return null;
  for (const q of queries) {
    const w = (q || '').toLowerCase().split(/\s+/).filter((x) => x.length >= 3 && !STOP.has(x));
    for (const x of [...w.filter((x) => !GENERIC.has(x)), ...w.filter((x) => GENERIC.has(x))]) {
      const hit = first(x);
      if (hit) return hit;
    }
  }
  return null;
}

const scale = (v: NVec, f: number): NVec => v.map((x) => (x == null ? null : x * f));

const LABEL_KEYS = ['kcal', 'protein', 'carbs', 'fat', 'satfat', 'sugar', 'fibre', 'sodium'] as const;
/** Whether a food has vitamins and minerals to lend: every database food, and one of the person's own with at least 8. */
const lends = (f: Food, own: Food[]) => !own.includes(f) || f.v.filter((x, i) => x != null && !(LABEL_KEYS as readonly NKey[]).includes(NKEYS[i])).length >= 8;

/**
 * The AI's own numbers for an item, per 100 g. A label's per 100 g column is used as printed, so a portion is
 * worked out here rather than by the model. Nutrients it gave no figure for stay unknown.
 */
export function aiPer100(it: AiItem): NVec {
  const v = NKEYS.map(() => null) as NVec;
  if ((it.from === 'label' || it.from === 'web') && it.per100) {
    for (const k of LABEL_KEYS) v[I[k]] = it.per100[k] ?? null;
    return v;
  }
  if (!(it.grams > 0)) return v;
  const per = (x: number | null | undefined) => (x == null ? null : (x / it.grams) * 100);
  for (const k of LABEL_KEYS) v[I[k]] = per(it[k]);
  return v;
}

/** Nutrients for `grams` of an item: from the matched food when there is one, else scaled from the AI estimate. */
export function itemVec(it: AiItem, food: Food | null, grams: number): NVec {
  return food ? forGrams(food, grams) : scale(aiPer100(it), grams / 100);
}

// ---------- one item on the check screen ----------
/**
 * An item the AI found, as the person changes it before saving. `use` says where its numbers come from: the
 * matched database food or the AI. `own` holds numbers the person typed, per 100 g, so they follow the amount.
 */
export interface AiRow {
  it: AiItem;
  food: Food | null;
  use: 'food' | 'ai';
  g: number;
  keep: boolean;
  name: string;
  own: NVec | null;
  /**
   * The closest database food, for the vitamins and minerals the item's own numbers lack: the match when there is
   * one, else (for a label or a product page) the nearest food by name and energy. Never replaces a given number.
   */
  like: Food | null;
  /** What the AI said of this food in the meal, once the numbers off its label have taken the place of that. */
  meal?: AiItem;
  /** The person typed the grams, or stepped them: no reading of a label moves them. */
  hand?: boolean;
}
/** How many pieces of a pack an amount is, or null when it is not a whole number of them. */
export function countOf(g: number, p?: Pieces | null): number | null {
  const n = p ? Math.round(g / p.grams) : 0;
  return p && n > 0 && Math.abs(g / p.grams - n) < 0.03 ? n : null;
}
/** So many of a piece, in words: "1 bar", "3 bars". */
export const piecesSaid = (n: number, p: Pieces) => (n === 1 ? `1 ${p.name}` : severalOf(n, p.name));
/** The person had `n` of the pack's pieces. */
export function setPieces(r: AiRow, n: number) {
  if (!r.it.pieces) return;
  setRowGrams(r, n * r.it.pieces.grams);
  r.hand = false;
}
/** What the AI said of a food when it read the meal: its words for the amount, and how sure it was. */
export const mealItem = (r: AiRow): AiItem => r.meal ?? r.it;
/** Its words for the amount without the grams, which are shown beside them: "1 bowl" for "1 bowl (180 g)", '' for "200 g", and for "half a pack", whose grams say it. `parts`: those too, for the AI to go on from. */
export function portionSaid(it: AiItem, parts = false): string {
  const t = (it.portion || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  return /^(about|around|approx\.?|approximately|roughly|~)?\s*[\d.,]+\s*(g|gm|gms|gr|grams?)\.?$/i.test(t) || (!parts && asParts(t)) ? '' : t;
}

/**
 * A new row for an AI item. Numbers read from a label are never swapped for a database food. A database match is
 * used first only when it is close to what the AI saw, and never for a packaged food: the database holds generic
 * and home or restaurant versions (USDA tiramisu is 353 kcal per 100 g, a supermarket pack nearer 270), so the
 * AI's pack estimate comes first. Nor for one the person gave a number for. Otherwise the AI's numbers come first and
 * the match is offered.
 */
export function aiRow(it: AiItem, extra: Food[] = []): AiRow {
  const exact = it.from === 'label' || it.from === 'web';
  const food = exact ? null : matchFood(it, extra),
    kcal = val(aiPer100(it), 'kcal');
  // A food of the person's own that matched may have come from a label, with no vitamins to lend: then the next match.
  let like = food;
  if (food && !lends(food, extra)) like = matchFood(it, extra.filter((f) => lends(f, extra)));
  like ??= kcal > 0 ? closestFood([it.search, it.name], kcal, extra) : null;
  return { it, food, use: food && !it.packaged && !it.said && close(food, it) ? 'food' : 'ai', g: it.grams, keep: true, name: it.name, own: null, like };
}
/** The row's numbers per 100 g: typed ones first, then the chosen source. */
export const rowPer100 = (r: AiRow): NVec => r.own ?? (r.use === 'food' && r.food ? r.food.v : aiPer100(r.it));
/** The row's numbers for the amount on screen. */
export const rowVec = (r: AiRow): NVec => scale(rowPer100(r), r.g / 100);

/** A typed amount in grams. An empty, zero or silly amount changes nothing. */
export function setRowGrams(r: AiRow, g: number) {
  if (Number.isFinite(g) && g > 0 && g <= MAX_GRAMS) Object.assign(r, { g, hand: true });
}
/** A typed number for one nutrient, for the amount on screen. It is kept per 100 g, so it follows the amount. */
export function setRowValue(r: AiRow, key: NKey, amount: number) {
  if (!Number.isFinite(amount) || amount < 0 || !(r.g > 0)) return;
  const own = [...rowPer100(r)];
  own[I[key]] = (amount / r.g) * 100;
  r.own = own;
}
/** Switches between the database food and the AI's numbers. Typed numbers belong to the old source, so they go. */
export function useSource(r: AiRow, use: 'food' | 'ai') {
  if (use === 'food' && !r.food) return;
  r.use = use;
  r.own = null;
}
/**
 * The food to log for a row: the database food itself when it is used unchanged, else a food of its own carrying
 * every number on screen, under the name shown, with the AI's portion as its usual amount.
 */
export function rowFood(r: AiRow, id: string): Food {
  if (r.use === 'food' && r.food && !r.own) return r.food;
  const m = mealItem(r),
    src = r.use === 'food' ? r.food : null,
    p = r.it.pieces,
    // Its usual amount: one piece of a pack, what the label calls a serving, else the AI's words for what was eaten.
    usual: [string, number] = p ? [`1 ${p.name}`, p.grams] : r.meal && r.it.portion && !asParts(r.it.portion) ? [r.it.portion, r.it.grams] : [portionSaid(m) || '1 serving', m.grams];
  const own: Food = { id, name: r.name.trim() || r.it.name, src: 'u', v: rowPer100(r), portions: [usual] };
  if (!src) {
    // What the label, the AI or the person gave stays as it is; vitamins and minerals it lacks come from the closest
    // database food, marked as estimated.
    return { ...own, ...fillFrom(own.v, r.like) };
  }
  // A food with some numbers typed over: the others are still that food's, also where they are an estimate or only partly known.
  const same = (k: NKey) => own.v[I[k]] === src.v[I[k]],
    k = src.est?.k.filter(same) ?? [],
    x = src.x?.filter(same) ?? [];
  if (k.length) own.est = { from: src.est!.from, k };
  if (x.length) own.x = x;
  return own;
}

// ---------- a photo of the label ----------
/** Whether a photo of the label would give this item's exact numbers: a packaged food the AI only estimated. */
export const wantsLabel = (it: AiItem) => !!it.packaged && (it.from ?? 'estimate') === 'estimate';

/**
 * Reads the label of one item from a photo. Only the food's name and the amount on screen go with the photo. The
 * label's numbers replace the estimate under the label's name. An amount the person gave in grams (`exact`) stays; one the
 * AI guessed becomes so many of the label's servings, because the label says what one weighs (inServings()).
 * `now` is the row as it stands when the label has been read: a page found online meanwhile puts another in its place.
 * Returns the new row and the AI logs left, or what to tell the person.
 */
export async function labelFor(r: AiRow, image: string, extra: Food[] = [], now: () => AiRow | undefined = () => r, exact: (r: AiRow) => boolean = () => false): Promise<{ row: AiRow; left?: number } | string> {
  let res: AiResult;
  try {
    res = await askAi({ text: `Nutrition label of ${r.name.trim() || r.it.name}. I ate ${Math.round(r.g * 10) / 10} g.`, image, label: true });
  } catch (e) {
    return e instanceof AiError ? e.message : NO_ANSWER;
  }
  const it = res.items.find((x) => x.from === 'label');
  if (!it) return 'Couldn’t read a nutrition label in that photo. Try a closer, sharper one, or type its numbers in the boxes.';
  const row = aiRow(it, extra),
    at = now() ?? r; // read last: the person may have taken the food off, or typed its name or amount, while the label was read
  // The label counts servings; the pack was read as bars before, and one is one. Not for biscuits, where a serving is several.
  const was = at.it.pieces,
    had = was && Math.abs(was.grams - it.grams) <= it.grams * 0.5 ? was : null,
    each = it.portion === '1 serving' ? { in: it.pieces?.in ?? had?.in ?? 1, name: had?.name ?? 'serving', grams: it.grams } : null;
  if (each) row.it = { ...row.it, pieces: each.in > 1 ? each : null };
  return { row: { ...row, g: each && !at.hand && !exact(at) ? inServings(at, had, each) : at.g, hand: at.hand, keep: at.keep, name: namedByHand(at) ? at.name : row.name, meal: mealItem(at) }, left: res.left };
}

/**
 * An amount the AI guessed, in whole servings of the label. So many pieces stay so many, whatever each was taken to weigh,
 * and so do so many servings ("1 serving, about 28 g"); else the nearest number of them, unless it is near none ("half a bar").
 */
function inServings(r: AiRow, had: Pieces | null, each: Pieces): number {
  const said = r.g === r.it.grams ? /^(\d+(?:\.\d+)?|an?|one) serv/i.exec(r.it.portion)?.[1] : undefined,
    x = countOf(r.g, had) ?? (said ? Number(said) || 1 : r.g / each.grams),
    n = Math.round(x);
  return n > 0 && Math.abs(x - n) <= 0.35 ? n * each.grams : r.g;
}

// ---------- a product's page ----------
/**
 * The row once the product's page was found online: the page's numbers in place of the estimate. What the person set
 * meanwhile stays: their amount, their name, taken off. Null when there is no estimate to replace any more, because they
 * typed the numbers or photographed the label.
 */
export function webRow(r: AiRow, it: AiItem, extra: Food[] = []): AiRow | null {
  if ((r.it.from ?? 'estimate') !== 'estimate' || r.own) return null;
  const row = aiRow(it, extra);
  return { ...row, g: r.g === r.it.grams ? it.grams : r.g, hand: r.hand, keep: r.keep, name: namedByHand(r) ? r.name : row.name };
}
const namedByHand = (r: AiRow) => r.name !== r.it.name && !!r.name.trim();
/** The row with the numbers of another of the products its name fits, tapped by the person. Their amount and name stay. */
export function kindRow(r: AiRow, i: number, extra: Food[] = []): AiRow | null {
  const page = r.it.kinds?.[i];
  if (!page) return null;
  const row = aiRow(withPage(r.it, page), extra);
  return { ...row, g: r.g === r.it.grams ? row.it.grams : r.g, hand: r.hand, keep: r.keep, name: r.name, meal: r.meal };
}

// ---------- after a correction ----------
/** What the check screen says when the person corrects it, for the AI to start from: its foods with their amounts. */
export const lastSaid = (rows: readonly AiRow[]): string =>
  cut(
    rows
      .filter((r) => r.keep)
      .map((r) => {
        const p = r.it.pieces,
          n = countOf(r.g, p),
          how = p && n ? piecesSaid(n, p) : r.g === mealItem(r).grams ? portionSaid(mealItem(r), true) : '';
        const v = rowVec(r).map((x) => Math.round(x ?? 0));
        return `${r.name.trim() || r.it.name}: ${how ? `${how}, ` : ''}${Math.round(r.g * 10) / 10} g, ${v[0]} calories, ${v[1]} g protein, ${v[2]} g carbs, ${v[3]} g fat, ${v[4]} g saturated fat, ${v[5]} g sugar, ${v[6]} g fibre, ${v[7]} mg sodium${p ? ` (the pack has ${p.in}, ${p.grams} g each)` : ''}`;
      })
      .join('; '),
    MAX_LAST,
  );
/** The words that can name a food, without a plural ending: "2 rotis, not 3" gives roti and not. */
const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/ies$/, 'y').replace(/(ch|sh|x)es$/, '$1').replace(/s$/, ''));

/** Words that speak of how much it was. */
const HOW_MUCH = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|half|quarter|third|all|whole|only|just|less|more|double|single|couple)\b/i;
/**
 * The rows for the answer to a correction. The AI reads the whole meal again, so what the person set by hand is put back
 * for every food the correction was not about: one taken off stays off, and their amount, name and numbers stay. The
 * numbers off a pack's label stay in any case, since they are exact: only the amount follows the correction. Those off a
 * product's page stay unless the correction names the food.
 */
export function carryOver(rows: AiRow[], was: AiRow[], fix: string): AiRow[] {
  const told = new Set(wordsOf(fix)),
    alone = was.filter((x) => x.keep).length === 1,
    left = new Set(was),
    pair = new Map<AiRow, AiRow>();
  for (const key of ['name', 'search'] as const)
    for (const r of rows) {
      const w = pair.has(r) ? undefined : [...left].find((x) => mealItem(x)[key].trim().toLowerCase() === r.it[key].trim().toLowerCase());
      if (!w) continue;
      pair.set(r, w);
      left.delete(w);
    }
  return rows.map((r) => {
    const w = pair.get(r);
    if (!w) return r;
    const old = mealItem(w),
      named = wordsOf(`${old.name} ${w.name}`).some((x) => told.has(x)),
      moved = Math.abs(r.it.grams - old.grams) / old.grams;
    // The AI's amount for the same food drifts a little from one answer to the next. A bigger change, or any change to a
    // food the person named, is what the correction was about.
    // Words about how much, for the only food or by the word for its pieces ("one bar"), are answered from the amount on
    // screen, which the AI was told: also when that brings back its first guess.
    const much = HOW_MUCH.test(fix) && (alone || wordsOf(w.it.pieces?.name ?? '').some((x) => told.has(x))),
      meant = much ? Math.abs(r.it.grams - w.g) > w.g * 0.01 : moved > (named ? 0.01 : 0.25);
    // A page found online is only right for the product it was found for: words about this food may name another.
    const label = (w.it.from === 'label' && r.it.from !== 'label') || (w.it.from === 'web' && r.it.from === 'estimate' && !named);
    // So many bars of the pack are so many of the label's, whatever the AI takes one to weigh.
    const n = label ? countOf(r.it.grams, r.it.pieces) : null,
      out: AiRow = label ? { ...w, meal: r.it, g: n && w.it.pieces ? n * w.it.pieces.grams : r.it.grams, hand: false, keep: true } : { ...r };
    if (!meant && w.g !== old.grams) Object.assign(out, { g: w.g, hand: w.hand });
    if (!w.keep && !named && !meant) out.keep = false;
    if (namedByHand(w)) out.name = w.name;
    if (w.own && !label && !named) out.own = w.own;
    return out;
  });
}

/** The site of a web address as people know it, without what stands in front: "aldi.com.au", "openfoodfacts.org". */
export const siteOf = (url?: string) => {
  try {
    return new URL(url ?? '').hostname.replace(/^(www|world)\./, '');
  } catch {
    return 'the web';
  }
};

// ---------- photos ----------
/**
 * Shrinks a photo to at most 1536 px on the long side as a JPEG data URL, so uploads stay small and fast. Not smaller: a
 * label can be in any photo of a meal, and at 1024 px its small print was misread (553.4 mg as 5524).
 */
export async function photoToDataUrl(file: Blob, quality = 0.8): Promise<string> {
  const url = await sized(file, 1536, quality);
  return url.length > MAX_IMAGE * 0.95 ? sized(file, 1024, 0.8) : url;
}
/** A model looks at a picture in squares of one size, so one saved from a shop's page, 500 px wide, is enlarged up to 2.5 times. */
async function sized(file: Blob, max: number, quality: number): Promise<string> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(2.5, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', quality);
}
/** A photo of a label: a little sharper, because the print is small. */
export const labelToDataUrl = (file: Blob): Promise<string> => photoToDataUrl(file, 0.85);

// ---------- sample answers (demo builds only) ----------
async function demoTransport(input: AiInput): Promise<AiResult> {
  await new Promise((r) => setTimeout(r, 1400));
  const t = (input.text ?? '').toLowerCase();
  if (input.workout) {
    const three = (kg: number | null, r: number) => [0, 1, 2].map(() => ({ kg, r }));
    return { items: [], note: '', left: 9, sample: true, workout: { moves: [{ name: 'Barbell bench press', timed: false, sets: three(40, 8) }, { name: 'Lat pulldown', timed: false, sets: three(35, 10) }, { name: 'Plank', timed: true, sets: [{ kg: null, r: 40 }, { kg: null, r: 40 }] }], others: [{ name: 'Walk', min: 20 }], note: '' } };
  }
  const items: AiItem[] =
    input.image || /roti|dal|rice|thali/.test(t) || !t
      ? [
          { name: 'Roti', search: 'roti', portion: '2 rotis', grams: 80, kcal: 240, protein: 7, carbs: 40, fat: 6, confidence: 'high' },
          { name: 'Dal tadka', search: 'dal tadka', portion: '1 bowl', grams: 180, kcal: 230, protein: 11, carbs: 28, fat: 8, confidence: 'medium' },
          { name: 'Jeera rice', search: 'jeera rice', portion: '1 cup', grams: 150, kcal: 250, protein: 4, carbs: 45, fat: 6, confidence: 'medium' },
          { name: 'Cucumber raita', search: 'raita', portion: 'Half a bowl', grams: 100, kcal: 60, protein: 3, carbs: 5, fat: 3, confidence: 'high' },
        ]
      : [{ name: t.slice(0, 40), search: t.split(/\s+/).slice(0, 3).join(' '), portion: '1 serving', grams: 200, kcal: 300, protein: 12, carbs: 35, fat: 12, confidence: 'low' }];
  return { items, note: input.image ? 'Oil in the dal is hard to see, so it may be a little higher.' : '', left: 27, sample: true };
}
