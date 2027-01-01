import { S, flushSave, replaceState } from './app';
import { prune } from './logic';
import { dropFiles } from './native';
import { clearPhotos, dropShots, keepPhotos } from './photos';
import { defaultState, kvClear, kvGet, kvPut } from './state';
import { META_KEY, signedInHere, syncRunning } from './sync/hook';
import { ASIDE_KEY, noAside } from './sync/aside';
import { resetAiTransport } from './ai';
import { today, uid } from './util';

/**
 * "Delete all my data" and signing out: everything the app keeps on this phone goes, as
 * docs/PRIVACY.md says. The log and the settings; whatever else is in the app's store (the copy from before the first
 * sign-in); the backups and food logs written for the share sheet; the photos of meals, which `photosWait` keeps for 30 days
 * where the person may sign in again. The widget and the reminders
 * follow the empty log. Signed in, sync keeps its notes, which is how the account learns what to delete, also when it has
 * not started yet; signed out they go too, or signing in again would delete the account's copy.
 */
export async function clearPhone(photosWait = false) {
  replaceState({ ...defaultState(), wiped: uid() });
  resetAiTransport();
  await flushSave();
  // Signing out is about one account; another one's log that waits here is not touched. "Delete all my data" is about the phone.
  const others = photosWait ? [ASIDE_KEY] : [];
  if (!photosWait) noAside();
  await Promise.allSettled([kvClear(syncRunning() || signedInHere() ? [META_KEY, ...others] : others), dropFiles(), dropShots(), photosWait ? keepPhotos() : clearPhotos()]);
}

/**
 * Old food logs leave the phone at start-up (prune()). Signed in, startSync() does it, once the account has them. Signed
 * out, what sync noted of them goes too, or signing in with the same account again would take them for deleted and
 * delete them there as well. If that cannot be noted, they stay until another start.
 */
export async function pruneSignedOut() {
  const days = { ...S.days },
    gone = prune(today());
  if (!gone.length) return;
  try {
    const notes = (await kvGet(META_KEY)) as { base?: Record<string, string> } | undefined;
    if (!notes?.base) return;
    const base = { ...notes.base };
    for (const record of gone) delete base[record];
    await kvPut(META_KEY, { ...notes, base });
  } catch {
    S.days = days;
  }
}
