/* Service Worker: macht die App offline startfähig.
   Seite, verschlüsselte App (app.enc) und key.json: zuerst aus dem Netz (höchstens 3 s), sonst die gespeicherte Version.
     So kommen Updates beim nächsten Öffnen sofort an, und ohne Netz startet die App trotzdem.
   Icons und Manifest: aus dem Speicher, im Hintergrund aufgefrischt.
   Die Daten selbst liegen im localStorage des Geräts, nicht hier. */
const CACHE = 'fin-v3';
const SHELL = ['./', 'app.enc', 'key.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') e.respondWith(fresh(e, './'));
  else if (/\/(app\.enc|key\.json)$/.test(url.pathname)) e.respondWith(fresh(e, url.pathname.endsWith('app.enc') ? 'app.enc' : 'key.json'));
  else e.respondWith(asset(e));
});

async function fresh(e, key) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(cache.put(key, copy)); return res; }
    return cached || res;
  });
  if (!cached) return net;
  e.waitUntil(net.catch(() => {}));
  return Promise.race([net.catch(() => cached), new Promise(r => setTimeout(() => r(cached), 3000))]);
}

async function asset(e) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(e.request);
  const net = fetch(e.request).then(res => { if (res.ok) e.waitUntil(cache.put(e.request, res.clone())); return res; });
  if (!hit) return net;
  e.waitUntil(net.catch(() => {}));
  return hit;
}

/* Abend-Erinnerung */
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (er) { /* Standardtext */ }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Finanzen'), { body: String(d.body || 'Heute fehlt noch dein Eintrag.'), icon: 'icons/icon-192.png', tag: 'fin-remind', lang: 'de' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
