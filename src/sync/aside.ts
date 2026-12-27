// The log of an account that is signed out, put aside while another one uses this phone. What the app needs of it at once;
// the rest is in src/sync/store.ts and account.ts, which are loaded only for who signs in.

/** `aside/` and the account's id, in the app's store. */
export const ASIDE_KEY = 'aside/';
/** Whether one waits here, where it can be asked without waiting. */
const MARK = 'cutto90.aside';
export const asideWaits = () => {
  try {
    return !!localStorage.getItem(MARK);
  } catch {
    return false;
  }
};
export function markAside() {
  try {
    localStorage.setItem(MARK, '1');
  } catch {
    /* only "Delete all my data" says a word less */
  }
}
export function noAside() {
  try {
    localStorage.removeItem(MARK);
  } catch {
    /* there was no mark */
  }
}
