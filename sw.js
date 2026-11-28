// Steel Fang offline support: stores the game so it opens without internet after the first visit.
const CACHE = 'steel-fang-v17';
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function save(req, res) {
  if (res && res.ok && new URL(req.url).origin === self.location.origin) {
    const copy = res.clone();
    caches.open(CACHE).then((cache) => cache.put(req, copy));
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Google sign-in and cloud saves go straight to Google, never through the offline copy.
  if (new URL(req.url).origin !== self.location.origin) return;
  // The game page itself: get the newest version from the internet first, so updates show on the first reload.
  // With no internet (or a very slow one), use the saved copy.
  if (req.mode === 'navigate') {
    event.respondWith(
      Promise.race([
        fetch(req).then((res) => save(req, res)),
        new Promise((_, reject) => setTimeout(reject, 4000))
      ]).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  // Settings and sign-in files: always try the internet first, so changes show straight away.
  if (/firebase-config\.js$|cloud\.js$/.test(new URL(req.url).pathname)) {
    event.respondWith(fetch(req).then((res) => save(req, res)).catch(() => caches.match(req)));
    return;
  }
  // Icons and other files: use the saved copy, and refresh it in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => save(req, res)).catch(() => hit);
      return hit || net;
    })
  );
});
