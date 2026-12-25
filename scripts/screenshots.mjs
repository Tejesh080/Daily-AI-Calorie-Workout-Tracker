// Screenshots of the current app for the README, docs/screenshots and the store listing. Builds a believable sample
// account from the real food database (five weeks into a cut: two weeks of meals, three weeks of workouts, daily
// weigh-ins, water and steps), then drives the app in Chromium at phone size at 7:40 pm and saves 1080 x 2160 JPEGs
// (Play accepts up to 2:1; as a PNG the fine grain of the page makes one of them 2.5 MB). There are two sample accounts:
//
//   world (default): everyday foods people know everywhere (oats, chicken, salmon, Greek yogurt), the meal plan and
//                    shopping list in dollars, in Sydney's time zone. Written to docs/screenshots/ for the README.
//   india (--india): a veg cut on Indian food (paneer, dal, roti, idli), the veg plan and rupees, in India's time
//                    zone. Written to docs/screenshots/india/ for the Play Store listing.
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/screenshots.mjs [http://localhost:4173] [--india] [--only=03-log-food,16-log-food-dark]
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found). Writes the pictures and a
// README.md gallery next to them. Retake both sets after any visible design change.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ARGS = process.argv.slice(2);
const BASE = ARGS.find((a) => !a.startsWith('--')) || 'http://localhost:4173';
const SET = ARGS.includes('--india') ? 'india' : 'world';
const ONLY = ARGS.find((a) => a.startsWith('--only='))?.slice(7).split(','); // retake just these screens

// ---------- the sample account ----------
const db = JSON.parse(readFileSync('public/foods.json', 'utf8'));
const rows = new Map(db.f.map((r) => [String(r[0]), r]));
function food(id) {
  const r = rows.get(String(id));
  if (!r) throw new Error(`Food ${id} is no longer in public/foods.json: pick another for the sample meals`);
  const [fid, name, src, v, portions, tags] = r;
  const f = { id: fid, name, src, v, portions: portions.slice(0, 4) };
  if (tags) {
    f.diet = tags[0];
    if (tags.includes('j')) f.jain = true;
  }
  return f;
}
const forGrams = (f, g) => f.v.map((x) => (x == null ? null : (x * g) / 100));

// Workouts come from the built-in programme, read from its source so the sample never drifts from the app.
const wsrc = readFileSync('src/data/workouts.ts', 'utf8');
const literal = (name, end) => {
  const start = wsrc.indexOf('= {', wsrc.indexOf(`export const ${name}`)) + 2;
  return wsrc.slice(start, wsrc.indexOf(end, start) + 1);
};
const PROG = Function(`return ${literal('PROG', '};')}`)();
const ORDER = Function(`return ${wsrc.match(/export const ORDER = (\[[^\]]*\])/)[1]}`)();

const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const weekday = (d) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 is Monday, as in the app
const wobble = (n) => Math.sin(n * 12.9898) * 0.5; // the same "random" numbers on every run

