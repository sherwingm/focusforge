/* FocusForge service worker — network-first so UI redeploys apply on reload,
   cache fallback so the installed PWA still opens offline. */
var CACHE = 'focusforge-v16'; // bump when CORE changes (keep APP_SW in app.js in sync)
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
    caches.open(CACHE).then(function (c) {
      return Promise.all(CORE.map(function (u) {
        return fetch(new Request(u, { cache: 'reload' })).then(function (r) {
          if (r && r.ok) return c.put(u, r);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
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
  var req = e.request;
  // Revalidate with the network on every load ('no-cache') so a deploy lands on
  // the very next refresh instead of waiting out GitHub Pages' 10-minute cache.
  var netReq;
  try { netReq = new Request(req, { cache: 'no-cache' }); } catch (err) { netReq = req; }
  e.respondWith(
    fetch(netReq).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true })
        .then(function (hit) { return hit || caches.match('./index.html'); });
    })
  );
});
