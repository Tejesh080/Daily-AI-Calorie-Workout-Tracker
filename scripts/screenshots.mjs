// Screenshots of the current app for the README, docs/screenshots and the store listing. Takes a sample account
// (scripts/sample.mjs), drives the app in Chromium at phone size at 7:40 pm and saves 1080 x 2160 JPEGs
// (Play accepts up to 2:1; as a PNG the fine grain of the page makes one of them 2.5 MB). There are two sample accounts:
//
//   world (default): everyday foods people know everywhere (oats, chicken, salmon, Greek yogurt), in Sydney's
//                    time zone. Written to docs/screenshots/ for the README.
//   india (--india): a veg cut on Indian food (paneer, dal, roti, idli), in India's time
//                    zone. Written to docs/screenshots/india/ for the Play Store listing.
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/screenshots.mjs [http://localhost:4173] [--india] [--only=03-log-food,16-log-food-dark]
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
const { P, TZ, today, at, state, nextBench } = sampleAccount(SET);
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
const closeSheet = async (p) => {
  await p.keyboard.press('Escape');
  await pause(p);
};
async function workout(p) {
  await go(p, '#train');
  await p.locator('#view [data-act="wkstart"]').click();
  await pause(p, 600);
  const kg = p.locator('input[data-set$="|0|kg"]').first();
  await kg.fill(String(nextBench));
  await kg.blur();
  await pause(p, 300);
  await p.locator('.sgo [data-act="tickset"]').click();
  await pause(p, 700);
}

async function search(p) {
  await go(p, '#today');
  await sheet(p, '[data-act="logslot"][data-k="d"]');
  await p.fill('#fq', P.search);
  await pause(p, 900);
}

const SHOTS = [
  ['01-today', 'Today: calories and protein at a glance, the week strip and the day’s numbers', async (p) => go(p, '#today')],
  ['02-today-meals', 'Each meal is one tap from logging or changing, then the next workout and your weight', async (p) => {
    await go(p, '#today');
    await p.locator('#view li:has([data-act="logslot"][data-k="d"])').first().evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 260));
    await pause(p);
  }],
  ['03-log-food', P.captions['03-log-food'], search],
  ['04-food-detail', 'Any food with its calories, protein, carbs, fat, vitamins and minerals', async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="logslot"][data-k="d"]');
    await p.fill('#fq', P.detail[0]);
    await pause(p, 900);
    await p.locator(`#fres .ri:has-text("${P.detail[1]}")`).first().click();
    await pause(p, 600);
  }],
  ['05-edit-food', 'Change anything you logged: amount, nutrition, meal, day or time', async (p) => {
    await go(p, '#today');
    await sheet(p, '#view [data-act="entry"]');
  }],
  ['06-nutrients', P.captions['06-nutrients'], async (p) => {
    await go(p, '#today');
    await sheet(p, '[data-act="nutri"][data-k="n"]');
    await p.locator('#sheet .micros').first().evaluate((el) => el.closest('.sheet-b').scrollTo(0, el.offsetTop - 140));
    await pause(p);
  }],
  ['07-food-log', 'Every day you logged, one tap from changing it', async (p) => {
    await go(p, '#today');
    await sheet(p, '.hero .htop[data-act="foodlog"]');
  }],
  ['08-meals', P.captions['08-meals'], async (p) => {
    await go(p, '#meals');
    const back = p.locator('[data-act="msec"][data-k="explore"]'); // there when Saved is on show
    if (await back.count()) await back.click();
    await p.locator('.xlook').waitFor();
    await pause(p, 600);
  }],
  ['09-train', 'A gym plan for 4 days a week that you can change, and the workout that comes next', async (p) => go(p, '#train')],
  ['10-workout', 'In a workout: last time’s sets, the plates for each side, how many more you could do, and the rest timer', workout],
  ['11-progress', 'Your week, one thing to change, and the last 30 days', async (p) => go(p, '#progress')],
  ['12-weight', 'Your weight over time, and around when you reach your goal', async (p) => {
    await go(p, '#progress');
    await p.click('[data-act="pgpart"][data-k="body"]');
    await pause(p, 700);
    // The chart and the Weigh-ins card under it, down to the sentence about the goal, clear of the tab bar.
    await p.evaluate(() => {
      const goal = [...document.querySelectorAll('#view p')].find((e) => / you reach /.test(e.textContent));
      const bar = document.querySelector('.tabs').getBoundingClientRect();
      scrollTo(0, goal.getBoundingClientRect().bottom + scrollY - (bar.top - 28));
    });
    await pause(p, 700);
  }],
  ['14-today-dark', 'Today in dark mode', async (p) => go(p, '#today'), 'dark'],
  ['15-workout-dark', 'A workout in dark mode', workout, 'dark'],
  ['16-log-food-dark', 'Food search in dark mode', search, 'dark'],
];

mkdirSync(OUT, { recursive: true });
const seed = JSON.stringify(state);
const fixed = new Date(at(today, '19:40'));
// The date box follows the browser's own language setting.
const loc = P.lang.replace('-', '_');
const browser = await chromium.launch({ args: [`--lang=${P.lang}`], env: { ...process.env, LANG: `${loc}.UTF-8`, LANGUAGE: loc } });
const errors = [];
for (const [file, , run, theme = 'light'] of SHOTS.filter(([f]) => !ONLY || ONLY.includes(f))) {
  // A fresh phone for every screen, so one screen's taps never show in the next.
  const ctx = await browser.newContext({ viewport: { width: 393, height: 786 }, deviceScaleFactor: 1080 / 393, isMobile: true, hasTouch: true, colorScheme: theme, timezoneId: TZ, locale: P.lang });
  await ctx.addInitScript(
    ([s, theme]) => {
      if (!localStorage.getItem('cutto90.state')) localStorage.setItem('cutto90.state', s);
      localStorage.setItem('cutto90.home', String(Date.now() + 864e5)); // the line that asks who has no account to sign in
      addEventListener('DOMContentLoaded', () => (document.documentElement.dataset.theme = theme));
    },
    [seed, theme],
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
