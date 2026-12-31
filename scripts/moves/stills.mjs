// The still pictures of every exercise, drawn with the code of the app: node scripts/moves/stills.mjs [KEY...]
// src/moves/pics/KEY.webp    160 px square, the moment that says most, close to the part that works: for lists
// src/moves/pairs/KEY.webp   the first and the second pose beside each other, 600 px each, as the man stands in src/views/moveman.ts
// Both on nothing, to stand on the wall of the page: the pairs with his shadow on that wall, the small ones with the soft one at his feet only.
// With WHO=her the woman, into src/moves/hers/pics and src/moves/hers/pairs
// Run it again after a movement or the man himself was changed (tests/movepics.test.ts asks for every key). Several at once: give each its keys.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open, root } from './page.mjs';

/** The moment of the small picture, where it is not the second pose. */
const TELLS = JSON.parse(readFileSync(`${root}src/moves/tells.json`, 'utf8'));
const TO = `${root}src/moves/${process.env.WHO === 'her' ? 'hers/' : ''}`;
const { page, end } = await open(),
  keys = process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(() => window.keys());
for (const d of ['pics', 'pairs']) mkdirSync(TO + d, { recursive: true });
for (const k of keys.filter((x) => x !== 'stand')) {
  const [small, pair] = await page.evaluate(
    async ({ k, tell }) => {
      const sheet = (w, h) => {
        const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); // prettier-ignore
        x.imageSmoothingQuality = 'high';
        return [c, x];
      };
      const S = 600,
        [two, x] = sheet(S * 2, S);
      for (const i of [0, 1]) {
        x.drawImage(await window.shot(k, window.when(k, i), S * 2, S * 2), i * S, 0, S, S);
      }
      // Where there is only shadow, four by four pixels get one of a few strengths: it is soft, and as it is drawn it would be half the file.
      const soft = x.getImageData(0, 0, S * 2, S),
        a = soft.data;
      for (let y = 0; y < S; y += 4)
        for (let q = 0; q < S * 2; q += 4) {
          const block = Array.from({ length: 16 }, (_, i) => ((y + (i >> 2)) * S * 2 + q + (i & 3)) * 4 + 3);
          if (block.some((i) => a[i] >= 100)) continue;
          const even = Math.round(block.reduce((s, i) => s + a[i], 0) / 16 / 12) * 12;
          for (const i of block) a[i] = even;
        }
      x.putImageData(soft, 0, 0);
      // The small one: a square around him, or around the half of him that works.
      const B = 1200,
        [big, b] = sheet(B, B);
      b.drawImage(await window.shot(k, window.when(k, tell), B, B, 0, undefined, 1, false), 0, 0);
      const d = b.getImageData(0, 0, B, B).data,
        all = [B, B, 0, 0], lit = [B, B, 0, 0]; // prettier-ignore
      const grow = (r, x, y) => ((r[0] = Math.min(r[0], x)), (r[1] = Math.min(r[1], y)), (r[2] = Math.max(r[2], x)), (r[3] = Math.max(r[3], y)));
      for (let y = 0; y < B; y += 2)
        for (let x = 0; x < B; x += 2) {
          const i = (y * B + x) * 4;
          if (d[i + 3] < 250) continue;
          grow(all, x, y);
          if (d[i + 1] > 90 && d[i + 1] > d[i + 2] * 1.9) grow(lit, x, y);
        }
      const w = all[2] - all[0], h = all[3] - all[1]; // prettier-ignore
      let side = Math.max(w, h) * 1.06, cx = (all[0] + all[2]) / 2, cy = (all[1] + all[3]) / 2; // prettier-ignore
      if (h > w * 1.12 && lit[2]) {
        // With his head, or it is hard to say what it is; only the calf stands so low that it is shown without.
        const low = (lit[1] + lit[3]) / 2 > (all[1] + all[3]) / 2,
          near = Math.max(w * 1.04, h * 0.62, (lit[3] - lit[1]) * 1.5, low ? 0 : (lit[3] - all[1]) * 1.12);
        if (near < side && (!low || k === 'calf')) {
          side = near;
          cy = low ? all[3] - side * 0.48 : all[1] + side * 0.48;
        }
      } else if (w > h * 1.7 && lit[2]) {
        side = Math.max(w * 0.84, h * 1.06);
        cx = Math.max(all[0] + side * 0.47, Math.min(all[2] - side * 0.47, (lit[0] + lit[2]) / 2));
      }
      const N = 160,
        [half, z] = sheet(N * 2, N * 2),
        [out, o] = sheet(N, N);
      z.drawImage(big, cx - side / 2, cy - side / 2, side, side, 0, 0, N * 2, N * 2);
      o.drawImage(half, 0, 0, N, N);
      return [out.toDataURL('image/webp', 0.82), two.toDataURL('image/webp', 0.64)];
    },
    { k, tell: TELLS[k] ?? 1 },
  );
  for (const [d, url] of [['pics', small], ['pairs', pair]]) writeFileSync(`${TO}${d}/${k}.webp`, Buffer.from(url.split(',')[1], 'base64')); // prettier-ignore
}
// The one beside a name that could be any movement: he stands, and nothing is lit.
if (keys.length > 1 || keys[0] === 'stand') {
  const url = await page.evaluate(async () => {
    const N = 160, c = Object.assign(document.createElement('canvas'), { width: N, height: N }), x = c.getContext('2d'); // prettier-ignore
    x.imageSmoothingQuality = 'high';
    x.drawImage(await window.shot('bwsquat', 0, 900, 900, 0, Array(10).fill(0), 1, false), 270, 20, 360, 360, 0, 0, N, N);
    return c.toDataURL('image/webp', 0.82);
  });
  writeFileSync(`${TO}pics/stand.webp`, Buffer.from(url.split(',')[1], 'base64'));
}
await end();
