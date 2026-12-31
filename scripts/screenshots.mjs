// Screenshots of the current app for the README, docs/screenshots and the store listing. Takes a sample account
// (scripts/sample.mjs), drives the app in Chromium at phone size at 7:40 pm and saves 1080 x 2160 JPEGs
// (Play accepts up to 2:1). There are two sample accounts:
//
//   world (default): everyday foods people know everywhere (oats, chicken, salmon, Greek yogurt), in Sydney's
//                    time zone. Written to docs/screenshots/ for the README.
//   india (--india): a veg cut on Indian food (paneer, dal, roti, idli), in India's time
//                    zone. Written to docs/screenshots/india/ for the Play Store listing.
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/screenshots.mjs [http://localhost:4173] [--india] [--only=03-plate,10-workout]
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes the pictures and a
// README.md gallery next to them. Retake both sets after any visible design change.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { sampleAccount } from './sample.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ARGS = process.argv.slice(2);
const BASE = ARGS.find((a) => !a.startsWith('--')) || 'http://localhost:4173';
const SET = ARGS.includes('--india') ? 'india' : 'world';
const ONLY = ARGS.find((a) => a.startsWith('--only='))?.slice(7).split(','); // retake just these screens

// ---------- the sample account ----------
const { P, TZ, today, at, state } = sampleAccount(SET);
const OUT = P.out;

// ---------- the screens ----------
const pause = (p, ms = 450) => p.waitForTimeout(ms);
async function go(p, hash) {
  await p.evaluate((h) => (location.hash = h), hash);
  await pause(p, 600);
  await p.evaluate(() => scrollTo(0, 0));
}
async function sheet(p, sel) {
  await p.locator(sel).first().click();
  await pause(p, 600);
}
async function workout(p) {
  await go(p, '#train');
  // The athlete in 3D takes the place of the two still pictures. On a computer without a graphics chip he is slow, and the app would go back
  // to the pictures as it does on such a phone, so each frame says that it came in time.
  await p.evaluate(() => {
    const frame = window.requestAnimationFrame.bind(window);
    let at = 0;
    window.requestAnimationFrame = (f) => frame(() => f((at += 16)));
  });
  await sheet(p, '#view [data-act="wkstart"]');
  await p.waitForSelector('#view .manbox.on canvas', { timeout: 15000 });
  await pause(p, 5000);
}
async function log(p) {
  await go(p, '#today');
  await sheet(p, '[data-act="logslot"][data-k="d"]');
}
/** A tap on a tile of the log sheet: by the page, since foods fly to the thali and the next tap would wait for them. */
const take = (p, n) => p.evaluate((n) => document.querySelectorAll('#fres [data-act="ftake"]')[n].click(), n);
async function search(p) {
  await log(p);
  await p.fill('#fq', P.search);
  await pause(p, 900);
}
async function food(p) {
  await log(p);
  await p.fill('#fq', P.detail[0]);
  await pause(p, 900);
  await sheet(p, `#fres .ri:has-text("${P.detail[1]}")`);
}
const part = (k) => async (p) => {
  await go(p, '#progress');
  await p.click(`[data-act="pgpart"][data-k="${k}"]`);
  await pause(p, 1100);
};

const SHOTS = [
  ['01-today', 'Today: the calories left, protein, carbs and fat, and the four meals', async (p) => go(p, '#today')],
  ['02-meal', 'A meal opened on Today: every food can be changed, logged again or moved', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="mealopen"][data-k="l"]');
    await p.evaluate(() => scrollTo(0, 190));
    await pause(p);
  }],
  ['03-plate', P.captions['03-plate'], async (p) => {
    await log(p);
    for (const n of P.plate) {
      await take(p, n);
      await pause(p, 500);
    }
    await pause(p, 1000);
  }],
  ['04-search', P.captions['04-search'], search],
  ['05-food', 'Any food with its calories, protein, carbs, fat, vitamins and minerals', food],
  ['06-nutrients', P.captions['06-nutrients'], async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="nutri"][data-k="n"]');
    await pause(p, 700);
  }],
  ['07-food-log', 'Every day you logged, one tap from changing it', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="foodlog"]');
    await pause(p, 700);
  }],
  ['08-meals', P.captions['08-meals'], async (p) => {
    await go(p, '#meals');
    await p.locator('.xdish.on').waitFor();
    await sheet(p, '.xpick button:nth-child(4)');
    await pause(p, 1200);
  }],
  ['09-train', 'A gym plan for 4 days a week that you can change, and the workout that comes next', async (p) => {
    await go(p, '#train');
    await pause(p, 1200);
  }],
  ['10-workout', 'In a workout: one set at a time, with the exercise in 3D, last time’s sets and a wheel for the weight', workout],
  ['11-rest', 'The clock between two sets, and how many more you could have done', async (p) => {
    await workout(p);
    await sheet(p, '[data-act="tickset"]');
    await pause(p, 1400);
  }],
  ['12-history', 'Every workout by day, and the muscles you trained this week', async (p) => {
    await go(p, '#train');
    await sheet(p, '[data-act="trpart"][data-k="progress"]');
    await pause(p, 900);
  }],
  ['13-progress', 'Your week, one thing to change, and the last 30 days', async (p) => {
    await go(p, '#progress');
    await pause(p, 1000);
  }],
  ['14-weight', 'Your weight as one line, and around when you reach your goal', part('body')],
  ['15-water', 'Water by the glass, and the last seven days', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="h2oopen"]');
    await pause(p, 1000);
  }],
];

