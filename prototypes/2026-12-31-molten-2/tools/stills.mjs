// Takes the two pictures of the first question, male or female, with the athlete of the app in the light of that screen.
// node prototypes/2026-12-31-molten-2/tools/stills.mjs <folder that build.mjs wrote> <folder to write to>
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
const { chromium } = createRequire('/opt/')('playwright');
const [site, out] = process.argv.slice(2).map((p) => resolve(p)),
  /** Pixels a decimetre, how wide and tall the picture is in decimetres, and how far the feet stand above its lower edge. */
  SHOT = { s: 66, wide: 10, tall: 18.6, foot: 0.75, yaw: -24 };

const server = createServer((q, r) => {
  const f = join(site, q.url === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]));
  r.setHeader('content-type', f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
  if (f.startsWith(site) && existsSync(f)) return r.end(readFileSync(f));
  r.statusCode = 404;
  r.end();
}).listen(0);
await new Promise((d) => server.once('listening', d));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }),
  page = await browser.newPage({ viewport: { width: 390, height: 780 } });
await page.goto(`http://127.0.0.1:${server.address().port}/#manual`);
await page.waitForFunction(() => window.__run);
for (const [who, name] of [['m', 'man'], ['f', 'woman']]) {
  const url = await page.evaluate(
    async ({ who, SHOT }) => {
      /* global ATHLETE, LOOKS, room */
      const c = document.createElement('canvas'),
        a = new ATHLETE.Athlete(c, true),
        v = LOOKS.sex(),
        rad = Math.PI / 180,
        [az, el] = v.sun.map((d) => d * rad);
      Object.assign(c, { width: SHOT.wide * SHOT.s, height: SHOT.tall * SHOT.s });
      a.wear(who, await ATHLETE.readPerson(who === 'f' ? 'woman.json' : 'man.json'));
      a.show('stand', [], SHOT.yaw);
      a.draw(0, { x: (SHOT.wide / 2) * SHOT.s, y: (SHOT.tall - SHOT.foot) * SHOT.s, s: SHOT.s, away: v.away[0], pitch: v.pitch[0] }, room.light(v, [Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el)]), 0, 0, 1);
      return c.toDataURL('image/png');
    },
    { who, SHOT },
  );
  writeFileSync(join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
server.close();