// [meal, food id, grams, time] for four days that repeat, and for today at 7:40 pm: breakfast, lunch and a snack
// logged, dinner still to come. Every id must be in public/foods.json.
const ACCOUNTS = {
  // A non-veg cut at about 2,050 to 2,150 kcal and 150 to 170 g protein, from foods people know everywhere.
  world: (() => {
    const OATS = 2708489, MILK = 2705387, BLUEB = 2709275, STRAWB = 2709283, GREEK = 2705424, BANANA = 2709224, EGG = 2707154,
      SCRAMBLED = 2707205, TOAST = 2707710, AVOCADO = 2709223, CHICKEN = 2705968, RICE = 2708408, BROCCOLI = 2709645,
      SALMON = 2706286, POTATO = 2709524, APPLE = 2709215, ALMONDS = 2707489, PB = 172470, LATTE = 2710386, WRAP = 2707825,
      GREENS = 2709792, HUMMUS = 2707402, PASTA = 2708357, MEATSAUCE = 2706470, TUNA = 2706311, OLIVE = 2710186;
    return {
      out: 'docs/screenshots',
      tz: 'Australia/Sydney',
      lang: 'en-AU',
      who: 'a 29-year-old five weeks into a cut, eating everyday foods',
      diet: 'nonveg',
      currency: 'AUD',
      days: [
        [['b', OATS, 60, '07:40'], ['b', MILK, 250, '07:40'], ['b', BLUEB, 75, '07:40'], ['b', EGG, 100, '07:45'], ['b', LATTE, 240, '08:10'],
          ['l', CHICKEN, 150, '12:50'], ['l', RICE, 200, '12:50'], ['l', BROCCOLI, 155, '12:50'],
          ['s', GREEK, 170, '16:15'], ['s', BANANA, 126, '16:15'], ['s', ALMONDS, 20, '16:15'],
          ['d', SALMON, 140, '19:30'], ['d', POTATO, 230, '19:30'], ['d', GREENS, 70, '19:30']],
        [['b', SCRAMBLED, 150, '08:00'], ['b', TOAST, 66, '08:00'], ['b', AVOCADO, 75, '08:00'], ['b', LATTE, 240, '08:05'],
          ['l', WRAP, 71, '13:00'], ['l', CHICKEN, 180, '13:00'], ['l', GREENS, 35, '13:00'], ['l', HUMMUS, 30, '13:00'],
          ['s', GREEK, 245, '16:30'], ['s', APPLE, 200, '16:30'],
          ['d', PASTA, 220, '19:45'], ['d', MEATSAUCE, 260, '19:45'], ['d', GREENS, 35, '19:45']],
        [['b', GREEK, 245, '07:45'], ['b', OATS, 40, '07:45'], ['b', BLUEB, 150, '07:45'], ['b', BANANA, 126, '07:45'], ['b', LATTE, 240, '08:00'],
          ['l', TUNA, 150, '12:45'], ['l', TOAST, 66, '12:45'], ['l', AVOCADO, 50, '12:45'], ['l', GREENS, 35, '12:45'],
          ['s', APPLE, 200, '16:00'], ['s', PB, 32, '16:00'],
          ['d', CHICKEN, 180, '19:30'], ['d', POTATO, 285, '19:30'], ['d', OLIVE, 10, '19:30'], ['d', BROCCOLI, 155, '19:30']],
        [['b', EGG, 150, '07:50'], ['b', TOAST, 66, '07:50'], ['b', BANANA, 126, '07:55'], ['b', LATTE, 240, '07:55'],
          ['l', CHICKEN, 150, '13:10'], ['l', RICE, 200, '13:10'], ['l', BROCCOLI, 155, '13:10'],
          ['s', GREEK, 170, '16:20'], ['s', STRAWB, 150, '16:20'], ['s', ALMONDS, 20, '16:20'],
          ['d', SALMON, 140, '19:40'], ['d', RICE, 150, '19:40'], ['d', GREENS, 70, '19:40']],
      ],
      today: [['b', OATS, 60, '07:40'], ['b', MILK, 250, '07:40'], ['b', BLUEB, 75, '07:40'], ['b', EGG, 100, '07:45'], ['b', LATTE, 240, '08:10'],
        ['l', CHICKEN, 150, '12:50'], ['l', RICE, 200, '12:50'], ['l', BROCCOLI, 155, '12:50'],
        ['s', GREEK, 170, '16:15'], ['s', STRAWB, 150, '16:15'], ['s', ALMONDS, 20, '16:15']],
      search: 'salmon', // every row a plain USDA food; the salmon logged before is first, at last time's amount
      detail: ['salmon', 'Salmon, baked or grilled'], // all 29 nutrients known
      captions: {
        '03-log-food': 'Search over 13,000 foods; what you ate before comes first, and the + logs your usual amount in one tap',
        '06-nutrients': 'Vitamins and minerals for the day, each against a daily target',
        '08-meals': 'Dishes to look through, by meal, protein or calories',
        '13-shop': 'A grocery list for the week’s meal plan',
      },
    };
  })(),
  // A veg cut at about 2,200 kcal and 120 to 160 g protein, mostly from paneer, Greek yogurt, dal and sprouts.
  india: (() => {
    const POHA = 9000002, CHAI = 9000009, ROTI = 'i-ASC096', DAL = 9000012, MOONG = 9000013, RAJMA = 9000000, RICE = 2708402, BHURJI = 9000017,
      PALAK = 2709631, IDLI = 'i-ASC144', SAMBAR = 'i-ASC167', PANEER = 'n-L003', GREEK = 2705423, PCHEELA = 'i-BFP047', MCHEELA = 'i-BFP046', SPROUTS = 2709871;
    return {
      out: 'docs/screenshots/india',
      tz: 'Asia/Kolkata',
      lang: 'en-IN', // dates as an Indian phone shows them (09/12/2026): the date box follows the browser's language
      who: 'a 29-year-old veg user five weeks into a cut',
      diet: 'veg',
      currency: 'INR',
      days: [
        [['b', PCHEELA, 212, '08:10'], ['b', CHAI, 150, '08:15'], ['l', ROTI, 72, '13:20'], ['l', DAL, 200, '13:20'], ['l', BHURJI, 150, '13:20'], ['l', GREEK, 300, '13:25'], ['s', SPROUTS, 115, '17:05'], ['d', PANEER, 120, '20:30'], ['d', PALAK, 200, '20:30'], ['d', ROTI, 72, '20:30']],
        [['b', IDLI, 100, '08:30'], ['b', SAMBAR, 257, '08:30'], ['b', GREEK, 300, '08:35'], ['l', RAJMA, 250, '13:10'], ['l', RICE, 120, '13:10'], ['l', PANEER, 120, '13:10'], ['s', CHAI, 150, '17:00'], ['d', MCHEELA, 227, '20:15'], ['d', BHURJI, 150, '20:15'], ['d', GREEK, 150, '20:20']],
        [['b', PCHEELA, 212, '08:00'], ['b', GREEK, 200, '08:05'], ['l', ROTI, 72, '13:30'], ['l', DAL, 200, '13:30'], ['l', PANEER, 150, '13:30'], ['l', GREEK, 250, '13:35'], ['s', SPROUTS, 115, '16:45'], ['d', PALAK, 200, '20:40'], ['d', ROTI, 72, '20:40'], ['d', BHURJI, 150, '20:40']],
        [['b', POHA, 200, '08:00'], ['b', GREEK, 300, '08:05'], ['b', CHAI, 150, '08:05'], ['l', ROTI, 72, '13:30'], ['l', MOONG, 200, '13:30'], ['l', PANEER, 150, '13:30'], ['s', SPROUTS, 115, '16:45'], ['d', DAL, 200, '20:40'], ['d', RICE, 100, '20:40'], ['d', BHURJI, 150, '20:40']],
      ],
      today: [['b', PCHEELA, 212, '08:10'], ['b', CHAI, 150, '08:15'], ['l', ROTI, 72, '13:20'], ['l', DAL, 200, '13:20'], ['l', BHURJI, 100, '13:20'], ['l', GREEK, 300, '13:25'], ['s', CHAI, 150, '17:00'], ['s', SPROUTS, 115, '17:00']],
      search: 'paneer', // IFCT paneer first, then Indian dishes
      detail: ['dal tadka', 'Dal tadka'],
      captions: {
        '03-log-food': 'Search over 13,000 foods, Indian dishes first; the + logs your usual amount in one tap',
        '06-nutrients': 'Vitamins and minerals for the day against Indian (ICMR-NIN) targets',
        '08-meals': '218 veg dishes, sized to your calories',
        '13-shop': 'A grocery list for the week’s meal plan',
      },
    };
  })(),
};
const P = ACCOUNTS[SET];
const OUT = P.out;
const TZ = P.tz;
const today = new Date().toLocaleDateString('en-CA', { timeZone: TZ });
// The time zone's offset from UTC on a day, in ms (daylight saving included).
function offset(d) {
  const t = Date.parse(`${d}T12:00:00Z`);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(t))
      .map((x) => [x.type, x.value]),
  );
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - t;
}
const at = (d, hm) => Date.parse(`${d}T${hm}:00Z`) - offset(d);

