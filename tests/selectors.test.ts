import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// On 22 December 2026 a heading lost its class while the code that changes its words still looked for it: choosing
// "Home workouts" on the welcome said "Something went wrong". Types cannot see that, so this reads every place the code
// looks something up in the page and asks that the class or id it wants is put there by some screen.
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.ts$/.test(f.name) ? [`${dir}/${f.name}`] : []));
const src = files('src').map((f) => [f, readFileSync(f, 'utf8')] as const);
const page = readFileSync('index.html', 'utf8');

/** What the code looks up: [file, selector]. */
const lookups = src.flatMap(([f, s]) => [
  ...[...s.matchAll(/(?:querySelector(?:All)?|closest|matches|\$)(?:<[^>()]*>)?\(\s*(['"`])((?:(?!\1).)+)\1/g)].map((m) => [f, m[2]] as const),
  ...[...s.matchAll(/getElementById\(\s*(['"`])((?:(?!\1).)+)\1/g)].map((m) => [f, '#' + m[2]] as const),
]);
/** Everything that is put into the page: the sources without their lookups, so a selector is not its own proof. */
const markup = page + src.map(([, s]) => s.replace(/(?:querySelector(?:All)?|closest|matches|\$)(?:<[^>()]*>)?\(\s*(['"`])((?:(?!\1).)+)\1/g, '').replace(/getElementById\(\s*(['"`])((?:(?!\1).)+)\1/g, '')).join('\n');
/** A selector without what is in it for the code to fill in, its attribute values and its pseudo-classes. */
const plain = (sel: string) => sel.replace(/\$\{[^}]*\}/g, '').replace(/\[[^\]]*\]/g, '').replace(/:(?!not|is|where)[\w-]+(\([^)]*\))?/g, '');
const word = (w: string) => new RegExp(`(?<![\\w-])${w}(?![\\w-])`);

describe('what the code looks up in the page', () => {
  it('finds enough lookups to mean something', () => {
    expect(lookups.length).toBeGreaterThan(80);
    expect(lookups.map(([, s]) => s)).toContain('#toastbox');
  });
  it('is put there by some screen: every class and every id', () => {
    const missing = lookups.flatMap(([f, sel]) =>
      [...plain(sel).matchAll(/([.#])([A-Za-z][\w-]*)/g)].filter(([, , name]) => !word(name).test(markup)).map(([all]) => `${f}: ${all} in "${sel}"`),
    );
    expect(missing).toEqual([]);
  });
});
