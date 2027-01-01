// Drives the debug APK on an Android emulator and saves full-screen screenshots and logs, to catch what only
// goes wrong inside the Android app: status bar and gesture bar overlap, the on-screen keyboard, the phone's dark setting,
// the splash screen and the back button. Run by .github/workflows/android-check.yml; read the artifact it uploads.
import { _android as android } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { answerQuestions } from './welcome.mjs';

const OUT = process.env.OUT || 'emu-out';
const PKG = 'com.calsandreps.app';
// The check runs as two parts, each on its own freshly booted emulator (see .github/workflows/android-check.yml):
// 'main' is every screen, the phone set to dark and the phone held sideways, 'bigtext' is the narrowest page and large text. The second
// part does only the setup it needs (the onboarding and the seeded history), so an emulator that has run for 10 minutes
// never has to take the text size.
const main = process.env.PART !== 'bigtext';
mkdirSync(OUT, { recursive: true });
const lines = [];
let lastNote = Date.now();
const note = (s) => {
  lines.push(s);
  lastNote = Date.now();
  console.log(s);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// On 23 December 2026 an Android 16 emulator stopped answering after the display size was changed, and the check
// waited 36 minutes without a word, until the job's time limit. A run that works is never silent for more than about
// 75 seconds, and waiting for the emulator to settle takes 4 minutes at most, so 6 minutes of silence means nothing
// more will come: say what was going on and stop.
const QUIET_MIN = 6;
let doing = 'starting';
setInterval(() => {
  if (Date.now() - lastNote < QUIET_MIN * 60 * 1000) return;
  console.log(`NOTHING HAPPENED FOR ${QUIET_MIN} MINUTES while ${doing}. The emulator or the app's page stopped answering. That is the test machine, not the app, unless the same step stops every time.`);
  process.exit(2);
}, 15000).unref();

const [device] = await android.devices({ omitDriverInstall: true });
device.setDefaultTimeout(45000);
let n = 0;
const failedSteps = [];
// If the emulator itself goes away, nothing after it can work. Stop at once with one clear line rather than fail
// every later step, so a dead emulator costs seconds and not the rest of the job's time limit.
function stopIfGone(e) {
  if (!/Device is closed/.test(String(e?.message ?? e))) return;
  const before = failedSteps.length ? ` Steps that failed before that: ${failedSteps.join(', ')}.` : '';
  console.log(`THE EMULATOR WENT AWAY after ${n} screenshots. That is the test machine, not the app.${before}`);
  process.exit(2);
}
const sh = async (c) => {
  try {
    return String(await device.shell(c));
  } catch (e) {
    note(`shell failed (${c}): ${String(e?.message ?? e).split('\n')[0]}`);
    stopIfGone(e);
    return '';
  }
};
note(`device ${device.model()} sdk ${(await sh('getprop ro.build.version.sdk')).trim()} webview ${(await sh("dumpsys webviewupdate | grep -m1 'Current WebView package'")).trim()}`);

async function shot(name, fast = false) {
  if (!main && name.startsWith('main-')) return; // setup for large text, already shown by the main part
  const f = `${OUT}/${String(++n).padStart(2, '0')}-${name}.png`;
  // The emulator draws in software and lags behind the page; wait for the page to paint a fresh frame first.
  // With a time limit: a page that has stopped drawing never answers, and the picture then shows that it has.
  if (page && !fast) await Promise.race([page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))))), sleep(4000)]).catch(() => {});
  if (!fast) await sleep(1500);
  await device.screenshot({ path: f }).catch((e) => {
    stopIfGone(e);
    throw e;
  });
  note(`shot ${f}`);
}
/** Only the steps with these words in their name (several with commas), and the set-up they need: for one fault, in minutes (the `only` input of the workflow). */
const ONLY = (process.env.ONLY ?? '').split(',').map((w) => w.trim()).filter(Boolean);
async function step(name, fn) {
  if (ONLY.length && !ONLY.some((w) => name.includes(w)) && !['onboarding', 'seed'].includes(name)) return;
  doing = `on the step "${name}"`;
  try {
    await fn();
  } catch (e) {
    failedSteps.push(name);
    // The first line says what, the next ones why: what covers the button, or that it never appeared. Playwright keeps
    // that part in `log`; the end of it is what it was still waiting for.
    const why = Array.isArray(e?.log) ? e.log : [];
    note(`STEP FAILED ${name}: ${[...String(e?.message ?? e).split('\n').slice(0, 14), ...(why.length > 24 ? [...why.slice(0, 12), '...', ...why.slice(-12)] : why)].join('\n    ')}`);
    stopIfGone(e);
    await whyFailed();
  }
}
// What the phone was doing when a step failed, to tell an app problem from a stalled emulator: the window in front
// (a system dialog, or the app), whether the keyboard was up, how many frames the page drew in one second (none
// means the WebView stopped drawing), and the load on the machine. Over that second it also watches the page
// height and the last element tapped: if either keeps changing, Playwright's "wait until it stops moving" can
// never finish, for example while the keyboard keeps opening and closing.
async function whyFailed() {
  const front = (await sh('dumpsys window | grep -m1 mCurrentFocus')).trim() || 'no window in front';
  const keyboard = (await sh('dumpsys input_method | grep -m1 mInputShown')).trim() || 'keyboard state unknown';
  const watched = await Promise.race([
    page?.evaluate((sel) => new Promise((res) => {
      let frames = 0;
      const heights = new Set();
      const tops = new Set();
      const el = sel ? document.querySelector(sel) : null;
      const tick = () => {
        frames++;
        heights.add(Math.round(visualViewport?.height ?? innerHeight));
        if (el) tops.add(Math.round(el.getBoundingClientRect().top));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      setTimeout(() => {
        const a = document.activeElement;
        const box = el ? el.getBoundingClientRect() : null;
        const sheet = document.querySelector('#sheet .sheet-h, #sheet h2');
        res(`${location.hash || 'no tab'}, ${sheet ? `sheet open: ${sheet.textContent.trim().slice(0, 60)}` : 'no sheet open'}; frames drawn in 1 s: ${frames}; page heights seen: ${[...heights].join(', ')}; ` +
          (sel ? (el ? `${sel} at top ${[...tops].join(', ')}, ${Math.round(box.width)}x${Math.round(box.height)}, ${getComputedStyle(el).visibility}` : `${sel} not in the page`) : 'nothing tapped yet') +
          `; focus on ${a ? a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') : 'nothing'}`);
      }, 1000);
    }), lastSel) ?? Promise.resolve('no page'),
    sleep(5000).then(() => 'no answer within 5 s'),
  ]).catch((e) => `could not ask (${String(e?.message ?? e).split('\n')[0]})`);
  const load = (await sh('cat /proc/loadavg')).trim();
  note(`  at that moment: ${front}; ${keyboard}; ${watched}; load ${load}`);
}

// Words broken in two and numbers cut off, as the phone itself draws them. Android's text size and display size make the
// letters bigger and the page narrower than a browser on a desk shows ("Remov / e", "9,88 / 9 steps": tests/narrow.test.ts).
// They are collected, so one of them does not stop the step it is found in, and fail the run at the end.
const broken = [];
async function whole(name) {
  const bad = await page.evaluate(() => {
    const root = document.querySelector('#sheet > :not(.out) .sheet-p') ?? document.body;
    const out = new Set();
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      const e = n.parentElement;
      if (!n.data.trim() || !e.getClientRects().length || e.closest('.sr,.wkw,[aria-hidden=true],svg,script,style')) continue;
      for (const m of n.data.matchAll(/[\p{L}\d][\p{L}\d'’.,]*/gu)) {
        if (m[0].length < 2 || m[0].length > 24) continue;
        const r = document.createRange();
        r.setStart(n, m.index);
        r.setEnd(n, m.index + m[0].length);
        const tops = [...r.getClientRects()].filter((q) => q.width > 0.5).map((q) => q.top);
        if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 6) out.add(`"${m[0]}" is broken in two`);
      }
      const cs = getComputedStyle(e);
      if (cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && e.scrollWidth > e.clientWidth + 1 && !/auto|scroll/.test(cs.overflowX)) out.add(`"${n.data.trim().slice(0, 40)}" is cut off`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) out.add('the page scrolls sideways');
    return [...out];
  });
  for (const b of bad) {
    broken.push(`${name}: ${b}`);
    note(`BROKEN TEXT ${name}: ${b}`);
  }
}

// Show the on-screen keyboard even though the emulator also has a hardware keyboard.
await sh('settings put secure show_ime_with_hard_keyboard 1');
// Emulator system apps sometimes stop responding; don't let their dialogs cover the app.
await sh('settings put global hide_error_dialogs 1');
await sh('am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS');
await sh('cmd uimode night no');
// A just-booted emulator keeps starting system apps for a minute or two, and changing the text size or dark mode
// makes every app redraw. Launching the app into that starves it and Android reports it as not responding, so
// wait for broadcasts to settle and the load to drop first.
async function settle(why) {
  await sh('timeout 240 am wait-for-broadcast-idle');
  for (let i = 0; i < 60; i++) {
    const load = parseFloat((await sh('cat /proc/loadavg')).split(' ')[0]);
    if (!(load >= 4)) break;
    if (i % 10 === 0) note(`waiting for the emulator to settle (${why}), load ${load}`);
    await sleep(5000);
  }
  note(`load ${why}: ${(await sh('cat /proc/loadavg')).trim()}`);
}
await settle('before start');
await sh('logcat -c');
// Record the device log on the test machine from here on, so the lines from just before an emulator dies are
// kept for scripts/device-check-failed.sh even when the emulator no longer answers.
const live = spawn('adb', ['logcat', '-v', 'threadtime'], { stdio: ['ignore', 'pipe', 'ignore'] });
live.on('error', (e) => note(`could not record the device log: ${e.message}`));
live.stdout.pipe(createWriteStream(`${OUT}/logcat-live.txt`));
live.unref();
process.on('exit', () => live.kill());

// Records errors, rejected promises and every toast the app shows, from the first line of the page.
const WATCH = `window.__seen = [];
addEventListener('error', (e) => __seen.push('error: ' + (e.error && e.error.stack || e.message)));
addEventListener('unhandledrejection', (e) => __seen.push('rejection: ' + (e.reason && e.reason.stack || e.reason)));
addEventListener('DOMContentLoaded', () => {
  const box = document.getElementById('toastbox');
  if (box) new MutationObserver(() => { const t = box.textContent.trim(); if (t) __seen.push('toast: ' + t); }).observe(box, { childList: true, subtree: true });
});`;
async function seen(label) {
  const s = await page.evaluate(() => window.__seen ?? ['(watcher missing)']).catch((e) => [`(could not read: ${e.message})`]);
  note(`seen ${label}: ${JSON.stringify(s)}`);
}

let page = null;
let lastPid = null;
// Playwright can keep a closed WebView in its list for a moment, so remember which ones have closed.
const closedViews = new WeakSet();
function liveViews() {
  const views = device.webViews().filter((w) => w.pkg() === PKG);
  for (const w of views) {
    if (!w.__watched) {
      w.__watched = true;
      w.once('close', () => closedViews.add(w));
    }
  }
  return views.filter((w) => !closedViews.has(w));
}
// After a restart, wait for a WebView from the new process; after a hiccup, any open one will do.
async function freshWebView(newProcess) {
  for (let i = 0; i < 60; i++) {
    const wv = liveViews().find((w) => !newProcess || w.pid() !== lastPid);
    if (wv) {
      try {
        const p = await wv.page();
        if (p.isClosed()) {
          closedViews.add(wv);
          continue;
        }
        lastPid = wv.pid();
        return p;
      } catch (e) {
        note(`WebView ${wv.pid()} not ready: ${e.message.split('\n')[0]}`);
      }
    }
    await sleep(500);
  }
  throw new Error('The app did not start a new WebView within 30 seconds');
}
// After a dropped connection, the same WebView may already show a new page; otherwise find another WebView.
async function reattach() {
  for (let i = 0; i < 20; i++) {
    const other = page && page.context().pages().find((p) => !p.isClosed());
    if (other) return other;
    if (liveViews().length) break;
    await sleep(500);
  }
  return freshWebView(false);
}
async function launch(label) {
  doing = `starting the app (${label})`;
  await sh(`am force-stop ${PKG}`);
  await sleep(800);
  await sh(`am start -n ${PKG}/.MainActivity`);
  await sleep(450);
  await shot(`${label}-splash`, true);
  await sleep(5000);
  // The emulator's WebView sometimes drops its debugging connection during start-up, and a busy emulator can
  // stop the app as "not responding". Try again rather than stop; start the app again if it is no longer running.
  for (let attempt = 1; ; attempt++) {
    try {
      if (attempt > 1 && !(await sh(`pidof ${PKG}`)).trim()) {
        note(`launch ${label}: the app is not running, starting it again`);
        await settle('before restart');
        await sh(`am start -n ${PKG}/.MainActivity`);
        await sleep(6000);
        lastPid = null;
      }
      page = attempt === 1 ? await freshWebView(true) : await reattach();
      page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') note(`console.${m.type()}: ${m.text()}`);
      });
      page.on('pageerror', (e) => note(`pageerror: ${e.message}`));
      await page.waitForSelector('#view > *:not(.boot)', { timeout: 20000 });
      if (attempt === 1) await shot(`${label}-first-screen`);
      // Reload once with the watcher in place so start-up errors are caught too.
      await page.addInitScript(WATCH);
      await page.reload();
      await page.waitForSelector('#view > *:not(.boot)', { timeout: 20000 });
      break;
    } catch (e) {
      if (attempt >= 3) throw e;
      note(`launch ${label}, attempt ${attempt}: ${e.message.split('\n')[0]}. Trying again.`);
      await sleep(2000);
    }
  }
  await sleep(1500);
  await seen(`${label} start`);
}