let nextBench = 0; // the bench press weight to type in the workout: last time's plus 2.5 kg
function sampleState() {
  const days = {}, used = {}, recent = [], weights = {}, lifts = {};
  let n = 0;
  const log = (d, meals) => {
    days[d] = { e: [] };
    for (const [slot, id, g, hm] of meals) {
      const f = food(id), t = at(d, hm);
      days[d].e.push({ id: `s${n++}`, slot, name: f.name, fid: f.id, g, v: forGrams(f, g), t });
      used[String(f.id)] = [(used[String(f.id)]?.[0] ?? 0) + 1, g, t];
      const i = recent.findIndex((x) => x.id === f.id);
      if (i >= 0) recent.splice(i, 1);
      recent.unshift(f);
    }
  };
  for (let k = -13; k <= -1; k++) if (k !== -5) log(addDays(today, k), P.days[(k + 13) % P.days.length]);
  log(today, P.today);
  for (let k = -13; k <= 0; k++) {
    const d = addDays(today, k);
    days[d] ??= { e: [] };
    days[d].st = k === 0 ? 7820 : Math.round(8200 + wobble(k) * 5000);
    days[d].w = k === 0 ? 1750 : 2000 + Math.round(wobble(k + 3) * 2) * 250;
  }
  for (let k = -35; k <= 0; k++) if (k % 5 !== 2) weights[addDays(today, k)] = Math.round((88 - 0.1 * (35 + k) + wobble(k) * 0.7) * 10) / 10;

  // About three weeks of the 4-day rotation on Monday, Tuesday, Thursday and Friday, getting a little stronger.
  const KG = { bench: 55, row: 50, ohp: 14, pulldown: 45, lateral: 6, pushdown: 20, curl: 10, squat: 70, rdl: 60, legpress: 120, legcurl: 35, calf: 60, plank: 0, incline: 18, pullup: 0, cablerow: 45, facepull: 15, hammer: 10, deadlift: 90, bss: 12, hipthrust: 70, knee: 0 };
  const STEP = { bench: 2.5, row: 2.5, pulldown: 2.5, squat: 2.5, rdl: 2.5, legpress: 5, deadlift: 5, hipthrust: 5, cablerow: 2.5 };
  const gymDates = [];
  for (let k = -23; k <= -1; k++) if ([0, 1, 3, 4].includes(weekday(addDays(today, k)))) gymDates.push(addDays(today, k));
  // Start the rotation so the last one done was Lower body B: the next is Upper body A, with the barbell bench press first,
  // so the workout screen shows plates for each side, reps left and the rest timer.
  let r = (ORDER.length - (gymDates.length % ORDER.length)) % ORDER.length;
  for (const d of gymDates) {
    const day = ORDER[r % ORDER.length], times = Math.floor(r / ORDER.length);
    r++;
    const plan = PROG[day].x.map((x) => [...x]);
    const ex = {};
    for (const [key, sets, range] of plan) {
      const [lo, hi] = range.match(/\d+/g).map(Number);
      ex[key] = Array.from({ length: sets }, (_, i) => ({
        kg: KG[key] ? KG[key] + (STEP[key] ?? 0) * times : '',
        r: /s$/.test(range) ? 40 : Math.max(lo, (hi ?? lo) - (i >= 2 ? 1 : 0)),
        ok: 1,
        ...(i === 0 && !/s$/.test(range) ? { rir: 2 } : {}),
      }));
    }
    lifts[`w${d}`] = { id: `w${d}`, day, date: d, ex, plan, name: PROG[day].n, t0: at(d, '18:30'), t1: at(d, '19:35'), done: 1 };
  }
  const benches = Object.values(lifts).filter((s) => s.ex.bench).length;
  nextBench = KG.bench + STEP.bench * benches;
  return {
    v: 2,
    profile: { sex: 'm', age: 29, heightCm: 175, startKg: 88, goalKg: 78, activity: 1.55, pace: 0.5, diet: P.diet },
    targets: { kcal: 2240, protein: 156, carbs: 264, fat: 62, fibre: 30 },
    prefs: { plan: true, gymDays: [0, 1, 3, 4], haptics: true, currency: P.currency, crash: false, stepGoal: 10000, waterGoal: 2500 },
    mealplan: { from: addDays(today, -5) }, // the app's plan, which they started
    days, weights, myFoods: [], recent: recent.slice(0, 30), used,
    shop: { items: [], have: {}, trim: false, checked: '2026-11-24' }, // the date the starter list prices were checked
    lifts, active: null, prep: {},
  };
}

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
  await p.locator('[data-act="start"]').first().click();
  await pause(p, 600);
  const kg = p.locator('input[data-set$="|0|kg"]').first();
  await kg.fill(String(nextBench));
  await kg.blur();
  await pause(p, 300);
  await p.locator('.chk[data-act="tickset"]').first().click();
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
    await p.click('[data-act="msec"][data-k="explore"]');
    await p.locator('.xcard').first().waitFor();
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
  ['13-shop', P.captions['13-shop'], async (p) => {
    await go(p, '#shop');
    await p.locator('[data-act="splan"]').first().click();
    await pause(p, 600);
    for (let i = 0; i < 3; i++) await p.locator('#view .si .chk').nth(i).click();
    await p.evaluate(() => scrollTo(0, 0));
  }],
  ['17-meal-plan', 'A meal plan if you want one: swap any dish, and only what you log counts', async (p) => {
    await go(p, '#meals');
    await p.click('[data-act="msec"][data-k="plan"]');
    await p.locator('.dsh').first().waitFor();
    await pause(p, 600);
  }],
  ['14-today-dark', 'Today in dark mode', async (p) => go(p, '#today'), 'dark'],
  ['15-workout-dark', 'A workout in dark mode', workout, 'dark'],
  ['16-log-food-dark', 'Food search in dark mode', search, 'dark'],
];

mkdirSync(OUT, { recursive: true });
const seed = JSON.stringify(sampleState());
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
