// The README banner and the GitHub social preview, made from the app's own screenshots, font and rooms: one phone for the
// calories, one for the reps. Retake the screenshots first (scripts/screenshots.mjs), then:
//
//   node scripts/readme-art.mjs
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes
// docs/readme/hero.jpg (2560 x 1280) and social-preview.jpg (1280 x 640, for the repository's Settings, Social preview).
// One banner for light and dark pages: the app has one look.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = 'docs/screenshots';
const OUT = 'docs/readme';
mkdirSync(OUT, { recursive: true });
const data = (type, path) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const mark = readFileSync('public/icons/favicon.svg', 'utf8');

function page([left, right]) {
  const phone = (file, at) => `<div class="ph" style="${at}"><img src="${data('image/jpeg', `${SHOTS}/${file}.jpg`)}"></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face{font-family:Figures;font-weight:540 700;font-stretch:112%;src:url(${data('font/woff2', 'src/fonts/text.woff2')}) format('woff2')}
  @font-face{font-family:Text;font-weight:540 700;font-stretch:104%;src:url(${data('font/woff2', 'src/fonts/text.woff2')}) format('woff2')}
  *{box-sizing:border-box;margin:0}
  body{width:1280px;height:640px;overflow:hidden;position:relative;color:#fff;font:570 18px/1.5 Text;-webkit-font-smoothing:antialiased;background:#B33312 url(${data('image/webp', 'src/rooms/orange.webp')}) center/100% 100%}
  .l{position:absolute;left:76px;top:0;bottom:0;width:500px;display:flex;flex-direction:column;justify-content:center}
  .l svg{width:60px;height:60px;border-radius:15px;margin-bottom:26px}
  h1{font:700 68px/1 Figures;letter-spacing:-.04em;margin-left:-4px;white-space:nowrap}
  .say{font-size:26px;line-height:1.4;margin-top:24px;text-wrap:balance}
  .more{margin-top:18px}
  .ph{position:absolute;width:296px;height:592px;border-radius:46px;background:#15161A;padding:8px;box-shadow:0 50px 80px -30px rgba(60,10,0,.6),0 0 0 1px rgba(255,255,255,.2)}
  .ph img{display:block;width:100%;height:100%;object-fit:cover;object-position:top;border-radius:38px}
  </style></head><body>
  <div class="l">${mark}
    <h1>Cals and Reps</h1>
    <p class="say">Log your food, follow a workout plan, and see your weight over time.</p>
    <p class="more">13,000 foods, 957 of them Indian dishes.<br>Free, and works without internet.</p>
  </div>
  ${phone(left, 'left:622px;top:62px')}${phone(right, 'left:942px;top:126px')}
  </body></html>`;
}

const JOBS = [['hero', 2], ['social-preview', 1]];
const browser = await chromium.launch();
for (const [name, scale] of JOBS) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: scale });
  await p.setContent(page(['01-today', '10-workout']));
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 92 });
  console.log(`saved ${OUT}/${name}.jpg`);
  await p.close();
}
await browser.close();
