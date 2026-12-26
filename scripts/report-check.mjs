// Error reports, tried on the finished website: says yes to them, makes the app fail once with personal words in the fault,
// and waits until Sentry has taken the report. Run it from the Actions tab (Error report check) after a change to how reports
// are made, then look at the report in Sentry: it has to name src/app.ts and its line, and hold no address and no place.
//
//   node scripts/report-check.mjs [https://calsandreps.vercel.app]
//
// Playwright is the one installed on the machine (NODE_PATH=$(npm root -g) if it is not found).
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'https://calsandreps.vercel.app';
const PERSONAL = 'Paneer tikka of Ravi Kumar, 84.5 kg, ravi@example.com';
const save = { v: 2, profile: { sex: 'm', age: 31, heightCm: 171, startKg: 84.5, goalKg: 76, activity: 1.55, pace: 0.5, diet: 'veg' }, prefs: { crash: true } };

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  // The save goes in from a page that is not the app, so that the app finds it when it starts.
  await page.goto(`${url}/privacy.html`);
  await page.evaluate(
    (s) =>
      new Promise((done, no) => {
        const q = indexedDB.open('cutto90', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('kv');
        q.onerror = () => no(q.error);
        q.onsuccess = () => {
          const t = q.result.transaction('kv', 'readwrite');
          t.objectStore('kv').put(s, 'state');
          t.oncomplete = () => (q.result.close(), done());
        };
      }),
    save,
  );
  const reporter = page.waitForResponse((r) => /\/assets\/crash-sdk-[\w-]+\.js$/.test(r.url()), { timeout: 20_000 });
  await page.goto(`${url}/#today`);
  await page.waitForSelector('#view .hero');
  await reporter;
  await page.waitForTimeout(500);
  const taken = page.waitForResponse((r) => r.request().method() === 'POST' && /\/envelope\//.test(r.url()), { timeout: 20_000 });
  // The app scrolls to the top when a screen opens, and finds this in the place of the browser's own function.
  await page.evaluate((words) => ((window.scrollTo = words), (location.hash = '#train')), PERSONAL);
  const answer = await taken,
    sent = answer.request().postData() ?? '',
    report = JSON.parse(sent.split('\n')[2]);
  console.log(JSON.stringify(report, null, 1));
  const leaked = PERSONAL.split(/[ ,]+/).filter((w) => w.length > 2 && sent.includes(w));
  if (!answer.ok()) throw new Error(`Sentry answered ${answer.status()}`);
  if (leaked.length) throw new Error(`In the report: ${leaked.join(', ')}`);
  if (!report.debug_meta?.images?.length) throw new Error('The report has no id of its files, so it cannot be read');
  console.log(`\nSentry took the report ${report.event_id} from ${report.release}, ${report.environment}.`);
} finally {
  await browser.close();
}
