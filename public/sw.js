// Offline support for the website: the app shell and food database are cached on first visit.
// Bump VERSION on each release so old caches are cleared.
const VERSION = 'c90-3.0.0';
const CORE = ['./', './index.html', './foods.json', './manifest.webmanifest', './icons/icon-192.png'];
/** Where the app itself lives. Other pages here (the privacy policy, the video relay) are not the app. */
const HOME = new URL(self.registration.scope).pathname;
const isApp = (url) => url.pathname === HOME || url.pathname === `${HOME}index.html`;
/** Finds a stored copy. These files are the same for everyone, so a "Vary" header a server adds must not hide one. */
const stored = (req) => caches.match(req, { ignoreVary: true });
const ours = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/_vercel/'); // analytics: never cache

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)));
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
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && isApp(url)) {
            const copy = res.clone();
            e.waitUntil(caches.open(VERSION).then((c) => c.put('./index.html', copy)));
          }
          return res;
        })
        .catch(() => stored(isApp(url) ? './index.html' : req).then((hit) => hit || stored('./index.html'))),
    );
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
