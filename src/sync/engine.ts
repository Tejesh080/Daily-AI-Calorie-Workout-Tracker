import { defaultState, type State } from '../state';
import { MAX_ID, copyOf, hash } from '../util';
import { applyRecord, holdsParts, mergeFirst, mergeRecord, recKey, sharedId, toRecords, type Kind, type Op, type Rec, type RecData } from './records';

// Phone-side sync. Local changes are found by comparing the save with what was last synced
// (a small hash per record), queued in an outbox, pushed in batches, and only removed from the
// outbox once the server confirms them. Server changes are pulled after the last revision seen.
// The server orders every change; this phone's clock is never used.

export interface PushedRow {
  kind: Kind;
  id: string;
  rev: number;
  deleted: boolean;
}
export interface PulledRow extends PushedRow {
  data: RecData | null;
}
/** The two calls the server offers (Supabase RPCs sync_push and sync_pull, or a test double). */
export interface SyncServer {
  push(ops: Op[]): Promise<PushedRow[]>;
  pull(afterRev: number, limit: number): Promise<PulledRow[]>;
}
/** What the phone remembers between syncs. The caller saves it after every sync. */
export interface SyncMeta {
  /** Highest server revision applied on this phone. */
  cursor: number;
  /** Changes not yet confirmed by the server, at most one per record. */
  outbox: Op[];
  /** Hash of each record as last synced or captured, keyed by kind/id. */
  base: Record<string, string>;
  /** True once the first download has finished, so a new phone never overwrites the account. */
  started: boolean;
  /** Whose account this progress belongs to: another account starts afresh. */
  user?: string;
  /** Whose it is, also once the account is deleted: their address at Google as a hash (whoIs()). A new account of the same person has another `user`. */
  who?: string;
  /** Signed out here with the log left on the phone: the account was there and had its say. Any other end may have taken the account along. */
  left?: true;
  /** What this phone uploaded since the last download that was finished, as the server numbered it: its own changes, when they come back down. */
  mine?: string[];
  /** The records that hold several things (holdsParts()) as the account had them last, by key: where a change on each of two phones began. */
  copies?: Record<string, RecData>;
  /** Each of those as it was sent and not answered yet (null: its deletion). An answer can get lost after the account has taken it. */
  sent?: Record<string, RecData | null>;
}
export const emptyMeta = (): SyncMeta => ({ cursor: 0, outbox: [], base: {}, started: false });

export const PUSH_BATCH = 500;
/** The server's word for an account that has no room for what was sent (sync_push in supabase/migrations). */
export const ACCOUNT_FULL = 'account full';
/** The room a record may take in the database (sync_records_size). One over it would have the whole batch refused, every time. */
const MAX_ROOM = 65_536;
const up4 = (n: number) => Math.ceil(n / 4) * 4;
const bytes = (s: string) => new TextEncoder().encode(s).length;
/**
 * The room a value takes there, or a few bytes more. The database does not keep the text but a format of its own (jsonb):
 * four bytes for each value and each name, and a number as two bytes for every four digits after a start of six. So a
 * recipe takes twice its text, and a list of small numbers up to six times.
 */
export function room(x: unknown): number {
  if (typeof x === 'string') return 4 + up4(bytes(x));
  if (typeof x === 'number') return 4 + up4(6 + String(Math.abs(x)).split('.').reduce((a, part) => a + 2 * Math.ceil(part.length / 4), 0));
  if (!x || typeof x !== 'object') return 4;
  const names = Array.isArray(x) ? 0 : up4(Object.keys(x).reduce((a, k) => a + 4 + bytes(k), 0));
  return Object.values(x).reduce<number>((a, y) => a + room(y), 8 + names);
}
/** Whether the database takes a record. Only a long one needs measuring. */
const fits = (data: RecData, json: string) => json.length * 6 < MAX_ROOM || room(data) <= MAX_ROOM;
/**
 * A record's JSON without half characters and zero bytes (`whole()` in src/util.ts), which JSON writes as an escape. The
 * database takes neither, in a value or in a name, and refuses everything sent beside it.
 */
