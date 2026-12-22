import { flushSave, replaceState } from './app';
import { dropFiles } from './native';
import { defaultState, kvClear } from './state';
import { META_KEY, syncRunning } from './sync/hook';
import { forgetTester } from './tester';

/**
 * "Delete all my data" and "Sign out and remove it from this phone": everything the app keeps on this phone goes, as
 * docs/PRIVACY.md says. The log and the settings; whatever else is in the app's store (the copy from before the first
 * sign-in, the tester code); the backups and food logs written for the share sheet. The widget and the reminders
 * follow the empty log. While sync runs it keeps its notes, which is how the account learns what to delete; signed
 * out they go too, or signing in again would delete the account's copy.
 */
export async function clearPhone() {
  replaceState(defaultState());
  forgetTester();
  await flushSave();
  await Promise.allSettled([kvClear(syncRunning() ? [META_KEY] : []), dropFiles()]);
}
