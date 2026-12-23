import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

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
