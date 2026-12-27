// The Play Store's pictures, made from the app's own screenshots, font and colours: the feature graphic (1024 x 500) and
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
const css = `@font-face{font-family:Text;src:url(${data('font/woff2', 'src/fonts/text.woff2')}) format('woff2');font-weight:400 700}
*{box-sizing:border-box;margin:0}body{overflow:hidden;position:relative;font-family:Text;-webkit-font-smoothing:antialiased}
.ph{position:absolute;background:#141513;box-shadow:0 60px 90px -50px rgba(40,34,20,.55)}.ph{overflow:hidden}.ph img{display:block;width:100%;height:auto}
/* The screenshots have no status bar: this much of the page above them keeps the title clear of the round corner. */
.ph div{height:100%;overflow:hidden}`;

const feature = `<style>${css}
body{width:1024px;height:500px;background:#0E0F0C;color:#F2F1EA}
.l{position:absolute;left:64px;top:0;bottom:0;width:470px;display:flex;flex-direction:column;justify-content:center}
.l svg{width:64px;height:64px;border-radius:16px;margin-bottom:24px}
h1{font:650 64px/1 Text;letter-spacing:-.04em;margin-left:-3px;white-space:nowrap}
p{font-size:25px;line-height:1.35;margin-top:18px;color:#C9C8BF;text-wrap:balance}
.ph{width:236px;height:472px;border-radius:36px;padding:7px;box-shadow:0 0 0 1px rgba(255,255,255,.14)}.ph div{border-radius:30px;padding-top:14px}</style>
<div class="l">${readFileSync('public/icons/favicon.svg', 'utf8')}<h1>Cals and Reps</h1><p>Daily AI calories and workouts tracker</p></div>
<div class="ph" style="left:548px;top:56px"><div style="background:#0E0F0C"><img src="${shot('14-today-dark')}"></div></div><div class="ph" style="left:806px;top:-34px"><div style="background:#EAE8E1"><img src="${shot('08-meals')}"></div></div>`;

const phone = (says, file, dark) => `<style>${css}
body{width:1080px;height:1920px;background:${dark ? '#0E0F0C' : '#E8E6DE'};color:${dark ? '#F2F1EA' : '#141513'}}
h1{position:absolute;left:84px;right:84px;top:92px;font:650 82px/1.08 Text;letter-spacing:-.035em;text-wrap:balance}
.ph{left:150px;top:326px;width:780px;height:1546px;border-radius:104px;padding:18px;box-shadow:0 0 0 2px ${dark ? 'rgba(255,255,255,.16)' : 'transparent'},0 80px 120px -60px rgba(40,34,20,.5)}.ph div{border-radius:86px;padding-top:40px;background:${dark ? '#0E0F0C' : '#EAE8E1'}}</style>
<h1>${says}</h1><div class="ph"><div><img src="${shot(file)}"></div></div>`;

const JOBS = [
  ['feature-graphic', feature, 1024, 500],
  ['1-today', phone('What you’ve eaten, and what’s left', '01-today'), 1080, 1920],
  ['2-search', phone('13,000 foods, dal and dosa included', '03-log-food'), 1080, 1920],
  ['3-dishes', phone('Dishes that fit the rest of your day', '08-meals'), 1080, 1920],
  ['4-week', phone('Your week, and what to change', '11-progress'), 1080, 1920],
  ['5-train', phone('Workout plans for the gym or home', '09-train'), 1080, 1920],
  ['6-weight', phone('Your weight as a calm line', '12-weight'), 1080, 1920],
  ['7-dark', phone('Dark when your phone is dark', '14-today-dark', true), 1080, 1920],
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
