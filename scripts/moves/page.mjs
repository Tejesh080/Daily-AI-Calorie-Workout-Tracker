// Opens look.html on a dev server of its own, with a browser that can draw in 3D without a graphics card.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const load = createRequire(import.meta.url);
export const root = fileURLToPath(new URL('../../', import.meta.url));
export async function open() {
  const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, cacheDir: `${process.env.TMPDIR ?? '/tmp'}/look-cache-${process.pid}` });
  await server.listen();
  let chromium;
  try {
    ({ chromium } = load('playwright'));
  } catch {
    ({ chromium } = load('/opt/node22/lib/node_modules/playwright'));
  }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
    page = await browser.newPage();
  page.on('pageerror', (e) => console.error(String(e)));
  page.on('console', (m) => /ReadPixels|\[vite\]/.test(m.text()) || console.log(m.text()));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/scripts/moves/look.html${process.env.WHO === 'her' ? '?her' : ''}`);
  await page.waitForFunction('window.ready');
  return { page, end: async () => { await browser.close(); await server.close(); } }; // prettier-ignore
}