mkdirSync(OUT, { recursive: true });
const seed = JSON.stringify(state);
const fixed = new Date(at(today, '19:40'));
// The date box follows the browser's own language setting.
const loc = P.lang.replace('-', '_');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--lang=${P.lang}`], env: { ...process.env, LANG: `${loc}.UTF-8`, LANGUAGE: loc } });
const errors = [];
for (const [file, , run] of SHOTS.filter(([f]) => !ONLY || ONLY.includes(f))) {
  // A fresh phone for every screen, so one screen's taps never show in the next.
  const ctx = await browser.newContext({ viewport: { width: 393, height: 786 }, deviceScaleFactor: 1080 / 393, isMobile: true, hasTouch: true, timezoneId: TZ, locale: P.lang });
  await ctx.addInitScript(
    (s) => {
      if (!localStorage.getItem('cutto90.state')) localStorage.setItem('cutto90.state', s);
      localStorage.setItem('cutto90.home', String(Date.now() + 864e5)); // the line that asks who has no account to sign in
    },
    seed,
  );
  const p = await ctx.newPage();
  await p.clock.setFixedTime(fixed);
  p.on('pageerror', (e) => errors.push(`${file}: ${e.message}`));
  await p.goto(`${BASE}/#today`);
  await p.waitForSelector('#view .hero', { timeout: 15000 });
  await pause(p, 2500); // the food database loads in idle time
  await run(p);
  // Never a message on its way out: it lies half gone over the list.
  await p.waitForFunction(() => !document.querySelector('.toast'), null, { timeout: 15000 });
  await pause(p, 400);
  await p.screenshot({ path: `${OUT}/${file}.jpg`, type: 'jpeg', quality: 92 });
  console.log(`saved ${OUT}/${file}.jpg`);
  await ctx.close();
}
await browser.close();

const gallery = SHOTS.map(([file, caption]) => `| <img src="${file}.jpg" width="240" alt="${caption}"><br>${caption} |`).join('\n');
writeFileSync(
  `${OUT}/README.md`,
  `# Screenshots\n\nThe current app with a sample account (${P.who}), at phone size, 1080 x 2160. Made by \`scripts/screenshots.mjs${SET === 'india' ? ' --india' : ''}\`; retake them after any visible design change.${SET === 'world' ? ' The same screens with Indian food, for the Play Store listing, are in [india/](india/).' : ''}\n\n| Screen |\n|---|\n${gallery}\n`,
);
if (errors.length) {
  console.log(`\nPage errors:\n${errors.join('\n')}`);
  process.exit(1);
}
