import type { PulledRow, PushedRow, SyncServer } from '../src/sync/engine';
import type { Op } from '../src/sync/records';

/** What Postgres gives back for a jsonb value: the same content as a copy, with shorter keys first. */
const jsonb = <T>(x: T): T =>
  JSON.parse(JSON.stringify(x), (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, v[k]])) : v));

/** In-memory stand-in for sync_push / sync_pull with the same rules as the SQL migrations. */
export class FakeServer implements SyncServer {
  rows = new Map<string, PulledRow>();
  rev = 0;
  failNext = 0;
  failPull = false;
  pushCalls = 0;
  /** How many records the account has room for (sync_room() in the migrations): a batch that takes it past that is refused whole. */
  room = Infinity;
  async push(ops: Op[]): Promise<PushedRow[]> {
    this.pushCalls++;
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('network down');
    }
    if (ops.length > 500) throw new Error('at most 500 changes per batch');
    const added = ops.filter((op) => !this.rows.has(`${op.kind}/${op.id}`)).length;
    if (added && this.rows.size + added > this.room) throw new Error('account full');
    return ops.map((op) => {
      const key = `${op.kind}/${op.id}`;
      const old = this.rows.get(key);
      if (!old?.deleted || (op.fresh && !op.deleted)) this.rows.set(key, { kind: op.kind, id: op.id, data: op.deleted ? null : jsonb(op.data!), rev: ++this.rev, deleted: !!op.deleted });
      const row = this.rows.get(key)!;
      return { kind: row.kind, id: row.id, rev: row.rev, deleted: row.deleted };
    });
  }
  async pull(afterRev: number, limit: number): Promise<PulledRow[]> {
    if (this.failPull) throw new Error('network down');
    return [...this.rows.values()].filter((r) => r.rev > afterRev).sort((a, b) => a.rev - b.rev).slice(0, limit).map((r) => ({ ...r, data: r.data && jsonb(r.data) }));
  }
  live() {
    return [...this.rows.values()].filter((r) => !r.deleted);
  }
}
