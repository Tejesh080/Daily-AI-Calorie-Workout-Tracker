// The app's own body files as plain points and faces: node unpack.mjs REPO, in the folder where they should go.
import { readFileSync, writeFileSync } from 'fs';
import { stripTypeScriptTypes } from 'module';
import { pathToFileURL } from 'url';
import { resolve } from 'path';
const src = resolve(process.argv[2], 'src');
writeFileSync('reader.mjs', stripTypeScriptTypes(readFileSync(`${src}/body.worker.ts`, 'utf8')));
const { readBody } = await import(pathToFileURL(resolve('reader.mjs')).href);
for (const n of ['light', 'fine']) {
  const b = readBody(new Uint8Array(readFileSync(`${src}/objects/body-${n}.bin`)));
  writeFileSync(`${n}.pts`, new Uint8Array(b.points));
  writeFileSync(`${n}.tri`, new Uint8Array(b.faces));
}
