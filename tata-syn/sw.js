/* TATA & SYN – Service Worker: pamięć podręczna aplikacji do pracy offline.
   Przy każdej nowej wersji gry zmień CACHE_VERSION (np. v1.0.1) – przeglądarka pobierze nowe pliki.
   Dane użytkownika (IndexedDB) NIE są tu przechowywane i nie są usuwane przy aktualizacji. */
const CACHE_VERSION = 'tatasyn-v1.0.0';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/lands.js', 'js/cards.js', 'js/engine.js', 'js/art.js', 'js/store.js', 'js/audio.js', 'js/input.js', 'js/app.js',
  'img/icon-192.png', 'img/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.indexOf('tatasyn-') === 0 && k !== CACHE_VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Najpierw sieć (zawsze najnowsza wersja gry z menu), bez internetu – pamięć podręczna
  event.respondWith(
    caches.open(CACHE_VERSION).then(cache =>
      fetch(req, { cache: 'no-cache' }).then(res => {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      }).catch(() => cache.match(req, { ignoreSearch: true }).then(hit => {
        if (hit) return hit;
        if (req.mode === 'navigate') return cache.match('index.html');
        return new Response('', { status: 504, statusText: 'Offline' });
      }))
    )
  );
});
