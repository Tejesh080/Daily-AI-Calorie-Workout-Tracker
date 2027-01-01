// Which exercises touch the edge of their picture, and where: [WHO=her] node scripts/moves/edge.mjs [KEY...]
// Eight moments of one rep, 400 px square; the floor is not looked at. A cable or a machine may run out of the picture, a hand or a foot may not.
import { open } from './page.mjs';
const { page, end } = await open(), keys = process.argv.length > 2 ? process.argv.slice(2) : (await page.evaluate(() => window.keys())).filter((k) => k !== 'stand');
for (const k of keys) {
  const r = await page.evaluate(async (k) => {
    const W = 400, long = window.rep(k), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), m = { left: W, right: W, top: W }; c.width = c.height = W; // prettier-ignore
    for (let i = 0; i < 8; i++) {
      x.clearRect(0, 0, W, W); x.drawImage(await window.shot(k, (i / 8) * long, W, W), 0, 0);
      const d = x.getImageData(0, 0, W, W).data; let a = W, b = -1, t = W;
      for (let y = 0; y < W; y++) for (let q = 0; q < W; q++) if (d[(y * W + q) * 4 + 3] > 128 && Math.max(d[(y * W + q) * 4], d[(y * W + q) * 4 + 1]) > 38) { if (q < a) a = q; if (q > b) b = q; if (y < t) t = y; }
      m.left = Math.min(m.left, a); m.right = Math.min(m.right, W - 1 - b); m.top = Math.min(m.top, t);
    }
    return m;
  }, k);
  const near = Object.entries(r).filter(([, v]) => v < 4);
  if (near.length) console.log(k, near.map(([s, v]) => `${s} ${v}`).join(', '));
}
await end();
