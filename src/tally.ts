// Counts how the app is used, without knowing who uses it (owner, 30 December 2026; docs/rules/accounts.md). Only the
// names in COUNTED, one number each, on our own server (supabase/migrations/20261230000000_usage.sql): nothing about the
// person, their food or their weight, and no sign-in, the request carries the app's public key alone. Only from the real
// app (not a preview, a test or a computer), and not once it is switched off in Settings.
import { SUPABASE_ANON, SUPABASE_URL } from './config';
import { canReport, stage } from './crash';
import { isNative } from './native';
import { daysBetween, today } from './util';

export const COUNTED = [
  'welcome_start', 'welcome_1', 'welcome_2', 'welcome_3', 'welcome_done', 'welcome_back', 'signin_failed',
  'first_food_search', 'first_food_saved', 'first_food_typed', 'first_food_ai', 'first_food_dish', 'first_workout',
  'search_none', 'ai_failed', 'sync_failed', 'back_7', 'back_30',
] as const; // prettier-ignore
export type Counted = (typeof COUNTED)[number];

/** What this phone remembers, so that each thing is counted once: names and days only. */
interface Tally { off?: true; first?: string; once: string[]; day?: string; today: string[]; wait: Counted[] } // prettier-ignore
const KEY = 'cutto90.tally';

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}
function read(): Tally {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? '') as Tally;
    if (Array.isArray(t.once) && Array.isArray(t.today) && Array.isArray(t.wait)) return t;
  } catch {
    // none yet, or a browser that allows no storage
  }
  return { once: [], today: [], wait: [] };
}
function keep(t: Tally) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    // counted again another time
  }
}

/** The real app, as for error reports: the website, the bundle for Google Play and the test app. Never throws: counting
 * is not allowed to get in the way of a screen or a sync. */
function real(): boolean {
  try {
    return canReport();
  } catch {
    return false;
  }
}

const post = (fn: string, body: object) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });

/** Something waits, and may go now. */
function ready(): boolean {
  const t = read();
  return !t.off && !!t.wait.length && real() && navigator.onLine !== false;
}
async function send() {
  do {
    const batch = read().wait.slice();
    try {
      const platform = stage() === 'test-app' ? 'test-app' : isNative() ? 'android' : 'web';
      if (!(await post('count_usage', { p_platform: platform, p_events: batch })).ok) return;
    } catch {
      return;
    }
    const now = read();
    now.wait = now.wait.slice(batch.length);
    keep(now);
  } while (ready()); // what was counted while this went
}
let sending: Promise<void> | null = null;
/** Sends what waits. Offline or refused, it stays for the next time. */
export function sendTally(): Promise<void> {
  // Nothing is started with nothing to send: a run that ends at once would hold back the next one.
  if (!sending && ready()) sending = send().finally(() => (sending = null));
  return sending ?? Promise.resolve();
}

/** Keeps the mark, and lines the name up to be sent. */
function add(t: Tally, e: Counted) {
  if (!t.off && real()) t.wait = [...t.wait, e].slice(-40);
  keep(t);
  void sendTally();
}

/** Once on this phone: a step reached for the first time. */
export function countOnce(e: Counted) {
  const t = read();
  if (t.once.includes(e)) return;
  t.once.push(e);
  add(t, e);
}

/** Once a day on this phone: a trouble, so that the number says how many phones had it. */
export function countDaily(e: Counted) {
  const t = read(),
    now = today();
  if (t.day !== now) Object.assign(t, { day: now, today: [] });
  if (t.today.includes(e)) return;
  t.today.push(e);
  add(t, e);
}

/** The first food ever logged on this phone, by the way it was logged. */
export function countFirstFood(way: 'search' | 'saved' | 'typed' | 'ai' | 'dish') {
  const t = read();
  if (t.once.includes('first_food')) return;
  t.once.push('first_food');
  add(t, `first_food_${way}`);
}

/** Somebody back on a new phone, from their account or a backup: their first steps were long ago. */
export function countReturn() {
  const t = read();
  // Somebody who finished the welcome here is new, whatever their other phone sends down later.
  if (t.once.includes('welcome_back') || t.once.includes('welcome_done')) return;
  delete t.first;
  t.once.push('welcome_back', 'first_food', 'first_workout');
  add(t, 'welcome_back');
}

/** Still here 7 and 30 days after the first start. The phone works it out: no days of anybody are sent. */
export function noteDay() {
  const { first } = read();
  if (!first) return;
  const days = daysBetween(first, today());
  if (days >= 7) countOnce('back_7');
  if (days >= 30) countOnce('back_30');
}

/** At start. `usedBefore`: the app had a log before it counted, so nothing about it is new. */
export function startTally(usedBefore: boolean) {
  if (!stored()) {
    const t = read();
    if (usedBefore) t.once.push('welcome_start', 'welcome_1', 'welcome_2', 'welcome_3', 'welcome_done', 'welcome_back', 'first_food', 'first_workout');
    else t.first = today();
    keep(t);
  }
  noteDay();
  void sendTally();
}

export const counting = () => !read().off;
export function setCounting(on: boolean) {
  const t = read();
  if (on) delete t.off;
  else Object.assign(t, { off: true, wait: [] });
  keep(t);
}

/** "Delete all my data": what was counted is forgotten, the choice not to count is kept. */
export function forgetTally() {
  const off = read().off;
  try {
    localStorage.removeItem(KEY);
  } catch {
    return;
  }
  if (off) keep({ off, once: [], today: [], wait: [] });
}

/** The words of a food search that found nothing, sent because the person tapped for it. */
export async function askForFood(name: string): Promise<'sent' | 'offline' | 'failed'> {
  try {
    const r = await post('ask_food', { p_name: name });
    return r.ok && (await r.json()) === true ? 'sent' : 'failed';
  } catch {
    return navigator.onLine === false ? 'offline' : 'failed';
  }
}
