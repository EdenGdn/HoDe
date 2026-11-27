/* HoDe · Service Worker
   - Navegación y archivos propios: red primero (los despliegues se ven de inmediato), caché como respaldo sin conexión.
   - /api/*: nunca se cachea (datos de usuarios y sesiones).
   Cambia VERSION al modificar este archivo. */
var VERSION = 'v3';
var CACHE_NAME = 'hode-' + VERSION;
var PRECACHE = ['/', '/offline.html', '/manifest.json', '/icons/icon-192.png', '/icons/icon.svg'];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(PRECACHE); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) { return key !== CACHE_NAME; }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.indexOf('/api/') === 0) return;

  event.respondWith(
    fetch(request).then(function (response) {
      if (response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
      }
      return response;
    }).catch(function () {
      return caches.match(request).then(function (cached) {
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('/offline.html');
        return new Response('', { status: 504, statusText: 'Sin conexión' });
      });
    })
  );
});
