// The Play Store's pictures, made from the app's own screenshots, font and rooms: the feature graphic (1024 x 500) and
// seven phone pictures with a caption (1080 x 1920, 9:16). Retake the screenshots first (scripts/screenshots.mjs --india), then:
//
//   node scripts/store-art.mjs
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes docs/store/.
// JPEG without a see-through part, as Play asks for. The captions are those of docs/STORE_LISTING.md.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = 'docs/screenshots/india',
  OUT = 'docs/store';
mkdirSync(OUT, { recursive: true });
const data = (type, path) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
const shot = (f) => data('image/jpeg', `${SHOTS}/${f}.jpg`);
const room = (name) => `url(${data('image/webp', `src/rooms/${name}.webp`)}) center/100% 100%`;
const css = `@font-face{font-family:Figures;font-weight:540 700;font-stretch:112%;src:url(${data('font/woff2', 'src/fonts/text.woff2')}) format('woff2')}
@font-face{font-family:Text;font-weight:540 700;font-stretch:104%;src:url(${data('font/woff2', 'src/fonts/text.woff2')}) format('woff2')}
*{box-sizing:border-box;margin:0}body{overflow:hidden;position:relative;color:#fff;font-family:Text;font-weight:570;-webkit-font-smoothing:antialiased}
.ph{position:absolute;background:#15161A;box-shadow:0 60px 90px -40px rgba(0,0,0,.55),0 0 0 1.5px rgba(255,255,255,.2)}
.ph img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}`;

const feature = `<style>${css}
body{width:1024px;height:500px;background:${room('orange')}}
.l{position:absolute;left:64px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center}
.l svg{width:64px;height:64px;border-radius:16px;margin-bottom:24px}
h1{font:700 60px/1 Figures;letter-spacing:-.04em;margin-left:-3px;white-space:nowrap}
p{font-size:25px;line-height:1.35;margin-top:18px;text-wrap:balance}
.ph{width:236px;height:472px;border-radius:36px;padding:7px}.ph img{border-radius:30px}</style>
<div class="l">${readFileSync('public/icons/favicon.svg', 'utf8')}<h1>Cals and Reps</h1><p>Daily AI calories and workouts tracker</p></div>
<div class="ph" style="left:548px;top:56px"><img src="${shot('01-today')}"></div><div class="ph" style="left:806px;top:-34px"><img src="${shot('08-meals')}"></div>`;

/** A phone in the room of its own screen, with a line over it. */
const phone = (says, file, wall) => `<style>${css}
body{width:1080px;height:1920px;background:${room(wall)}}
h1{position:absolute;left:84px;right:84px;top:92px;font:700 78px/1.1 Figures;letter-spacing:-.035em;text-wrap:balance}
.ph{left:150px;top:326px;width:780px;height:1546px;border-radius:104px;padding:16px}.ph img{border-radius:88px}</style>
<h1>${says}</h1><div class="ph"><img src="${shot(file)}"></div>`;

const JOBS = [
  ['feature-graphic', feature, 1024, 500],
  ['1-today', phone('What you’ve eaten, and what’s left', '01-today', 'orange'), 1080, 1920],
  ['2-plate', phone('Your dinner on the thali, logged in one go', '03-plate', 'plate'), 1080, 1920],
  ['3-search', phone('13,000 foods, dal and dosa included', '04-search', 'quiet'), 1080, 1920],
  ['4-dishes', phone('Dishes that fit the rest of your day', '08-meals', 'evening'), 1080, 1920],
  ['5-workout', phone('Gym or home, one set at a time', '10-workout', 'week'), 1080, 1920],
  ['6-week', phone('Your week, and what to change', '13-progress', 'morning'), 1080, 1920],
  ['7-weight', phone('Your weight as a calm line', '14-weight', 'gym'), 1080, 1920],
];
const b = await chromium.launch();
for (const [name, html, width, height] of JOBS) {
  const p = await b.newPage({ viewport: { width, height } });
  await p.setContent(`<!doctype html><meta charset="utf-8">${html}`);
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 92 });
  console.log(`saved ${OUT}/${name}.jpg`);
  await p.close();
}
await b.close();
