// Whether the muscles that work can be seen: node scripts/moves/lit-check.mjs [KEY...]
// Every exercise as the app draws it, at the start, half way and at the end, once with its muscles lit and once without. What differs is what a person
// sees of them. In the hip abduction machine it was nothing at all until 28 December 2026: he sat on it, and was looked at from the front.
import { open } from './page.mjs';

/** The least, in pixels of a picture of 300 by 340, at the moment that shows most of it, and at every moment. */
const MOST = 300, // the hip thrust: his hips are behind the plate and under him, and still plain to see
  EVER = 60;
const { page, end } = await open(),
  keys = process.argv.length > 2 ? process.argv.slice(2) : await page.evaluate(() => window.keys());
let bad = 0;
for (const k of keys) {
  const seen = await page.evaluate(async (k) => {
    const x = Object.assign(document.createElement('canvas'), { width: 300, height: 340 }).getContext('2d', { willReadFrequently: true }),
      look = async (t, lit) => {
        x.clearRect(0, 0, 300, 340);
        x.drawImage(await window.shot(k, window.when(k, t), 300, 340, 0, lit), 0, 0);
        return x.getImageData(0, 0, 300, 340).data;
      },
      out = [];
    for (const t of [0, 0.5, 1]) {
      const a = await look(t),
        b = await look(t, new Array(12).fill(0));
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (a[i + 1] - b[i + 1] > 24) n++;
      out.push(n);
    }
    return out;
  }, k);
  const ok = Math.max(...seen) >= MOST && Math.min(...seen) >= EVER;
  if (!ok) bad++;
  console.log(`${ok ? '  ' : '✗ '}${k}: ${seen.join(', ')}`);
}
await end();
if (bad) console.error(`\n${bad} of ${keys.length} show too little of the muscles that work.`);
process.exitCode = bad ? 1 : 0;
