import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOOGLE_WEB_CLIENT_ID, TELL_WORKOUT } from '../src/config';
import { cleanReport } from '../src/crash-clean';
// @ts-expect-error a plain script, without types
import { policy } from '../scripts/privacy.mjs';

// The privacy policy has two copies that must say the same: docs/PRIVACY.md in the repo and public/privacy.html,
// the page Google Play links to.
const md = readFileSync('docs/PRIVACY.md', 'utf8');
const html = readFileSync('public/privacy.html', 'utf8');
/** The words of the page, without its tags. */
const words = html.replace(/<\/(p|li|h2)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const updated = (text: string) => /Last updated: (\d{1,2} [A-Z][a-z]+ \d{4})/.exec(text)?.[1];

describe('privacy policy', () => {
  it('has the same date in both copies', () => {
    expect(updated(md)).toBeTruthy();
    expect(updated(html)).toBe(updated(md));
  });
  it('names the website page the Android app plays technique videos through', () => {
    const relay = /RELAY_ORIGIN[^\n]*?'https:\/\/([^']+)'/.exec(readFileSync('src/video.ts', 'utf8'))?.[1];
    expect(relay).toBeTruthy();
    expect(md).toContain(relay!);
    expect(html).toContain(relay!);
  });
  // Found on 23 December 2026, when the server began to ask Open Food Facts for a described product: whatever address
  // our server calls has to be named here, with what it is sent.
  it('names every service the AI logging server asks, and says the same in both copies', () => {
    const server = ['index.ts', 'product.ts'].map((f) => readFileSync(`supabase/functions/ai-food/${f}`, 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')).join('\n'),
      hosts = [...new Set([...server.matchAll(/https:\/\/([a-z.]+\.[a-z]+)/g)].map((m) => m[1].replace(/^(?:world|search)\./, '')))];
    expect(hosts).toEqual(['openfoodfacts.org']);
    const part = (text: string) => text.slice(text.indexOf('AI food logging is optional'), text.indexOf('Nothing is saved to your log')).split('\n').map((x) => x.trim()).filter(Boolean);
    expect(part(words)).toEqual(part(md));
    expect(part(md).join(' ')).toContain('Open Food Facts');
    expect(part(md).join(' ')).toContain('the country');
    // A workout told in one's own words goes the same way (src/views/tell.ts), so it is named, with what is never sent.
    if (TELL_WORKOUT) expect(part(md).join(' ')).toMatch(/what you did in a workout, those words go the same way.*Your body weight, your earlier workouts and what comes from Health Connect are never sent/);
  });
});

// Both copies are made from docs/privacy-policy.md by `npm run privacy`: as the app is while Google sign-in is off, and
// with accounts once it is on (GOOGLE_WEB_CLIENT_ID). Whoever switches sign-in on and forgets the policy fails here.
describe('the policy and Google sign-in', () => {
  const source = readFileSync('docs/privacy-policy.md', 'utf8');
  const off = policy(source, false) as { md: string; html: string }, on = policy(source, true, TELL_WORKOUT) as { md: string; html: string };
  it('publishes the version that is true today (run npm run privacy after a change)', () => {
    const now = GOOGLE_WEB_CLIENT_ID ? on : off;
    expect(md).toBe(now.md);
    expect(html).toBe(now.html);
  });
  it('without accounts says that there are none, and nothing about signing in', () => {
    expect(off.md).toContain('There are no accounts');
    expect(off.md).not.toMatch(/sign in|signed in|your account|Mumbai/i);
  });
  it('with accounts says what is kept, where, why, for how long, and how to take it back', () => {
    for (const s of ['your name, your email address, a link to your profile picture', 'food log', 'steps', 'Mumbai', 'Supabase', 'to keep your copy, to bring it to the phones you sign in on', 'one-time code in a cookie', 'the only cookie the website sets', 'AI food logging is on for everyone who is signed in', 'within 7 days', 'Signing out', 'https://calsandreps.vercel.app/delete-account.html', 'Data Protection Board of India', 'IP address'])
      expect(on.md, s).toContain(s);
    expect(on.md).not.toMatch(/There are no accounts|only on your device|not sent to us/);
    expect(on.html).toContain('<a href="https://calsandreps.vercel.app/delete-account.html">');
  });
  it('speaks of workouts told in one’s own words only once that is switched on', () => {
    expect((policy(source, true, true) as { md: string }).md).toContain('what you did in a workout, those words go the same way');
    expect((policy(source, true, false) as { md: string }).md).not.toContain('those words go the same way');
  });
  it('leaves no marks of its making behind, and no em dash', () => {
    for (const v of [off.md, off.html, on.md, on.html]) expect(v).not.toMatch(/^\{|\*\*.*<|—/m);
    for (const v of [off.html, on.html]) expect(v).not.toMatch(/\*\*|\]\(/);
  });
  it('says that the phone’s own backup may hold a copy, as Android’s does here', () => {
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toContain('android:allowBackup="true"');
    for (const v of [off.md, on.md]) expect(v).toContain('Your phone\'s own backup');
  });
});

// An error report may hold what the policy says and nothing else. A new field in src/crash-clean.ts needs its words in the
// policy, in the data safety answers (docs/STORE_LISTING.md) and here.
describe('error reports in the policy', () => {
  const part = md.slice(md.indexOf('## Error reports'), md.indexOf('## AI food logging'));
  /** What says that a report has this field; null for one that says nothing about the person or the phone. */
  const SAYS: Record<string, string | null> = {
    event_id: null, platform: null, level: null, sdk: null, debug_meta: null,
    timestamp: 'and the time',
    release: 'The exact version of the app',
    dist: 'The exact version of the app',
    environment: 'The exact version of the app',
    transaction: 'ending with the one you were on',
    breadcrumbs: 'The names of the last ten screens at most',
    'tags.screen': 'ending with the one you were on',
    'tags.app': 'whether it is the Android app or the website',
    'tags.online': 'Whether you were online',
    'tags.what': 'what kind of error it was',
    fingerprint: 'what kind of error it was',
    'tags.client.as.number': 'It is set to keep neither the address',
    user: 'nor the place it points to',
    'contexts.browser': 'The main version number of your browser or Android WebView',
    'contexts.os': 'and of Android or iOS',
    exception: 'what kind of error it was, and its message, cleaned',
  }; // prettier-ignore
  it('names everything a report can hold', () => {
    const frame = { filename: 'https://localhost/assets/index-Z0OAfdQA.js', lineno: 1, colno: 2 };
    const e = { event_id: 'a'.repeat(32), timestamp: 1798184064, tags: { what: 'save-lost' }, exception: { values: [{ type: 'Error', value: 'x', stacktrace: { frames: [frame] } }] }, debug_meta: { images: [{ type: 'sourcemap', code_file: frame.filename, debug_id: '0f3a5c1e-7b2d-4c8e-9a1f-5d6e7f8a9b0c' }] } };
    const r = cleanReport(e, { release: 'r', env: 'production', dist: '1', app: 'android', screens: ['today'], base: 'https://localhost/', agent: '(Linux; Android 15) Chrome/143.0', online: true })!;
    const has = Object.entries(r).flatMap(([k, v]) => (k === 'tags' || k === 'contexts' ? Object.keys(v as object).map((x) => `${k}.${x}`) : [k]));
    expect(has.sort()).toEqual(Object.keys(SAYS).sort());
    for (const [k, says] of Object.entries(SAYS)) if (says) expect(part, k).toContain(says);
  });
  it('says when they are sent, where to, for how long, and how to stop', () => {
    for (const s of ['off unless you turn them on', 'While they are off, nothing is sent to Sentry', 'United States', '90 days at most', 'within 14 days after that', 'turn off Send error reports in Settings', 'at most five reports wait on your phone', '14 days']) expect(part, s).toContain(s);
  });
});
