// Offline support for the website: the app shell and food database are cached on first visit.
// The website's old address is closed (28 December 2026): it leads to the new one (vercel.json). A browser that was there before still has
// a worker with a copy of the app, which would open it without a signal for ever. It fetches this file, and with it goes, copy and all.
const CLOSED = self.location.hostname === 'cut-to-90.vercel.app';
if (CLOSED) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.registration.unregister()));
  });
}
// The name of the store. A release needs no new one: sweep() takes out the files that older releases leave behind.
const VERSION = 'c90-3.0.0';
const CORE = ['./foods.json', './manifest.webmanifest', './icons/icon-192.png', './old.js'];
/** How long a page may take to arrive before the stored one is shown: a weak signal can keep a browser waiting for minutes. */
const SLOW_MS = 4000;
/** Where the app itself lives. Other pages here (the privacy policy, the video relay) are not the app. */
const HOME = new URL(self.registration.scope).pathname;
const isApp = (url) => url.pathname === HOME || url.pathname === `${HOME}index.html`;
/** Finds a stored copy. These files are the same for everyone, so a "Vary" header a server adds must not hide one. */
const stored = (req) => caches.match(req, { ignoreVary: true });
const ours = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/_vercel/'); // analytics: never cache

/**
 * Stores the app's page once every file it names is stored, and not before. A page kept without its code (the signal
 * was lost in between) would open offline as "Loading…" from then on; this way the version before it stays.
 */
async function keepPage(c, res) {
  const named = (page) => [...page.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const html = await res.clone().text(),
    files = named(html);
  await Promise.all(
    files.map(async (u) => {
      if (await c.match(u, { ignoreVary: true })) return;
      const file = await fetch(u);
      if (!file.ok) throw new Error(`${u}: ${file.status}`);
      await c.put(u, file);
    }),
  );
  const before = await c.match('./index.html', { ignoreVary: true }),
    old = before ? await before.text() : '';
  await c.put('./index.html', res);
  // The page also says which build it is, so it can change while its files stay: then nothing is taken out.
  if (named(old).join() !== files.join()) await sweep(c, [html, old]).catch(() => {}); // the next release tries again
}

/**
 * Takes out the files of all releases but the two whose pages it is given: the new one, and the one before it, which
 * another tab may still be running. A page names only what it begins with. The code names what it loads later (the AI
 * sheet, the barcode reader), and the styles their fonts, so what a kept file names is kept as well.
 */
async function sweep(c, texts) {
  const text = async (r) => (await c.match(r, { ignoreVary: true })).text();
  let rest = (await c.keys()).filter((r) => r.url.includes('/assets/'));
  while (texts.length) {
    const named = rest.filter((r) => texts.some((t) => t.includes(r.url.split('/').pop())));
    rest = rest.filter((r) => !named.includes(r));
    texts = await Promise.all(named.filter((r) => /\.(js|css)$/.test(r.url)).map(text));
  }
  await Promise.all(rest.map((r) => c.delete(r, { ignoreVary: true })));
}

self.addEventListener('install', (e) => {
  if (CLOSED) return;
  self.skipWaiting();
  e.waitUntil(
    caches.open(VERSION).then(async (c) => {
      await c.addAll(CORE);
      const res = await fetch('./');
      if (!res.ok) throw new Error(`The page: ${res.status}`);
      await keepPage(c, res);
    }),
  );
});

self.addEventListener('activate', (e) => {
  if (CLOSED) return;
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// On the first visit the page's own code and styles load before this worker is there to see them. The page sends their
// addresses once the worker is ready (src/main.ts), so the app opens offline from the first visit on.
self.addEventListener('message', (e) => {
  if (CLOSED) return;
  const list = e.data && Array.isArray(e.data.cache) ? e.data.cache : [];
  e.waitUntil(
    caches.open(VERSION).then((c) =>
      Promise.all(
        list.map(async (u) => {
          try {
            if (!ours(new URL(u)) || (await stored(u))) return;
            const res = await fetch(u);
            if (res.ok) await c.put(u, res);
          } catch {
            /* the next visit tries again */
          }
        }),
      ),
    ),
  );
});

self.addEventListener('fetch', (e) => {
  if (CLOSED) return;
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!ours(url)) return; // YouTube and Open Food Facts go straight to the network

  if (req.mode === 'navigate') {
    // Another page here (the privacy policy, the page for deleting an account, a video in its frame) comes from the
    // network or not at all. The app in its place would run under that page's address, or inside the video's frame.
    if (!isApp(url)) return e.respondWith(fetch(req));
    // Network first for the app's page, so updates arrive. Only a good answer becomes the one it opens with offline,
    // never an error page.
    const net = fetch(req).then(async (res) => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(VERSION).then((c) => keepPage(c, copy)).catch(() => {}));
        return res;
      }
      // The server is in trouble. The app needs nothing from it, so the stored one opens instead.
      return (res.status >= 500 && (await stored('./index.html'))) || res;
    });
    const answer = net.catch(() => stored('./index.html'));
    e.waitUntil(answer); // a slow answer is still stored for next time
    const slow = new Promise((r) => setTimeout(r, SLOW_MS)).then(() => stored('./index.html'));
    e.respondWith(Promise.race([answer, slow.then((hit) => hit || answer)]));
    return;
  }
  // Everything else: cache first, refresh in the background.
  e.respondWith(
    stored(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