const sound = (json: string) => (/\\u(?:0000|d)/.test(json) ? json.replace(/\\(?:u0000|ud[89a-f]..|[^])/g, (m) => (/^.u(?:0000|d)/.test(m) ? '' : m)) : json);

const isObj = (x: unknown): x is RecData => !!x && typeof x === 'object';
/** The same value with the names of every object in one order. */
function inOrder(x: unknown): unknown {
  if (!isObj(x)) return x;
  if (Array.isArray(x)) return x.some(isObj) ? x.map(inOrder) : x;
  const out: RecData = {};
  for (const k of Object.keys(x).sort()) out[k] = inOrder(x[k]);
  return out;
}
/**
 * A record as text. The same record read again at the next start can have its names in another order, which is no change:
 * taken for one, an old target went up over a newer one from another phone.
 */
const text = (data: RecData) => JSON.stringify(inOrder(data));
export const hashData = (data: RecData) => hash(text(data));
let asNew: Map<string, string> | undefined;
/** Whether a record says what it says on a phone nobody has set up: the targets, settings and empty shopping list the app starts with. */
const untouched = (key: string, json: string) => (asNew ??= new Map([...toRecords(defaultState())].map(([k, r]) => [k, text(r.data)]))).get(key) === json;
/** The record a change came from: its key and where it stands in the server's order. */
const stamp = (r: PushedRow) => `${recKey(r.kind, r.id)}@${r.rev}`;

export class SyncEngine {
  private readonly server: SyncServer;
  private readonly meta: SyncMeta;
  private readonly getState: () => State;
  private readonly pageSize: number;
  /** Told after each part of the first download, so that the screen need not wait for the last one. */
  private readonly onPart?: () => void;
  /** Records the account cannot take (see MAX_ID, MAX_ROOM): they live on this phone only. */
  private held: Rec[] = [];
  /** Whether the account had no room for what this phone sent at the last round. It waits here, and `unsent()` stays true. */
  full = false;
  /** How many records changed here on the account's word since that was last asked (`took()`). */
  private came = 0;

  constructor(o: { server: SyncServer; meta: SyncMeta; getState: () => State; pageSize?: number; onPart?: () => void }) {
    this.server = o.server;
    this.meta = o.meta;
    this.getState = o.getState;
    this.pageSize = o.pageSize ?? 500;
    this.onPart = o.onPart;
  }

  /**
   * One full round: (first time only) download, then record local changes, upload them, download others'. `full`: the
   * account had no room for what was sent. That is no error: the rest of the round is done, so what other phones
   * changed still comes down, and what could not go up waits on this phone.
   *
   * What still waits from an earlier round may have arrived then, with only the answer lost. So what other phones did
   * since is looked at first: sent again as new, a food that one of them has deleted would come back. The same before a
   * record that holds several things goes up: it is put together with theirs, or it would take the place of theirs.
   */
  async sync(): Promise<{ pushed: number; pulled: number; full: boolean }> {
    if (!this.meta.started) {
      // A new phone takes the account's copy first, so its empty defaults never overwrite real data.
      await this.pullAll(true);
      this.meta.started = true;
    } else {
      const waited = this.meta.outbox.length > 0;
      this.capture();
      if (waited || this.meta.outbox.some((o) => holdsParts(o.kind, o.id))) await this.pullAll();
    }
    this.capture();
    const { pushed, full } = await this.pushAll();
    await this.pullAll();
    this.full = full;
    return { pushed, pulled: this.took(), full };
  }

  /** How many records changed here on the account's word and were not told of yet. A round that breaks off part-way has changed some. */
  took(): number {
    const n = this.came;
    this.came = 0;
    return n;
  }

