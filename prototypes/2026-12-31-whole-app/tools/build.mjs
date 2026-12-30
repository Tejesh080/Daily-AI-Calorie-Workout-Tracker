// Puts each prototype into one file that opens anywhere: styles and scripts inline, fonts as data.
// node prototypes/2026-12-31-whole-app/tools/build.mjs <folder to write to> [names]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] ?? join(root, 'dist'));
for (const name of process.argv.slice(3).length ? process.argv.slice(3) : ['ink', 'silk', 'courtyard']) {
  const dir = join(root, name);
  const html = readFileSync(join(dir, 'index.html'), 'utf8').replace(/^( *)<!-- @include (\S+) -->/gm, (_, pad, file) => {
    const text = readFileSync(join(dir, file), 'utf8');
    if (file.endsWith('.js')) return `${pad}<script>\n${text}${pad}</script>`;
    const css = text.replace(/url\('(\.\.\/fonts\/[^']+)'\)/g, (_m, f) => `url('data:font/woff2;base64,${readFileSync(join(dir, f)).toString('base64')}')`);
    return `${pad}<style>\n${css}${pad}</style>`;
  });
  mkdirSync(join(out, name), { recursive: true });
  writeFileSync(join(out, name, 'index.html'), html);
  // eslint-disable-next-line no-console
  console.log(name, Math.round(html.length / 1024) + ' KB');
}
