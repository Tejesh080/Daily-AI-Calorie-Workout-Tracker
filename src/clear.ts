import { S, flushSave, replaceState } from './app';
import { prune } from './logic';
import { dropFiles } from './native';
import { clearPhotos } from './photos';
import { defaultState, kvClear, kvGet, kvPut } from './state';
import { META_KEY, signedInHere, syncRunning } from './sync/hook';
import { forgetTester } from './tester';
import { today, uid } from './util';

/**
 * "Delete all my data" and "Sign out and remove it from this phone": everything the app keeps on this phone goes, as
 * docs/PRIVACY.md says. The log and the settings; whatever else is in the app's store (the copy from before the first
 * sign-in, the tester code); the backups and food logs written for the share sheet; the photos of meals. The widget and the reminders
 * follow the empty log. Signed in, sync keeps its notes, which is how the account learns what to delete, also when it has
 * not started yet; signed out they go too, or signing in again would delete the account's copy.
 */
export async function clearPhone() {
  replaceState({ ...defaultState(), wiped: uid() });
  forgetTester();
  await flushSave();
  await Promise.allSettled([kvClear(syncRunning() || signedInHere() ? [META_KEY] : []), dropFiles(), clearPhotos()]);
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