  /**
   * Whether this phone may still hold something the account does not: before the first download has finished, and
   * whenever something changed since it was last sent, network or not. Nothing here may be removed while it is true.
   */
  unsent(): boolean {
    if (!this.meta.started) return true;
    this.capture();
    return this.meta.outbox.length > 0 || this.held.length > 0;
  }

  /** The record that keeps `unsent()` true whatever the network does: too large for the account, with nothing else waiting. */
  stuck(): Rec | undefined {
    return this.meta.outbox.length ? undefined : this.held[0];
  }

  /**
   * Queue every record that changed since it was last synced or captured. `known`: only what the account has given this
   * phone already, while the first download is still coming; the phone's own goes up after it.
   */
  capture(known = false): void {
    const s = this.getState();
    const recs = toRecords(s);
    const base = this.meta.base;
    this.held = [];
    for (const [key, rec] of recs) {
      if (known && (!(key in base) || sharedId(rec.kind, rec.id))) continue;
      const json = text(rec.data);
      // Nobody has filled in the form on this phone, so these are nobody's targets and settings. In an account made here
      // they would take the place of the real ones, as soon as the phone that has those signs in.
      if (!s.profile && !(key in base) && untouched(key, json)) continue;
      if (rec.id.length < 1 || rec.id.length > MAX_ID || !fits(rec.data, json)) {
        this.held.push(rec);
        continue;
      }
      const h = hash(json);
      if (base[key] !== h) {
        const data = sound(json) === json ? rec.data : (JSON.parse(sound(json)) as RecData);
        this.queue({ kind: rec.kind, id: rec.id, data, ...(key in base ? {} : { fresh: true }) });
        base[key] = h;
      } else if (holdsParts(rec.kind, rec.id) && !this.meta.copies?.[key] && !this.meta.outbox.some((o) => recKey(o.kind, o.id) === key))
        (this.meta.copies ??= {})[key] = copyOf(rec.data); // synced by an earlier version of the app, which kept no copy
    }
    for (const key of Object.keys(base)) {
      if (!recs.has(key)) {
        const [kind, ...rest] = key.split('/');
        this.queue({ kind: kind as Kind, id: rest.join('/'), deleted: true });
        delete base[key];
      }
    }
  }

  private queue(op: Op) {
    const key = recKey(op.kind, op.id);
    const i = this.meta.outbox.findIndex((o) => recKey(o.kind, o.id) === key);
    if (i < 0) return void this.meta.outbox.push(op);
    const was = this.meta.outbox[i];
    // Changed again before it was sent: it is still one the account has not had.
    if (!op.deleted && was.fresh) op = { ...op, fresh: true };
    if (!op.deleted && (was.deleted || was.again)) op = { ...op, again: true };
    this.meta.outbox[i] = op;
  }

