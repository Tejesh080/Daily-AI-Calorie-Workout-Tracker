// Accessibility audit: drives every tab and the main sheets with Playwright and runs axe-core (WCAG 2.1 A and AA) on
// each. The app has one look, whatever the phone is set to; how light a room may be is measured in tests/rooms.test.ts. Also checks that focus goes back to the button that opened a sheet.
//
//   npm run build && npx vite preview --port 4173 &
//   npm i --no-save axe-core          # not a dependency of the app
//   node scripts/axe.mjs [http://localhost:4173] [train]     # the second word: only the screens of that name
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found).
// Exits 1 when anything is found, and prints each rule with the elements that break it.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSrc = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const BASE = process.argv[2] || 'http://localhost:4173';
const ONLY = process.argv[3] ?? '';

// A new profile, so the welcome screen is skipped. Everything else starts empty and is filled in through the app.
const seed = {
  v: 2,
  profile: { sex: 'f', age: 32, heightCm: 162, startKg: 74, goalKg: 64, activity: 1.55, pace: 0.5, diet: 'veg' },
  prefs: { crash: false }, // asked and answered: the question about error reports would lie over the first screen
};

/** Shows the dishes of Meals or what is saved. There is a button only to the one that is not on show. */
const part = (k) => async (p) => { const b = p.locator(`[data-act="msec"][data-k="${k}"]`); if (await b.count()) await b.click(); await p.waitForTimeout(400); };
/** Types into the search of Meals, which a round button opens. */
const find = (q) => async (p) => { if (!(await p.locator('#exq').count())) await p.click('[data-act="exfind"]'); await p.fill('#exq', q); await p.waitForTimeout(600); };
/** Each step opens one screen or sheet; `close` says how to leave it again. */
const STEPS = [
  { name: 'today', go: '#today' },
  { name: 'food sheet', go: '#today', open: '.tabs .add', close: true },
  { name: 'food sheet with results', go: '#today', open: '.tabs .add', then: async (p) => { await p.fill('#fq', 'dal'); await p.waitForTimeout(800); }, close: true },
  { name: 'the amount of a food', go: '#today', open: '.tabs .add', then: async (p) => { await p.fill('#fq', 'dal'); await p.waitForTimeout(800); await p.click('#fres .ri >> nth=0'); await p.waitForTimeout(500); }, close: true },
  { name: 'food label', go: '#today', open: '.tabs .add', then: async (p) => { await p.click('#sheet [data-act="fmode"][data-k="custom"] >> nth=0'); await p.waitForTimeout(400); }, close: true },
  { name: 'today with food', go: '#today', prep: async (p) => { await p.click('.tabs .add'); await p.waitForTimeout(400); await p.fill('#fq', 'egg'); await p.waitForTimeout(800); await p.click('#fres [data-act="ftake"] >> nth=0'); await p.waitForTimeout(300); await p.click('#sheet [data-act="fput"]'); await p.waitForTimeout(400); } },
  { name: 'macros sheet', go: '#today', open: '[data-act="nutri"][data-k="m"]', close: true },
  { name: 'micronutrients sheet', go: '#today', open: '[data-act="nutri"][data-k="n"]', close: true },
  { name: 'a nutrient', go: '#today', open: '[data-act="nutri"][data-k="n"]', then: async (p) => { await p.click('[data-act="nutr"][data-k="calcium"]'); await p.waitForTimeout(500); }, close: true },
  { name: 'food log sheet', go: '#today', open: '.hero .htop[data-act="foodlog"]', close: true },
  { name: 'edit food sheet', go: '#today', open: '[data-act="entry"] >> nth=0', close: true },
  { name: 'water sheet', go: '#today', open: '[data-act="h2oopen"]', close: true },
  { name: 'weight sheet', go: '#today', open: '[data-act="wopen"]', close: true },
  { name: 'steps sheet', go: '#today', open: '[data-act="stopen"]', close: true },
  { name: 'today, meal closed', go: '#today', prep: async (p) => { await p.click('.mealp [data-act="mealopen"] >> nth=0'); await p.waitForTimeout(300); } },
  { name: 'explore', go: '#meals', prep: part('explore') },
  { name: 'a dish', go: '#meals', open: '.xdish.on', then: async (p) => { await p.click('#sheet [data-act="dsave"]'); await p.waitForTimeout(400); }, close: true },
  { name: 'how you eat sheet', go: '#meals', open: '[data-act="exeats"]', close: true },
  { name: 'dish search', go: '#meals', prep: find('paneer') },
  { name: 'dish search, left out', go: '#meals', prep: find('egg') },
  { name: 'dish search, nothing found', go: '#meals', prep: find('paratha') },
  { name: 'a list of dishes', go: '#meals', prep: async (p) => { await find('')(p); await p.click('[data-act="dishes"] >> nth=0'); await p.waitForTimeout(600); } },
  { name: 'saved', go: '#meals', prep: part('saved') },
  { name: 'a saved dish', go: '#meals', open: '[data-act="ownopen"] >> nth=0', close: true },
  { name: 'train', go: '#train' },
  { name: 'train, a kind', go: '#train', open: '[data-act="kindopen"] >> nth=1', close: true },
  { name: 'train, a ready workout', go: '#train', open: '[data-act="kindopen"] >> nth=1', then: async (p) => { await p.click('#sheet .wlist [data-act="wkopen"] >> nth=0'); await p.waitForTimeout(500); }, close: true },
  { name: 'train, a new workout', go: '#train', open: '[data-act="wknew"]', then: async (p) => { await p.click('#sheet [data-act="exmus"] >> nth=0'); await p.waitForTimeout(400); await p.click('#sheet [data-act="wkpick"] >> nth=0'); await p.waitForTimeout(300); await p.click('#sheet .fput [data-act="wkpicked"]'); await p.waitForTimeout(400); }, close: true },
  { name: 'train, a line typed', go: '#train', prep: async (p) => { await p.click('[data-act="trfind"]'); await p.waitForTimeout(300); await p.fill('#view [data-exq]', 'bench 40 3x8'); await p.waitForTimeout(400); } },
  { name: 'train, logged with a line', go: '#train', prep: async (p) => { await p.click('[data-act="linelog"]'); await p.waitForTimeout(500); } },
  { name: 'done today sheet', go: '#train', open: '[data-act="daydone"]', close: true },
  { name: 'train, exercises', go: '#train', prep: async (p) => { await p.click('[data-act="trfind"]'); await p.waitForTimeout(400); } },
  { name: 'an exercise and its sets', go: '#train', prep: async (p) => { await p.click('[data-act="exmus"] >> nth=0'); await p.waitForTimeout(400); }, open: '[data-act="exshow"] >> nth=0', then: async (p) => { await p.click('[data-act="expart"] >> nth=1'); await p.waitForTimeout(400); }, close: true },
  { name: 'train, history', go: '#train', prep: async (p) => { await p.click('[data-act="trtoday"]'); await p.waitForTimeout(300); await p.click('[data-act="trpart"][data-k="progress"]'); await p.waitForTimeout(500); } },
  { name: 'train, a day before', go: '#train', prep: async (p) => { await p.click('.cday:not(.off) >> nth=0'); await p.waitForTimeout(400); } },
  { name: 'find an exercise sheet', go: '#train', open: '[data-act="picknew"]', then: async (p) => { await p.fill('#sheet [data-exq]', 'bench'); await p.waitForTimeout(400); await p.click('#sheet [data-act="exto"] >> nth=0'); await p.waitForTimeout(300); }, close: true },
  { name: 'a workout of the plan sheet', go: '#train', open: '[data-act="sess"] >> nth=1', close: true },
  { name: 'workout', go: '#train', prep: async (p) => { await p.evaluate(() => (location.hash = '#progress')); await p.waitForTimeout(300); await p.evaluate(() => (location.hash = '#train')); await p.waitForTimeout(400); await p.click('#view [data-act="wkstart"]'); await p.waitForTimeout(500); } },
  { name: 'workout, set ticked', go: '#train', prep: async (p) => { await p.click('.sgo [data-act="tickset"]'); await p.waitForTimeout(300); } },
  { name: 'change exercise sheet', go: '#train', open: '[data-act="exchg"] >> nth=0', close: true },
  { name: 'programme editor', go: '#train', prep: async (p) => { await p.evaluate(() => (location.hash = '#progress')); await p.waitForTimeout(300); await p.evaluate(() => (location.hash = '#train')); await p.waitForTimeout(400); }, open: '.wswipe [data-act="wkopen"] >> nth=0', then: async (p) => { await p.click('#sheet [data-act="progedit"]'); await p.waitForTimeout(500); }, close: true, optional: true },
  { name: 'progress', go: '#progress' },
  ...['body', 'food', 'activity'].map((k) => ({ name: `progress, ${k}`, go: '#progress', prep: async (p) => { await p.click(`[data-act="pgpart"][data-k="${k}"]`); await p.waitForTimeout(400); } })),
  { name: 'measurements sheet', go: '#progress', prep: async (p) => { await p.click('[data-act="pgpart"][data-k="body"]'); await p.waitForTimeout(400); }, open: '[data-act="tapeopen"] >> nth=0', close: true },
  { name: 'settings', go: '#settings' },
  { name: 'settings, profile', go: '#settings?profile' },
  { name: 'settings, targets', go: '#settings?targets' },
  { name: 'settings, goals', go: '#settings?goals' },
  { name: 'settings, habits', go: '#settings?habits' },
  { name: 'settings, app', go: '#settings?app' },
  { name: 'settings, data', go: '#settings?data' },
  { name: 'settings, about', go: '#settings?about' },
  { name: 'pro sheet', go: '#settings?about', open: '[data-act="pro"]', close: true },
];

