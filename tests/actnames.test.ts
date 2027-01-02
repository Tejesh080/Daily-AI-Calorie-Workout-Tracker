import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every button says what it does by a name, and all names stand in one list (ACT in src/app.ts): a second action with the same name takes the place of the
// first without a word. − in the weigh-in was called like the steps of the welcome, so one of the two did nothing (2 January 2027).
describe('the actions of the buttons', () => {
  it('have a name of their own each', () => {
    const files = ['src', 'src/views', 'src/sync'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`)),
      where = new Map<string, string[]>();
    for (const f of files)
      for (const block of readFileSync(f, 'utf8').matchAll(/^act\(\{\n([\s\S]*?)^\}\);/gm))
        for (const m of block[1].matchAll(/^ {2}(?:async )?(\w+)(?:\(|: |,$)/gm)) where.set(m[1], [...(where.get(m[1]) ?? []), f]);
    expect(where.size).toBeGreaterThan(150);
    expect([...where].filter(([, f]) => f.length > 1)).toEqual([]);
  });
});
