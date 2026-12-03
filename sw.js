// Simpan app untuk dipakai tanpa internet.
// Strategi: tampilkan versi tersimpan dulu (cepat & jalan offline),
// lalu ambil versi terbaru di belakang layar untuk dipakai saat dibuka berikutnya.
const CACHE = 'trip-jepang-2026-v7';
const FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-180.png',
  './icon-512.png',
];

// File yang kalau isinya berubah, halaman diberi tahu supaya dimuat ulang.
const WATCHED = /\.(?:js|css|html)$/;

async function announceIfChanged(previous, fresh) {
  try {
    const [before, after] = await Promise.all([previous.text(), fresh.text()]);
    if (before === after) return;
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((client) => client.postMessage({ type: 'app-updated' }));
  } catch {
    /* Abaikan: pemberitahuan versi baru hanya pelengkap */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isPage = request.mode === 'navigate';
  const cacheKey = isPage ? './index.html' : request;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(cacheKey, { ignoreSearch: true });
      // Salinan untuk dibandingkan dengan versi terbaru (isi `cached` dipakai halaman)
      const previous = cached && (isPage || WATCHED.test(url.pathname)) ? cached.clone() : null;
      const network = fetch(request)
        .then(async (response) => {
          if (response && response.ok) {
            const fresh = previous ? response.clone() : null;
            try {
              await cache.put(cacheKey, response.clone());
              if (previous && fresh) await announceIfChanged(previous, fresh);
            } catch {
              /* Gagal menyimpan (mis. memori penuh): tetap pakai jawaban dari jaringan */
            }
          }
          return response;
        })
        .catch(() => undefined);

      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const fresh = await network;
      return fresh || new Response('Offline — buka app sekali saat online.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    })
  );
});
