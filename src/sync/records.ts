import { NOTES_MAX, cleanDay, cleanEntry, cleanFav, cleanFood, cleanMealPlan, cleanNote, cleanPrefs, cleanProfile, cleanProgramme, cleanSession, cleanShop, cleanTargets, isDate, isObj, touched, type DayLog, type Session, type SetRow, type State } from '../state';
import { sameAsDefault, type Prescription } from '../data/workouts';
import { arrived, merge } from '../merge';
import { cleanTape } from '../tape';
import { ownName } from '../session';
import { canName, cut, hasKey, nice, shortId } from '../util';

// The app's save, split into small records for sync. Each record matches one row in
// public.sync_records (see supabase/migrations). Kept on this phone only: recent foods and
// the workout in progress.

export type Kind = 'profile' | 'entry' | 'day' | 'weight' | 'session' | 'food' | 'shop' | 'prep';
export type RecData = Record<string, unknown>;
export interface Rec {
  kind: Kind;
  id: string;
  data: RecData;
}
/** An outgoing change: an upsert carries data, a delete carries deleted: true. */
export interface Op {
  kind: Kind;
  id: string;
  data?: RecData;
  deleted?: true;
  /** Made on this phone, not an edit of a record the account had: it may take the place of a deleted one. */
  fresh?: true;
  /** Deleted on this phone and put back (Undo) before the account had confirmed that it was gone. Only the phone's own note. */
  again?: true;
}
export type RecMap = Map<string, Rec>;

/** What the record of a day's body size is called, before the day. */
const TAPE_ID = 'tape-';
/** What the record of a favourite is called, before its id. It is of the kind of the person's own foods, so the server knows no new one. */
const FAV_ID = 'fav-';
/** What the record of a note on an exercise is called, before the exercise. It is of the kind of the settings, for the same reason. */
const NOTE_ID = 'note:';
/** One of the person's own can have a name too long for an id, so the record says itself which exercise it is of. */
const noteId = (k: string) => shortId(NOTE_ID + k);

export const recKey = (kind: Kind, id: string) => `${kind}/${id}`;

/** A workout of lines typed for a day (src/setline.ts), and the one of those that every phone calls the same. */
const TYPED = /^\d{4}-\d\d-\d\d-line(-|$)/,
  TYPED_FIRST = /^\d{4}-\d\d-\d\d-line(-0)?$/;

/**
 * Records that hold several things of their own: the settings with the saved workouts and the foods left out, the plan with
 * its days, a day's water and steps, the measurements, the shopping list, the ticks of a week and the lines typed into a
 * workout. Changed on two phones, these are put together (mergeRecord()); in any other, the phone that sends last has it.
 */
export const holdsParts = (kind: Kind, id: string) => kind === 'day' || kind === 'shop' || kind === 'prep' || (kind === 'profile' && (id === 'prefs' || id === 'programme')) || (kind === 'weight' && id.startsWith(TAPE_ID)) || (kind === 'session' && TYPED.test(id));

/** Records named after a day or a setting, which every phone can have made for itself, rather than by an id of their own. */
const SHARED = new Set<Kind>(['profile', 'day', 'weight', 'prep', 'shop']);
export const sharedId = (kind: Kind, id: string) => SHARED.has(kind) || (kind === 'session' && TYPED_FIRST.test(id));

/** A record's parts, without those that say nothing. */
const parts = (data?: RecData) => Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => v != null));

/**
 * A record changed here and elsewhere since both had it as `was`: each part is as the one that changed it has it, and where
 * both changed the same one, this phone's stays. Saved workouts and shopping items go one by one, foods left out one by one.
 * `sent`: what went up from here without an answer (null: a deletion); what of it the account shows did arrive.
 */
export function mergeRecord(kind: Kind, was: RecData | undefined, mine: RecData, theirs: RecData, sent?: RecData | null): RecData {
  if (kind === 'session') return mergeTyped(was, mine, theirs, sent);
  // A day whose meals are all shown again has no `hide` at all, which must not take a meal hidden elsewhere with it.
  const all = (d?: RecData | null) => ({ ...(kind === 'day' && { hide: {} }), ...parts(d ?? undefined) });
  const began = sent === undefined ? all(was) : arrived(all(was), all(sent), all(theirs));
  return merge(began, all(mine), all(theirs)) as RecData;
}

