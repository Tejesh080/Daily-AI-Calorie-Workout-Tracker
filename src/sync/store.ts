import { kvGet, kvPut, migrate, type State } from '../state';
import { emptyMeta, type SyncMeta } from './engine';
import { ASIDE_KEY, markAside } from './aside';
import { META_KEY } from './hook';

// Sync progress and the pre-sync backup live in the same IndexedDB store as the app's data,
// under their own keys, so no database upgrade is needed and old saves load as before.
// After applying a sync, save the app data first and this progress second: if the app is closed
// in between, the next sync simply repeats the same steps.

const BACKUP_KEY = 'backup-before-sync';
/**
 * The log of an account that is signed out, put aside while another one uses this phone. Only one with something its account
 * may not have; everything else is in that account (putAside() in src/sync/account.ts). `user`: the account's id, or the name
 * asideOf() gives a person whose account may be deleted.
 */
export interface Aside { state: State; meta: SyncMeta }
export async function saveAside(user: string, s: State, meta: SyncMeta): Promise<void> {
  await kvPut(ASIDE_KEY + user, JSON.parse(JSON.stringify({ state: s, meta })));
  markAside();
}
export async function loadAside(user: string): Promise<Aside | null> {
  const v = await kvGet(ASIDE_KEY + user);
  return isObj(v) && isObj(v.state) && isMeta(v.meta) ? { state: migrate(v.state), meta: v.meta } : null;
}
export const dropAside = (user: string): Promise<void> => kvPut(ASIDE_KEY + user, null);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function isMeta(v: unknown): v is SyncMeta {
  if (!isObj(v)) return false;
  const { cursor, outbox, base, started, user, who, left, mine, copies, sent } = v;
  return (
    (user === undefined || typeof user === 'string') &&
    (who === undefined || typeof who === 'string') &&
    (left === undefined || left === true) &&
    (mine === undefined || (Array.isArray(mine) && mine.every((x) => typeof x === 'string'))) &&
    (copies === undefined || (isObj(copies) && Object.values(copies).every(isObj))) &&
    (sent === undefined || isObj(sent)) &&
    typeof cursor === 'number' &&
    Number.isFinite(cursor) &&
    cursor >= 0 &&
    typeof started === 'boolean' &&
    Array.isArray(outbox) &&
    outbox.every((o) => isObj(o) && typeof o.kind === 'string' && typeof o.id === 'string') &&
    isObj(base) &&
    Object.values(base).every((h) => typeof h === 'string')
  );
}

/** The saved sync progress, or a fresh start when there is none or it is damaged. */
export async function loadMeta(): Promise<SyncMeta> {
  try {
    const v = await kvGet(META_KEY);
    return isMeta(v) ? v : emptyMeta();
  } catch {
    return emptyMeta();
  }
}

export async function saveMeta(m: SyncMeta): Promise<void> {
  await kvPut(META_KEY, JSON.parse(JSON.stringify(m)));
}

/** A full copy of the data, taken before the first sign-in changes anything. */
export async function saveBackup(s: State, at: number): Promise<void> {
  await kvPut(BACKUP_KEY, { at, state: JSON.parse(JSON.stringify(s)) });
}

export async function loadBackup(): Promise<{ at: number; state: State } | null> {
  try {
    const v = await kvGet(BACKUP_KEY);
    if (!isObj(v) || typeof v.at !== 'number' || !isObj(v.state)) return null;
    return { at: v.at, state: migrate(v.state) };
  } catch {
    return null;
  }
}