// Where the WebView sits on screen, in device pixels, from the accessibility tree. On a busy emulator the
// dump can fail, so keep the last box found: taps only need its top-left corner, which does not move.
let lastBox = null;
async function webviewBox() {
  for (let i = 0; i < (lastBox ? 2 : 6); i++) {
    const xml = await sh('rm -f /sdcard/u.xml; timeout 25 uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml');
    const m = xml.match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (m) return (lastBox = { x: +m[1], y: +m[2], w: +m[3] - +m[1], h: +m[4] - +m[2] });
    await sleep(2000);
  }
  if (lastBox) return lastBox;
  throw new Error('WebView not found in the accessibility tree');
}
/** A real finger tap on an element, so Android opens the keyboard the way it does for a person. */
let lastSel = '';
/** `seen`: something that shows for a few seconds only. Go on as soon as it is there, not when the phone says that it has tapped. */
async function tap(sel, seen = '') {
  lastSel = sel;
  const el = page.locator(sel).first();
  await el.scrollIntoViewIfNeeded();
  // An element can be inside the screen yet under the fixed tab bar, and then a finger lands on the bar
  // (a Today tab link) instead. Put it in the middle of its scroll area, and check what is under the finger.
  await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await sleep(300);
  const b = await el.boundingBox();
  if (!b) throw new Error(`no box for ${sel}`);
  const under = await el.evaluate((e, [x, y]) => {
    const h = document.elementFromPoint(x, y);
    return !h ? 'nothing' : e.contains(h) ? '' : h.outerHTML.slice(0, 100);
  }, [b.x + b.width / 2, b.y + b.height / 2]);
  if (under) throw new Error(`a tap on ${sel} would land on ${under}`);
  const dpr = await page.evaluate(() => devicePixelRatio);
  const wv = await webviewBox();
  const tapped = sh(`input tap ${Math.round(wv.x + (b.x + b.width / 2) * dpr)} ${Math.round(wv.y + (b.y + b.height / 2) * dpr)}`);
  if (!seen) return void (await tapped, await sleep(1200));
  const from = Date.now();
  await page.waitForSelector(seen, { timeout: 15000 });
  const there = Date.now();
  return { came: there - from, done: tapped.then(() => Date.now() - there) };
}
/**
 * Waits until the page draws without a stop for a second, at most 20 s. A slow emulator is still reading the food list long
 * after a restart, and a finger or a click then waits behind that (26 December 2026: twice on Android 35, on a machine that
 * took a third longer for everything). It makes no step pass that would fail on a phone that is not busy.
 */
