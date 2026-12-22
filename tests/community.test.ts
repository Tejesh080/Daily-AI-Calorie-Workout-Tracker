// The repo's front door: the files a visitor reads before the code. They follow the same copy rules as the app,
// and every link in them leads somewhere.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
// posix: the links are written with / and so are the paths checked against them, on Windows too.
import { posix } from 'node:path';

const read = (path: string) => readFileSync(path, 'utf8');
const FORMS = readdirSync('.github/ISSUE_TEMPLATE').map((f) => `.github/ISSUE_TEMPLATE/${f}`);
const FRONT = ['README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', '.github/pull_request_template.md', ...FORMS];

/** Relative links (markdown and HTML) and image sources in a markdown file, without their #anchors. */
function localLinks(path: string): string[] {
  const text = read(path);
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:href|src|srcset)="([^"]+)"/g)].map((m) => m[1]);
  return targets
    .filter((t) => !/^[a-z]+:/i.test(t) && !t.startsWith('#'))
    .map((t) => posix.normalize(posix.join(posix.dirname(path), t.split('#')[0])));
}

describe('the repo front door', () => {
  it('has a code of conduct that the README and the contributing guide link to', () => {
    expect(existsSync('CODE_OF_CONDUCT.md')).toBe(true);
    expect(read('README.md')).toContain('(CODE_OF_CONDUCT.md)');
    expect(read('CONTRIBUTING.md')).toContain('(CODE_OF_CONDUCT.md)');
  });

  it('is open source under the MIT licence, which the README and package.json say', () => {
    const licence = read('LICENSE');
    // A Windows checkout made before .gitattributes can still have CRLF on disk.
    expect(licence.split(/\r?\n/)[0]).toBe('MIT License');
    expect(licence).toMatch(/^Copyright \(c\) 2026 /m);
    expect(licence).toContain('Permission is hereby granted, free of charge');
    expect(licence).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
    const readme = read('README.md');
    expect(readme).toContain('(LICENSE)');
    expect(readme).not.toMatch(/all rights are reserved/i);
    expect((JSON.parse(read('package.json')) as { license?: string }).license).toBe('MIT');
  });

  it('names the issue form for reports by the name GitHub shows', () => {
    const form = /^name: (.+)$/m.exec(read('.github/ISSUE_TEMPLATE/conduct.yml'))?.[1];
    expect(form).toBeTruthy();
    expect(read('CODE_OF_CONDUCT.md')).toContain(`"${form}" form`);
  });

  it('reads markdown links, images and HTML links alike', () => {
    expect(localLinks('README.md')).toEqual(expect.arrayContaining(['CONTRIBUTING.md', 'docs/readme/hero-light.jpg', 'docs/screenshots/india/README.md']));
  });

  it.each(FRONT)('%s has no em dashes', (path) => {
    expect(read(path)).not.toContain('\u2014');
  });

  it.each(['README.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md', 'docs/screenshots/README.md', 'docs/screenshots/india/README.md'])(
    'every relative link in %s points at a file',
    (path) => {
      const missing = localLinks(path).filter((target) => !existsSync(target));
      expect(missing).toEqual([]);
    },
  );
});
