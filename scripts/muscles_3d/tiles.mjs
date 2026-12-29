// The still pictures of the body's muscles, drawn with the code of the app: node scripts/muscles_3d/tiles.mjs
// src/objects/muscles/NAME.webp  one muscle close up, 264 px square on nothing: for "By muscle", and beside an exercise without a movement
// src/objects/bodymap.webp       the whole body from the front and from the back, and each muscle by itself to lay over it (src/views/bodymap.ts):
//                                eleven places wide (the body, then the muscles in the order of GROUPS), front above back
// With WHO=her the woman: src/objects/muscles/f/NAME.webp and src/objects/bodymap-f.webp
// Run it again after the body was changed (tests/trainlook.test.ts looks at both). About half a minute.
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, root } from '../moves/page.mjs';

/** Where the camera stands for the close ones: as in src/body3d.ts, a little further off where a tile cuts too much away. An arm is cut out of a wider
 *  picture, because the camera only looks at the middle of the body: with both arms in it they were at the edges, and half of one was gone. */
const EYE = {
  Chest: { span: 6.4, z: 12.9 }, Back: { span: 7.4 }, Shoulders: { span: 6.6 }, Biceps: { yaw: -34, span: 8, z: 12.1, cut: [0.48, 0.24, 0.52] }, Triceps: { yaw: 146, span: 8, z: 12.1, cut: [0.44, 0.22, 0.52] },
  Thighs: { span: 6.4 }, Hamstrings: { span: 6.4 }, Hips: { span: 6.2, z: 8.5 }, Calves: { span: 5.6 }, Core: { span: 6 },
}; // prettier-ignore
/** One place of the sheet, in px. */
const W = 168, H = 336; // prettier-ignore

const HER = process.env.WHO === 'her';
const { page, end } = await open();
await page.setViewportSize({ width: 700, height: 700 });
await page.goto(new URL(`/scripts/muscles_3d/tiles.html${HER ? '?her' : ''}`, page.url()).href);
await page.waitForFunction('window.ready', null, { timeout: 60000 });
mkdirSync(`${root}src/objects/muscles${HER ? '/f' : ''}`, { recursive: true });
const save = (path, url) => writeFileSync(`${root}src/objects/${path}`, Buffer.from(url.split(',')[1], 'base64'));
const groups = await page.evaluate(() => window.groups);
for (const [i, g] of groups.entries()) save(`muscles/${HER ? 'f/' : ''}${g.toLowerCase()}.webp`, await page.evaluate(({ g, i, eye: { cut, ...eye } }) => window.close(g, { ...window.eyes[i], ...eye }, 264, cut), { g, i, eye: EYE[g] })); // prettier-ignore
save(HER ? 'bodymap-f.webp' : 'bodymap.webp', await page.evaluate(({ W, H }) => window.map(W, H), { W, H }));
await end();
