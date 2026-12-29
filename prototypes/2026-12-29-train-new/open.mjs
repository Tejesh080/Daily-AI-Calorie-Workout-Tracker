// Shows the drawing at http://localhost:4174. The small pictures and the fonts are the app's own, read from src/.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, normalize } from 'node:path';

const HERE = new URL('./', import.meta.url),
  SRC = new URL('../../src/', import.meta.url);
const FROM = { pic: 'moves/pics/', pair: 'moves/pairs/', fonts: 'fonts/' };
const TYPE = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };

createServer(async (q, r) => {
  try {
    const path = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/+/, '') || 'index.html',
      [top, ...rest] = path.split('/');
    const body = await readFile(FROM[top] ? new URL(FROM[top] + rest.join('/'), SRC) : new URL(path, HERE));
    r.writeHead(200, { 'content-type': TYPE[extname(path)] ?? 'text/plain' }).end(body);
  } catch {
    r.writeHead(404).end();
  }
}).listen(4174, '127.0.0.1', () => console.warn('http://localhost:4174'));