/** Each set with the line it came from. One without (added by hand, or typed before sets said so) goes by what it says, and by how many before it say the same. */
function named(sets: SetRow[]): SetRow[] {
  const seen = new Map<string, number>();
  return sets.map((r) => {
    if (r.id) return r;
    const says = `~${r.kg}x${r.r}`;
    seen.set(says, (seen.get(says) ?? 0) + 1);
    return { ...r, id: `${says}#${seen.get(says)}` };
  });
}

/**
 * A typed workout changed on two phones: every line either of them added stays, and one typed on both counts once, or as
 * often as the phone that typed it most. Its sets are merged one by one, and the exercises and the name follow from them.
 */
function mergeTyped(was: RecData | undefined, mine: RecData, theirs: RecData, sent?: RecData | null): RecData {
  const side = (d?: RecData | null) => d && { ...parts(d), ex: Object.fromEntries(Object.entries((d.ex ?? {}) as Session['ex']).map(([k, sets]) => [k, named(sets)])) };
  const a = side(mine)!,
    b = side(theirs)!;
  const began = sent === undefined ? side(was) : arrived(side(was), side(sent) ?? {}, b);
  const both = merge(began, a, b) as unknown as Session;
  const ex = Object.fromEntries(
    Object.entries(both.ex ?? {})
      .filter(([, sets]) => sets.length)
      .map(([k, sets]) => [k, sets.map(({ id, ...r }): SetRow => (id!.startsWith('~') ? r : { ...r, id }))]),
  );
  if (!Object.keys(ex).length) return {}; // every exercise was taken out, on one phone or the other
  // This phone's row of an exercise where both have one, in this phone's order.
  const rows = new Map<string, Prescription>(),
    listed = (d: RecData) => (d.plan ?? []) as Prescription[];
  for (const x of [...listed(a), ...listed(b)]) if (ex[x[0]] && !rows.has(x[0])) rows.set(x[0], x);
  const plan = [...rows.values()].map(([k, , range, rest]): Prescription => [k, Math.min(20, ex[k].length), range, rest]);
  return { ...both, ex, plan, name: ownName(plan) };
}

/** Every synced record in the save, keyed by kind/id. */
export function toRecords(s: State): RecMap {
  const out: RecMap = new Map();
  const put = (kind: Kind, id: string, data: RecData) => out.set(recKey(kind, id), { kind, id, data });
  if (s.profile) put('profile', 'profile', { value: s.profile });
  put('profile', 'targets', { value: s.targets });
  // Reading steps from Health Connect and sending error reports are allowed phone by phone, so those are not synced. Nor is
  // the part of Meals used last: the settings are one record, and a look at Saved would send this phone's older ones over
  // newer ones.
  const { health: _thisPhone, crash: _saidHere, meals: _lastPart, notes, ...prefs } = s.prefs;
  put('profile', 'prefs', { value: prefs });
  // Each note on an exercise is a record of its own. As a part of the settings, a phone that had been without a signal put
  // its own notes in the place of all that were written on another one since (28 December 2026).
  for (const [k, value] of Object.entries(notes ?? {})) put('profile', noteId(k), { k, value });
  // The person's own programme, once it differs from the built-in one. The default is in the code, not in sync.
  if (s.prog && !sameAsDefault(s.prog)) put('profile', 'programme', { value: s.prog });
  if (s.mealplan) put('profile', 'mealplan', { value: s.mealplan });
  for (const [day, log] of Object.entries(s.days)) {
    for (const e of log.e) put('entry', e.id, { ...e, day });
    if (log.steps != null || log.st != null || log.w != null || log.hide) put('day', day, { steps: log.steps ?? null, st: log.st ?? null, ...(log.typed && { typed: 1 }), w: log.w ?? null, hide: log.hide ?? null });
  }
  for (const [day, kg] of Object.entries(s.weights)) put('weight', day, { kg });
  // What the tape said is a record of its own, of the same kind, so the server knows no new one. In one record with the
  // weigh-in, the phone that sent last took the other one's number out.
  for (const [day, tape] of Object.entries(s.tape ?? {})) put('weight', TAPE_ID + day, { ...tape });
  for (const [id, session] of Object.entries(s.lifts)) if (session.done) put('session', id, { ...session });
  // As they are read again at the next start, or that start would take them for changed and send them over newer ones. The
  // oldest first: a phone puts what comes down on top, where the newest stands.
  for (const f of [...s.myFoods].reverse()) put('food', String(f.id), { ...(cleanFood(f) ?? f) });
  for (const f of s.favs ?? []) put('food', FAV_ID + f.id, { ...f });
  put('shop', 'shop', { ...s.shop });
  for (const [week, done] of Object.entries(s.prep)) put('prep', week, { done });
  return out;
}

