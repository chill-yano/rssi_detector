const SHELL_CACHE = 'rssi-shell-v8';
const HEAVY_CACHE = 'rssi-heavy-v3';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css?v=8',
  './manifest.json?v=8',
  './favicon.svg?v=3',
  './favicon.png?v=3',
  './src/app.js?v=8',
  './src/detector.js',
  './src/assessment.js',
  './assets/models/labels.txt',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== HEAVY_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isHeavyImmutableAsset(url) {
  if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('onnxruntime-web@1.20.1')) {
    return true;
  }
  return /\.(onnx|wasm)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (isHeavyImmutableAsset(url)) {
    event.respondWith(
      caches.open(HEAVY_CACHE).then(async (cache) => {
        if (request.cache !== 'reload' && request.cache !== 'no-store') {
          const hit = await cache.match(request);
          if (hit) return hit;
        }
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      }),
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('./index.html');
          throw new Error('Offline and uncached');
        }),
    );
  }
});
