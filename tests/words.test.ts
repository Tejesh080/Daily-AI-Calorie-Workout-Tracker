import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { shownName } from '../src/names';

// How the app writes, checked over every piece of text in the sources (the owner, 22 December 2026: "no ai slop or ai
// jargon of sentences"). The strings are read with the TypeScript parser, so comments and selectors are not copy.
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : /\.ts$/.test(f.name) ? [`${dir}/${f.name}`] : []));
/** Not words the app shows: the food databases' own names, what the saved data reports when it cannot be read, and the words of browsers' errors. */
const NOT_SHOWN = ['src/foods.ts', 'src/names.ts', 'src/state.ts', 'src/crash-clean.ts'];

interface Text {
  at: string;
  /** What is read, `${}` where something is filled in. */
  s: string;
}
/** The text of a template without its tags, and the names and hints that stand inside them. */
function readable(raw: string): string[] {
  const inTags = [...raw.matchAll(/(?:aria-label|placeholder|alt|title|aria-valuetext)="([^"]*)"/g)].map((m) => m[1]);
  // A template can begin inside a tag (`" aria-label="..."> Text`) or end in one.
  const open = raw.replace(/^[^<>]*>/, (m) => (/["=]/.test(m) ? '' : m)).replace(/<[^<>]*$/, '');
  return [...open.replace(/<[^<>]*>/g, '\n').split('\n'), ...inTags].map((t) => t.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()).filter((t) => /[A-Za-z]{2}/.test(t.replace(/\$\{\}/g, '')));
}
const copy: Text[] = files('src')
  .filter((f) => !NOT_SHOWN.includes(f))
  .flatMap((f) => {
    const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true),
      out: Text[] = [];
    const add = (n: ts.Node, raw: string) => out.push(...readable(raw).map((s) => ({ at: `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`, s })));
    const walk = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n)) return;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n, n.text);
      else if (ts.isTemplateExpression(n)) add(n, n.head.text + n.templateSpans.map((p) => '${}' + p.literal.text).join(''));
      ts.forEachChild(n, walk);
    };
    walk(sf);
    return out;
  });
const having = (re: RegExp, but?: RegExp) => copy.filter(({ s }) => re.test(s) && !but?.test(s)).map(({ at, s }) => `${at} ${s}`);

describe('how the app writes', () => {
  it('reads the text of every screen', () => {
    expect(copy.length).toBeGreaterThan(1500);
    for (const s of ['Close', 'Search 13,000+ foods', 'Nothing logged yet. Every food you log shows up here, day by day, and you can change any of it later.']) expect(copy.map((c) => c.s)).toContain(s);
  });
  it('joins facts with a comma or a sentence, never with a dot in the middle of the line', () => {
    expect(having(/·/)).toEqual([]);
  });
  it('has the marks of printed text: ’ and “ ”, not the ones of a keyboard', () => {
    expect(having(/[A-Za-z}]'[A-Za-z]|\w's?(?= )/)).toEqual([]);
    expect(having(/(^|[\s(])"[^"=]+"/, /[[\]#=]/)).toEqual([]);
    // “ ” around something typed: the marks stand either side of a ${}
    expect(copy.some((c) => c.s.includes('“${}”'))).toBe(true);
  });
  it('has them in the names of foods too', () => {
    expect(shownName({ name: "McDonald's, Hamburger", id: 21107 })).not.toContain("'");
    expect(shownName({ name: "Lady's fingers curry", id: 'i-1' })).toBe('Lady’s fingers curry');
    expect(shownName({ name: "Mum's dal", id: 'u-1' }), 'a name the person typed').toBe("Mum's dal");
  });
  it('has no exclamation marks, no praise and no words of an advertisement', () => {
    expect(having(/[a-z]!( |$)/i)).toEqual([]);
    expect(having(/\b(oops|awesome|great job|nice work|well done|amazing|seamless(ly)?|effortless(ly)?|unlock|empower|elevate|supercharge|journey|insights?|powerful|simply|snap a|ai-powered|dive in|let's|let’s)\b/i, /^\W*$|[#[\]=]/)).toEqual([]);
  });
  it('says what went wrong, never just that something did', () => {
    expect(having(/something went wrong|an error|unknown error|invalid \w/i)).toEqual([]);
  });
  it('says couldn’t and can’t as people do, in every message alike', () => {
    expect(having(/\b(could not|cannot|did not|you are (?!pregnant)|you have not)\b/i)).toEqual([]);
  });
  it('calls one action by one name: the editor of a food opens with Edit wherever it is opened from', () => {
    const src = (f: string) => readFileSync(`src/views/${f}.ts`, 'utf8');
    // Today's list and the Meals tab said Change, the food log and the sheet itself Edit.
    for (const f of ['today', 'foodlog']) {
      const row = [...src(f).matchAll(/<button[^>]*data-act="entry"[^>]*>(?:<b>)?(?:<span class="sr">)?([A-Z][a-z]+)/g)].map((m) => m[1]);
      expect(row, f).toEqual(['Edit']);
    }
    expect(src('menudish')).toContain("quiet('entry', 'Edit',");
    expect(src('edit')).toContain("title: 'Edit food'");
    expect(src('pro')).toMatch(/data-act="protesteroff">\$\{isArmed\('protesteroff'\) \? 'Tap again to turn it off' : 'Turn off'\}<\/button>/);
  });
  it('never says "coming soon"', () => {
    expect(having(/coming (soon|with)|\bPro\b/)).toEqual([]);
  });
});
