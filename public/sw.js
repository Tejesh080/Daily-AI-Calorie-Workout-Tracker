// Offline support for the website: the app shell and food database are cached on first visit.
// Bump VERSION on each release so old caches are cleared.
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
  const html = await res.clone().text();
  const files = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await Promise.all(
    files.map(async (u) => {
      if (await c.match(u, { ignoreVary: true })) return;
      const file = await fetch(u);
      if (!file.ok) throw new Error(`${u}: ${file.status}`);
      await c.put(u, file);
    }),
  );
  await c.put('./index.html', res);
}

self.addEventListener('install', (e) => {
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
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// On the first visit the page's own code and styles load before this worker is there to see them. The page sends their
// addresses once the worker is ready (src/main.ts), so the app opens offline from the first visit on.
self.addEventListener('message', (e) => {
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
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!ours(url)) return; // YouTube and Open Food Facts go straight to the network

  if (req.mode === 'navigate') {
    // Network first for a page, so updates arrive. Only the app's own page, and only a good answer, becomes the one it
    // opens with offline: never the privacy policy, a video in a frame or an error page.
    const app = isApp(url);
    const net = fetch(req).then(async (res) => {
      if (!app) return res;
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(VERSION).then((c) => keepPage(c, copy)).catch(() => {}));
        return res;
      }
      // The server is in trouble. The app needs nothing from it, so the stored one opens instead.
      return (res.status >= 500 && (await stored('./index.html'))) || res;
    });
    const answer = net.catch(() => stored(app ? './index.html' : req).then((hit) => hit || stored('./index.html')));
    if (!app) return e.respondWith(answer);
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
