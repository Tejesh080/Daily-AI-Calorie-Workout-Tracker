import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { standIn } from './page';

// Every button says what it does with data-act, and a name that nothing listens to is a button that does nothing, without
// a word: "See meal plans" on Groceries was one for a day (25 December 2026). The scripts that drive the app on phones and
// for the store press buttons by the same names.
standIn();
const app = await import('../src/app');
const views = readdirSync('src/views').filter((f) => f.endsWith('.ts'));
for (const f of views) await import(`../src/views/${f}`);

const names = (s: string, ...of: RegExp[]) => of.flatMap((re) => [...s.matchAll(re)].map((m) => m[1]));
/** The page for deleting an account is a page of its own, with handlers of its own. */
const src = [...views.map((f) => `src/views/${f}`), 'src/app.ts', 'src/feedback.ts', 'src/illustrations.ts', 'index.html'].map((f) => readFileSync(f, 'utf8')).join('\n');

it('every button in the app has something that listens to it', () => {
  const used = new Set(names(src, /data-act="(\w+)"/g, /\bact: '(\w+)'/g, /\bseg\('(\w+)'/g, /\bquiet\('(\w+)'/g));
  expect(used.size).toBeGreaterThan(150);
  expect([...used].filter((a) => !(a in app.ACT)).sort()).toEqual([]);
});

it('and so has every button that a script presses', () => {
  for (const f of readdirSync('scripts').filter((x) => x.endsWith('.mjs'))) {
    const pressed = names(readFileSync(`scripts/${f}`, 'utf8'), /data-act=\\?["']?(\w+)/g);
    expect([...new Set(pressed)].filter((a) => !(a in app.ACT)), f).toEqual([]);
  }
});

it('and only one: a second screen with the same name takes the tap of the first, and its button does nothing', () => {
  // "Show older" on the page of an exercise, 28 December 2026: Meals had an exmore too.
  const names = [...src.matchAll(/^(?:act|forms)\(\{(?:\n([\s\S]*?)^\}\);| (.*) \}\);$)/gm)].flatMap(([, many, one]) => [...(many ?? `  ${one}`).matchAll(/^ {2}(\w+)(?=[(:,])/gm)].map((m) => m[1]));
  expect(names.length).toBeGreaterThan(200);
  expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
});
