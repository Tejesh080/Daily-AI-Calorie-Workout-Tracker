import { httpTransport, resetAiTransport, setAiTransport } from './ai';
import { AI_FN } from './config';
import { kvGet, kvPut } from './state';
import { signedInHere } from './sync/hook';

/**
 * AI logging is on for whoever is signed in, with a few uses a day free, and for nobody else: Google is the one way in
 * (owner, 28 December 2026). Called at the start and whenever somebody signs in or out. The code for the account loads after
 * the first screen, but the way into AI logging is there from the start.
 */
export function followAi() {
  if (!signedInHere()) return resetAiTransport();
  const ask = httpTransport(AI_FN, async () => (await import('./sync/account')).accessToken());
  // An empty request wakes the server: it is refused before it counts for anything.
  setAiTransport(ask, () => ask({}).catch(() => {}));
}

/** The code testers typed until 28 December 2026 is of no use any more: it goes from the phone. */
export const dropOldCode = () => void kvGet('tester').then((c) => (c ? kvPut('tester', '') : undefined)).catch(() => {});
