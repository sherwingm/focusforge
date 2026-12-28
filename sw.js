/* FocusForge service worker — network-first so UI redeploys apply on reload,
   cache fallback so the installed PWA still opens offline. */
var CACHE = 'focusforge-v11'; // bump when CORE changes
var CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './dashboard.js',
  './sync.js',
  './seed-data.js',
  './supabase-config.js',
  './supabase-sync.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k !== CACHE ? caches.delete(k) : undefined;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true })
        .then(function (hit) { return hit || caches.match('./index.html'); });
    })
  );
});
