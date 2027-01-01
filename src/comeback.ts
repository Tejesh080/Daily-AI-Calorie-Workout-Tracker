import { SLOTS, isDate, type Slot } from './state';

// Signing in on the website leaves for Google's page and starts the app afresh. Where the person was, and the meal or the workout
// (`tell`) they were about to log, wait here for this tab, so that they are there again (27 December 2026: it always opened Settings).

const KEY = 'calsandreps-then';
/** `text`: what they had typed to eat, which the AI reads as soon as they are signed in. */
export interface Then { hash: string; slot?: Slot; date?: string; text?: string; tell?: 1 }

export function noteThen(t: Then) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* then it is Settings, as before */
  }
}
/** What was noted, made safe. It stays until takeThen(). */
export function readThen(): Then | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Then> | null;
    if (!t || !/^#(?:today|meals|train|progress|settings)(?:\?[a-z]+)?$/.test(String(t.hash))) return null;
    return { hash: t.hash!, ...(isDate(t.date) && (t.tell === 1 ? { tell: 1 as const, date: t.date } : SLOTS.includes(t.slot as Slot) && { slot: t.slot, date: t.date, ...(typeof t.text === 'string' && t.text.trim() && { text: t.text.slice(0, 500) }) })) };
  } catch {
    return null;
  }
}
export function takeThen(): Then | null {
  const t = readThen();
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing is kept here */
  }
  return t;
}