/** What a person calls a record: a food's name, the workout of a day, their shopping list. */
export function recName(r: Rec): string {
  const { name, date } = r.data;
  if (r.kind === 'session' && typeof date === 'string') return `The workout of ${nice(date, true)}`;
  if (r.kind === 'shop') return 'Your shopping list';
  if (r.kind === 'profile') return r.id.startsWith(NOTE_ID) ? 'Your note on an exercise' : r.id === 'mealplan' ? 'Your meal plan' : 'Your training plan';
  return typeof name === 'string' && name ? cut(name, 40) : 'Something you saved';
}

const dayLog = (s: State, day: string): DayLog => (touched.add(day), (s.days[day] ??= { e: [] }));

/**
 * Apply one record from the server to the save. data null means the record was deleted. A record is made safe the way
 * a backup is (it may come from an older or newer version); one that cannot be read changes nothing.
 */
export function applyRecord(s: State, kind: Kind, id: string, data: RecData | null): void {
  switch (kind) {
    case 'profile':
      if (id === 'profile') {
        const p = data && cleanProfile(data.value);
        if (p || !data) s.profile = p;
        // The lowest calories go by the person's sex, whichever of the two records comes first.
        if (p) s.targets = cleanTargets(s.targets, p.sex);
      } else if (data && id === 'targets') s.targets = cleanTargets(data.value, s.profile?.sex);
      else if (data && id === 'prefs') {
        const { health: _otherPhone, crash: _saidThere, meals: _otherPart, notes: _ownRecords, ...prefs } = cleanPrefs((data.value ?? {}) as State['prefs']);
        const { health, crash, meals, notes } = s.prefs;
        s.prefs = { ...prefs, ...(health && { health }), ...(crash !== undefined && { crash }), ...(meals && { meals }), ...(notes && { notes }) };
      } else if (id.startsWith(NOTE_ID)) {
        const notes = { ...s.prefs.notes },
          k = data ? data.k : Object.keys(notes).find((x) => noteId(x) === id),
          note = data && cleanNote(data.value);
        if (typeof k !== 'string' || !canName(k) || noteId(k) !== id || (data && !note)) return;
        if (!note) delete notes[k];
        else if (hasKey(notes, k) || Object.keys(notes).length < NOTES_MAX) notes[k] = note;
        if (Object.keys(notes).length) s.prefs.notes = notes;
        else delete s.prefs.notes;
      } else if (id === 'programme') {
        // Deleted on the other phone (or reset to the built-in programme there): go back to the default here too.
        if (!data) delete s.prog;
        else {
          const p = cleanProgramme(data.value);
          if (p) s.prog = p; // a record a broken backup produced is ignored
        }
      } else if (id === 'mealplan') {
        // Stopped on the other phone: here too.
        const p = data && cleanMealPlan(data.value);
        if (p) s.mealplan = p;
        else if (!data) delete s.mealplan;
      }
      return;
    case 'entry': {
      const { day, ...raw } = (data ?? {}) as RecData & { day: string };
      // A record from a phone on an older version is made whole, as a backup would be. One that cannot be read changes
      // nothing: the food stays on this phone.
      const e = data ? cleanEntry(raw, day) : null;
      if (data && (!e || !isDate(day))) return;
      for (const log of Object.values(s.days)) {
        const i = log.e.findIndex((x) => x.id === id);
        if (i >= 0) log.e.splice(i, 1);
      }
      if (e) {
        const log = dayLog(s, day);
        log.e.push(e);
        log.e.sort((a, b) => a.t - b.t);
      }
      return;
    }
    case 'day':
      if (isDate(id)) s.days[id] = cleanDay(data ?? {}, dayLog(s, id).e);
      return;
    case 'weight':
      if (id.startsWith(TAPE_ID)) {
        const day = id.slice(TAPE_ID.length),
          tape = data && cleanTape(data);
        if (tape && isDate(day)) s.tape = { ...s.tape, [day]: tape };
        else if (!data && s.tape?.[day]) {
          const { [day]: _gone, ...rest } = s.tape;
          if (Object.keys(rest).length) s.tape = rest;
          else delete s.tape;
        }
      } else if (!data) delete s.weights[id];
      else if (isDate(id) && typeof data.kg === 'number' && data.kg > 0) s.weights[id] = data.kg;
      return;
    case 'session':
      if (data) {
        const c = cleanSession(id, data);
        if (c) s.lifts[id] = c;
      }
      else if (s.active !== id) delete s.lifts[id];
      return;
    case 'food': {
      if (id.startsWith(FAV_ID)) {
        const f = data && cleanFav(data),
          rest = (s.favs ?? []).filter((x) => FAV_ID + x.id !== id);
        if (data && (!f || FAV_ID + f.id !== id)) return;
        if (f) rest.push(f);
        if (rest.length) s.favs = rest.sort((a, b) => b.t - a.t); // the newest first, as on the phone it was made on
        else delete s.favs;
        return;
      }
      const i = s.myFoods.findIndex((f) => String(f.id) === id);
      const f = data && cleanFood(data);
      if (!data) {
        if (i >= 0) s.myFoods.splice(i, 1);
      } else if (f && i >= 0) s.myFoods[i] = f;
      else if (f) s.myFoods.unshift(f);
      return;
    }
    case 'shop':
      if (data) s.shop = cleanShop(data);
      return;
    case 'prep':
      if (!data) delete s.prep[id];
      else if (canName(id) && isObj(data.done)) s.prep[id] = data.done;
      return;
  }
}

