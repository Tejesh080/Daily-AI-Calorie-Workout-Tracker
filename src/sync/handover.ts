import { iosTab, onIos } from '../native';

// An iPhone keeps what Safari has apart from the app on its Home Screen. One thing goes across, once, as the app is added:
// the website's cookies (since iOS 17.2). So while someone is signed in, in Safari, a one-time code lies in one, and the app
// on the Home Screen trades it for a sign-in of its own (supabase/functions/handover): they stay signed in, and everything
// in the account comes with them. The code is good for a day and for one use, and only our own website gets the cookie.

const NAME = 'handover';
const DAY_S = 86_400;

/** Whether a code is to be left in this browser: only where the app can still be added to a Home Screen. */
export const leavesCode = () => iosTab();
export function leaveCode(code: string) {
  if (/^[0-9a-f]{64}$/.test(code)) document.cookie = `${NAME}=${code}; Max-Age=${DAY_S}; Path=/; Secure; SameSite=Strict`;
}
export function dropCode() {
  if (typeof document !== 'undefined' && document.cookie?.includes(NAME)) document.cookie = `${NAME}=; Max-Age=0; Path=/; Secure; SameSite=Strict`;
}
const found = () => /(?:^|; )handover=([0-9a-f]{64})/.exec(document.cookie ?? '')?.[1] ?? '';
/** The code Safari left, in the app on the Home Screen. */
export const codeHere = () => (onIos() && !iosTab() ? found() : '');
/** Whether a code lies ready, in Safari. There is none without a signal, a day after the last visit, or where cookies are switched off. */
export const codeLeft = () => iosTab() && !!found();
