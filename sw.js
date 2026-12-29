'use strict';
const prefix = 'esquemas:' + self.registration.scope + ':';
const version = prefix + '4';
const paths = ['index.html', 'ui.css', 'drawing.js', 'app.js', 'uso.js', 'solicitudes.js', 'app.webmanifest',
  'icons/marca.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
const urls = paths.map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(urls)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const start = new URL(self.registration.scope);
  const rootNavigation = event.request.mode === 'navigate' && url.origin === start.origin &&
    (url.pathname === start.pathname || url.pathname === start.pathname + 'index.html');
  if (!rootNavigation && !urls.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    return (await cache.match(rootNavigation ? urls[0] : event.request)) || fetch(event.request);
  })());
});