const browser = await chromium.launch();
let total = 0;
const focusProblems = [];
/** Goes through every screen. */
async function look() {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, bypassCSP: true, isMobile: true, hasTouch: true });
  await ctx.addInitScript(
    (s) => {
      if (!localStorage.getItem('cutto90.state')) localStorage.setItem('cutto90.state', s);
    },
    JSON.stringify(seed),
  );
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000); // a button that is not there is a fault to say, not to wait for
  p.on('pageerror', (e) => console.log(`  page error: ${e.message}`));
  await p.goto(BASE + '/#today');
  await p.waitForTimeout(900);
  for (const s of STEPS.filter((s) => s.go.includes(ONLY) || s.name.includes(ONLY))) {
    if (!(await p.evaluate((h) => location.hash === h, s.go))) {
      await p.evaluate((h) => (location.hash = h), s.go);
      await p.waitForTimeout(500);
    }
    try {
      if (s.prep) await s.prep(p);
      if (s.open) {
        const el = p.locator(s.open).first();
        if (s.optional && !(await el.count())) continue;
        await el.click({ timeout: 3000 });
        await p.waitForTimeout(450);
      }
      if (s.then) await s.then(p);
    } catch (e) {
      total++; // a screen that was not looked at is no screen without faults
      console.log(`  ${s.name}: could not open (${e.message.split('\n').slice(0, 4).join(' ')})`);
      await p.keyboard.press('Escape'); // or its sheet lies over every screen after it
      continue;
    }
    // A message half-way through fading out has next to no contrast: look once nothing moves.
    await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((done) => setTimeout(done, 1000))]));
    await p.addScriptTag({ content: axeSrc });
    const res = await p.evaluate(async () => {
      // A message caught while it fades is as pale as that moment: it is looked at in full.
      document.querySelectorAll('.toast').forEach((t) => t.style.setProperty('animation', 'none'));
      document.querySelectorAll('.toast').forEach((t) => t.style.setProperty('opacity', '1'));
      // eslint-disable-next-line no-undef
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 40).map((n) => `${n.target.join(' ')}  ${n.failureSummary.split('\n').slice(1, 2).join('').trim()}`) }));
    });
    const tag = s.name;
    if (res.length) {
      console.log(`\n${tag}`);
      for (const v of res) {
        total++;
        console.log(`  [${v.impact}] ${v.id}: ${v.help}`);
        v.nodes.forEach((n) => console.log(`      ${n}`));
      }
    }
    if (s.open && s.close) {
      // A sheet takes focus when it opens, and Tab stays inside it: the screen behind is inert.
      const inside = await p.evaluate(() => !!document.activeElement?.closest?.('#sheet'));
      let tabOut = false;
      for (let i = 0; i < 25 && !tabOut; i++) {
        await p.keyboard.press('Tab');
        // The Undo on a message stays within reach on purpose, above the sheet; anything else out there is a leak.
        tabOut = await p.evaluate(() => { const a = document.activeElement; return !!a && a !== document.body && !a.closest('#sheet, #toastbox'); });
      }
      if (!inside) focusProblems.push(`${s.name}: focus did not move into the sheet`);
      if (tabOut) focusProblems.push(`${s.name}: Tab left the sheet for the screen behind`);
    }
    if (s.close) {
      // Close with Escape, as a keyboard or switch user would, and check focus went back to the opener.
      const opener = await p.evaluate(() => {
        const a = document.activeElement;
        return a && a !== document.body ? a.outerHTML.slice(0, 80) : null;
      });
      await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      const back = await p.evaluate(() => {
        const a = document.activeElement;
        return { body: !a || a === document.body, inSheet: !!a?.closest?.('#sheet'), html: a?.outerHTML?.slice(0, 80) };
      });
      if (back.body || back.inSheet) focusProblems.push(`${tag}: focus after closing went to ${back.body ? 'the page body' : back.html} (sheet focus was ${opener})`);
    }
  }
  await ctx.close();
}
await look();
await browser.close();
if (focusProblems.length) {
  console.log('\nFocus after a sheet closes');
  focusProblems.forEach((f) => console.log('  ' + f));
}
console.log(`\n${total} rule failures, ${focusProblems.length} focus problems`);
process.exit(total || focusProblems.length ? 1 : 0);
