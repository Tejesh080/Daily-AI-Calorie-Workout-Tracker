// The README banner (light and dark) and the GitHub social preview, made from the app's own screenshots, font and
// colours: one phone for the calories, one for the reps. Retake the screenshots first (scripts/screenshots.mjs), then:
//
//   node scripts/readme-art.mjs
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes
// docs/readme/hero-light.jpg, hero-dark.jpg (2560 x 1280) and social-preview.jpg (1280 x 640, for the repository's
// Settings, Social preview). JPEG, because the fine grain makes a PNG of this size nearly 4 MB.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const SHOTS = 'docs/screenshots';
const OUT = 'docs/readme';
mkdirSync(OUT, { recursive: true });
const data = (type, path) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const font = (cut) => data('font/woff2', `node_modules/@fontsource-variable/red-hat-${cut}/files/red-hat-${cut}-latin-wght-normal.woff2`);
const mark = readFileSync('public/icons/favicon.svg', 'utf8');

// The page, ink and small text of src/styles.css, the still wash of data colours behind the page, and the phone's frame.
const T = {
  light: { bg: '#E8E6DE', ink: '#141513', mute: '#5D5C55', frame: '#141513', rim: 'rgba(255,255,255,.5)', wash: ['rgba(255,90,40,.16)', 'rgba(110,122,240,.18)', 'rgba(150,200,30,.14)'], shade: 'rgba(41,40,30,.45)' },
  dark: { bg: '#0E0F0C', ink: '#F2F1EA', mute: '#A4A49C', frame: '#2A2B2D', rim: 'rgba(255,255,255,.16)', wash: ['rgba(255,90,40,.12)', 'rgba(110,122,240,.14)', 'rgba(150,200,30,.10)'], shade: 'rgba(0,0,0,.8)' },
};

function page(theme, [left, right]) {
  const c = T[theme];
  const phone = (file, at) => `<div class="ph" style="${at}"><i></i><img hidden src="${data('image/jpeg', `${SHOTS}/${file}.jpg`)}"><canvas></canvas></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face{font-family:Text;src:url(${font('text')}) format('woff2');font-weight:300 700}
  @font-face{font-family:Display;src:url(${font('display')}) format('woff2');font-weight:300 900}
  *{box-sizing:border-box;margin:0}
  body{width:1280px;height:640px;overflow:hidden;position:relative;z-index:0;color:${c.ink};font-family:Text;-webkit-font-smoothing:antialiased;
    background:radial-gradient(620px 460px at 8% 0,${c.wash[0]},transparent 70%),radial-gradient(680px 520px at 100% 12%,${c.wash[1]},transparent 70%),radial-gradient(620px 420px at 58% 108%,${c.wash[2]},transparent 70%),${c.bg}}
  .l{position:absolute;left:76px;top:0;bottom:0;width:500px;display:flex;flex-direction:column;justify-content:center}
  .l svg{width:60px;height:60px;border-radius:15px;margin-bottom:26px}
  h1{font:600 72px/1 Display;letter-spacing:-.04em;margin-left:-4px;white-space:nowrap}
  .say{font-size:26px;line-height:1.4;margin-top:24px;text-wrap:balance}
  .more{font-size:18px;line-height:1.5;color:${c.mute};margin-top:18px}
  .ph{position:absolute;width:296px;height:592px;border-radius:46px;background:${c.frame};padding:9px;box-shadow:0 44px 80px -36px ${c.shade}}
  .ph i{position:absolute;inset:0;border-radius:46px;box-shadow:inset 0 0 0 1px ${c.rim};z-index:1}
  .ph canvas{width:100%;height:100%;border-radius:37px;display:block}
  /* The app's own fine grain, or a soft wash of colour shows rings in a picture this large. */
  body::after{content:'';position:absolute;inset:0;z-index:-1;opacity:${theme === 'light' ? '.10' : '.07'};background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.4 -.2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E") 0 0/90px}
  </style></head><body>
  <div class="l">${mark}
    <h1>Cals and Reps</h1>
    <p class="say">Log your food, follow a workout plan, and see your weight over time.</p>
    <p class="more">13,000 foods, 957 of them Indian dishes.<br>Free, and works without internet.</p>
  </div>
  ${phone(left, 'left:622px;top:62px')}${phone(right, 'left:942px;top:126px')}
  </body></html>`;
}

const JOBS = [
  ['hero-light', 'light', ['01-today', '10-workout'], 2],
  ['hero-dark', 'dark', ['14-today-dark', '15-workout-dark'], 2],
  ['social-preview', 'light', ['01-today', '10-workout'], 1],
];
const browser = await chromium.launch();
for (const [name, theme, phones, scale] of JOBS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  await p.setContent(page(theme, phones));
  await p.evaluate(async () => {
    await document.fonts.ready;
    // The screenshots have no status bar: their first rows, 22 px high, keep the title clear of the corner. They are
    // made 12 pixels wide on the way, or the grain in them becomes stripes.
    const few = document.createElement('canvas');
    few.width = 12;
    few.height = 1;
    for (const i of document.images) {
      await i.decode();
      const c = i.nextElementSibling, w = i.naturalWidth, bar = Math.round((22 / 278) * w);
      c.width = w;
      c.height = Math.round((574 / 278) * w);
      const g = c.getContext('2d'), f = few.getContext('2d');
      f.imageSmoothingQuality = 'high';
      f.drawImage(i, 0, 0, w, 6, 0, 0, 12, 1);
      g.drawImage(few, 0, 0, 12, 1, 0, 0, w, bar + 1);
      g.drawImage(i, 0, bar);
    }
  });
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 92 });
  console.log(`saved ${OUT}/${name}.jpg`);
  await ctx.close();
}
await browser.close();
