import { kvDel, kvGet, kvPut, migrate, type State } from '../state';
import { emptyMeta, type SyncMeta } from './engine';

// Sync progress and the pre-sync backup live in the same IndexedDB store as the app's data,
// under their own keys, so no database upgrade is needed and old saves load as before.
// After applying a sync, save the app data first and this progress second: if the app is closed
// in between, the next sync simply repeats the same steps.

const META_KEY = 'sync';
const BACKUP_KEY = 'backup-before-sync';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function isMeta(v: unknown): v is SyncMeta {
  if (!isObj(v)) return false;
  const { cursor, outbox, base, started, user } = v;
  return (
    (user === undefined || typeof user === 'string') &&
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

/** Removes that copy: when the person removes their data from this phone, nothing of it may stay. */
export const dropBackup = () => kvDel(BACKUP_KEY).catch(() => {});

export async function loadBackup(): Promise<{ at: number; state: State } | null> {
  try {
    const v = await kvGet(BACKUP_KEY);
    if (!isObj(v) || typeof v.at !== 'number' || !isObj(v.state)) return null;
    return { at: v.at, state: migrate(v.state) };
  } catch {
    return null;
  }
}