/** Changes needed to turn prev into next: upserts for new or changed records, deletes for removed ones. */
export function diffRecords(prev: RecMap, next: RecMap): Op[] {
  const ops: Op[] = [];
  for (const [key, rec] of next) {
    const old = prev.get(key);
    if (!old || JSON.stringify(old.data) !== JSON.stringify(rec.data)) ops.push({ kind: rec.kind, id: rec.id, data: rec.data });
  }
  for (const [key, rec] of prev) if (!next.has(key)) ops.push({ kind: rec.kind, id: rec.id, deleted: true });
  return ops;
}

/**
 * What a phone that had data of its own before it first signed in keeps beside the account's: water, steps and hidden
 * meals the account has none of for that day, the parts of a body it alone has measured, its own shopping items and ticks, and the workouts it saved and
 * the foods it leaves out. The account wins where both have one.
 */
export function mergeFirst(s: State, kind: Kind, id: string, data: RecData): RecData {
  if (kind === 'session' && holdsParts(kind, id) && s.lifts[id]) return mergeTyped(undefined, { ...s.lifts[id] }, data);
  if (kind === 'day') {
    const here = s.days[id];
    const own: RecData = { steps: here?.steps ?? null, st: here?.st ?? null, w: here?.w ?? null, hide: here?.hide ?? null, ...(here?.typed && data.st == null && { typed: 1 }) };
    return Object.fromEntries(Object.entries({ ...own, ...data }).map(([k, v]) => [k, v ?? own[k] ?? null]));
  }
  if (kind === 'weight' && id.startsWith(TAPE_ID)) return { ...s.tape?.[id.slice(TAPE_ID.length)], ...data }; // part by part
  if (kind === 'profile' && id === 'prefs' && isObj(data.value)) {
    const { mine, out } = s.prefs;
    return { value: { ...data.value, ...(mine && { mine: merge(undefined, mine, data.value.mine) }), ...(out && { out: merge(undefined, out, data.value.out) }) } };
  }
  if (kind === 'shop') {
    const theirs = cleanShop(data);
    const got = new Set(theirs.items.map((i) => i.id));
    const kept = [...new Map([...(s.shop.kept ?? []), ...(theirs.kept ?? [])].map((i) => [i.id, i])).values()].sort((a, b) => a.id.localeCompare(b.id));
    return { ...theirs, items: [...theirs.items, ...s.shop.items.filter((i) => !got.has(i.id))], have: { ...s.shop.have, ...theirs.have }, ...(kept.length && { kept }) };
  }
  return data;
}
