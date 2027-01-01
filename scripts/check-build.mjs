// Fails the build if something is in it that must never be published: a source map (it holds the whole source of the app),
// a link to one, or the key for Sentry. The build sends its source maps to Sentry and never writes them into dist/
// (vite.config.ts); this looks at what was really made, so a changed plugin or setting cannot let one out unnoticed. It also
// sees that the app says which build it is and that its files carry their ids, or no error report could be read.
// Run after a build: node scripts/check-build.mjs [folder, .apk or .aab ...], without a name dist/
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateRawSync } from 'node:zlib';

/** In the bundle for Google Play: how R8 renamed the classes of the Java code. Play keeps it for its crash reports and gives it to no phone. */
const R8_MAP = 'BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map';

/** What is wrong with one file, in words. Empty when all is well. `key` is the key itself, where the build has it; it is never printed. */
export function problems(name, bytes, key = '') {
  const has = (s) => bytes.includes(s);
  return [
    ...(/\.map$/i.test(name) && name !== R8_MAP ? ['a source map'] : []),
    ...(has('sourceMappingURL=') ? ['a link to a source map'] : []),
    ...(has('sntrys_') || has('sntryu_') || (key.length > 20 && has(key)) ? ['a key for Sentry'] : []),
    ...(has('SENTRY_AUTH_TOKEN') ? ['the name of the key for Sentry'] : []),
  ];
}

/** The files of an .apk or .aab, which are zip files: [name, bytes] of each. */
export function* unzipped(z) {
  let at = z.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (at < 0) throw new Error('not a zip file');
  const count = z.readUInt16LE(at + 10);
  at = z.readUInt32LE(at + 16);
  for (let i = 0; i < count; i++) {
    const [how, size, names, extra, note, head] = [z.readUInt16LE(at + 10), z.readUInt32LE(at + 20), z.readUInt16LE(at + 28), z.readUInt16LE(at + 30), z.readUInt16LE(at + 32), z.readUInt32LE(at + 42)];
    const start = head + 30 + z.readUInt16LE(head + 26) + z.readUInt16LE(head + 28),
      raw = z.subarray(start, start + size);
    yield [z.toString('utf8', at + 46, at + 46 + names), how === 8 ? inflateRawSync(raw) : raw];
    at += 46 + names + extra + note;
  }
}
function* folder(dir, under = '') {
  for (const f of readdirSync(join(dir, under), { withFileTypes: true })) {
    const name = under ? `${under}/${f.name}` : f.name;
    if (f.isDirectory()) yield* folder(dir, name);
    else yield [name, readFileSync(join(dir, name))];
  }
}

function main(places) {
  let bad = false;
  const wrong = (s) => ((bad = true), console.error(s));
  for (const place of places) {
    let page = '',
      files = 0,
      code = 0,
      ids = 0;
    for (const [name, bytes] of statSync(place).isDirectory() ? folder(place) : unzipped(readFileSync(place))) {
      files++;
      for (const p of problems(name, bytes, process.env.SENTRY_AUTH_TOKEN)) wrong(`${place}: ${p} in ${name}`);
      if (/(^|\/)index\.html$/.test(name) && bytes.includes('assets/index-')) page = bytes.toString();
      if (/(^|\/)assets\/(index|crash-sdk)-[\w-]+\.js$/.test(name)) (code++, bytes.includes('sentry-dbid-') && ids++);
    }
    // This check must not pass without having seen the app.
    if (!page) wrong(`${place}: the app's page is not in it. Build the app first.`);
    else if (!page.includes('<meta name="build"')) wrong(`${place}: the page does not say which build it is (vite.config.ts)`);
    else if (process.env.CI && process.env.SENTRY_AUTH_TOKEN && / development"/.test(page)) wrong(`${place}: this build has the key for Sentry but was not told where it goes. In Vercel switch on "Automatically expose System Environment Variables" (project settings); in GitHub set APP_ENV.`);
    if (page && ids < code) wrong(`${place}: files without the id that makes error reports readable (vite.config.ts)`);
    if (!bad) console.log(`${place}: ${files} files, no source map and no key in them. ${/<meta name="build" content="([^"]*)"/.exec(page)?.[1]}`);
  }
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.length > 2 ? process.argv.slice(2) : ['dist']);