async function calm() {
  const ms = await page.evaluate(
    () =>
      new Promise((done) => {
        const t0 = performance.now();
        let quiet = t0,
          last = t0;
        const look = (now) => {
          if (now - last > 150) quiet = now;
          last = now;
          if (now - quiet >= 1000 || now - t0 > 20000) done(Math.round(now - t0));
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );
  if (ms > 3000) note(`the page was busy for ${ms - 1000} ms`);
}
/**
 * Runs `fn` and writes down what the page went through meanwhile: taps, messages that came and went, and every stretch in
 * which nothing was drawn. A message with a button is there for five seconds; if the page stood still for them, nobody could
 * have tapped it, and that is a fault of the app or of the emulator which "Timeout exceeded" does not tell.
 */
async function recorded(fn) {
  await page.evaluate(() => {
    const at = performance.now(),
      seen = (window.__rec = []),
      say = (t) => seen.push(`${Math.round(performance.now() - at)} ${t}`),
      box = document.querySelector('#toastbox');
    for (const k of ['pointerdown', 'pointercancel', 'click']) addEventListener(k, (e) => say(`${k} on ${e.target?.closest?.('[data-act]')?.dataset.act ?? e.target?.className}`), { capture: true });
    new MutationObserver((m) => m.forEach((x) => (x.addedNodes.forEach((n) => say(`message: ${n.textContent}`)), x.removedNodes.forEach((n) => say(`message gone: ${n.textContent}`))))).observe(box, { childList: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => seen.push(`${Math.round(e.startTime - at)} the code ran for ${Math.round(e.duration)} ms`))).observe({ entryTypes: ['longtask'] });
    let last = at;
    const frame = () => {
      const now = performance.now();
      if (now - last > 250) seen.push(`${Math.round(last - at)} nothing drawn for ${Math.round(now - last)} ms`);
      last = now;
      if (now - at < 60_000) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  try {
    return await fn();
  } finally {
    note(`what the page went through (ms): ${await page.evaluate(() => __rec.join(' | ')).catch((e) => e.message)}`);
  }
}
/** Pulls a row to the left with a real finger, as a person does. */
async function pullLeft(sel) {
  lastSel = sel;
  const el = page.locator(sel).first();
  await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await sleep(400);
  await calm();
  const b = await el.boundingBox(),
    dpr = await page.evaluate(() => devicePixelRatio),
    wv = await webviewBox(),
    x = (k) => Math.round(wv.x + (b.x + b.width * k) * dpr),
    y = Math.round(wv.y + (b.y + b.height / 2) * dpr);
  // What reaches the page while the finger is down, and whether the screen is drawn again under it: without this a pull that
  // does nothing (26 December 2026) looks the same whoever is at fault, the emulator or the app.
  await page.evaluate(() => {
    const say = (t) => __pull.push(`${Math.round(performance.now() - __pullAt)} ${t}`);
    window.__pull = [];
    window.__pullAt = performance.now();
    if (window.__pullOn) return;
    window.__pullOn = true;
    for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'contextmenu', 'dragstart'])
      addEventListener(k, (e) => say(`${k} ${Math.round(e.clientX ?? e.changedTouches?.[0]?.clientX ?? -1)},${Math.round(e.clientY ?? e.changedTouches?.[0]?.clientY ?? -1)} ${e.target?.isConnected ? '' : 'GONE '}${(e.target?.className?.baseVal ?? e.target?.className) || e.target?.nodeName}`), { capture: true, passive: true });
    addEventListener('scroll', () => say('scroll'), { capture: true, passive: true });
    new MutationObserver(() => say('DRAWN AGAIN')).observe(document.querySelector('#view'), { childList: true });
  });
  await sh(`input swipe ${x(0.8)} ${y} ${x(0.15)} ${y} 350`);
  await sleep(1000);
  if (await page.locator('.swp.on .swb').count()) return true;
  note(`a pull from ${Math.round(b.x + b.width * 0.8)},${Math.round(b.y + b.height / 2)} did nothing. What reached the page: ${(await page.evaluate(() => __pull.join(' | '))) || 'nothing'}`);
  return false;
}
/** Takes an open row back with a finger that starts on its buttons, in the middle of the screen, where it was not heard until 27 December 2026. */
async function pushBack(sel) {
  const b = await page.locator(sel).first().boundingBox(),
    dpr = await page.evaluate(() => devicePixelRatio),
    wv = await webviewBox(),
    x = (k) => Math.round(wv.x + (b.x + b.width * k) * dpr),
    y = Math.round(wv.y + (b.y + b.height / 2) * dpr);
  await sh(`input swipe ${x(0.6)} ${y} ${x(0.9)} ${y} 300`);
  await sleep(1000);
  if (await page.locator('.swp.on').count()) throw new Error('A finger from the middle of the screen did not take the row back');
  if (await page.locator('#sheet .sheet-p').count()) throw new Error('Taking the row back opened something');
}
/** Micronutrients: all of them, one of them, and the phone's own button one step back at a time. */
async function micronutrients(pre) {
  await go('today');
  await tap('.hero [data-act=nutri][data-k=n]');
  await sleep(900);
  await shot(`${pre}-micronutrients`);
  await whole(`${pre} micronutrients`);
  await page.locator('.mts.named').evaluate((e) => e.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await sleep(500);
  await shot(`${pre}-micronutrients-minerals`);
  for (const k of ['calcium', 'sodium']) {
    await tap(`[data-act=nutr][data-k=${k}]`);
    await sleep(900);
    await shot(`${pre}-micronutrient-${k}`);
    await whole(`${pre} ${k}`);
    await back();
    if (!(await page.locator('#sheet .mts').count())) throw new Error('Back did not lead from the nutrient to all of them');
  }
  await back();
  if (await page.locator('#sheet > :not(.out) .sheet-p').count()) throw new Error('Back did not close Micronutrients');
}
const back = async () => {
  await sh('input keyevent 4');
  await sleep(1000);
};
// Puts the keyboard away with Back, as a person does. mInputShown turns true as soon as the keyboard is asked for. On a
// slow emulator it is still on its way then, so Back found nothing to put away and went to the app, which closed its
// sheet. So first wait until the page has made room for the keyboard (body.kbd, src/keyboard.ts).
const hideKeyboard = async () => {
  if (!(await sh('dumpsys input_method | grep -m1 mInputShown')).includes('true')) return;
  const up = () => page.evaluate(() => document.body.classList.contains('kbd'));
  for (let i = 0; i < 25 && !(await up()); i++) await sleep(200);
  if (!(await up())) note('the keyboard was asked for, but the page did not make room for it in 5 s');
  const sheetOpen = async () => (await page.locator('#sheet .sheet-p').count()) > 0;
  const open = await sheetOpen();
  await back();
  if (open && !(await sheetOpen())) throw new Error('Back closed the sheet, not only the keyboard');
};
async function metrics(label) {
  const m = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(probe);
    const ps = getComputedStyle(probe);
    const r = {
      href: location.href,
      inner: `${innerWidth}x${innerHeight}`,
      visual: visualViewport ? `${Math.round(visualViewport.width)}x${Math.round(visualViewport.height)}` : 'none',
      dpr: devicePixelRatio,
      dark: matchMedia('(prefers-color-scheme: dark)').matches,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      capTop: cs.getPropertyValue('--safe-area-inset-top').trim(),
      capBottom: cs.getPropertyValue('--safe-area-inset-bottom').trim(),
      capSides: `${cs.getPropertyValue('--safe-area-inset-left').trim()} ${cs.getPropertyValue('--safe-area-inset-right').trim()}`,
      envTop: ps.paddingTop,
      envBottom: ps.paddingBottom,
      bg: getComputedStyle(document.body).backgroundColor,
      fontSize: getComputedStyle(document.body).fontSize,
      overflowX: document.documentElement.scrollWidth > innerWidth,
    };
    probe.remove();
    return r;
  });
  note(`metrics ${label}: ${JSON.stringify(m)}`);
}
/** Closes whatever is open, as a person does: Back goes one step at a time (from a food to the list it was found in), and what was not saved asks once. */
const closeAll = async () => {
  for (let i = 0; i < 6 && (await page.locator('#sheet .sheet-p').count()); i++) {
    const leave = page.locator('#sheet [data-act=ediscard]');
    if (await leave.count()) await leave.first().click();
    else await back();
    await sleep(500);
  }
};
const go = async (hash) => {
  await closeAll();
  await page.evaluate((h) => {
    location.hash = h;
    scrollTo(0, 0);
  }, hash);
  await sleep(1100);
};
const bottom = async () => {
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await sleep(700);
};

// A meal on Today is a plate with its name and its calories. Tapped, its foods are on the page to be tapped, one meal at a time.
async function openMeal(slot) {
  const head = `#view .mealp [data-act=mealopen][data-k=${slot}]`;
  if ((await page.getAttribute(head, 'aria-expanded')) !== 'true') await page.click(head);
  await sleep(500);
}
/** The meal that has a photo of the person's own: after a restart none is open. */
async function openMealWithPhoto() {
  for (const slot of ['b', 'l', 's', 'd']) {
    if (await page.locator('#view button.mpic').count()) return;
    if (await page.locator(`#view .mealp [data-act=mealopen][data-k=${slot}]`).count()) await openMeal(slot);
  }
}

// A meal of several foods is one line with one name: a tap opens its foods, and Edit meal changes all of it.
async function mealInOneLine(name) {
  await go('today');
  await openMeal('l');
  const row = '#view [data-act=dish] >> nth=0';
  await page.click(row);
  await sleep(700);
  await page.locator('#view .dfoods').first().evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await shot(`${name}-meal-open`);
  await whole(`${name} meal open`);
  await page.click('#view [data-act=dishedit] >> nth=0');
  await sleep(900);
  await shot(`${name}-edit-meal`);
  await whole(`${name} edit meal`);
  await back();
  if (await page.locator('#sheet .sheet-p').count()) throw new Error('Back did not close Edit meal, though nothing was changed');
  await page.click(row);
}
// Settings is a list, and every line of it opens a part. With `wayBack` each is opened with a finger and left with the phone's
// own way back: one step to the list, the next to the screen that Settings was opened from.
async function settingsParts(name, wayBack = false) {
  const at = () => page.evaluate(() => `${location.hash}${document.querySelector('.setrow') ? ' list' : ''}`);
  for (const k of ['profile', 'targets', 'goals', 'habits', 'app', 'data', 'about']) {
    if (wayBack) {
      await go('today');
      await go('settings');
      await tap(`.setrow[href="#settings?${k}"]`);
    } else await go(`settings?${k}`);
    await shot(`${name}-settings-${k}`);
    await whole(`${name} settings, ${k}`);
    if (!wayBack) continue;
    await back();
    if ((await at()) !== '#settings list') throw new Error(`Back from the part ${k} led to ${await at()}`);
  }
  if (!wayBack) return;
  await back();
  if ((await at()) !== '#today') throw new Error(`Back from Settings led to ${await at()}`);
}
// The two parts of Train, a kind of workout, a ready one with its exercises, a day that is over, and the search with the keyboard up.
async function trainParts(name) {
  await go('train');
  await tap('#view [data-act=kindopen] >> nth=1');
  await sleep(700);
  await shot(`${name}-train-kind`);
  await whole(`${name} train, a kind`);
  await tap('#sheet .wlist [data-act=wkopen] >> nth=0');
  await sleep(700);
  await shot(`${name}-train-workout`);
  await whole(`${name} train, a workout`);
  await back(); // to the kind
  if (!(await page.locator('#sheet .wlist').count())) throw new Error('Back from a workout did not lead to its kind');
  await back();
  if (await page.locator('#sheet .sheet-p').count()) throw new Error('Back did not close the kind');
  await page.click('[data-act=trpart][data-k=progress]');
  await sleep(700);
  await shot(`${name}-train-progress`);
  await whole(`${name} train progress`);
  await page.click('#view .cday:not(.off) >> nth=0');
  await sleep(600);
  await shot(`${name}-train-day-before`);
  await whole(`${name} train, a day before`);
  await go('today');
  await go('train');
  await sleep(500);
  await shot(`${name}-train-day`);
  await whole(`${name} train day`);
  await tap('#view [data-act=trfind]');
  await page.waitForSelector('#view [data-exq=lib]', { timeout: 8000 });
  await page.fill('#view [data-exq=lib]', 'bench 40 3x8');
  await page.waitForSelector('#view [data-act=linelog]', { timeout: 8000 });
  await shot(`${name}-train-find`);
  await hideKeyboard();
  await whole(`${name} train, a line typed`);
  await back();
  if (!(await page.locator('#view .tnext, #view .nextup').count())) throw new Error('Back did not lead from the search to the first page of Train');
}
// The workout editor: a line for each exercise, and a tap opens one to its boxes. Nothing in it is changed.
async function workoutEditor(name) {
  await go('train');
  await tap('#view .wswipe [data-act=wkopen] >> nth=0');
  await sleep(700);
  await tap('#sheet [data-act=progedit]');
  await shot(`${name}-editor`);
  await whole(`${name} editor`);
  await tap('#sheet [data-act=pexopen] >> nth=1');
  const open = await page.evaluate(() => [...document.querySelectorAll('#sheet [data-act=pexopen]')].map((e) => e.getAttribute('aria-expanded') === 'true'));
  if (!open[1] || open.filter(Boolean).length !== 1) throw new Error(`A tap on the second exercise left these open: ${JSON.stringify(open)}`);
  await shot(`${name}-editor-open`);
  await whole(`${name} editor, opened`);
  await back();
  if (await page.locator('#sheet .sheet-p').count()) throw new Error('Back did not close the workout editor');
}
// Meals is left on Saved when that was used last: its back button leads to the dishes.
async function dishesPart() {
  if (await page.locator('[data-act=msec][data-k=explore]').count()) await page.click('[data-act=msec][data-k=explore]');
}
// Every part of Meals and every sheet of it: with one part on the screen, a word broken in two in the other went unseen.
async function mealsParts(name) {
  const look = async (what) => {
    await sleep(700);
    await shot(`${name}-${what}`);
    await whole(`${name} ${what}`);
  };
  await go('meals');
  await dishesPart();
  await page.waitForSelector('.xlook', { timeout: 15000 });
  await look('explore');
  // The button under the dish on show adds it with one tap of a real finger, says so, and Undo takes it back. A tile
  // brings another dish on show until one is found that is not added yet.
  for (let i = 1; !(await page.locator('#xadd [data-act=dadd]').count()) && i < 8; i++) {
    await page.click(`.xpick [data-act=exdish][data-k="${i}"]`);
    await sleep(500);
  }
  await tap('#xadd [data-act=dadd]');
  await sleep(500);
  if (!(await page.locator('#xadd .xdone').count())) throw new Error('Add under a dish did not add it');
  await page.click('.toast-undo');
  await sleep(500);
  if (!(await page.locator('#xadd [data-act=dadd]').count())) throw new Error('Undo did not take the dish back');
  await page.click('[data-act=exeats]');
  await look('how-you-eat');
  await back();
  await bottom();
  await look('explore-bottom');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#view .xdish.on');
  await page.waitForSelector('#sheet .dgives', { timeout: 15000 });
  // A dish that is logged has no box for the amount until "Add again" is tapped.
  if (await page.locator('#sheet [data-act=dmore]').count()) {
    if (await page.locator('#sheet #dg').count()) throw new Error('A logged dish has a box for the amount beside Edit');
    await look('dish-logged');
    await page.click('#sheet [data-act=dmore]');
  }
  await page.click('#sheet [data-act=dserv][data-k="1"]');
  await look('dish');
  await page.click('#sheet [data-act=dsave]'); // for Saved below
  await back();
  await tap('[data-act=exfind]');
  await tap('#exq');
  await page.keyboard.type('paneer');
  await sleep(900);
  await shot(`${name}-dish-search-keyboard`);
  await hideKeyboard();
  await look('dish-search');
  await back(); // closes the search, and does not leave Meals
  if (!(await page.locator('.xlook').count())) throw new Error('Back did not go from the search to all dishes');
  await page.click('[data-act=dishes] >> nth=0');
  await look('dishes');
  await back();
  await page.click('[data-act=msec][data-k=saved]');
  await look('saved');
  await back(); // goes to the dishes, and does not leave Meals
  if (!(await page.locator('.xlook').count())) throw new Error('Back did not go from Saved to the dishes');
}
// The four parts of Progress and the sheet for measurements, logged once and taken out again.
async function progressParts(name) {
  await go('progress');
  for (const k of ['over', 'body', 'food', 'activity']) {
    await page.click(`[data-act=pgpart][data-k=${k}]`);
    await sleep(700);
    await shot(`${name}-progress-${k}`);
    await whole(`${name} progress ${k}`);
    await bottom();
    await shot(`${name}-progress-${k}-bottom`);
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await page.click('[data-act=pgpart][data-k=body]');
  await page.click('[data-act=tapeopen] >> nth=0');
  await sleep(600);
  await shot(`${name}-measurements`);
  await whole(`${name} measurements`);
  await page.fill('form[data-form=tape] input[name=waist]', '92.5');
  await page.click('button[form=tform]');
  await page.waitForSelector('.tprows .lift', { timeout: 8000 });
  await whole(`${name} progress body, measured`);
}
// The day goes over its calorie target: the card turns red before the person's eyes, once, and stays red.
async function overTheTarget(name) {
  await go('today');
  await page.click('[data-act=quickadd]');
  await sleep(1000);
  await page.click('#sheet [data-act=fmode][data-k=quick] >> nth=0');
  await sleep(700);
  await page.fill('form[data-form=quick] input[name=name]', 'Wedding buffet');
  await page.fill('form[data-form=quick] input[name=kcal]', '2600');
  await page.evaluate(() => {
    window.__card = [];
    let last = '';
    const t0 = performance.now();
    const look = () => {
      const c = document.querySelector('.hero')?.className ?? 'no card';
      if (c !== last) window.__card.push(`${Math.round(performance.now() - t0)} ms ${(last = c)}`);
      if (performance.now() - t0 < 12000) requestAnimationFrame(look);
    };
    look();
  });
  await page.click('form[data-form=quick] button.btn');
  await sleep(5000);
  note(`over the target, ${name}: the card was ${await page.evaluate(() => window.__card.join(' > '))}`);
  const card = await page.evaluate(() => ({ cls: document.querySelector('.hero')?.className ?? '', old: document.querySelectorAll('.hero .hwas').length, says: document.querySelector('.hero')?.innerText.replace(/\s+/g, ' ').slice(0, 120) }));
  await shot(`${name}-over-target`);
  await whole(`${name} over the target`);
  if (!/\bover\b/.test(card.cls) || /\bcross\b/.test(card.cls) || card.old) throw new Error(`the card did not settle in red: ${JSON.stringify(card)}`);
}

/**
 * Past the start page. Google is the only way in (owner, 28 December 2026), and an emulator has no Google account: the check says what the
 * app says itself once somebody is signed in, "go to the first question". What follows is a phone with a log that is in no account.
 */
async function pastTheStartPage() {
  const ways = await page.$$eval('form[data-form=welcome] button', (l) => l.filter((b) => b.getClientRects().length).map((b) => b.innerText.trim()));
  if (ways.join() !== 'Continue with Google') throw new Error(`The start page offers something else than Google: ${ways.join(', ')}`);
  await page.evaluate(() => {
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    Object.assign(b.dataset, { act: 'wstep', k: '1' });
    document.querySelector('form[data-form=welcome]').append(b);
    b.click();
    b.remove();
  });
}

// ---------- 1. First launch and the first questions ----------
await launch('main-first');
await shot('main-welcome');
await metrics('welcome');
await step('onboarding', async () => {
  await pastTheStartPage();
  await answerQuestions(page, {}, async (k) => {
    await sleep(600);
    await shot(`main-welcome-${k}`);
    if (k !== 2) return;
    await tap('input[name=age]');
    await shot('main-welcome-keyboard');
    await hideKeyboard();
  });
  await sleep(1500);
});
await shot('main-today-empty');
await step('a log in no account', async () => {
  if (!/Sign in to keep your log/.test(await page.innerText('#view'))) throw new Error('Today does not say how to keep a log that is in no account');
  await page.click('[data-act=homelater]'); // for a week, so for the rest of this check
  await sleep(600);
});
await metrics('today');
await step('today bottom', async () => {
  await bottom();
  await shot('main-today-empty-bottom');
});

if (main) {
// ---------- 2. Food search and the keyboard ----------
await step('food search', async () => {
  await go('today');
  await tap('[data-act=logslot]');
  await shot('main-search-open');
  await tap('#fq');
  await shot('main-search-keyboard');
  // 0x0 is no text box at all: no mic, no swiping, no corrections (captureInput in capacitor.config.ts).
  const box = (await sh('dumpsys input_method | grep -o "inputType=0x[0-9a-fA-F]*"')).match(/0x[0-9a-f]+/gi) ?? [];
  note(`what the keyboard is told about the search box: ${box.join(' ')}`);
  if (!box.some((x) => Number(x) > 0)) throw new Error('the keyboard is not told that this is a text box, so its mic is off');
  await sh('input text dal');
  await sleep(2500);
  await shot('main-search-typed');
  await hideKeyboard();
  await page.click('#fres .ri >> nth=0');
  await sleep(1000);
  await shot('main-food-detail');
  await tap('#fg');
  await shot('main-food-grams-keyboard');
  await hideKeyboard();
  await back();
  await shot('main-after-back-from-sheet');
});

// ---------- 3. The + and the weight sheet ----------
await step('the + opens the log sheet', async () => {
  await go('today');
  await tap('[data-act=quickadd]');
  await shot('main-add');
  // A food on the thali is not logged yet: Back asks first, and leaves with a second tap.
  await page.click('#sheet .fcell .fmain >> nth=0');
  await sleep(900);
  await shot('main-add-taken');
  await back();
  await shot('main-add-leave');
  await page.click('#sheet [data-act=ediscard]');
  await sleep(600);
  if (await page.locator('#sheet .sheet-p').count()) throw new Error('the log sheet is still open after Leave');
});
await step('weigh-in on Today', async () => {
  await go('today');
  await tap('[data-act=wopen]');
  await tap('form[data-form=wsheet] input[name=kg]');
  await shot('main-weighin-keyboard');
  await hideKeyboard();
  await back();
});

await seen('onboarding, search, quick add');
}

// ---------- 4. Seed a realistic 6 weeks of history ----------
await step('seed', async () => {
  // A dish for each of the four meals is added with the button under it on Meals. The first tap comes
  // straight after the welcome, while the app still reads its food list: on a very slow emulator the page took longer than
  // the 2.5 s the other taps get (Android 36 at large text, 22 December), and no meal was logged at all.
  const t0 = Date.now();
  await go('meals');
  await page.waitForSelector('#xadd button', { timeout: 20000 });
  for (const k of ['b', 'l', 's', 'd']) {
    // Not one of them may be missing: a button that logs nothing was once hidden by a copy of the first meal.
    await page.click(`[data-act=exmeal][data-k=${k}]`, { timeout: 12000 });
    await page.click('#xadd [data-act=dadd]', { timeout: 12000 });
    await page.waitForSelector('#xadd .xdone', { timeout: 8000 });
    if (k === 'b') note(`first dish logged after ${Date.now() - t0} ms`);
  }
  await go('today');
  await sleep(800);
  await page.evaluate(async () => {
    const db = await new Promise((res) => {
      const q = indexedDB.open('cutto90', 1);
      q.onsuccess = () => res(q.result);
    });
    const s = await new Promise((res) => {
      const q = db.transaction('kv').objectStore('kv').get('state');
      q.onsuccess = () => res(q.result);
    });
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = new Date();
    const logged = s.days[iso(t)]?.e ?? [];
    const base = ['b', 'l', 's', 'd'].flatMap((slot) => logged.filter((e) => e.slot === slot));
    if (base.length !== 4) throw new Error(`Logged from Meals: ${base.map((e) => e.slot).join('') || 'nothing'}, not all four meals`);
    for (let i = 1; i <= 45; i++) {
      const d = new Date(t);
      d.setDate(d.getDate() - i);
      const k = iso(d);
      if (i % 9 !== 4) s.days[k] = { e: base.map((e, j) => ({ ...e, id: k + j, v: e.v.map((x) => (x == null ? x : x * (0.86 + ((i * 17) % 9) / 60))) })), steps: i % 3 ? 1 : 0 };
      if (i % 4 !== 2) s.weights[k] = Math.round((98 - (45 - i) * 0.075 + Math.sin(i * 1.3) * 0.35) * 10) / 10;
    }
    // With lunch, a small meal of three foods that was read as one: one line on Today, with one name.
    const kebab = [['Basmati rice', 120, 0.3], ['Seekh kebab', 60, 0.4], ['Naan', 40, 0.25]].map(([name, g, part], i) => ({
      id: `seed-kebab-${i}`, slot: 'l', name, fid: `ai-seed-${i}`, g, t: t.getTime() - 60000 + i, dish: { id: 'seed-dish', n: 'Mixed kebab with rice' },
      v: base[0].v.map((x) => (x == null ? x : x * part)),
    }));
    s.days[iso(t)].e = [...base.filter((e) => e.slot === 'b' || e.slot === 'l'), ...kebab];
    await new Promise((res) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(s, 'state');
      tx.oncomplete = res;
    });
  });
  await page.reload();
  await page.waitForSelector('#view > *:not(.boot)');
  await sleep(1500);
});

if (main) {
// ---------- 5. Every tab, top and bottom ----------
for (const t of ['today', 'meals', 'train', 'progress', 'settings']) {
  await step(`tab ${t}`, async () => {
    await go(t);
    await shot(`main-${t}`);
    await whole(`main ${t}`);
    await bottom();
    await shot(`main-${t}-bottom`);
  });
}
await step('edit a logged food', async () => {
  await go('today');
  await openMeal('l');
  await page.click('[data-act=entry] >> nth=0');
  await sleep(900);
  await shot('main-edit-food');
  await page.evaluate(() => {
    const b = document.querySelector('.sheet-b');
    if (b) b.scrollTop = 5000;
  });
  await shot('main-edit-food-bottom');
  // The date and time boxes open Android's own pickers.
  await tap('.ef input[name=time]');
  await sleep(1500);
  await shot('main-edit-time-picker', true);
  await back();
  await sleep(600);
  if (await page.locator('.esave button').count()) await page.click('.esave button');
  else note('the edit sheet had already closed');
  await sleep(900);
});
await step('a meal in one line', () => mealInOneLine('main'));
await step('another day and the food log', async () => {
  await go('today');
  await page.click('.wk button >> nth=3');
  await sleep(900);
  await shot('main-past-day');
  await page.click('[data-act=foodlog]');
  await sleep(900);
  await shot('main-food-log');
  await back();
  await page.click('[data-act=daytoday]');
  await sleep(600);
  await page.click('[data-act=nutri] >> nth=0');
  await sleep(900);
  await shot('main-nutrition');
  await back();
});
await step('log sheet day chips, date picker and calorie card', async () => {
  await go('today');
  await page.click('[data-act=quickadd]');
  await sleep(1200);
  await tap('#sheet [data-act=fwhen]');
  await sleep(700);
  await shot('main-log-sheet-days');
  // "Another day" is a label over an invisible date box: a real tap on it must open Android's own date picker.
  await tap('#sheet .datechip'); // Today has its own Pick a day chip behind the sheet
  await sleep(1500);
  note(`window in front after tapping Another day: ${(await sh('dumpsys window | grep -m1 mCurrentFocus')).trim()}`);
  await shot('main-log-date-picker', true);
  await back();
  await sleep(600);
  if (await page.locator('#sheet .datechip').count()) await page.click('#sheet [aria-label=Close]');
  await sleep(700);
  await page.click('.hero .htop');
  await sleep(900);
  note(`calorie card opened: ${await page.locator('#sheet-t').innerText()}`);
  await shot('main-calorie-card-food-log');
  await back();
});
await step('Pick a day on Today opens the date picker', async () => {
  await go('today');
  // The chip is a label over an invisible date box, like the log sheet's Another day: a real tap opens Android's picker.
  await tap('.wkpick');
  await sleep(1500);
  note(`window in front after tapping Pick a day: ${(await sh('dumpsys window | grep -m1 mCurrentFocus')).trim()}`);
  await shot('main-pick-a-day-picker', true);
  await back();
  await sleep(600);
});
await step('steps sheet and the Health Connect permission screen', async () => {
  await go('today');
  await page.click('[data-act=stopen]');
  await sleep(1500);
  await shot('main-steps-sheet');
  const btn = page.locator('[data-act=sthcon]');
  note(`Health Connect on this emulator: ${(await btn.count()) ? ((await btn.isDisabled()) ? 'card shown, not available yet' : 'available') : 'no connect card'}`);
  if ((await btn.count()) && !(await btn.isDisabled())) {
    await tap('[data-act=sthcon]');
    await sleep(3500);
    note(`window in front after Connect: ${(await sh('dumpsys window | grep -m1 mCurrentFocus')).trim()}`);
    await shot('main-health-connect-permission', true);
    // Five kinds to read, each because a screen of the app shows it. Asked of Android, not read off the picture.
    const asks = [...new Set((await sh('dumpsys package com.calsandreps.app')).match(/android\.permission\.health\.\w+/g) ?? [])].map((x) => x.split('.').pop()).sort().join(' ');
    if (asks !== 'READ_ACTIVE_CALORIES_BURNED READ_DISTANCE READ_EXERCISE READ_STEPS READ_WEIGHT') throw new Error(`The app asks Health Connect for: ${asks}`);
    await back();
    await sleep(1500);
  }
  if (await page.locator('#sheet [aria-label=Close]').count()) await page.click('#sheet [aria-label=Close]');
  await sleep(600);
});
await step('progress weight keyboard', async () => {
  await go('progress');
  await page.click('[data-act=pgpart][data-k=body]');
  await tap('[data-act=wlog]');
  await sleep(600);
  await tap('form[data-form=wsheet] input[name=kg]');
  await shot('main-progress-weigh-keyboard');
  await hideKeyboard();
  await back();
});
// "Take a photo" opens the phone's camera, not the photo picker. AI logging needs somebody signed in, so the check puts the
// same kind of box on the page and taps it with a real finger.
let shots = 0;
const cameraFiles = async () => ((await sh(`ls /sdcard/Android/data/${PKG}/files/Pictures`)).match(/JPEG_/g) ?? []).length;
await step('camera for a photo', async () => {
  await go('today');
  await sh('pm grant com.calsandreps.app android.permission.CAMERA');
  await page.evaluate(() => {
    const l = document.createElement('label');
    l.id = 'camtest';
    l.style.cssText = 'position:fixed;left:20px;right:20px;top:40vh;height:90px;z-index:99;background:#fff;color:#000';
    l.innerHTML = 'Take a photo<input type="file" accept="image/*" capture="environment" class="sr">';
    document.body.append(l);
  });
  await tap('#camtest');
  let front = '';
  for (let i = 0; i < 20 && !/camera/i.test(front); i++) {
    await sleep(500);
    front = (await sh('dumpsys window | grep -m1 mCurrentFocus')).trim();
  }
  note(`window in front after Take a photo: ${front}`);
  await shot('camera-for-a-photo');
  const opened = /camera/i.test(front);
  for (let i = 0; i < 4 && !(await sh('dumpsys window | grep -m1 mCurrentFocus')).includes('com.calsandreps.app/'); i++) {
    await sh('input keyevent 4');
    await sleep(1200);
  }
  await page.evaluate(() => document.getElementById('camtest')?.remove());
  if (!opened) throw new Error(`Take a photo did not open the camera: ${front}`);
  // What the camera made for the app stays on the phone at full size until the app lets it go (src/photos.ts): the next start does.
  shots = await cameraFiles();
  note(`pictures of the camera in the app's folder: ${shots}`);
});
// A meal logged from a photo keeps it, as a file of the app (src/photos.ts), which no check of the website can see. The person
// signed in and the AI's answer are stand-ins, so nothing is sent and nothing is paid for.
await step('the photo of a meal', async () => {
  // Somebody signed in, as the app knows it from the session on the phone; afterwards nobody again, with nothing left of them.
  const signedIn = (yes) =>
    page.evaluate(
      (yes) =>
        new Promise((res, rej) => {
          if (yes) localStorage.setItem('calsandreps-auth', JSON.stringify({ access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, user: { id: 'check', email: 'check@example.com' } }));
          else localStorage.removeItem('calsandreps-auth');
          const q = indexedDB.open('cutto90', 1);
          q.onerror = () => rej(q.error);
          q.onsuccess = () => {
            const t = q.result.transaction('kv', 'readwrite');
            if (!yes) for (const k of ['sync', 'backup-before-sync']) t.objectStore('kv').delete(k);
            t.oncomplete = () => (q.result.close(), res());
          };
        }),
      yes,
    );
  const again = async () => {
    await page.reload();
    await page.waitForSelector('#view .hero', { timeout: 20000 });
    await sleep(1500);
    await calm();
  };
  const files = () => page.evaluate(() => window.Capacitor.Plugins.Filesystem.readdir({ path: 'photos', directory: 'DATA' }).then((r) => r.files.map((f) => `${f.name} ${f.size}`), () => []));
  const seenAs = (sel) => page.waitForFunction((q) => document.querySelector(q)?.naturalWidth > 0, sel, { timeout: 10000 }).then(() => page.$eval(sel, (i) => `${i.naturalWidth} px from ${i.src.replace(/[a-z0-9]{13}/, '…').slice(0, 90)}`));
  // In place before the app's own code runs, which takes hold of fetch() as it starts: no request may leave the emulator.
  await page.addInitScript(() => {
    const f = window.fetch;
    const item = (name, grams, kcal) => ({ name, search: name, portion: '1 serving', grams, kcal, protein: 9, carbs: 30, fat: 8, from: 'estimate', packaged: false, confidence: 'high' });
    window.fetch = (u, o) => (/supabase\.co/.test(u) && !/ai-food/.test(u) ? Promise.reject(new TypeError('Not in this check')) : String(u).includes('ai-food') ? Promise.resolve(new Response(JSON.stringify(/image/.test(o?.body ?? '') ? { title: 'Dosa with chutney', note: '', left: 9, items: [item('Masala dosa', 180, 320), item('Coconut chutney', 60, 110)] } : { error: 'empty' }), { status: 200 })) : f(u, o));
    window.__aiStandIn = true;
  });
  await go('today');
  await signedIn(true);
  await again();
  if (!(await page.evaluate(() => window.__aiStandIn))) throw new Error('The stand-in for the AI is not in place, so no photo is sent');
  try {
    await page.click('.tabs .add');
    await page.locator('#sheet button', { hasText: 'Photo' }).first().click({ timeout: 20000 });
    await page.waitForSelector('#aifpick', { state: 'attached', timeout: 20000 });
    await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 1600;
      c.height = 1200;
      const x = c.getContext('2d');
      x.fillStyle = '#b5532b';
      x.fillRect(0, 0, 1600, 1200);
      x.fillStyle = '#f3ead8';
      x.arc(800, 600, 420, 0, 7);
      x.fill();
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg'));
      const d = new DataTransfer();
      d.items.add(new File([b], 'plate.jpg', { type: 'image/jpeg' }));
      const i = document.querySelector('#aifpick');
      i.files = d.files;
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForSelector('.aishot.has', { timeout: 15000 });
    await page.click('[data-act=aiask]');
    await page.click('#aiadd', { timeout: 15000 });
    // Both sizes, however slow the emulator is: a restart after a fixed 2.5 s cut the saving off (26 December 2026).
    const from = Date.now();
    while ((await files()).length < 2 && Date.now() - from < 30_000) await sleep(500);
    note(`photo files after adding: ${(await files()).join(', ')} (${((Date.now() - from) / 1000).toFixed(1)} s)`);
    if ((await files()).length < 2) throw new Error('The photo was not saved within 30 s');
    await again();
    await openMealWithPhoto();
    note(`small photo after a restart: ${await seenAs('#view button.mpic img')}`);
    await page.locator('#view button.mpic').first().evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await shot('main-meal-photo');
    await whole('main meal photo');
    await tap('#view button.mpic');
    await sleep(1200);
    note(`large photo: ${await seenAs('.mpl')}`);
    await shot('main-meal-photo-large');
    await whole('main meal photo large');
    await back();
    if (await page.locator('#sheet .sheet-p').count()) throw new Error('Back did not close the photo');
    // The row of that meal pulled to the left: kept as a favourite, deleted, and back with Undo, its photo too.
    const lines = () => page.locator('.served .swp').count(),
      had = await lines();
    if (!(await pullLeft('.served .swpic'))) throw new Error('A finger pulled the row, and no buttons came');
    await shot('main-row-pulled');
    await whole('main row pulled');
    await pushBack('.served .swpic');
    if (!(await pullLeft('.served .swpic'))) throw new Error('After it was taken back, the row could not be pulled again');
    await tap('.swb:nth-child(2)');
    if (!(await pullLeft('.served .swpic'))) throw new Error('After Favourite a finger pulled the row again, and no buttons came');
    // Undo stays for 5 seconds.
    const now = await recorded(async () => {
      const undo = await tap('.swb.del', '.toast-undo'),
        n = await lines();
      note(`Undo was seen ${undo.came} ms after the tap was sent. The phone said that it had tapped ${await undo.done} ms later.`);
      await page.click('.toast-undo', { timeout: 5000 });
      return n;
    });
    if (now !== had - 1) throw new Error('Delete on the pulled row did not take the meal out');
    await sleep(800);
    if ((await lines()) !== had) throw new Error('Undo did not bring the meal back');
    note(`its photo after Undo: ${await seenAs('#view button.mpic img')}`);
    // The log sheet of a meal: the photo for the AI beside the field, and the favourite first among the foods.
    await page.click('.served [data-act=logslot]');
    await page.waitForSelector('#sheet [data-act=logsnap]', { timeout: 8000 });
    if (!(await page.locator('#fres [data-cell^="v:"] [data-act=ftake]').count())) throw new Error('The favourite is not in the log sheet');
    await sleep(700);
    await shot('main-log-sheet-ai');
    await whole('main log sheet with AI');
    await back();
    await page.click('#view button.mpic >> nth=0');
    await page.click('[data-act=photodel]');
    await sleep(700);
    await page.click('[data-act=photodel]');
    // The policy says within a minute. Until 27 December 2026 this looked once, after 1.5 s, and one slow phone still had the large one.
    const asked = Date.now();
    let left = await files();
    while (left.length && Date.now() - asked < 15000) {
      await sleep(500);
      left = await files();
    }
    note(`the photo’s files ${left.length ? 'were still there' : 'were gone'} ${Date.now() - asked} ms after Delete photo`);
    await sleep(700);
    if (left.length) throw new Error(`Delete photo left files behind: ${left.join(', ')}`);
    if (await page.locator('#view button.mpic').count()) throw new Error('The photo is still on Today after Delete photo');
  } finally {
    await signedIn(false);
    await again();
  }
});
await step('micronutrients', () => micronutrients('main'));
await step('meals', () => mealsParts('main'));
await step('progress', () => progressParts('main'));
await step('train', () => trainParts('main'));
await step('workout editor', () => workoutEditor('main'));

// ---------- 6. Training session and rest timer ----------
await step('session', async () => {
  await go('train');
  await page.click('#view [data-act=wkstart]');
  await sleep(1200);
  await shot('main-session');
  const kg = page.locator('.sbox input').first();
  if (await kg.count()) {
    await tap('.sbox input');
    await shot('main-session-keyboard');
    await hideKeyboard();
  }
});

await step('rest timer and the notification permission', async () => {
  // Ticking a set starts a rest. The first rest asks for notifications, so the phone can say when it ends while locked.
  await page.click('.sgo [data-act=tickset]');
  await sleep(1500);
  await shot('main-rest-permission', true);
  await back();
  await sleep(800);
  await shot('main-rest-timer');
});

// The rest and the reminders in Settings go to the phone in the same way (LocalNotifications, no exact alarm), and until 27
// December nothing here had ever seen one arrive. The app is in the background, as with the phone in a pocket.
await step('"Rest over" arrives while the app is in the background', async () => {
  await sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  if (!(await page.locator('#srest [data-act=restadd]').count())) await page.click('.sgo [data-act=tickset]');
  await page.waitForSelector('#srest .srin', { timeout: 5000 });
  const said = async () => (await sh("dumpsys notification --noredact | grep -c 'Rest over'")).trim();
  const left = () => page.evaluate(() => document.querySelector('#srest b')?.textContent.trim() ?? '');
  note(`rest left when the app went to the background: ${await left()}`);
  await sh('input keyevent 3');
  const t0 = Date.now();
  let there = '0';
  while (Date.now() - t0 < 330000 && !(+there > 0)) {
    await sleep(5000);
    there = await said();
  }
  note(`"Rest over" ${+there > 0 ? `arrived after ${Math.round((Date.now() - t0) / 1000)} s` : 'never arrived'}`);
  await shot('rest-over-notification', true);
  await sh(`am start -n ${PKG}/.MainActivity`);
  await sleep(2500);
  if (!(+there > 0)) throw new Error('The phone never said that the rest was over');
});
// What the home screen widget shows is what the app wrote for it, and the same number that Today has.
await step('the numbers of the home screen widget', async () => {
  await go('today');
  await sleep(800);
  const known = /TodayWidget/.test(await sh('dumpsys appwidget | grep TodayWidget'));
  const xml = await sh(`run-as ${PKG} cat shared_prefs/today_widget.xml || su 0 cat /data/data/${PKG}/shared_prefs/today_widget.xml`),
    kcal = xml.match(/name="kcal">([^<]*)</)?.[1] ?? '';
  const today = await page.evaluate(() => document.querySelector('#view .hero')?.textContent.replace(/\s+/g, ' ') ?? '');
  note(`the widget says "${kcal}", known to the phone: ${known}`);
  if (!known) throw new Error('The phone does not know the widget');
  const n = kcal.match(/^[\d,]+/)?.[0];
  await go('train'); // the open workout, where the next step plays a video
  if (!n || !today.includes(n)) throw new Error(`The widget says "${kcal}", Today "${today.slice(0, 80)}"`);
});

/** How fast the page draws with the 3D man on it, and whether he is still there: a phone too slow for him goes back to his two pictures. */
const manSpeed = async (when) =>
  note(`${when}: ${await page.evaluate(() => new Promise((res) => {
    let n = 0;
    const t = performance.now(),
      f = () => {
        n++;
        if (performance.now() - t < 1000) return requestAnimationFrame(f);
        const m = document.querySelector('.manbox'),
          moving = (document.getAnimations?.() ?? []).filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || 'an effect');
        res(`${n} pictures in ${((performance.now() - t) / 1000).toFixed(1)} s, ${!m ? 'no man' : m.querySelector('canvas') ? 'the man is on it' : 'his two pictures'}${moving.length ? `, moving: ${moving.join()}` : ''}`);
      };
    requestAnimationFrame(f);
  }))}`);
await step('technique video', async () => {
  // Videos play through the live website's relay page inside the app, so this needs the site deployed.
  // How to opens the page of the exercise: the 3D man takes the place of his picture, does three reps and stops.
  await page.click('[data-act=exshow]:has-text("How to") >> nth=0');
  const man = await page.waitForSelector('.manbox.on canvas', { timeout: 15000 }).then(() => true, () => false);
  note(`the 3D man on the page of an exercise: ${man ? 'moves' : 'two pictures'}`);
  await sleep(1200);
  await shot('main-exercise');
  await manSpeed('with the exercise open');
  await sleep(3000);
  await manSpeed('3 s later');
  // The glass on his picture brings him closer. A phone that went back to the two pictures has none.
  if (await page.locator('.manbox.on .manzoom').count()) {
    const near = await page.click('.manzoom', { timeout: 5000 }).then(() => page.getAttribute('.manzoom', 'aria-label'), () => 'gone, he went back to his two pictures');
    note(`after a tap on the glass it says: ${near}`);
    await sleep(1200);
    await shot('main-exercise-near');
  }
  await page.click('[data-act=vplay] >> nth=0');
  await sleep(9000);
  note(`video frames: ${JSON.stringify(page.frames().map((f) => f.url()).filter((u) => u && u !== 'about:blank'))}`);
  await shot('main-howto-video');
});

await step('no signal', async () => {
  // A gym without a signal. The app has to know it is offline (ACCESS_NETWORK_STATE), or "Play video" opens an empty box.
  // The check talks to the emulator over USB debugging, so it carries on in airplane mode. The video of the step before is
  // still playing; leaving Train closes it.
  await sh('cmd connectivity airplane-mode enable');
  try {
    await page.waitForFunction(() => !navigator.onLine, null, { timeout: 20000 });
    await go('today');
    await go('train');
    await page.click('[data-act=exshow]:has-text("How to") >> nth=0');
    await manSpeed('opened again');
    const b = page.locator('[data-act=vplay]').first();
    note(`the video button without a signal: ${(await b.innerText()).trim().split('\n')[0]}`);
    await b.click();
    await page.waitForFunction(() => /offline/i.test(document.querySelector('#toastbox')?.textContent ?? ''), null, { timeout: 5000 });
    await shot('main-no-signal');
    await go('today'); // closes the page of the exercise
    await go('train');
  } finally {
    await sh('cmd connectivity airplane-mode disable');
    await page.waitForFunction(() => navigator.onLine, null, { timeout: 45000 }).catch(() => note('still offline 45 s after airplane mode'));
  }
});

// ---------- 7. Back button rules ----------
await step('back button', async () => {
  const at = async (hash, after) => {
    await back();
    const now = await page.evaluate(() => location.hash);
    if (now !== hash) throw new Error(`Back ${after} went to ${now}, not to ${hash}`);
  };
  await go('meals');
  await dishesPart();
  await page.click('[data-act=dishes] >> nth=0');
  await sleep(700);
  await at('#meals', 'from a list of dishes');
  await at('#today', 'from Meals');
  await shot('main-back-from-meals');
});

// ---------- 8. Settings: reminders permission, backup share sheet ----------
await step('reminder permission', async () => {
  await go('settings?app');
  await tap('[data-act=remind][data-k=weigh]');
  await shot('main-reminder-permission');
  await back();
  await sleep(800);
  await shot('main-reminder-after');
});
await step('the parts of Settings, and the way back out of them', () => settingsParts('main', true));
// The reason stands under the box it is about, above the keyboard, and what was typed is still in the box.
await step('a number that cannot be', async () => {
  await go('settings?targets');
  await tap('[name=protein]');
  await page.fill('[name=protein]', '900');
  await page.click('#view .savebtn');
  await sleep(1500);
  await shot('main-error-keyboard');
  const r = await page.evaluate(() => {
    const e = document.querySelector('#berr'), b = e?.getBoundingClientRect(), v = visualViewport;
    return e && { said: e.textContent, top: Math.round(b.top), bottom: Math.round(b.bottom), screen: Math.round(v ? v.height : innerHeight), typed: document.querySelector('[name=protein]').value };
  });
  if (!r) throw new Error('No reason under the box');
  note(`the reason under the box: ${JSON.stringify(r)}`);
  if (r.top < 0 || r.bottom > r.screen) throw new Error('The reason under the box is outside the screen');
  if (r.typed !== '900') throw new Error(`The box holds ${r.typed} after the refusal`);
  await hideKeyboard();
  await page.fill('[name=protein]', '150');
  if (await page.locator('#berr').count()) throw new Error('The reason is still there, though the number was changed');
});
await step('backup share sheet', async () => {
  await go('settings?data');
  const b = page.locator('button', { hasText: /Save backup/ }).first();
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await sleep(2500);
  await shot('main-backup-share');
  await back();
});

// Last, so that no picture before it has the red card.
await step('over the target', () => overTheTarget('main'));

await seen('tabs, session, settings');

// ---------- 9. The phone set to dark: the app must look the same ----------
// The app has one look (31 December 2026). What it paints is read before and after the switch, with the app open.
// On 10 December the Android 35 emulator froze at this switch, straight after the backup share sheet. Let it
// settle first.
const painted = () => page.evaluate(() => JSON.stringify([document.documentElement, document.body, ...document.querySelectorAll('#view *, .tabs *')].slice(0, 400).map((e) => {
  const c = getComputedStyle(e);
  return [c.color, c.backgroundColor, c.backgroundImage, c.borderTopColor, c.colorScheme];
})));
await settle('before the dark mode switch');
await step('the phone set to dark changes nothing', async () => {
  await go('today');
  await sleep(1500);
  const was = await painted();
  await shot('phone-light');
  await sh('cmd uimode night yes');
  try {
    await sleep(2500);
    await settle('after the dark mode switch');
    await shot('phone-dark');
    await metrics('phone set to dark');
    if ((await painted()) !== was) throw new Error('The app looks different when the phone is set to dark');
  } finally {
    await sh('cmd uimode night no');
    await sleep(2500);
  }
});
await settle('after the dark mode switches');
// An update from the Play Store closes the app and puts a new one in its place: everything has to be there afterwards.
const held = () => page.evaluate(() => new Promise((res) => {
  const q = indexedDB.open('cutto90', 1);
  q.onsuccess = () => {
    const g = q.result.transaction('kv').objectStore('kv').get('state');
    g.onsuccess = () => {
      const s = g.result;
      q.result.close();
      res({ days: Object.keys(s.days).length, foods: Object.values(s.days).reduce((n, d) => n + (d.e?.length ?? 0), 0), weights: Object.keys(s.weights).length, workouts: Object.keys(s.lifts).length, kcal: s.targets.kcal });
    };
  };
}));
let before = null;
await step('before the update', async () => {
  before = await held();
  await device.installApk('android/check.apk');
  note(`installed again over ${JSON.stringify(before)}`);
});
await launch('updated');
await step('the camera’s own pictures are gone after a start', async () => {
  let left = 1;
  for (let i = 0; i < 20 && left; i++) ((left = await cameraFiles()), left && (await sleep(1000)));
  note(`pictures of the camera: ${shots} before, ${left} now`);
  if (left) throw new Error(`${left} pictures of the camera are still on the phone`);
});
await step('an update of the app keeps everything', async () => {
  const now = await held();
  if (JSON.stringify(now) !== JSON.stringify(before)) throw new Error(`Before the update ${JSON.stringify(before)}, after it ${JSON.stringify(now)}`);
  if (!now.foods || !now.weights) throw new Error(`Nothing to compare: ${JSON.stringify(now)}`);
});
// ---------- 10. Held sideways ----------
// Until 22 December the tab bar was too wide for a phone held sideways, and its first tab, Today, was off the screen.
await step('held sideways', async () => {
  await go('today');
  await sh('settings put system accelerometer_rotation 0');
  await sh('settings put system user_rotation 1');
  try {
    await page.waitForFunction(() => innerWidth > innerHeight, null, { timeout: 30000 });
    await sleep(1500);
    await metrics('held sideways');
    for (const t of ['today', 'train', 'progress']) {
      await go(t);
      await shot(`sideways-${t}`);
      const off = await page.evaluate(() =>
        [...document.querySelectorAll('.tabs a, .tabs .add, .gear')]
          .filter((e) => {
            const b = e.getBoundingClientRect();
            return !b.width || b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight;
          })
          .map((e) => e.textContent.trim() || e.getAttribute('aria-label')),
      );
      if (off.length) throw new Error(`off the screen with ${t} open: ${off.join(', ')}`);
    }
    // A real finger, because the page can start beside the camera or the buttons at the side of the screen.
    lastBox = null;
    await tap('.tabs a[href="#today"]');
    note(`a tap on Today, held sideways, leads to ${await page.evaluate(() => location.hash)}`);
    if (await page.evaluate(() => location.hash !== '#today')) throw new Error('the Today tab did not open');
    await page.click('[data-act=quickadd]');
    await sleep(900);
    await shot('sideways-add');
    await back();
  } finally {
    await sh('settings put system user_rotation 0');
    await page.waitForFunction(() => innerHeight > innerWidth, null, { timeout: 30000 }).catch(() => note('the page is still sideways'));
    lastBox = null;
  }
});

await seen('after the update, sideways');
}

if (!main) {
// ---------- 11. The narrowest page Android's display size setting makes: 320 dp, on any phone ----------
// The app is stopped first, so it does not have to redraw while the size changes.
await sh(`am force-stop ${PKG}`);
await sh('cmd uimode night no');
const wide = Number((await sh('wm size')).match(/(\d+)x\d+/)?.[1]) || 1080;
await sh(`wm density ${Math.round(wide / 2)}`);
await settle('after the display size change');
await launch('narrow');
await metrics('display size 320 dp');
for (const t of ['today', 'meals', 'train', 'progress', 'settings']) {
  await step(`narrow ${t}`, async () => {
    await go(t);
    await shot(`narrow-${t}`);
    await whole(`narrow ${t}`);
  });
}
await step('narrow sheets', async () => {
  await go('today');
  await openMeal('l');
  for (const [act, name] of [['quickadd', 'add'], ['logslot', 'log-lunch'], ['entry', 'edit-food'], ['nutri', 'nutrients'], ['h2oopen', 'water'], ['stopen', 'steps']]) {
    await page.click(`[data-act=${act}] >> nth=0`);
    await sleep(900);
    await shot(`narrow-${name}`);
    await whole(`narrow ${name}`);
    await hideKeyboard();
    await back();
  }
});
await step('narrow meal in one line', () => mealInOneLine('narrow'));
await step('narrow micronutrients', () => micronutrients('narrow'));
await step('narrow meals', () => mealsParts('narrow'));
await step('narrow settings, every part', () => settingsParts('narrow'));
await step('narrow train', () => trainParts('narrow'));
await step('narrow workout editor', () => workoutEditor('narrow'));
await step('narrow workout', async () => {
  // Allowed beforehand, or the question about notifications covers the rest bar.
  await sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
  await go('train');
  await page.click('#view [data-act=wkstart]');
  await sleep(1200);
  await page.click('.sgo [data-act=tickset]');
  await sleep(1000);
  await shot('narrow-rest-bar');
  await whole('narrow rest bar');
  // Out again, so the large text pictures of Train show the tab and not this workout. Both taps are made inside the page: on a
  // slow emulator one tap from here takes longer than the four seconds the second has, and the workout stayed open
  // (25 December, both Android versions). Then time to save it, as the app is stopped next.
  await page.evaluate(async () => {
    const del = () => document.querySelector('#view [data-act=discard]').click();
    del();
    await new Promise((r) => setTimeout(r, 600));
    del();
  });
  await page.waitForSelector('#view [data-act=wknew]', { timeout: 8000 });
  await sleep(3000);
});

// ---------- 12. Large text, as many people set it ----------
await sh(`am force-stop ${PKG}`);
await sh('wm density reset');
await sh('settings put system font_scale 1.3');
await settle('after the text size change');
await launch('bigtext');
await metrics('font scale 1.3');
for (const t of ['today', 'meals', 'train', 'progress', 'settings']) {
  await step(`bigtext ${t}`, async () => {
    await go(t);
    await shot(`bigtext-${t}`);
    await whole(`bigtext ${t}`);
    await bottom();
    await shot(`bigtext-${t}-bottom`);
  });
}
await step('bigtext micronutrients', () => micronutrients('bigtext'));
await step('bigtext meals', () => mealsParts('bigtext'));
await step('bigtext progress', () => progressParts('bigtext'));
await step('bigtext settings, every part', () => settingsParts('bigtext'));
await step('bigtext workout editor', () => workoutEditor('bigtext'));
await step('bigtext sheets', async () => {
  await go('today');
  await openMeal('l');
  await page.click('[data-act=quickadd]');
  await sleep(900);
  await shot('bigtext-add');
  await whole('bigtext add');
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(600);
  await page.click('[data-act=logslot] >> nth=0');
  await sleep(700);
  await page.fill('#fq', 'paneer');
  await sleep(2000);
  await shot('bigtext-search');
  await whole('bigtext search');
  await page.click('#fres .ri >> nth=0');
  await sleep(900);
  await shot('bigtext-food-detail');
  await whole('bigtext food detail');
  await closeAll(); // Back leads from a food to the list it was found in
  await page.click('[data-act=entry] >> nth=0');
  await sleep(900);
  await shot('bigtext-edit-food');
  await whole('bigtext edit food');
  await back();
  await page.click('[data-act=foodlog]');
  await sleep(900);
  await shot('bigtext-food-log');
  await whole('bigtext food log');
  await back();
  // The card that fills in steps is only in the Android app: "automatically" broke in two on it, and no check of the
  // website can see that.
  await page.click('[data-act=stopen] >> nth=0');
  await sleep(900);
  await shot('bigtext-steps');
  await whole('bigtext steps');
  await back();
});
await step('bigtext session', async () => {
  await go('train');
  await page.click('#view [data-act=wkstart]').catch(() => {});
  await sleep(1200);
  await shot('bigtext-session');
  await whole('bigtext workout');
});
await step('bigtext meal in one line', () => mealInOneLine('bigtext'));
await step('bigtext over the target', () => overTheTarget('bigtext'));
await step('bigtext onboarding', async () => {
  await sh(`pm clear ${PKG}`);
  await launch('bigtext-fresh');
  await shot('bigtext-welcome-0');
  await whole('bigtext welcome 0');
  await pastTheStartPage();
  await answerQuestions(page, {}, async (k) => {
    await sleep(900);
    await shot(`bigtext-welcome-${k}`);
    await whole(`bigtext welcome ${k}`);
  });
});
await sh('settings put system font_scale 1.0');
}

// ---------- 13. Every word in one piece ----------
await step('words and numbers in one piece', async () => {
  if (broken.length) throw new Error(`${broken.length} broken:\n${broken.slice(0, 12).join('\n')}`);
});

// ---------- 14. The device log ----------
await seen('end');
const logcat = await sh('logcat -d -v brief');
writeFileSync(
  `${OUT}/logcat.txt`,
  logcat
    .split('\n')
    .filter((l) => /Capacitor|chromium|AndroidRuntime|calsandreps|SplashScreen|WebView|^E\//.test(l))
    .join('\n'),
);
note(failedSteps.length ? `${failedSteps.length} step(s) failed: ${failedSteps.join(', ')}` : 'every step passed');
writeFileSync(`${OUT}/run.txt`, lines.join('\n') + '\n');
await Promise.race([device.close(), sleep(15000)]);
// Steps keep going after a failure so one run shows everything, but the run as a whole must not pass.
// Exit explicitly either way: the device log recorder (live) holds a pipe open, so the script would
// otherwise wait until the job's time limit cancels it, even after every step passed (10 December).
process.exit(failedSteps.length ? 1 : 0);