  /**
   * Uploads what is waiting. `full`: the account refused something for want of room; that stays in the outbox. The rest
   * still goes: a refused batch is sent again in parts, first what was deleted, which makes room, then what was changed,
   * then what is new. Or one new weigh-in held back every deletion after it, and a full account could never be made emptier.
   */
  private async pushAll(): Promise<{ pushed: number; full: boolean }> {
    let pushed = 0;
    /** What there is no room for in this round. */
    const waits = new Set<Op>();
    /** Sends these changes; false when the account has no room for them. */
    const send = async (batch: Op[]): Promise<boolean> => {
      const whole = batch.filter((op) => holdsParts(op.kind, op.id));
      for (const op of whole) (this.meta.sent ??= {})[recKey(op.kind, op.id)] = op.deleted ? null : copyOf(op.data!);
      let res: PushedRow[];
      try {
        res = await this.server.push(batch.map(({ again: _ours, ...op }) => op));
      } catch (e) {
        if (e instanceof Error && e.message === ACCOUNT_FULL) return false;
        throw e;
      }
      const sent = new Map(batch.map((op) => [recKey(op.kind, op.id), op]));
      (this.meta.mine ??= []).push(...res.map(stamp));
      for (const op of whole) {
        // As it was sent: what was changed while the answer was on its way is not in the account.
        const key = recKey(op.kind, op.id),
          had = this.meta.sent![key];
        if (had) (this.meta.copies ??= {})[key] = had;
        else delete this.meta.copies?.[key];
        delete this.meta.sent![key];
      }
      // Remove only the ops that were sent; a newer change queued meanwhile stays.
      this.meta.outbox = this.meta.outbox.filter((op) => !batch.includes(op));
      // The account keeps deleted what another phone deleted, whatever was changed here. It is taken out at once: the
      // deletion may have come down already, while the change was being made, and would not come again.
      this.applyRows(res.filter((r) => r.deleted && !sent.get(recKey(r.kind, r.id))?.deleted).map((r) => ({ ...r, data: null })), false);
      pushed += res.length;
      return true;
    };
    /** Changes of records the account has: in halves, until only those that made one larger are left waiting. */
    const changed = async (ops: Op[]): Promise<void> => {
      if (!ops.length || (await send(ops))) return;
      if (ops.length === 1) return void waits.add(ops[0]);
      const half = ops.length >> 1;
      await changed(ops.slice(0, half));
      await changed(ops.slice(half));
    };
    for (;;) {
      const batch = this.meta.outbox.filter((op) => !waits.has(op)).slice(0, PUSH_BATCH);
      if (!batch.length) break;
      if (await send(batch)) continue;
      const away = batch.filter((op) => op.deleted),
        fresh = batch.filter((op) => !op.deleted && op.fresh);
      if (away.length && !(await send(away))) away.forEach((op) => waits.add(op));
      await changed(batch.filter((op) => !op.deleted && !op.fresh));
      // Still no room for a new record: no other new one is tried in this round.
      if (fresh.length && (fresh.length === batch.length || !(await send(fresh)))) this.meta.outbox.filter((op) => !op.deleted && op.fresh).forEach((op) => waits.add(op));
    }
    return { pushed, full: waits.size > 0 };
  }

  /** Downloads what is new, page by page. `first`: the first download on this phone. */
  private async pullAll(first = false): Promise<void> {
    const mine = new Set(this.meta.mine);
    for (;;) {
      const rows = await this.server.pull(this.meta.cursor, this.pageSize);
      if (!rows.length) break;
      const theirs = rows.filter((r) => !mine.has(stamp(r)));
      if (theirs.length) {
        // What was changed on this phone while the answer was on its way goes up next, and is never overwritten by it.
        this.capture(first);
        // Made here and deleted by another phone: it did arrive, whatever this phone heard of it. Not so for what is named
        // after a day, which every phone can have made for itself.
        const dead = new Set(theirs.filter((r) => r.deleted && !sharedId(r.kind, r.id)).map((r) => recKey(r.kind, r.id)));
        this.meta.outbox = this.meta.outbox.filter((o) => !(o.fresh && !o.again && dead.has(recKey(o.kind, o.id))));
        const pending = new Set(this.meta.outbox.map((o) => recKey(o.kind, o.id)));
        // A first download that broke off goes on: what it had brought already is not the phone's own (there is a copy of
        // it), so what another phone has taken away since goes here too. Both lists are made before either is applied.
        // A typed workout is put together only while both sides have it: deleted on one, it stays deleted.
        const lifts = this.getState().lifts,
          parted = (r: PulledRow) => holdsParts(r.kind, r.id) && (r.kind !== 'session' || (!r.deleted && !!lifts[r.id]));
        const known = (r: PulledRow) => first && parted(r) && !!this.meta.copies?.[recKey(r.kind, r.id)];
        const plain = theirs.filter((r) => !pending.has(recKey(r.kind, r.id)) && !known(r)),
          together = theirs.filter((r) => parted(r) && (pending.has(recKey(r.kind, r.id)) || known(r)));
        this.applyRows(plain, first);
        this.putTogether(together, first);
        if (first) this.onPart?.();
      }
      this.meta.cursor = Math.max(this.meta.cursor, ...rows.map((r) => r.rev));
      if (rows.length < this.pageSize) break;
    }
    // Everything uploaded so far has come back, or is behind the cursor.
    delete this.meta.mine;
  }

