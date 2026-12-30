import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Design prototypes (src/proto): each is on only with ?look=<name>, and without it the app is what it was.
const looks = readdirSync('src/proto')
  .filter((f) => f.endsWith('.css'))
  .map((f) => f.replace('.css', ''));
const css = (n: string) => readFileSync(`src/proto/${n}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const main = readFileSync('src/main.ts', 'utf8');

it.each(looks)('%s is fetched only by who asks for it', (n) => {
  expect(main).toContain(`lookAsked() === '${n}'`);
  expect(main).toContain(`await import('./proto/${n}')`);
  expect(main).not.toMatch(/^import .*proto/m);
});

it.each(looks)('%s changes nothing without its class', (n) => {
  // A class of its own (the parts it adds start with "r") or the class on <html>.
  for (const [, sel] of css(n).matchAll(/([^{}]+)\{[^{}]*\}/g))
    for (const one of sel!.split(',')) if (!/^\s*@/.test(one)) expect(one.trim()).toMatch(/^\.look-|\.r(ground2?|tint|pill|jar|lit|from|key)\b/);
});

it.each(looks)('%s blurs nothing live, repeats nothing and takes 300 ms at most', (n) => {
  const all = css(n) + readFileSync(`src/proto/${n}.ts`, 'utf8');
  for (const [, v] of all.matchAll(/backdrop-filter:\s*([^;}]+)/g)) expect(v).toBe('none');
  expect(all).not.toMatch(/infinite|iterations|filter:\s*blur/i);
  for (const [, v] of all.matchAll(/(?:duration:\s*|\bMS\s*=\s*)(\d+)/g)) expect(Number(v)).toBeLessThanOrEqual(300);
  for (const [, v] of css(n).matchAll(/(\d+)ms/g)) expect(Number(v)).toBeLessThanOrEqual(300);
});
