import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GOOGLE_WEB_CLIENT_ID } from '../src/config';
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
      hosts = [...new Set([...server.matchAll(/https:\/\/([a-z.]+\.[a-z]+)/g)].map((m) => m[1].replace(/^world\./, '')))];
    expect(hosts).toEqual(['openfoodfacts.org']);
    const part = (text: string) => text.slice(text.indexOf('AI food logging is optional'), text.indexOf('Nothing is saved to your log')).split('\n').map((x) => x.trim()).filter(Boolean);
    expect(part(words)).toEqual(part(md));
    expect(part(md).join(' ')).toContain('Open Food Facts');
    expect(part(md).join(' ')).toContain('the country');
  });
});

// Both copies are made from docs/privacy-policy.md by `npm run privacy`: as the app is while Google sign-in is off, and
// with accounts once it is on (GOOGLE_WEB_CLIENT_ID). Whoever switches sign-in on and forgets the policy fails here.
describe('the policy and Google sign-in', () => {
  const source = readFileSync('docs/privacy-policy.md', 'utf8');
  const off = policy(source, false) as { md: string; html: string }, on = policy(source, true) as { md: string; html: string };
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
    for (const s of ['your name, your email address, a link to your profile picture', 'food log', 'steps', 'Mumbai', 'Supabase', 'only to keep your copy', 'within 7 days', 'Signing out', 'https://cut-to-90.vercel.app/delete-account.html', 'Data Protection Board of India', 'IP address'])
      expect(on.md, s).toContain(s);
    expect(on.md).not.toMatch(/There are no accounts|only on your device|not sent to us/);
    expect(on.html).toContain('<a href="https://cut-to-90.vercel.app/delete-account.html">');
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