  /** Records changed on this phone and, since both last had them, on another: both changes stay, and what the account lacks goes up (mergeRecord()). */
  private putTogether(rows: PulledRow[], first: boolean): void {
    if (!rows.length) return;
    const s = this.getState();
    for (const r of rows) {
      const key = recKey(r.kind, r.id);
      const here = toRecords(s).get(key)?.data ?? {};
      const theirs = r.deleted ? undefined : this.asApplied(r);
      const both = mergeRecord(r.kind, this.meta.copies?.[key], here, theirs ?? {}, this.meta.sent?.[key]);
      applyRecord(s, r.kind, r.id, Object.keys(both).length ? both : null);
      // The account has `theirs` now: what differs from that is a change to send.
      this.meta.outbox = this.meta.outbox.filter((o) => recKey(o.kind, o.id) !== key);
      delete this.meta.sent?.[key];
      if (theirs) {
        this.meta.base[key] = hashData(theirs);
        (this.meta.copies ??= {})[key] = copyOf(theirs); // apart from what the save now holds
      } else {
        delete this.meta.base[key];
        delete this.meta.copies?.[key];
      }
    }
    this.came += rows.length;
    this.capture(first);
  }

  /** Apply server rows to the save and remember them as synced. */
  private applyRows(rows: PulledRow[], first: boolean): void {
    const news = first ? this.aboutHere(rows) : rows;
    if (!news.length) return;
    this.came += news.length;
    const s = this.getState();
    for (const r of news) applyRecord(s, r.kind, r.id, r.deleted ? null : first ? mergeFirst(s, r.kind, r.id, r.data!) : r.data);
    const recs = toRecords(s);
    for (const r of news) {
      const key = recKey(r.kind, r.id);
      const rec = recs.get(key);
      // Combined with this phone's own on the first download: the account's version is the one it has, so the rest goes up.
      const has = rec && (first && (r.kind === 'weight' || holdsParts(r.kind, r.id)) ? this.asApplied(r) : rec.data);
      if (has) this.meta.base[key] = hashData(has);
      else delete this.meta.base[key];
      if (!holdsParts(r.kind, r.id)) continue;
      delete this.meta.sent?.[key];
      if (has) (this.meta.copies ??= {})[key] = copyOf(has);
      else delete this.meta.copies?.[key];
    }
  }

  /**
   * On the first download, without the deletions that say nothing about this phone: of a day it had logged for itself before
   * it ever signed in. A day that only came from the account, in an earlier part of the same download, does go.
   */
  private aboutHere(rows: PulledRow[]): PulledRow[] {
    const shared = (r: PulledRow) => r.deleted && sharedId(r.kind, r.id);
    if (!rows.some(shared)) return rows;
    const recs = toRecords(this.getState()),
      base = this.meta.base;
    return rows.filter((r) => {
      if (!shared(r)) return true;
      const key = recKey(r.kind, r.id),
        rec = recs.get(key);
      if (rec && base[key] === hashData(rec.data)) return true;
      delete base[key]; // the account has it no more, so what is here goes up as something new
      return false;
    });
  }

  /** The account's own version of a record, the way it would stand on a phone with nothing else. */
  private asApplied(r: PulledRow): RecData {
    const blank = { ...this.getState(), days: {}, weights: {}, tape: undefined, lifts: {}, myFoods: [], favs: undefined, prep: {}, prog: undefined } as State;
    applyRecord(blank, r.kind, r.id, r.data);
    return toRecords(blank).get(recKey(r.kind, r.id))?.data ?? r.data!;
  }
}
