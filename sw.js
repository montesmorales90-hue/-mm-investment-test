/* MM Investment · service worker. Guarda en caché SOLO los archivos propios de la app (mismo origen).
   Nunca guarda respuestas de Supabase ni de otros dominios: los datos financieros no quedan en esta caché. */
const CACHE = 'mmi-app-0.9.2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'app/styles.css', 'app/config.js', 'app/store.js', 'app/engine.js', 'app/reports.js', 'app/demo.js', 'app/app.js', 'app/pwa.js', 'vendor/supabase-2.121.0.js', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mmi-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; /* Supabase y todo lo externo van directo a la red */
  /* Red primero (para recibir versiones nuevas); si no hay conexión, la copia guardada. */
  e.respondWith(fetch(req).then(res => { if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
});
