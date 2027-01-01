// The example log of a preview (scripts/example.mjs): there to look at a branch on a phone, and nowhere else.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrate } from '../src/state';
// @ts-expect-error a plain script
import { examplePage, moved } from '../scripts/example.mjs';
// @ts-expect-error a plain script
import { sampleAccount } from '../scripts/sample.mjs';

/** The files a build adds with these variables. */
async function added(vars: Record<string, string>) {
  vi.resetModules();
  for (const v of ['APP_ENV', 'VERCEL_ENV', 'VITE_AI_DEMO']) vi.stubEnv(v, vars[v] ?? '');
  const { plugins } = (await import('../vite.config')).default as any,
    files: string[] = [];
  plugins.find((p: any) => p.name === 'example-log').generateBundle.call({ emitFile: (f: { fileName: string }) => files.push(f.fileName) });
  return { files, ai: process.env.VITE_AI_DEMO };
}
afterEach(() => vi.unstubAllEnvs());

describe('the example log', () => {
  it('is only in a preview of the website', async () => {
    expect(await added({ VERCEL_ENV: 'preview' })).toEqual({ files: ['example.html', 'example.js', 'new.html', 'new.js'], ai: '1' });
    const others: Record<string, string>[] = [{ VERCEL_ENV: 'production' }, { APP_ENV: 'production' }, { APP_ENV: 'test-app' }, { APP_ENV: 'preview' }, {}];
    for (const vars of others) expect(await added(vars)).toEqual({ files: [], ai: '' });
  });

  it('ends today, whenever it is opened, with nothing that is still to come', () => {
    const { state, today } = sampleAccount('india'),
      now = new Date(2027, 2, 9, 13, 21); // a preview may be months old
    const s = moved(JSON.stringify(state), today, now);
    expect(Object.keys(s.days).sort().at(-1)).toBe('2027-03-09');
    expect(Object.keys(s.days)).toHaveLength(Object.keys(state.days).length);
    // breakfast at 8:10 and 8:15 on the clock here, the first two foods of lunch at 1:20 pm, and not what comes at 1:25 and 5 pm
    expect(s.days['2027-03-09'].e.map((e: { t: number }) => new Date(e.t).toTimeString().slice(0, 5))).toEqual(['08:10', '08:15', '13:20', '13:20', '13:20']);
    expect(Object.keys(s.lifts).every((id) => id === `w${s.lifts[id].date}` && s.lifts[id].date < '2027-03-09')).toBe(true);
    expect(migrate(s).profile).toEqual(state.profile);
  });

  it('is written so that the page needs nothing else', () => {
    const f = examplePage();
    expect(f['example.html']).toContain('<script src="./example.js"></script>'); // the page's rules allow no code inside of it
    expect(f['example.js']).toMatch(/^function moved\(/);
    expect(f['example.js']).toMatch(/\nfunction start\(/);
    expect(f['example.js']).not.toMatch(/\b(?:import|export|sampleAccount)\b/);
  });

  it('has beside it a page that starts as a new person, whose button leads to the questions: Google does not know the address of a preview', async () => {
    const f = examplePage();
    expect(f['new.html']).toContain('<script src="./new.js"></script>');
    expect(f['new.js']).toMatch(/^function afresh\([\s\S]*\nafresh\('\.\/'\);\n$/);
    expect(f['new.js']).not.toMatch(/\b(?:import|export|sampleAccount)\b/);
    // The way past Google is in no other build: its flag is set for a preview alone (the first test here), and off everywhere else.
    expect((await import('../src/ai')).AI_DEMO).toBe(false);
    expect(readFileSync('src/views/settings.ts', 'utf8')).toContain("if (AI_DEMO) return had ? refuse('Nobody can sign in on a preview') : wizardStep(");
  });
});
