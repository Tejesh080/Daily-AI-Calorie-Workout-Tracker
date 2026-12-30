// Puts the prototype into one folder that opens anywhere: styles and scripts inside the page, the athlete's body and the pictures beside it.
// node prototypes/2026-12-31-molten-2/tools/build.mjs <folder to write to>
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  repo = resolve(root, '../..'),
  out = resolve(process.argv[2] ?? join(root, 'dist')),
  read = (file) => readFileSync(join(root, file), 'utf8'),
  base64 = (file) => readFileSync(file).toString('base64');
/** The athlete is the app's own, in TypeScript: made into one script here. */
const bundle = (file) => execFileSync(join(repo, 'node_modules/.bin/rolldown'), [join(root, file), '--format', 'iife', '--minify'], { cwd: repo, encoding: 'utf8', maxBuffer: 1 << 26 }).replace(/<\/script/g, '<\\/script');

const html = read('index.html')
  .replace(/^( *)<!-- @include (\S+) -->/gm, (_, pad, file) => {
    const text = read(file);
    if (file.endsWith('.js')) return `${pad}<script>\n${text}${pad}</script>`;
    const css = text.replace(/url\('([^']+\.woff2)'\)/g, (_m, f) => `url('data:font/woff2;base64,${base64(join(root, dirname(file), f))}')`);
    return `${pad}<style>\n${css}${pad}</style>`;
  })
  .replace(/^( *)<!-- @bundle (\S+)(?: (\S+))? -->/gm, (_, pad, file, id) => `${pad}<script${id ? ` type="text/plain" id="${id}"` : ''}>${bundle(file)}</script>`);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
// the numbers of the two bodies, as text, because a page like this may not carry other files
for (const [name, body, bones] of [['man', 'body-light', 'man-bones'], ['woman', 'her-body', 'her-bones']]) writeFileSync(join(out, `${name}.json`), JSON.stringify({ body: base64(join(repo, 'src/objects', `${body}.bin`)), bones: base64(join(repo, 'src/objects', `${bones}.bin`)) }));
cpSync(join(root, 'img'), join(out, 'img'), { recursive: true });
// eslint-disable-next-line no-console
console.log(`${Math.round(html.length / 1024)} KB`);
