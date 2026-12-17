/* Service worker de Stellom: permite abrir la app sin conexión y mostrar notificaciones.
   La página principal se pide primero a la red (para recibir actualizaciones) y, sin conexión,
   se sirve la copia guardada. Las librerías, la fuente del reloj y los íconos se sirven desde la caché. */
const VERSION = '20261217163155';
const CACHE = 'enfoque-' + VERSION;
// Ilustraciones de ejercicios (archivo grande que casi nunca cambia): caché propia que sobrevive a las actualizaciones.
// Al cambiar las ilustraciones se sube el ?v= del archivo en js/training/model.js y aquí ASSETS.
const ASSETS = 'stellom-assets-1';
const FB = 'https://www.gstatic.com/firebasejs/12.0.0/';
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './icon-maskable-512.png',
  FB + 'firebase-app-compat.js', FB + 'firebase-auth-compat.js', FB + 'firebase-firestore-compat.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => (k.startsWith('enfoque-') && k !== CACHE) || (k.startsWith('stellom-assets-') && k !== ASSETS)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (same && (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))) {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  if (same && url.pathname.endsWith('/exercise-images.json')) {
    e.respondWith(caches.open(ASSETS).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); c.keys().then((old) => Promise.all(old.filter((k) => k.url !== req.url).map((k) => c.delete(k)))).then(() => c.put(req, copy)); }
      return res;
    }))));
    return;
  }
  const font = url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com';
  if (same || font || url.href.startsWith(FB)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok || (font && res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
  // El resto (inicio de sesión y base de datos de Firebase) va directo a la red.
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const route = (e.notification.data && e.notification.data.route) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { if (route) c.navigate(c.url.split('#')[0] + route).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow('./' + route);
  }));
});
