// Shows the drawing at http://localhost:4174. His small pictures and the fonts are the app's own, read from src/; hers lie beside the 3D woman.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, normalize } from 'node:path';

const HERE = new URL('./', import.meta.url),
  SRC = new URL('../../src/', import.meta.url),
  HER = new URL('../2026-12-29-woman/', import.meta.url);
const FROM = { 'pic/m': [SRC, 'moves/pics/'], 'pair/m': [SRC, 'moves/pairs/'], 'pic/f': [HER, 'pics/'], 'pair/f': [HER, 'pairs/'], fonts: [SRC, 'fonts/'] };
const TYPE = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4', '.woff2': 'font/woff2' };

createServer(async (q, r) => {
  try {
    const path = normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/+/, '') || 'index.html',
      top = Object.keys(FROM).find((k) => path.startsWith(k + '/'));
    const body = await readFile(top ? new URL(FROM[top][1] + path.slice(top.length + 1), FROM[top][0]) : new URL(path, HERE));
    r.writeHead(200, { 'content-type': TYPE[extname(path)] ?? 'text/plain' }).end(body);
  } catch {
    r.writeHead(404).end();
  }
}).listen(4174, '127.0.0.1', () => console.warn('http://localhost:4174'));
