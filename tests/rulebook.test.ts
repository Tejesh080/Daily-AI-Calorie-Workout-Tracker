import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

// AGENTS.md is read with every step of every job. It had grown to 140,000 characters by 27 December 2026, so the owner had it shortened: the rules stand by
// topic in docs/rules/, and AGENTS.md says which file to read for what.
const book = readFileSync('AGENTS.md', 'utf8');
const files = readdirSync('docs/rules');

it('stays short, so that it costs little with every step', () => {
  expect(book.length).toBeLessThan(16_000);
});
it('names every file of the rules, and none that is not there', () => {
  const named = [...book.matchAll(/\| `docs\/rules\/([a-z]+\.md)` \|/g)].map((m) => m[1]);
  expect(named.sort()).toEqual(files.sort());
});
