'use strict';
// A cache belongs to this installation path, even when several calendars share a host.
const prefix = 'fundschicht:' + self.registration.scope + ':';
const cacheName = prefix + 'iphone-save-087b02adebb7';
const files = [
  "./app.js",
  "./assets/app-symbol.svg",
  "./assets/blinder-passagier.svg",
  "./assets/boden-0.svg",
  "./assets/boden-1.svg",
  "./assets/boden-2.svg",
  "./assets/boden-3.svg",
  "./assets/boden-4.svg",
  "./assets/boden-5.svg",
  "./assets/boden-6.svg",
  "./assets/boden-7.svg",
  "./assets/ente.svg",
  "./assets/fund-01.svg",
  "./assets/fund-02.svg",
  "./assets/fund-03.svg",
  "./assets/fund-04.svg",
  "./assets/fund-05.svg",
  "./assets/fund-06.svg",
  "./assets/fund-07.svg",
  "./assets/fund-08.svg",
  "./assets/fund-09.svg",
  "./assets/fund-10.svg",
  "./assets/fund-11.svg",
  "./assets/fund-12.svg",
  "./assets/fund-13.svg",
  "./assets/fund-14.svg",
  "./assets/fund-15.svg",
  "./assets/fund-16.svg",
  "./assets/fund-17.svg",
  "./assets/fund-18.svg",
  "./assets/fund-19.svg",
  "./assets/fund-20.svg",
  "./assets/fund-21.svg",
  "./assets/fund-22.svg",
  "./assets/fund-23.svg",
  "./assets/fund-24.svg",
  "./assets/grabung.svg",
  "./assets/icon-180.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/inschriften.svg",
  "./assets/katze.svg",
  "./assets/lager.svg",
  "./assets/maus.svg",
  "./assets/schicht-0.svg",
  "./assets/schicht-1.svg",
  "./assets/schicht-2.svg",
  "./assets/schicht-3.svg",
  "./assets/schicht-4.svg",
  "./assets/schicht-5.svg",
  "./assets/schicht-6.svg",
  "./assets/schicht-7.svg",
  "./assets/schnecke.svg",
  "./assets/skarabaeus.svg",
  "./assets/zelt.svg",
  "./funde.js",
  "./index.html",
  "./manifest.webmanifest",
  "./stil.css"
];
const home = new URL('./index.html', self.registration.scope).href;
const book = new URL('./Antikes%20Sammelsurium.pdf', self.registration.scope).href;
function istBuch(response) {
  return response.status === 200 && /application\/(pdf|octet-stream)/i.test(response.headers.get('Content-Type') || '');
}
async function buchVorbereiten(cache) {
  // Keep the calendar usable while the owner is still uploading the PDF.
  const vorhanden = await caches.match(book);
  if (vorhanden) await cache.put(book, vorhanden);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(book, {cache:'reload', signal:controller.signal});
    if (istBuch(response)) await cache.put(book, response);
  } catch { /* An already cached book remains available offline. */ }
  finally { clearTimeout(timer); }
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await Promise.all([
      cache.addAll(files.map(file => new Request(file, {cache:'reload'}))),
      buchVorbereiten(cache)
    ]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const url = new URL(request.url);
    url.search = '';
    if (url.href === book) {
      const gespeichert = await cache.match(book);
      if (gespeichert) return gespeichert;
      try {
        const response = await fetch(request);
        if (istBuch(response)) await cache.put(book, response.clone());
        return response;
      } catch {
        return new Response('Das Buch wurde noch nicht offline gespeichert.', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}});
      }
    }
    if (request.mode === 'navigate' && (url.href === home || url.href === self.registration.scope)) {
      // Re-read the HTML configuration online. Start from the saved copy even on a stalled connection.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      try {
        const response = await fetch(request, {cache:'no-cache', signal:controller.signal});
        if (response.ok && response.headers.get('Content-Type')?.includes('text/html')) {
          await cache.put(home, response.clone());
          return response;
        }
      } catch { /* Offline, the whole package has already been saved. */ }
      finally { clearTimeout(timer); }
      return (await cache.match(home)) || Response.error();
    }
    return (await cache.match(request)) || fetch(request);
  })());
});
