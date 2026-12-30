import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Design prototypes (src/proto): each is on only with ?look=<name>, and without it the app is what it was.
const looks = readdirSync('src/proto')
  .filter((f) => f.endsWith('.css'))
  .map((f) => f.replace('.css', ''));
const css = (n: string) => readFileSync(`src/proto/${n}.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const code = (n: string) => readFileSync(`src/proto/${n}.ts`, 'utf8');
const main = readFileSync('src/main.ts', 'utf8');

it('fetches a look only for who asks for it', () => {
  expect(looks.length).toBeGreaterThan(0);
  expect(main).toContain("import.meta.glob<{ start(): void }>(['./proto/*.ts', '!./proto/kit.ts'])");
  expect(main).toContain('LOOKS[`./proto/${lookAsked()}.ts`]');
  expect(main).not.toMatch(/^import .*proto|eager/m);
});

it.each(looks)('%s changes nothing without its class', (n) => {
  for (const [, sel] of css(n).matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const one of sel!.split(/,(?![^(]*\))/)) if (!/^\s*@/.test(one)) expect(one.trim()).toMatch(new RegExp(`^\\.look-${n}\\b`));
});

it.each(looks)('%s blurs nothing live, repeats nothing and takes 300 ms at most', (n) => {
  const all = css(n) + code(n) + code('kit');
  for (const [, v] of all.matchAll(/backdrop-filter:\s*([^;}]+)/g)) expect(v).toBe('none');
  expect(all).not.toMatch(/infinite|iterations|filter:\s*blur/i);
  for (const [, v] of all.matchAll(/(?:duration:\s*|\bMS\s*=\s*)(\d+)/g)) expect(Number(v)).toBeLessThanOrEqual(300);
  for (const [, v] of css(n).matchAll(/(\d+)ms/g)) expect(Number(v)).toBeLessThanOrEqual(300);
});

it.each(looks)('%s saves nothing and sends nothing', (n) => expect(code(n) + code('kit')).not.toMatch(/\bsave\(|fetch\(|localStorage|sessionStorage|indexedDB|XMLHttp|sendBeacon/));
